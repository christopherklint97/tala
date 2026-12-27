import { type IDBPDatabase, openDB } from "idb";
import type { Event, Place } from "../shared/event.ts";

export type Saved = {
	events: Event[];
	/** The ids the server hasn't confirmed yet. */
	unsent: string[];
	/** Where the last sync ended. */
	last: Place | null;
};
export type Change = { events?: Event[]; unsent?: string[]; sent?: string[]; last?: Place | null };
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
		});
		return opening;
	};
	/** After any failure the connection is let go, since Safari may keep a dead one. */
	async function use<T>(work: (db: IDBPDatabase) => Promise<T>): Promise<T> {
		const mine = open();
		try {
			return await work(await mine);
		} catch (error) {
			if (opening === mine) opening = undefined;
			void mine.then((db) => db.close()).catch(() => {});
			throw error;
		}
	}
	return {
		load: () =>
			use(async (db) => {
				const tx = db.transaction(["events", "unsent", "sync"]);
				const [events, unsent, last] = await Promise.all([
					tx.objectStore("events").getAll(),
					tx.objectStore("unsent").getAllKeys(),
					tx.objectStore("sync").get("last"),
				]);
				return { events, unsent: unsent.map(String), last: last ?? null };
			}),
		write: ({ events = [], unsent = [], sent = [], last }) =>
			use(async (db) => {
				const tx = db.transaction(["events", "unsent", "sync"], "readwrite");
				await Promise.all([
					...events.map((event) => tx.objectStore("events").put(event)),
					...unsent.map((id) => tx.objectStore("unsent").put(true, id)),
					...sent.map((id) => tx.objectStore("unsent").delete(id)),
					...(last === undefined ? [] : [tx.objectStore("sync").put(last, "last")]),
					tx.done,
				]);
			}),
	};
}
