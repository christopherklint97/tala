import { expect, test } from "bun:test";
import { makePath } from "./fixtures.ts";
import { type Learner, simulate } from "./simulate.ts";

const path = makePath(120, 90);
const usual: Learner = { days: 60, memory: 1, talks: 0.6, tracks: 1, minutes: () => 25 };

test("sixty days: never stuck, never long, and the new ones keep coming", () => {
	for (const learner of [usual, { ...usual, memory: 0.4 }, { ...usual, minutes: () => 5 }]) {
		const days = simulate(path, learner);
		for (const day of days) {
			expect(day.minutes).toBeLessThan(35);
			expect(day.fresh).toBeLessThanOrEqual(6);
			expect(day.left).toBeLessThan(15);
		}
		expect(days[29]?.canSay).toBeGreaterThan(30);
	}
});

test("after two weeks away nothing new comes until the old is back", () => {
	const days = simulate(path, { ...usual, minutes: (day) => (day >= 12 && day < 26 ? 0 : 25) });
	expect(days[26]?.steps[0]).toBe("back 10+0");
	expect(days[26]?.fresh).toBe(0);
	expect(days[31]?.left).toBe(0);
});
