import type { Course, Sentence, TestSentence } from "../shared/course.ts";

export type OpenCourse = Course & { sentences: Sentence[]; test: TestSentence[] };

const courses = import.meta.glob<Course>("../content/*/course.json", {
	eager: true,
	import: "default",
});
const tests = import.meta.glob<TestSentence[]>("../content/*/speech-test.json", {
	eager: true,
	import: "default",
});
const sentences = import.meta.glob<Sentence[]>("../content/*/sentences.json", {
	eager: true,
	import: "default",
});

/** Every folder in content/. */
export const COURSES = Object.entries(courses).map(([path, course]): OpenCourse => {
	const list = sentences[path.replace("course.json", "sentences.json")];
	if (!list) throw new Error(`${path} has no sentences`);
	const test = tests[path.replace("course.json", "speech-test.json")] ?? [];
	return { ...course, test, sentences: list };
});
