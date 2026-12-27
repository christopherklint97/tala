import { afterEach, expect, setSystemTime, test } from "bun:test";
import { openDatabase } from "../server/database.ts";
import type { NewEvent, SyncRequest } from "../shared/event.ts";
import type { Disk, Saved } from "./disk.ts";
import { createStore } from "./store.ts";

afterEach(() => setSystemTime());

/** A phone's storage that survives closing the app. */
function makeDisk(): Disk & { saved: Saved } {
	const saved: Saved = { events: [], unsent: [], last: null };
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
		const answer = server.database.sync(request.last, structuredClone(request.events));
		if (server.loseAnswer) throw new Error("the answer got lost");
		return answer;
	};
	return { server, send };
}

type Server = ReturnType<typeof makeServer>["server"];
const stored = (server: Server) =>
	server.database.sync(null, []).events.map((e) => (e.type === "say" ? e.sentence : e.type));

const XX = "xx-XX";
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
	const store = createStore({ disk, send });
	await store.open();
	store.add(XX, said("a"));
	expect(names(store)).toEqual(["a"]);
	await settle();
	expect(store.get().unsent).toBe(1);

	server.up = true;
	const reopened = createStore({ disk, send });
	await reopened.open();
	expect(names(reopened)).toEqual(["a"]);
	expect(reopened.get().unsent).toBe(0);
	expect(disk.saved.unsent).toEqual([]);
	expect(stored(server)).toHaveLength(1);
});

test("two devices end up the same, whoever was offline", async () => {
	const { server, send } = makeServer();
	const [a, b] = [makeDisk(), makeDisk()].map((disk) => createStore({ disk, send })) as [
		ReturnType<typeof createStore>,
		ReturnType<typeof createStore>,
	];
	await a.open();
	await b.open();
	a.add(XX, said("a1"));
	await settle();
	server.up = false;
	b.add(XX, said("b1"));
	b.add(XX, said("b2"));
	a.add(XX, said("a2"));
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
	const store = createStore({ disk: makeDisk(), send });
	await store.open();
	server.loseAnswer = true;
	store.add(XX, said("a"));
	await settle();
	expect(store.get().unsent).toBe(1);
	server.loseAnswer = false;
	await store.sync();
	expect(store.get().unsent).toBe(0);
	expect(stored(server)).toHaveLength(1);
});

test("a server put back from an old backup gets everything again", async () => {
	const { server, send } = makeServer();
	const disk = makeDisk();
	const store = createStore({ disk, send });
	await store.open();
	for (const id of ["a", "b", "c"]) store.add(XX, said(id));
	await settle();
	server.database = openDatabase(":memory:"); // empty: the worst backup
	const reopened = createStore({ disk, send });
	await reopened.open();
	expect(stored(server)).toHaveLength(3);
	expect(names(reopened)).toEqual(["a", "b", "c"]);
	expect(reopened.get().unsent).toBe(0);
});

test("a long history arrives whole on a new phone", async () => {
	const { send, server } = makeServer();
	const first = createStore({ disk: makeDisk(), send });
	server.up = false;
	await first.open();
	for (let i = 0; i < 1200; i++) first.add(XX, said(`s${i}`));
	await settle();
	server.up = true;
	await first.sync();
	const second = createStore({ disk: makeDisk(), send });
	await second.open();
	expect(second.get().events).toHaveLength(1200);
});

test("a phone that can't save still works, says so, and sends to the server", async () => {
	const { send, server } = makeServer();
	const broken: Disk = {
		load: () => Promise.reject(new Error("no storage")),
		write: () => Promise.reject(new Error("full")),
	};
	const store = createStore({ disk: broken, send });
	await store.open();
	store.add(XX, said("a"));
	await settle();
	expect(store.get()).toMatchObject({ ready: true, notSaved: true, unsent: 0 });
	expect(stored(server)).toHaveLength(1);
});

