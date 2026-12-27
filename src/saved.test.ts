import { expect, test } from "bun:test";
import { restore } from "./saved.ts";

test("an answer stays with its sentence when the test changes", () => {
	const stored = {
		answers: ["skipped" as const, null, "skipped" as const],
		sentences: ["uno", "dos", "tres"],
		checks: { volume: "The same after recording." },
		keep: true,
	};
	expect(restore(stored, ["tres", "dos", "cuatro"])).toEqual({
		answers: ["skipped", null, null],
		checks: { volume: "The same after recording." },
		keep: true,
	});
});

test("nothing stored is an unanswered test", () => {
	expect(restore(null, ["uno", "dos"])).toEqual({ answers: [null, null], checks: {}, keep: false });
});
