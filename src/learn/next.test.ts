import { expect, test } from "bun:test";
import type { Event } from "../../shared/event.ts";
import { ids, makeLog, makePath } from "./fixtures.ts";
import { goalReached, nextStep } from "./next.ts";
import { progress } from "./progress.ts";

const path = makePath();
const step = (events: Event[], today: string, on = path) => {
	const next = nextStep(on, progress(on, events, today));
	if (next.do !== "say") return next;
	const list = (sentences: { id: string }[]) => sentences.map((s) => s.id);
	return { ...next, review: list(next.review), fresh: list(next.fresh) };
};

test("the very first thing is three sentences, not a lesson somewhere else", () => {
	expect(step([], "2027-01-04")).toEqual({
		do: "say",
		why: "first",
		review: [],
		fresh: ids(1, 3),
	});
});

test("a whole first day", () => {
	const log = makeLog()
		.on("2027-01-04")
		.got(...ids(1, 3));
	expect(step(log.events, "2027-01-04")).toEqual({ do: "track", number: 1 });
	log.track(1);
	expect(step(log.events, "2027-01-04")).toMatchObject({ why: "new", fresh: ids(4, 6) });
	log.got(...ids(4, 6));
	expect(step(log.events, "2027-01-04")).toEqual({ do: "track", number: 2 });
	log.track(2);
	expect(goalReached(progress(path, log.events, "2027-01-04"))).toBe(false);
	log.add({ type: "say", sentence: "s006", got: true, aloud: true, seconds: 60 });
	log.add({ type: "say", sentence: "s006", got: true, aloud: true, seconds: 60 });
	expect(goalReached(progress(path, log.events, "2027-01-04"))).toBe(true);
	expect(step(log.events, "2027-01-04")).toEqual({ do: "track", number: 3 }); // keep going
});

test("a normal day: due, track, new, talk, then more", () => {
	const log = makeLog()
		.on("2027-01-04")
		.got(...ids(1, 6))
		.on("2027-01-06");
	const today = "2027-01-06";
	expect(step(log.events, today)).toMatchObject({ why: "due", fresh: [] });
	log.got(...ids(1, 6));
	expect(step(log.events, today)).toEqual({ do: "track", number: 1 });
	log.track(1);
	expect(step(log.events, today)).toMatchObject({ why: "new", review: [], fresh: ids(7, 9) });
	log.got(...ids(7, 9));
	expect(step(log.events, today)).toEqual({ do: "talk", topic: "home" });
	log.talk("s001", "s002", "s003", "s004");
	expect(step(log.events, today)).toMatchObject({ why: "new", fresh: ids(10, 12) });
	log.got(...ids(10, 12));
	expect(step(log.events, today)).toEqual({ do: "track", number: 2 });
});

test("one or two that are due wait for the new ones and go in between", () => {
	const log = makeLog().on("2027-01-04").got("s001", "s002").on("2027-01-06");
	expect(step(log.events, "2027-01-06")).toEqual({ do: "track", number: 1 });
	log.track(1);
	expect(step(log.events, "2027-01-06")).toMatchObject({
		why: "new",
		review: ["s001", "s002"],
		fresh: ids(3, 5),
	});
});

test("a block that was stopped goes on where it was", () => {
	const log = makeLog()
		.on("2027-01-04")
		.got(...ids(1, 20))
		.on("2027-01-06")
		.got(...ids(1, 12));
	expect(step(log.events, "2027-01-06")).toMatchObject({ why: "due", review: ids(13, 15) });
});

test("too many due: fifteen, no new ones, and the rest later", () => {
	const log = makeLog()
		.on("2027-01-04")
		.got(...ids(1, 35))
		.on("2027-01-06");
	expect(step(log.events, "2027-01-06")).toMatchObject({ why: "due", review: ids(1, 15) });
	log.got(...ids(1, 15));
	expect(step(log.events, "2027-01-06")).toEqual({ do: "track", number: 1 });
	log.track(1);
	expect(step(log.events, "2027-01-06")).toMatchObject({ why: "due", review: ids(16, 30) });
});

