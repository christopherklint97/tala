import type { CheckResults } from "./checks.ts";
import type { Answers } from "./score.ts";

/** What stays on the phone, so a reload doesn't lose the test. Never any sound. */
export type Saved = { answers: Answers; checks: CheckResults; keep: boolean };

const key = (course: string) => `speech-test:${course}`;

export function load(course: string, total: number): Saved {
	const empty: Saved = { answers: Array(total).fill(null), checks: {}, keep: false };
	try {
		const saved: Saved | null = JSON.parse(localStorage.getItem(key(course)) ?? "null");
		return saved?.answers.length === total ? saved : empty;
	} catch {
		return empty;
	}
}

export function save(course: string, saved: Saved) {
	try {
		localStorage.setItem(key(course), JSON.stringify(saved));
	} catch {
		// Private browsing or a full phone: the test works, it just doesn't survive a reload.
	}
}
