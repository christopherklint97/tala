import { afterEach, expect, setSystemTime, test } from "bun:test";
import { openDatabase } from "../server/database.ts";
import type { NewEvent, SyncRequest } from "../shared/event.ts";
import type { Disk, Saved } from "./disk.ts";
import { createStore } from "./store.ts";

afterEach(() => setSystemTime());

/** A phone's storage that survives closing the app. */
function makeDisk(): Disk & { saved: Saved } {
	const saved: Saved = { events: [], unsent: [], last: 0 };
	return {
		saved,
		load: async () => structuredClone(saved),
		async write({ events = [], unsent = [], sent = [], last = saved.last }) {
			const ids = new Set(events.map((e) => e.id));
			saved.events = [...saved.events.filter((e) => !ids.has(e.id)), ...events];
			saved.unsent = [...new Set([...saved.unsent, ...unsent])].filter((id) => !sent.includes(id));
			saved.last = last;
		},
	};
}

function makeServer() {
	const server = { database: openDatabase(":memory:"), up: true, loseAnswer: false, asked: 0 };
	const send = async (request: SyncRequest) => {
		server.asked++;
		if (!server.up) throw new Error("down");
		const answer = server.database.sync(request.after, structuredClone(request.events));
		if (server.loseAnswer) throw new Error("the answer got lost");
		return answer;
	};
	return { server, send };
}

const said = (sentence: string): NewEvent => ({
	type: "say",
	sentence,
	got: true,
	aloud: true,
	seconds: 10,
});
const names = (store: ReturnType<typeof createStore>) =>
	store
		.get()
		.events.map((e) => (e.type === "say" ? e.sentence : e.type))
		.sort();
/** Until everything on its way has arrived. */
const settle = () => Bun.sleep(5);

test("saved on the phone at once, and still there after closing the app without a server", async () => {
	const { server, send } = makeServer();
	server.up = false;
	const disk = makeDisk();
	const store = createStore({ course: "xx-XX", disk, send });
	await store.open();
	store.add(said("a"));
	expect(names(store)).toEqual(["a"]);
	await settle();
	expect(store.get().unsent).toBe(1);

	server.up = true;
	const reopened = createStore({ course: "xx-XX", disk, send });
	await reopened.open();
	expect(names(reopened)).toEqual(["a"]);
	expect(reopened.get().unsent).toBe(0);
	expect(disk.saved.unsent).toEqual([]);
	expect(server.database.sync(0, []).total).toBe(1);
});

test("two devices end up the same, whoever was offline", async () => {
	const { server, send } = makeServer();
	const [a, b] = [makeDisk(), makeDisk()].map((disk) =>
		createStore({ course: "xx-XX", disk, send }),
	) as [ReturnType<typeof createStore>, ReturnType<typeof createStore>];
	await a.open();
	await b.open();
	a.add(said("a1"));
	await settle();
	server.up = false;
	b.add(said("b1"));
	b.add(said("b2"));
	a.add(said("a2"));
	await settle();
	server.up = true;
	await b.sync();
	await a.sync();
	await b.sync();
	expect(names(a)).toEqual(["a1", "a2", "b1", "b2"]);
	expect(names(b)).toEqual(names(a));
});

test("a lost answer means sending twice, and that changes nothing", async () => {
	const { server, send } = makeServer();
	const store = createStore({ course: "xx-XX", disk: makeDisk(), send });
	await store.open();
	server.loseAnswer = true;
	store.add(said("a"));
	await settle();
	expect(store.get().unsent).toBe(1);
	server.loseAnswer = false;
	await store.sync();
	expect(store.get().unsent).toBe(0);
	expect(server.database.sync(0, []).total).toBe(1);
});

test("a server put back from an old backup gets everything again", async () => {
	const { server, send } = makeServer();
	const disk = makeDisk();
	const store = createStore({ course: "xx-XX", disk, send });
	await store.open();
	for (const id of ["a", "b", "c"]) store.add(said(id));
	await settle();
	server.database = openDatabase(":memory:"); // empty: the worst backup
	const reopened = createStore({ course: "xx-XX", disk, send });
	await reopened.open();
	expect(server.database.sync(0, []).total).toBe(3);
	expect(names(reopened)).toEqual(["a", "b", "c"]);
	expect(reopened.get().unsent).toBe(0);
});

test("a long history arrives whole on a new phone", async () => {
	const { send, server } = makeServer();
	const first = createStore({ course: "xx-XX", disk: makeDisk(), send });
	server.up = false;
	await first.open();
	for (let i = 0; i < 1200; i++) first.add(said(`s${i}`));
	await settle();
	server.up = true;
	await first.sync();
	const second = createStore({ course: "xx-XX", disk: makeDisk(), send });
	await second.open();
	expect(second.get().events).toHaveLength(1200);
});

test("a phone that can't save still works, says so, and sends to the server", async () => {
	const { send, server } = makeServer();
	const broken: Disk = {
		load: () => Promise.reject(new Error("no storage")),
		write: () => Promise.reject(new Error("full")),
	};
	const store = createStore({ course: "xx-XX", disk: broken, send });
	await store.open();
	store.add(said("a"));
	await settle();
	expect(store.get()).toMatchObject({ ready: true, notSaved: true, unsent: 0 });
	expect(server.database.sync(0, []).total).toBe(1);
});

test("an event has the day of the learner, or the day its block began", async () => {
	const { send } = makeServer();
	const store = createStore({ course: "xx-XX", disk: makeDisk(), send });
	await store.open();
	setSystemTime(new Date(2027, 0, 4, 23, 59, 50));
	store.add(said("a"));
	setSystemTime(new Date(2027, 0, 5, 0, 0, 10));
	store.add(said("b"), "2027-01-04");
	store.add(said("c"));
	expect(store.get().events.map((e) => [e.day, e.at])).toEqual([
		["2027-01-04", new Date(2027, 0, 4, 23, 59, 50).getTime()],
		["2027-01-04", new Date(2027, 0, 5, 0, 0, 10).getTime()],
		["2027-01-05", new Date(2027, 0, 5, 0, 0, 10).getTime()],
	]);
});
