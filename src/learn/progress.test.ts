import { expect, test } from "bun:test";
import type { Event } from "../../shared/event.ts";
import { ids, makeLog, makePath } from "./fixtures.ts";
import { progress } from "./progress.ts";

const path = makePath();

test("Got it comes back later and later, Not yet comes back the next day", () => {
	const log = makeLog().on("2027-01-04").got("s001", "s002");
	expect(progress(path, log.events, "2027-01-04").known.get("s001")).toMatchObject({
		due: "2027-01-06",
		canSay: false,
	});
	log.on("2027-01-06").got("s001").notYet("s002");
	const { known } = progress(path, log.events, "2027-01-06");
	expect(known.get("s001")).toMatchObject({ due: "2027-01-17", canSay: true });
	expect(known.get("s002")).toMatchObject({ due: "2027-01-07", canSay: false, got: false });
});

test("one Not yet makes it a Not yet day, however it ends", () => {
	const log = makeLog().on("2027-01-04").got("s001").notYet("s001").got("s001");
	const p = progress(path, log.events, "2027-01-04");
	expect(p.known.get("s001")).toMatchObject({ got: false, due: "2027-01-05" });
	expect(p.triedToday).toEqual({ got: 0, notYet: 1 });
	expect(p.newToday).toBe(1);
});

test("the order the events arrive in doesn't matter, and another course's are left alone", () => {
	const log = makeLog().on("2027-01-04").got("s001", "s002").on("2027-01-06").notYet("s001");
	const other = makeLog("yy-YY").on("2027-01-04").got("s003").events;
	const forwards = progress(path, [...log.events, ...other], "2027-01-06");
	const backwards = progress(path, [...other, ...log.events.toReversed()], "2027-01-06");
	expect(backwards).toEqual(forwards);
	expect(forwards.known.has("s003")).toBe(false);
});

test("a new day at midnight empties the day, not the knowledge", () => {
	const log = makeLog().on("2027-01-04").got("s001").track(1).talk("s001");
	expect(progress(path, log.events, "2027-01-04").minutesToday).toBeCloseTo(15.3, 1);
	const next = progress(path, log.events, "2027-01-05");
	expect(next).toMatchObject({ minutesToday: 0, tracksToday: 0, newToday: 0, track: 1 });
	expect(next.lastDay).toBe("2027-01-04");
	expect(next.known.size).toBe(1);
});

test("flying west turns the date back, and it is still one day of practice", () => {
	const log = makeLog().on("2027-01-05").got("s001").on("2027-01-04");
	const p = progress(path, log.events, "2027-01-04");
	expect(p).toMatchObject({ newToday: 1, lastDay: null });
	const again = progress(path, log.notYet("s001").events, "2027-01-04");
	expect(again.known.get("s001")).toMatchObject({ lastDay: "2027-01-05", got: false });
});

test("a track tapped by mistake can be taken back", () => {
	const log = makeLog().on("2027-01-04").track(1).track(2).track(1, false);
	expect(progress(path, log.events, "2027-01-04")).toMatchObject({ track: 1, tracksToday: 1 });
	log.track(30, false); // started long before Tala
	expect(progress(path, log.events, "2027-01-04").track).toBe(30);
});

test("Sounds wrong takes it out of practice, and back in with its history", () => {
	const log = makeLog()
		.on("2027-01-04")
		.got(...ids(1, 3));
	log.add({ type: "out", sentence: "s002", out: true });
	const without = progress(path, log.events, "2027-01-06");
	expect(without.known.has("s002")).toBe(false);
	expect(without.sentences.has("s002")).toBe(false);
	expect(without.out.map((s) => s.id)).toEqual(["s002"]);
	log.add({ type: "out", sentence: "s002", out: false });
	const back = progress(path, log.events, "2027-01-06");
	expect(back.known.get("s002")?.due).toBe("2027-01-06");
	expect(back.out).toEqual([]);
});

test("a note becomes the learner's own sentence, and the newest wording counts", () => {
	const log = makeLog().on("2027-01-04").talk("s001").note("We are late.");
	const note = log.events.at(-1)?.id ?? "";
	expect(progress(path, log.events, "2027-01-05").notes).toMatchObject([{ en: "We are late." }]);
	log.on("2027-01-05").add({ type: "own", sentence: note, en: "We are late.", text: "Wir spät." });
	log.on("2027-01-08").add({
		type: "own",
		sentence: note,
		en: "We are late.",
		text: "Wir sind spät.",
	});
	const p = progress(path, log.events, "2027-01-08");
	expect(p.notes).toEqual([]);
	expect(p.own).toMatchObject([{ id: note, text: "Wir sind spät.", day: "2027-01-05" }]);
	expect(p.sentences.get(note)?.text).toBe("Wir sind spät.");
});

test("an event from a newer version of the app is left alone", () => {
	const log = makeLog().on("2027-01-04").got("s001");
	const strange = { ...log.events[0], id: "x", type: "dance" } as never;
	expect(progress(path, [...log.events, strange], "2027-01-04").known.size).toBe(1);
});

test("a phone whose clock was ahead doesn't freeze a sentence", () => {
	const log = makeLog().on("2027-01-04").got("s001").on("2028-06-01").got("s001", "s002");
	const p = progress(path, log.events, "2027-01-06");
	expect(p.known.get("s001")).toMatchObject({ lastDay: "2027-01-04", due: "2027-01-06" });
	expect(p.known.has("s002")).toBe(false);
	expect(p.minutesToday).toBe(0);
	// Tomorrow is only a time zone away.
	const west = progress(path, log.events, "2028-05-31");
	expect(west.known.get("s002")).toMatchObject({ lastDay: "2028-06-01" });
});

test("a day that doesn't exist is passed over", () => {
	const log = makeLog().on("2027-01-04").got("s001", "s002");
	const wrong = ["9999-99-99", "2026-02-30", "0000-00-00"].map((day, i) => ({
		...(log.events[0] as Event),
		id: `x${i}`,
		day,
	}));
	const right = progress(path, log.events, "2027-01-06");
	expect(progress(path, [...wrong, ...log.events], "2027-01-06")).toEqual(right);
});

test("a story counts its minutes, and one day however often it is read", () => {
	const log = makeLog().on("2027-01-04").read("a", "a", "b").on("2027-01-07").read("a");
	const p = progress(path, log.events, "2027-01-07");
	expect(p).toMatchObject({ minutesToday: 3, readsToday: 1, lastDay: "2027-01-04" });
	expect(p.reads.get("a")).toEqual({ days: 2, lastDay: "2027-01-07" });
	expect(p.reads.get("b")).toEqual({ days: 1, lastDay: "2027-01-04" });
});
