import { readdirSync } from "node:fs";
import type { Course, TestSentence } from "../shared/course.ts";

export type InstalledCourse = Course & { test: TestSentence[] };

/** Every folder in content/ is an installed course. */
export async function loadCourses(dir: string): Promise<Map<string, InstalledCourse>> {
	const courses = new Map<string, InstalledCourse>();
	for (const id of readdirSync(dir)) {
		const course: Course = await Bun.file(`${dir}/${id}/course.json`).json();
		if (course.id !== id) throw new Error(`content/${id} calls itself ${course.id}`);
		courses.set(id, { ...course, test: await Bun.file(`${dir}/${id}/speech-test.json`).json() });
	}
	return courses;
}
