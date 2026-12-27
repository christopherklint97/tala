import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { encodeWav, MAX_WAV_BYTES } from "../shared/wav.ts";
import { createApp } from "./app.ts";
import { loadCourses } from "./courses.ts";
import { type EventStore, openDatabase } from "./database.ts";
import { createRecordings } from "./recordings.ts";
import { SpeechError } from "./speech.ts";

const courses = await loadCourses(`${import.meta.dir}/../content`);
const id = [...courses.keys()][0] as string;
const sound = encodeWav(new Int16Array(1600));

let dir: string;
let events: EventStore;
let hear: (model: string, samples: Int16Array) => Promise<string>;
beforeEach(async () => {
	dir = await mkdtemp(`${tmpdir()}/tala-`);
	events = openDatabase(":memory:");
	hear = async (model, samples) => `${model} ${samples.length}`;
});
afterEach(() => {
	events.close();
	return rm(dir, { recursive: true });
});

function ask(path: string, { headers, ...init }: RequestInit = {}) {
	const app = createApp({
		courses,
		speech: { hear: (model, samples) => hear(model, samples) },
		recordings: createRecordings(dir),
		events,
		files: new Map([["/index.html", import.meta.path]]),
	});
	const all = { "tailscale-user-login": "someone", "content-type": "audio/wav", ...headers };
	return app(new Request(`http://localhost${path}`, { ...init, headers: all }));
}
const post = (body: BodyInit, course = id) =>
	ask(`/api/speech?course=${course}`, { method: "POST", body });

test("sound in, text out, with the course's own model", async () => {
	const response = await post(sound);
	expect(response.status).toBe(200);
	expect(await response.json()).toMatchObject({ text: `${courses.get(id)?.speechModel} 1600` });
	expect(await readdir(dir)).toEqual([]); // nothing is stored
});

test("only installed courses", async () => {
	expect((await post(sound, "xx-XX")).status).toBe(404);
	expect((await post(sound, "__proto__")).status).toBe(404);
	expect((await post(sound, "../secret")).status).toBe(404);
});

test("too long, not sound, and the wrong type", async () => {
	expect((await post(new Uint8Array(MAX_WAV_BYTES + 2))).status).toBe(413);
	expect((await post("hello")).status).toBe(400);
	const text = { method: "POST", body: sound, headers: { "content-type": "text/plain" } };
	expect((await ask(`/api/speech?course=${id}`, text)).status).toBe(415);
});

test("busy and broken are different answers", async () => {
	hear = async () => {
		throw new SpeechError("busy");
	};
	expect((await post(sound)).status).toBe(429);
	hear = async () => {
		throw new SpeechError("unavailable");
	};
	expect((await post(sound)).status).toBe(503);
});

test("closed to requests that did not come through Tailscale", async () => {
	const headers = { "tailscale-user-login": "" };
	expect((await ask("/", { headers })).status).toBe(403);
	expect((await ask(`/api/recordings?course=${id}`, { headers })).status).toBe(403);
	expect((await ask("/api/health", { headers })).status).toBe(200);
});

test("the page is served, other paths are not", async () => {
	expect((await ask("/")).status).toBe(200);
	expect((await ask("/../package.json")).status).toBe(404);
});

test("recordings are kept, replaced and deleted", async () => {
	const put = (number: number, said: string) =>
		ask(`/api/recordings/${number}?course=${id}&said=${said}`, { method: "PUT", body: sound });
	expect(await (await put(7, "wrong")).json()).toEqual({ count: 1 });
	expect(await (await put(7, "well")).json()).toEqual({ count: 1 });
	expect(await (await put(12, "well")).json()).toEqual({ count: 2 });
	expect((await readdir(`${dir}/${id}`)).sort()).toEqual(["07-well.wav", "12-well.wav"]);

	expect((await put(0, "well")).status).toBe(404);
	expect((await put(999, "well")).status).toBe(400);
	expect((await put(1, "../x")).status).toBe(400);

	const gone = await ask(`/api/recordings?course=${id}`, { method: "DELETE" });
	expect(await gone.json()).toEqual({ count: 0 });
	expect(await readdir(dir)).toEqual([]);
});

const event = (number: number, more = {}) => ({
	id: `e${number}`,
	course: id,
	at: 1_800_000_000_000 + number,
	day: "2027-01-15",
	type: "track",
	number,
	done: true,
	...more,
});
const sync = (body: unknown, type = "application/json") =>
	ask("/api/sync", {
		method: "POST",
		body: JSON.stringify(body),
		headers: { "content-type": type },
	});

test("events go in once, and come back out for another phone", async () => {
	const first = await sync({ last: null, events: [event(1), event(2)] });
	const last = { seq: 2, id: "e2" };
	expect(await first.json()).toEqual({ events: [event(1), event(2)], last, more: false });
	const again = await sync({ last, events: [event(2), event(3)] });
	expect((await again.json()).events).toEqual([event(3)]);
	const other = await sync({ last: null, events: [] });
	expect((await other.json()).events).toHaveLength(3);
});

test("an event from a newer app is kept as it is", async () => {
	const strange = event(1, { type: "dance", course: "yy-YY", steps: [1, 2] });
	await sync({ last: null, events: [strange] });
	expect((await (await sync({ last: null, events: [] })).json()).events).toEqual([strange]);
});

test("a day that doesn't exist is taken in, so that it can't hold up the others", async () => {
	const answer = await sync({ last: null, events: [event(1, { day: "9999-99-99" }), event(2)] });
	expect((await answer.json()).events).toHaveLength(2);
});

test("what is not events is refused whole", async () => {
	for (const wrong of [
		null,
		{ last: 3, events: [] },
		{ last: { seq: -1, id: "e1" }, events: [] },
		{ events: [] },
		{ last: null },
		{ last: null, events: [event(1), event(2, { id: "" })] },
		{ last: null, events: [event(1, { day: "yesterday" })] },
		{ last: null, events: [event(1, { at: "now" })] },
		{ last: null, events: [event(1, { en: "x".repeat(5000) })] },
		{ last: null, events: Array.from({ length: 501 }, (_, i) => event(i)) },
	])
		expect((await sync(wrong)).status).toBe(400);
	expect((await sync({ last: null, events: [event(1)] }, "text/plain")).status).toBe(415);
	expect(events.sync(null, []).events).toEqual([]);
});

test("a part of a file, as the iPhone asks for a sound", async () => {
	const whole = await Bun.file(import.meta.path).text();
	const part = (range: string) => ask("/", { headers: { range } });
	const first = await part("bytes=0-1");
	expect(first.status).toBe(206);
	expect(first.headers.get("content-range")).toBe(`bytes 0-1/${whole.length}`);
	expect(await first.text()).toBe(whole.slice(0, 2));
	expect(await (await part("bytes=10-")).text()).toBe(whole.slice(10));
	expect(await (await part(`bytes=10-${whole.length + 5}`)).text()).toBe(whole.slice(10));
	expect((await part(`bytes=${whole.length}-`)).status).toBe(416);
	expect((await part("bytes=5-2")).status).toBe(416);
	expect((await part("lines=1-2")).status).toBe(200);
});
