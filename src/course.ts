import type { Course, TestSentence } from "../shared/course.ts";

export type OpenCourse = Course & { test: TestSentence[] };

const courses = import.meta.glob<Course>("../content/*/course.json", {
	eager: true,
	import: "default",
});
const tests = import.meta.glob<TestSentence[]>("../content/*/speech-test.json", {
	eager: true,
	import: "default",
});

/** The course on the screen: the only one there is, until there is a second. */
export function openCourse(): OpenCourse {
	const [path, course] = Object.entries(courses)[0] ?? [];
	const test = path && tests[path.replace("course.json", "speech-test.json")];
	if (!course || !test) throw new Error("No course is installed");
	return { ...course, test };
}
