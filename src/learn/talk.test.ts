import { expect, test } from "bun:test";
import { ids, makeLog, makePath } from "./fixtures.ts";
import { progress } from "./progress.ts";
import { prepareTalk, talkTopic } from "./talk.ts";

const path = makePath();
const today = "2027-01-06";
const canSay = (...which: string[]) =>
	makeLog()
		.on("2027-01-04")
		.got(...which)
		.on("2027-01-05")
		.got(...which);

test("no talk before three things to say and one to ask", () => {
	expect(talkTopic(path, progress(path, canSay(...ids(1, 3)).events, today))).toBeNull();
	expect(talkTopic(path, progress(path, canSay("s001", "s002", "s004").events, today))).toBeNull();
	expect(talkTopic(path, progress(path, canSay(...ids(1, 4)).events, today))).toBe("home");
	// Heard and said once is not yet something to rely on.
	const once = makeLog()
		.on("2027-01-05")
		.got(...ids(1, 4));
	expect(talkTopic(path, progress(path, once.events, today))).toBeNull();
});

test("it uses what was least used, newest first, and helps with a rescue phrase", () => {
	const log = canSay(...ids(1, 10));
	const p = progress(path, log.events, today);
	const first = prepareTalk(path, p, "home");
	expect(first?.tell.map((s) => s.id)).toEqual(["s009", "s007", "s006"]);
	expect(first?.ask.id).toBe("s008");
	expect(first?.rescue?.id).toBe("s010");
	expect(prepareTalk(path, p, "home", 1)?.tell.map((s) => s.id)).toEqual(["s005", "s003", "s002"]);

	log.talk("s009", "s007", "s006", "s008");
	const after = prepareTalk(path, progress(path, log.events, today), "home");
	expect(after?.tell.map((s) => s.id)).toEqual(["s005", "s003", "s002"]);
	expect(after?.ask.id).toBe("s004");
});

test("the learner's own sentence joins once they can say it", () => {
	const log = canSay(...ids(1, 4)).add({ type: "own", sentence: "o1", en: "Late.", text: "Spät." });
	expect(prepareTalk(path, progress(path, log.events, today), "home")?.tell).toHaveLength(3);
	log.got("o1").on("2027-01-06").got("o1");
	expect(prepareTalk(path, progress(path, log.events, today), "home")?.tell[0]?.id).toBe("o1");
});

test("a sentence that was taken out is not used", () => {
	const log = canSay(...ids(1, 4)).add({ type: "out", sentence: "s002", out: true });
	expect(talkTopic(path, progress(path, log.events, today))).toBeNull();
});