test("a hard day brings nothing new", () => {
	const log = makeLog()
		.on("2027-01-04")
		.got(...ids(1, 6))
		.on("2027-01-06")
		.track(1)
		.notYet(...ids(1, 4))
		.got("s005", "s006");
	expect(step(log.events, "2027-01-06")).toEqual({ do: "track", number: 2 });
});

test("a week away: ten you knew first, nothing new, no count of what waits", () => {
	const log = makeLog()
		.on("2027-01-04")
		.got(...ids(1, 20))
		.on("2027-01-06")
		.got(...ids(1, 18))
		.notYet("s019", "s020");
	expect(step(log.events, "2027-01-12")).not.toMatchObject({ why: "back" }); // six days
	const back = step(log.events, "2027-01-20");
	expect(back).toMatchObject({ why: "back", review: ids(1, 10), fresh: [] });
	log.on("2027-01-20").got(...ids(1, 4));
	expect(step(log.events, "2027-01-20")).toMatchObject({ why: "back", review: ids(5, 10) });
	log.got(...ids(5, 10));
	expect(step(log.events, "2027-01-20")).toMatchObject({ why: "due" });
	expect(step(log.events, "2027-01-21")).not.toMatchObject({ why: "back" });
});

test("a note from a talk is asked about the next day, once", () => {
	const log = makeLog().on("2027-01-04").got("s001").talk("s001").note("We are late.");
	const note = log.events.at(-1)?.id ?? "";
	expect(step(log.events, "2027-01-04").do).not.toBe("note");
	expect(step(log.events, "2027-01-05")).toMatchObject({ do: "note", note: { id: note } });
	log.on("2027-01-05").later(note);
	expect(step(log.events, "2027-01-05").do).not.toBe("note");
	expect(step(log.events, "2027-01-06").do).not.toBe("note");
});

test("the learner's own sentence comes first, the day after the talk", () => {
	const log = makeLog().on("2027-01-04").got("s001").talk("s001").note("We are late.");
	const note = log.events.at(-1)?.id ?? "";
	log.add({ type: "own", sentence: note, en: "We are late.", text: "Wir sind spät." });
	expect(step(log.events, "2027-01-04")).not.toMatchObject({ why: "own" });
	expect(step(log.events, "2027-01-05")).toMatchObject({ why: "own", fresh: [note] });
	expect(step(log.on("2027-01-05").got(note).events, "2027-01-05")).not.toMatchObject({
		why: "own",
	});
});

test("a track put off is gone today and back tomorrow", () => {
	const log = makeLog().on("2027-01-04").got("s001").later("track");
	expect(step(log.events, "2027-01-04")).toMatchObject({ why: "new" });
	expect(step(log.events, "2027-01-05")).toEqual({ do: "track", number: 1 });
});

test("a talk put off is left alone tomorrow as well", () => {
	const log = makeLog()
		.on("2027-01-04")
		.got(...ids(1, 4))
		.on("2027-01-05")
		.got(...ids(1, 7))
		.track(1);
	expect(step(log.events, "2027-01-05").do).toBe("talk");
	log.later("talk");
	expect(step(log.events, "2027-01-05").do).not.toBe("talk");
	log
		.on("2027-01-06")
		.track(2)
		.got(...ids(8, 10));
	expect(step(log.events, "2027-01-06").do).not.toBe("talk");
	log
		.on("2027-01-07")
		.track(3)
		.got(...ids(5, 13));
	expect(step(log.events, "2027-01-07").do).toBe("talk");
});

test("no outside course, everything said: the day is over", () => {
	const small = { ...makePath(3), outsideCourse: null };
	const log = makeLog()
		.on("2027-01-04")
		.got(...ids(1, 3));
	expect(step(log.events, "2027-01-04", small)).toEqual({ do: "nothing" });
	expect(step(log.events, "2027-01-05", small)).toMatchObject({ why: "ahead" });
});

test("a course without sentences has nothing to do", () => {
	expect(step([], "2027-01-04", { ...makePath(0), outsideCourse: null })).toEqual({
		do: "nothing",
	});
});
