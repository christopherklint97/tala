import {
	type Event,
	MAX_EVENTS,
	type NewEvent,
	type Place,
	type SyncAnswer,
	type SyncRequest,
} from "../shared/event.ts";
import type { Change, Disk } from "./disk.ts";
import { dayOf } from "./learn/day.ts";

export type Snapshot = {
	/** False until the history is there, from the phone or from the server. */
	ready: boolean;
	events: Event[];
	/** How many the server hasn't confirmed yet. */
	unsent: number;
	/** The phone's storage fails. Everything is still in memory, and may be on the server. */
	notSaved: boolean;
};
export type Store = ReturnType<typeof createStore>;

type Parts = { disk: Disk; send(request: SyncRequest): Promise<SyncAnswer> };

/**
 * Every event, saved on the phone first and then sent to the server. What is in memory is what
 * the screen shows, so nothing waits for either.
 */
export function createStore({ disk, send }: Parts) {
	const events = new Map<string, Event>();
	const unsent = new Set<string>();
	/** What is not on the phone yet, oldest first. A failed change stays here until it works. */
	const waiting: Change[] = [];
	let last: Place | null = null;
	let loaded = false;
	let ready = false;
	let notSaved = false;
	let snapshot: Snapshot = { ready, events: [], unsent: 0, notSaved };
	const listeners = new Set<() => void>();
	let saving: Promise<boolean> | null = null;
	let running: Promise<void> | null = null;
	let again = false;

	function changed() {
		snapshot = { ready, events: [...events.values()], unsent: unsent.size, notSaved };
		for (const listener of listeners) listener();
	}
	function storageFails(fails: boolean) {
		if (notSaved === fails) return;
		notSaved = fails;
		changed();
	}

	/** Also after the server gave the history: the phone may hold what was never sent. */
	async function load() {
		if (loaded) return;
		try {
			const saved = await disk.load();
			for (const event of saved.events) events.set(event.id, event);
			for (const id of saved.unsent) unsent.add(id);
			last ??= saved.last;
			loaded = true;
			ready = true;
			notSaved = waiting.length > 0;
			changed();
		} catch {
			storageFails(true);
		}
	}
	/** Writes everything that waits, in order. False when the phone refuses. */
	function save(): Promise<boolean> {
		if (!waiting.length) return Promise.resolve(true);
		saving ??= (async () => {
			try {
				for (let next = waiting[0]; next; next = waiting[0]) {
					await disk.write(next);
					waiting.shift();
				}
				if (loaded) storageFails(false);
				return true;
			} catch {
				storageFails(true);
				return false;
			} finally {
				saving = null;
			}
		})();
		return saving;
	}
	function write(change: Change) {
		waiting.push(change);
		return save();
	}

	async function exchange() {
		let answer: SyncAnswer;
		do {
			const batch = [...unsent].slice(0, MAX_EVENTS).flatMap((id) => events.get(id) ?? []);
			answer = await send({ last, events: batch });
			last = answer.last;
			if (answer.lost) {
				for (const id of events.keys()) unsent.add(id);
				await write({ unsent: [...unsent], last });
			} else {
				const sent = batch.map((event) => event.id);
				for (const id of sent) unsent.delete(id);
				for (const event of answer.events) events.set(event.id, event);
				await write({ events: answer.events, sent, last });
			}
			changed();
		} while (answer.more || unsent.size);
	}

	/** Never fails: what didn't work is tried again the next time something happens. */
	function sync(): Promise<void> {
		again = running !== null;
		running ??= (async () => {
			try {
				do {
					again = false;
					await load();
					await save();
					await exchange();
					// The server has the history too, if the phone's own can't be read.
					if (!ready) {
						ready = true;
						changed();
					}
				} while (again);
			} catch {
				// No network, or no server.
			} finally {
				running = null;
			}
		})();
		return running;
	}

	return {
		get: () => snapshot,
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		sync,
		save,
		/** Tries until there is a history to show. An empty one would look as if all was lost. */
		async open() {
			for (let wait = 500; ; wait = Math.min(2 * wait, 10_000)) {
				await sync();
				if (ready) return;
				await new Promise((done) => setTimeout(done, wait));
			}
		},
		/** `day` is the day a block began, so that one across midnight stays in one piece. */
		add(course: string, happened: NewEvent, day = dayOf(new Date())): string {
			const id = crypto.randomUUID();
			const event: Event = { ...happened, id, course, at: Date.now(), day };
			events.set(id, event);
			unsent.add(id);
			changed();
			void write({ events: [event], unsent: [id] }).then(sync);
			return id;
		},
	};
}
