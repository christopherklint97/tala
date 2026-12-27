import type { Course, TestSentence } from "../shared/course.ts";

export type Answer = {
	heard: string;
	said: "well" | "wrong";
	/** From the end of the recording until the text was on the screen, and the server's part. */
	ms: number;
	serverMs: number;
	/** How many recordings it took. */
	tries: number;
};
/** One place for each sentence: null is not done yet, "skipped" is passed over. */
export type Answers = (Answer | "skipped" | null)[];

export type Match = "same" | "small" | "different";
type Letters = Pick<Course, "id" | "sameLetters">;

/** Only what counts: no capitals, no punctuation, and no accents the course calls small. */
function plain(text: string, course: Letters): string {
	return [...text.normalize("NFC").toLocaleLowerCase(course.id)]
		.map((letter) => course.sameLetters[letter] ?? letter)
		.join("")
		.replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
		.trim();
}

export function compare(wanted: string, heard: string, course: Letters): Match {
	if (wanted === heard) return "same";
	return plain(wanted, course) === plain(heard, course) ? "small" : "different";
}

export type Line = { number: number; sentence: TestSentence; answer: Answer; match: Match };

export function score(answers: Answers, sentences: TestSentence[], course: Letters) {
	const lines = sentences.flatMap((sentence, i): Line[] => {
		const answer = answers[i];
		if (!answer || answer === "skipped") return [];
		const match = compare(sentence.text, answer.heard, course);
		return [{ number: i + 1, sentence, answer, match }];
	});
	const well = lines.filter((l) => l.answer.said === "well");
	const wrong = lines.filter((l) => l.answer.said === "wrong");
	const count = (match: Match) => well.filter((l) => l.match === match).length;
	const right = count("same") + count("small");
	const times = lines.map((l) => l.answer.ms).sort((a, b) => a - b);
	return {
		lines,
		well: well.length,
		wrong: wrong.length,
		skipped: answers.filter((a) => a === "skipped").length,
		same: count("same"),
		small: count("small"),
		right,
		percent: well.length ? Math.round((100 * right) / well.length) : null,
		/** Said wrong, but written as if it was right. */
		hidden: wrong.filter((l) => l.match !== "different").length,
		typicalMs: times[Math.floor(times.length / 2)] ?? 0,
		longestMs: times.at(-1) ?? 0,
	};
}

export type Score = ReturnType<typeof score>;

/** The line from the plan: build on it when it gets at least 80% of what was said well. */
export const ENOUGH_PERCENT = 80;
/** With fewer than this said well, a percentage says nothing. */
export const ENOUGH_SENTENCES = 10;

export type Verdict = "good" | "poor" | "unknown";
export function verdict({ well, percent }: Score): Verdict {
	if (percent === null || well < ENOUGH_SENTENCES) return "unknown";
	return percent >= ENOUGH_PERCENT ? "good" : "poor";
}

export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
