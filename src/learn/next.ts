import type { Sentence, Story } from "../../shared/course.ts";
import { addDays, daysBetween } from "./day.ts";
import { type Note, OWN, type Path, type Progress, strength } from "./progress.ts";
import { nextStory } from "./story.ts";
import { talkTopic } from "./talk.ts";

/** At least this much a day. More is welcome. */
export const GOAL_MINUTES = 25;
/** The minutes are partly guesses, so close to the goal is the goal. */
export const goalReached = (p: Progress) => p.minutesToday >= 0.9 * GOAL_MINUTES;
/** After this many days away, the first thing is what you still know. */
const LONG_AWAY = 7;
const BACK = 10;
/** Sentences that come back in one go, about five minutes. */
const PORTION = 15;
/** Fewer than this can wait until the new ones, and go with them. */
const ENOUGH_DUE = 5;
/** New ones wait while this many are still due. */
const TOO_MANY_DUE = 15;
const NEW = 3;
/** A long day may bring a second set of new ones. */
const MOST_NEW = 6;
const AHEAD = 10;
const MOST_STORIES = 3;

export type Say = {
	do: "say";
	why: "first" | "back" | "own" | "due" | "new" | "ahead";
	review: Sentence[];
	fresh: Sentence[];
};
export type Step =
	| Say
	| { do: "note"; note: Note }
	/** `again`: they have read it before, so now they can listen first. */
	| { do: "read"; story: Story; again: boolean }
	| { do: "track"; number: number }
	| { do: "talk"; topic: string }
	| { do: "nothing" };

/**
 * The one thing to do now. The first line that fits wins, so the most valuable comes first and a
 * five-minute day is still a good day.
 */
export function nextStep(path: Path, p: Progress): Step {
	const { today } = p;
	const open = [...p.known].filter(([, k]) => k.lastDay < today);
	const strongest = open
		.map(([id, k]) => ({ id, known: k, strength: strength(k, today) }))
		.sort((a, b) => b.strength - a.strength || (a.id < b.id ? -1 : 1));
	const pick = (list: { id: string }[]) => list.flatMap(({ id }) => p.sentences.get(id) ?? []);

	const untried = [...p.sentences.values()].filter((s) => !p.known.has(s.id));
	const reviewed = p.triedToday.got + p.triedToday.notYet - p.newToday;
	// What the learner wrote down after a talk waits until the next day.
	const ownDay = new Map(p.own.map((s) => [s.id, s.day]));
	const ownNew = untried.filter((s) => s.topic === OWN && (ownDay.get(s.id) ?? today) < today);
	const courseNew = untried.filter((s) => s.topic !== OWN);
	// The least forgotten first: that saves the most when there are too many.
	const due = strongest.filter(({ known }) => known.due <= today);
	const portion = due.slice(0, Math.max(0, PORTION - reviewed));
	const say = (why: Say["why"], review: { id: string }[], fresh: Sentence[] = []): Say => ({
		do: "say",
		why,
		review: pick(review),
		fresh,
	});

	// Nothing said yet: the first words.
	if (!p.known.size && courseNew.length) return say("first", [], courseNew.slice(0, NEW));

	// A week or more away: what you knew.
	if (p.lastDay && daysBetween(p.lastDay, today) >= LONG_AWAY) {
		const knew = strongest.filter(({ known }) => known.got).slice(0, Math.max(0, BACK - reviewed));
		if (knew.length) return say("back", knew);
	}

	// The last talk and the last story: what you couldn't say, and what you want to be able to say.
	if (ownNew.length && p.newToday < MOST_NEW) return say("own", portion, ownNew.slice(0, NEW));
	// Asked about once. After that it waits on the course page and in the next talk.
	const lastTalk = p.talks.find((t) => t.day < today);
	const note = p.notes.find((n) => n.day === lastTalk?.day && !p.later.has(n.id));
	if (note) return { do: "note", note };

	if (portion.length && (due.length >= ENOUGH_DUE || reviewed > 0)) return say("due", portion);

	const story = p.later.get("story") === today ? null : nextStory(path, p);
	const read: Step | null = story && { do: "read", story, again: p.reads.has(story.id) };
	if (read && p.readsToday === 0) return read;

	const course = path.outsideCourse;
	const track: Step | null =
		course && p.track < course.tracks && p.later.get("track") !== today
			? { do: "track", number: p.track + 1 }
			: null;
	if (track && p.tracksToday === 0) return track;

	const tries = p.triedToday.got + p.triedToday.notYet;
	const hard = tries >= ENOUGH_DUE && p.triedToday.notYet > p.triedToday.got;
	const mayHaveNew = due.length < TOO_MANY_DUE && !hard && courseNew.length > 0;
	const fresh = (most: number) =>
		mayHaveNew ? courseNew.slice(0, Math.max(0, Math.min(NEW, most - p.newToday))) : [];
	const few = due.slice(0, ENOUGH_DUE);
	if (fresh(NEW).length) return say("new", few, fresh(NEW));
	if (due.length) return say("due", due.slice(0, PORTION));

	// Every day, but somebody who said "not today" is left in peace tomorrow as well.
	const topic = talkTopic(path, p);
	const putOff = p.later.get("talk");
	if (topic && p.talks[0]?.day !== today && !(putOff && putOff >= addDays(today, -1)))
		return { do: "talk", topic };

	// The round is done. The rest fills the day, and is there for whoever wants more.
	if (read && p.readsToday < MOST_STORIES) return read;
	const ahead = strongest.toReversed().slice(0, Math.max(0, AHEAD - p.aheadToday));
	if (fresh(MOST_NEW).length) return say("new", ahead, fresh(MOST_NEW));
	if (ahead.length) return say("ahead", ahead);
	return track ?? { do: "nothing" };
}
