import {
	type Event,
	MAX_EVENTS,
	type NewEvent,
	type SyncAnswer,
	type SyncRequest,
} from "../shared/event.ts";
import type { Change, Disk } from "./disk.ts";
import { dayOf } from "./learn/day.ts";

export type Snapshot = {
	/** False until what is on the phone has been read. */
	ready: boolean;
	events: Event[];
	/** How many the server hasn't confirmed yet. */
	unsent: number;
	/** The phone refused to save something. It is still in memory, and may be on the server. */
	notSaved: boolean;
};
export type Store = ReturnType<typeof createStore>;

type Parts = { course: string; disk: Disk; send(request: SyncRequest): Promise<SyncAnswer> };

/**
 * Every event, saved on the phone first and then sent to the server. What is in memory is what
 * the screen shows, so nothing waits for either.
 */
export function createStore({ course, disk, send }: Parts) {
	const events = new Map<string, Event>();
	const unsent = new Set<string>();
	let last = 0;
	let ready = false;
	let notSaved = false;
	let snapshot: Snapshot = { ready, events: [], unsent: 0, notSaved };
	const listeners = new Set<() => void>();
	let running: Promise<void> | null = null;
	let again = false;
	let repaired = false;

	function changed() {
		snapshot = { ready, events: [...events.values()], unsent: unsent.size, notSaved };
		for (const listener of listeners) listener();
	}
	async function write(change: Change) {
		try {
			await disk.write(change);
		} catch {
			notSaved = true;
			changed();
		}
	}

	async function exchange() {
		let answer: SyncAnswer;
		do {
			const batch = [...unsent].slice(0, MAX_EVENTS).flatMap((id) => events.get(id) ?? []);
			answer = await send({ after: last, events: batch });
			const sent = batch.map((event) => event.id);
			for (const id of sent) unsent.delete(id);
			for (const event of answer.events) events.set(event.id, event);
			last = answer.last;
			await write({ events: answer.events, sent, last });
			changed();
		} while (answer.more || unsent.size);
		// The server was put back from an older backup. The phone still has it all: send it again.
		if (answer.total !== events.size - unsent.size && !repaired) {
			repaired = true;
			last = 0;
			for (const id of events.keys()) unsent.add(id);
			await write({ unsent: [...unsent], last });
			await exchange();
		}
	}

	/** Never fails: without a server it is tried again the next time something happens. */
	function sync(): Promise<void> {
		if (!ready) return Promise.resolve();
		again = running !== null;
		running ??= (async () => {
			try {
				do {
					again = false;
					await exchange();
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
		async open() {
			try {
				const saved = await disk.load();
				for (const event of saved.events) events.set(event.id, event);
				for (const id of saved.unsent) unsent.add(id);
				last = saved.last;
			} catch {
				notSaved = true;
			}
			ready = true;
			changed();
			await sync();
		},
		/** `day` is the day a block began, so that one across midnight stays in one piece. */
		add(happened: NewEvent, day = dayOf(new Date())): string {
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
