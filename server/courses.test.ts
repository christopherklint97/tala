import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { loadCourses } from "./courses.ts";

const root = `${import.meta.dir}/..`;

test("every course is complete and its speech model is pinned", async () => {
	const courses = await loadCourses(`${root}/content`);
	expect(courses.size).toBeGreaterThan(0);
	for (const { test: sentences, speechModel, voices } of courses.values()) {
		expect(voices.length).toBeGreaterThan(0);
		expect(sentences).toHaveLength(20);
		expect(new Set(sentences.map((s) => s.text)).size).toBe(20);
		for (const { text, en } of sentences) expect(text && en).toBeTruthy();
		if (speechModel) expect(existsSync(`${root}/speech/models/${speechModel}.txt`)).toBe(true);
	}
});
