import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import type { Event } from "../shared/event.ts";
import { backUp, openDatabase } from "./database.ts";

let dir: string;
beforeEach(() => {
	dir = mkdtempSync(`${tmpdir()}/tala-`);
});
afterEach(() => rmSync(dir, { recursive: true }));

const event = (number: number): Event => ({
	id: `e${number}`,
	course: "xx-XX",
	at: 1_800_000_000_000 + number,
	day: "2027-01-15",
	type: "track",
	number,
	done: true,
});
const many = (from: number, to: number) =>
	Array.from({ length: to - from + 1 }, (_, i) => event(from + i));

test("a long history comes in pages, and nothing is lost between them", () => {
	const store = openDatabase(`${dir}/tala.db`);
	for (let from = 1; from <= 1100; from += 100) store.sync(0, many(from, from + 99));
	const ids: string[] = [];
	let after = 0;
	for (let more = true; more; ) {
		const page = store.sync(after, []);
		ids.push(...page.events.map((e) => e.id));
		({ last: after, more } = page);
	}
	expect(ids).toEqual(many(1, 1100).map((e) => e.id));
	store.close();
});

test("closing and opening again keeps everything and migrates once", () => {
	openDatabase(`${dir}/tala.db`).sync(0, many(1, 3));
	const again = openDatabase(`${dir}/tala.db`);
	expect(again.sync(0, []).total).toBe(3);
	again.close();
});

test("a backup of a running database can be put back", () => {
	const path = `${dir}/tala.db`;
	const running = openDatabase(path);
	running.sync(0, many(1, 3)); // still in the write-ahead log
	const copy = backUp(path, `${dir}/backups`, "deploy-1", 2);
	expect(statSync(copy).mode & 0o777).toBe(0o600);
	running.sync(0, many(4, 9));
	expect(running.sync(0, []).total).toBe(9);
	running.close();

	const restored = openDatabase(copy);
	expect(restored.sync(0, []).events).toEqual(many(1, 3));
	restored.close();
});

test("only the newest backups of the same kind are kept", () => {
	openDatabase(`${dir}/tala.db`).close();
	const save = (name: string) => backUp(`${dir}/tala.db`, `${dir}/backups`, name, 2);
	for (const name of ["nightly-1", "deploy-1", "deploy-2", "deploy-3"]) save(name);
	expect(readdirSync(`${dir}/backups`).sort()).toEqual([
		"deploy-2.db",
		"deploy-3.db",
		"nightly-1.db",
	]);
	expect(() => save("deploy-3")).toThrow(); // never written over
});

test("no database, no backup, and none is made by accident", () => {
	expect(() => backUp(`${dir}/tala.db`, `${dir}/backups`, "deploy-1", 2)).toThrow();
	expect(readdirSync(`${dir}/backups`)).toEqual([]);
});
