import type { Story } from "../../shared/course.ts";
import { daysBetween } from "./day.ts";
import type { Path, Progress } from "./progress.ts";

/** A story comes back this many days after the first time, and after the second. Then it is done. */
const AGAIN = [3, 10];

/** How many sentences must still be started before the story opens. */
export function sentencesBefore(path: Path, p: Progress, { after }: Story): number {
	const last = path.sentences.findIndex(({ id }) => id === after);
	const out = new Set(p.out.map(({ id }) => id));
	return path.sentences.slice(0, last + 1).filter(({ id }) => !p.known.has(id) && !out.has(id))
		.length;
}

export const openStories = (path: Path, p: Progress) =>
	path.stories.filter((story) => sentencesBefore(path, p, story) === 0);

/** The first one that is new, or else the one that has waited longest to be heard again. */
export function nextStory(path: Path, p: Progress): Story | null {
	const open = openStories(path, p);
	const fresh = open.find(({ id }) => !p.reads.has(id));
	if (fresh) return fresh;
	const waited = open.flatMap((story) => {
		const read = p.reads.get(story.id);
		const wait = read && AGAIN[read.days - 1];
		return wait && daysBetween(read.lastDay, p.today) >= wait ? [{ story, read }] : [];
	});
	return waited.sort((a, b) => (a.read.lastDay < b.read.lastDay ? -1 : 1))[0]?.story ?? null;
}
