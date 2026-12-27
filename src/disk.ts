import { type IDBPDatabase, openDB } from "idb";
import type { Event } from "../shared/event.ts";

export type Saved = {
	events: Event[];
	/** The ids the server hasn't confirmed yet. */
	unsent: string[];
	/** Where the last sync ended. */
	last: number;
};
export type Change = { events?: Event[]; unsent?: string[]; sent?: string[]; last?: number };
export type Disk = {
	load(): Promise<Saved>;
	/** All of it or nothing. */
	write(change: Change): Promise<void>;
};

/** What happened, kept on the phone in IndexedDB. */
export function openDisk(): Disk {
	let opening: Promise<IDBPDatabase> | undefined;
	const open = () => {
		opening ??= openDB("tala", 1, {
			upgrade(db) {
				db.createObjectStore("events", { keyPath: "id" });
				db.createObjectStore("unsent");
				db.createObjectStore("sync");
			},
			// Safari sometimes closes it while the app sleeps. The next use opens it again.
			terminated() {
				opening = undefined;
			},
		}).catch((error) => {
			opening = undefined;
			throw error;
		});
		return opening;
	};
	return {
		async load() {
			const tx = (await open()).transaction(["events", "unsent", "sync"]);
			const [events, unsent, last] = await Promise.all([
				tx.objectStore("events").getAll(),
				tx.objectStore("unsent").getAllKeys(),
				tx.objectStore("sync").get("last"),
			]);
			return { events, unsent: unsent.map(String), last: last ?? 0 };
		},
		async write({ events = [], unsent = [], sent = [], last }) {
			const tx = (await open()).transaction(["events", "unsent", "sync"], "readwrite");
			await Promise.all([
				...events.map((event) => tx.objectStore("events").put(event)),
				...unsent.map((id) => tx.objectStore("unsent").put(true, id)),
				...sent.map((id) => tx.objectStore("unsent").delete(id)),
				...(last === undefined ? [] : [tx.objectStore("sync").put(last, "last")]),
				tx.done,
			]);
		},
	};
}
