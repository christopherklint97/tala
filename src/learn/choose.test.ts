import { expect, test } from "bun:test";
import { chooseCourse } from "./choose.ts";
import { ids, makeLog } from "./fixtures.ts";

const courses = [{ id: "aa-AA" }, { id: "xx-XX" }];

test("a second course doesn't hide the one the learner is on", () => {
	const mine = makeLog("xx-XX").got(...ids(1, 5)).events;
	expect(chooseCourse(courses, mine).id).toBe("xx-XX");
	// A new phone that was used before it had synced.
	const wrong = makeLog("aa-AA").on("2027-03-01").got("s001").events;
	expect(chooseCourse(courses, [...mine, ...wrong]).id).toBe("xx-XX");
});

test("without a history, or with one of a course that is gone, it is the first", () => {
	expect(chooseCourse(courses, []).id).toBe("aa-AA");
	expect(chooseCourse(courses, makeLog("zz-ZZ").got("s001").events).id).toBe("aa-AA");
	expect(() => chooseCourse([], [])).toThrow("No course");
});
