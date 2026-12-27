import type { Course, Sentence, Sounds, Story, TestSentence } from "../shared/course.ts";

/** A sound to play, or a part of one, in seconds. */
export type Clip = { url: string; from?: number; to?: number };
export type OpenStory = Story & { url: string; starts: number[]; seconds: number };
export type OpenCourse = Course & {
	sentences: Sentence[];
	test: TestSentence[];
	stories: OpenStory[];
	/** The recorded voices for a text. Without any, the phone's own voice says it. */
	clips: Map<string, Clip[]>;
};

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
const stories = import.meta.glob<Story[]>("../content/*/stories.json", {
	eager: true,
	import: "default",
});
const sounds = import.meta.glob<Sounds>("../content/*/sounds.json", {
	eager: true,
	import: "default",
});
const files = import.meta.glob<string>("../content/*/sounds/*.mp3", {
	eager: true,
	query: "?url",
	import: "default",
});

/** Every folder in content/. */
export const COURSES = Object.entries(courses).map(([path, course]): OpenCourse => {
	const beside = (file: string) => path.replace("course.json", file);
	const list = sentences[beside("sentences.json")];
	if (!list) throw new Error(`${path} has no sentences`);
	const made = sounds[beside("sounds.json")];
	const url = (file: string) => {
		const found = files[beside(`sounds/${file}`)];
		if (!found) throw new Error(`${path} has no sound ${file}`);
		return found;
	};

	const clips = new Map<string, Clip[]>();
	for (const [text, voices] of Object.entries(made?.sentences ?? {}))
		clips.set(
			text,
			Object.values(voices).map((file) => ({ url: url(file) })),
		);
	// A story is made to be heard, so one without its sound isn't there yet.
	const open = (stories[beside("stories.json")] ?? []).flatMap((story): OpenStory[] => {
		const sound = made?.stories[story.id];
		return sound ? [{ ...story, ...sound, url: url(sound.file) }] : [];
	});
	for (const { url, starts, lines } of open)
		lines.forEach(({ text }, i) => {
			// The sentence on its own is said better than in the middle of a story.
			if (!clips.has(text)) clips.set(text, [{ url, from: starts[i], to: starts[i + 1] }]);
		});
	const test = tests[beside("speech-test.json")] ?? [];
	return { ...course, test, sentences: list, stories: open, clips };
});