test("what the phone refused to save is saved with the next one, and the warning goes", async () => {
	const { server, send } = makeServer();
	server.up = false;
	const disk = makeDisk();
	let full = false;
	const flaky: Disk = {
		load: disk.load,
		write: (change) => (full ? Promise.reject(new Error("full")) : disk.write(change)),
	};
	const store = createStore({ disk: flaky, send });
	await store.open();
	full = true;
	store.add(XX, said("a"));
	store.add(XX, said("b"));
	await settle();
	expect(store.get().notSaved).toBe(true);
	expect(await store.save()).toBe(false);
	expect(disk.saved.events).toEqual([]);

	full = false;
	store.add(XX, said("c"));
	await settle();
	expect(store.get().notSaved).toBe(false);
	const reopened = createStore({ disk, send });
	await reopened.open();
	expect(names(reopened)).toEqual(["a", "b", "c"]);
	expect(reopened.get().unsent).toBe(3);
});

test("a phone that can't read its history tries again, and never shows an empty one", async () => {
	const { server, send } = makeServer();
	const disk = makeDisk();
	server.up = false;
	const before = createStore({ disk, send });
	await before.open();
	before.add(XX, said("a"));
	await settle();

	let broken = true;
	const flaky: Disk = {
		load: () => (broken ? Promise.reject(new Error("connection lost")) : disk.load()),
		write: disk.write,
	};
	const store = createStore({ disk: flaky, send });
	const opened = store.open();
	await settle();
	expect(store.get()).toMatchObject({ ready: false, notSaved: true });
	broken = false;
	await opened;
	expect(store.get()).toMatchObject({ ready: true, notSaved: false });
	expect(names(store)).toEqual(["a"]);
});

test("the server's history does until the phone's can be read, and then they are one", async () => {
	const { server, send } = makeServer();
	const disk = makeDisk();
	const before = createStore({ disk, send });
	await before.open();
	before.add(XX, said("sent"));
	await settle();
	server.up = false;
	before.add(XX, said("unsent"));
	await settle();
	server.up = true;

	let broken = true;
	const flaky: Disk = {
		load: () => (broken ? Promise.reject(new Error("connection lost")) : disk.load()),
		write: disk.write,
	};
	const store = createStore({ disk: flaky, send });
	await store.open();
	expect(names(store)).toEqual(["sent"]);
	broken = false;
	store.add(XX, said("new"));
	await settle();
	expect(names(store)).toEqual(["new", "sent", "unsent"]);
	expect(stored(server).sort()).toEqual(["new", "sent", "unsent"]);
	expect(store.get()).toMatchObject({ unsent: 0, notSaved: false });
});

test("a server put back from a backup gets back what only one of two phones still has", async () => {
	const { server, send } = makeServer();
	const [a, b] = [makeDisk(), makeDisk()].map((disk) => createStore({ disk, send })) as [
		ReturnType<typeof createStore>,
		ReturnType<typeof createStore>,
	];
	await a.open();
	a.add(XX, said("a1"));
	await settle();
	await b.open();
	const backup = server.database.sync(null, []).events;
	a.add(XX, said("a2"));
	await settle();

	server.database = openDatabase(":memory:");
	server.database.sync(null, backup);
	// The other phone takes the number that was lost, so the server has as many as before.
	b.add(XX, said("b1"));
	await settle();
	expect(stored(server)).toEqual(["a1", "b1"]);
	await a.sync();
	await b.sync();
	expect(stored(server).sort()).toEqual(["a1", "a2", "b1"]);
	expect(names(a)).toEqual(["a1", "a2", "b1"]);
	expect(names(b)).toEqual(names(a));
	expect(a.get().unsent).toBe(0);
});

test("an event has the day of the learner, or the day its block began", async () => {
	const { send } = makeServer();
	const store = createStore({ disk: makeDisk(), send });
	await store.open();
	setSystemTime(new Date(2027, 0, 4, 23, 59, 50));
	store.add(XX, said("a"));
	setSystemTime(new Date(2027, 0, 5, 0, 0, 10));
	store.add(XX, said("b"), "2027-01-04");
	store.add(XX, said("c"));
	expect(store.get().events.map((e) => [e.day, e.at])).toEqual([
		["2027-01-04", new Date(2027, 0, 4, 23, 59, 50).getTime()],
		["2027-01-04", new Date(2027, 0, 5, 0, 0, 10).getTime()],
		["2027-01-05", new Date(2027, 0, 5, 0, 0, 10).getTime()],
	]);
});
