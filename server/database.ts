import { Database } from "bun:sqlite";
import { chmodSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { type Event, MAX_EVENTS, type Place, type SyncAnswer } from "../shared/event.ts";

/** Each runs once, in order. Add to the end; never change one that has been released. */
const MIGRATIONS = [
	`create table events (
		seq integer primary key autoincrement,
		id text not null unique,
		course text not null,
		at integer not null,
		day text not null,
		type text not null,
		event text not null
	) strict`,
];

export type EventStore = {
	/** Adds what is new and returns what came after `last`. Sending the same twice changes nothing. */
	sync(last: Place | null, events: Event[]): SyncAnswer;
	close(): void;
};

export function openDatabase(path: string): EventStore {
	mkdirSync(dirname(path), { recursive: true });
	const db = new Database(path, { create: true, strict: true });
	db.run("pragma journal_mode = wal");
	// An answered sync is on the disk, also when the power goes.
	db.run("pragma synchronous = full");
	db.run("pragma busy_timeout = 5000");
	db.transaction(() => {
		const { user_version } = db.query("pragma user_version").get() as { user_version: number };
		for (const migration of MIGRATIONS.slice(user_version)) db.run(migration);
		if (user_version < MIGRATIONS.length) db.run(`pragma user_version = ${MIGRATIONS.length}`);
	}).immediate();

	const insert = db.query(
		"insert into events (id, course, at, day, type, event) values ($id, $course, $at, $day, $type, $event) on conflict (id) do nothing",
	);
	const since = db.query<Place & { event: string }, [number, number]>(
		"select seq, id, event from events where seq > ? order by seq limit ?",
	);
	const idAt = db.query<{ id: string }, [number]>("select id from events where seq = ?");

	return {
		sync: db.transaction((last: Place | null, events: Event[]): SyncAnswer => {
			// Looked at before anything is added: new events may take the numbers that were lost.
			if (last && idAt.get(last.seq)?.id !== last.id)
				return { events: [], last: null, more: false, lost: true };
			for (const event of events) {
				const { id, course, at, day, type } = event;
				insert.run({ id, course, at, day, type, event: JSON.stringify(event) });
			}
			const rows = since.all(last?.seq ?? 0, MAX_EVENTS + 1);
			const page = rows.slice(0, MAX_EVENTS);
			const end = page.at(-1);
			return {
				events: page.map((row) => JSON.parse(row.event)),
				last: end ? { seq: end.seq, id: end.id } : last,
				more: rows.length > page.length,
			};
		}).immediate,
		close: () => db.close(),
	};
}

/**
 * A whole copy in one file, safe while the app is running. Older copies whose names start the same
 * way are removed, except the newest `keep`.
 */
export function backUp(path: string, dir: string, name: string, keep: number): string {
	mkdirSync(dir, { recursive: true, mode: 0o700 });
	const copy = `${dir}/${name}.db`;
	const db = new Database(path, { readwrite: true, create: false });
	try {
		db.run("pragma busy_timeout = 5000");
		db.query("vacuum into ?").run(copy);
	} finally {
		db.close();
	}
	chmodSync(copy, 0o600);
	const saved = new Database(copy, { readonly: true });
	const check = saved.query("pragma integrity_check").get() as { integrity_check: string };
	saved.close();
	if (check.integrity_check !== "ok") throw new Error(`The copy is damaged: ${copy}`);

	const prefix = name.slice(0, name.indexOf("-") + 1);
	const copies = readdirSync(dir).filter((file) => file.startsWith(prefix) && file.endsWith(".db"));
	for (const old of copies.sort().slice(0, -keep)) rmSync(`${dir}/${old}`);
	return copy;
}
