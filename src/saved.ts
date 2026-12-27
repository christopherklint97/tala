import type { CheckResults } from "./checks.ts";
import type { Answers } from "./score.ts";

/** What stays on the phone, so a reload doesn't lose the test. Never any sound. */
export type Saved = { answers: Answers; checks: CheckResults; keep: boolean };
/** With the sentences as they were, so an answer never moves to another sentence. */
type Stored = Saved & { sentences?: string[] };

const key = (course: string) => `speech-test:${course}`;

export function restore(stored: Stored | null, sentences: string[]): Saved {
	const { answers = [], checks = {}, keep = false, sentences: then = sentences } = stored ?? {};
	return {
		answers: sentences.map((text) => answers[then.indexOf(text)] ?? null),
		checks,
		keep,
	};
}

export function load(course: string, sentences: string[]): Saved {
	try {
		return restore(JSON.parse(localStorage.getItem(key(course)) ?? "null"), sentences);
	} catch {
		return restore(null, sentences);
	}
}

export function save(course: string, sentences: string[], saved: Saved) {
	try {
		localStorage.setItem(key(course), JSON.stringify({ ...saved, sentences } satisfies Stored));
	} catch {
		// Private browsing or a full phone: the test works, it just doesn't survive a reload.
	}
}
