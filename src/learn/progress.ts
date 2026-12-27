import { FSRS6_DEFAULT_WEIGHTS, FSRS6Model } from "ts-fsrs/models/fsrs-6";
import type { Course, Sentence, Story } from "../../shared/course.ts";
import type { Event } from "../../shared/event.ts";
import { addDays, daysBetween, isDay } from "./day.ts";

/** A course with its sentences, in the order they are taught. */
export type Path = Pick<Course, "id" | "topics" | "outsideCourse"> & {
	sentences: Sentence[];
	stories: Story[];
};

/** The topic of the learner's own sentences. */
export const OWN = "own";
/** What a talk counts for in the day. Nobody should have to time a talk. */
export const TALK_MINUTES = 5;

/** How well a sentence sticks, as FSRS sees it. */
type Memory = { stability: number; difficulty: number };

export type Known = {
	firstDay: string;
	lastDay: string;
	due: string;
	/** Got it on the last day, with no "Not yet" that day. */
	got: boolean;
	/** Came back on a later day and was right. Right after hearing it proves little. */
	canSay: boolean;
	/** The last time was before it was due. */
	early: boolean;
	memory: Memory;
};
export type Note = { id: string; day: string; en: string };
export type OwnSentence = Sentence & { day: string };
export type Talk = { id: string; day: string; topic: string | null; sentences: string[] };

/** On how many days a story was read, and the last of them. */
export type Read = { days: number; lastDay: string };

/** Everything that follows from the events, as it is on one day. */
export type Progress = {
	today: string;
	/** All sentences in practice: the learner's own, then the course's. */
	sentences: Map<string, Sentence>;
	known: Map<string, Known>;
	own: OwnSentence[];
	/** Taken out with "Sounds wrong". */
	out: Sentence[];
	/** Notes that nobody has given the words for yet, newest first. */
	notes: Note[];
	/** Newest first. */
	talks: Talk[];
	/** How many tracks of the outside course are done. */
	track: number;
	tracksToday: number;
	reads: Map<string, Read>;
	readsToday: number;
	/** The latest day each thing was put off. */
	later: Map<string, string>;
	/** Right and wrong first tries today. */
	triedToday: { got: number; notYet: number };
	newToday: number;
	/** How many were said again today before they were due. */
	aheadToday: number;
	minutesToday: number;
	/** The last day before today with any practice. */
	lastDay: string | null;
};

// FSRS from ts-fsrs, fed with whole days: no clock and no time zone comes near it.
const fsrs = FSRS6Model.create({
	config: { weights: FSRS6_DEFAULT_WEIGHTS, enableShortTerm: false, numRelearningSteps: 0 },
});
const GOT_IT = 3 as const;
const NOT_YET = 1 as const;
/** A sentence comes back when the chance to still know it has fallen to this. */
const REMEMBERED = 0.9;

/** How likely it still is that the learner can say it, 0 to 1. */
export const strength = ({ memory, lastDay }: Known, today: string) =>
	fsrs.forgettingCurve(memory, Math.max(0, daysBetween(lastDay, today)));

const waitFor = (memory: Memory) => Math.max(1, Math.round(fsrs.nextInterval(memory, REMEMBERED)));

const later = (a: string, b: string) => (a > b ? a : b);

/** The tries of one sentence, day by day. One "Not yet" makes it a "Not yet" day. */
function follow(tries: { day: string; got: boolean }[]): Known | undefined {
	const days: { day: string; got: boolean }[] = [];
	for (const { day, got } of tries) {
		const last = days.at(-1);
		// Flying west turns the date back. That is still the same day of practice.
		if (last && day <= last.day) last.got &&= got;
		else days.push({ day, got });
	}
	const [first, last] = [days[0], days.at(-1)];
	if (!first || !last) return undefined;
	const history = days.map(({ day, got }, i) => ({
		rating: got ? GOT_IT : NOT_YET,
		deltaT: i ? daysBetween(days[i - 1]?.day ?? day, day) : 0,
	}));
	const memories: readonly Memory[] = fsrs.forward({ history });
	const memory = memories.at(-1);
	const before = memories.at(-2);
	if (!memory) return undefined;
	return {
		firstDay: first.day,
		lastDay: last.day,
		due: addDays(last.day, waitFor(memory)),
		got: last.got,
		canSay: last.got && days.length > 1,
		early: before !== undefined && (history.at(-1)?.deltaT ?? 0) < waitFor(before),
		memory,
	};
}

export function progress(path: Path, all: Iterable<Event>, today: string): Progress {
	const mine = [...all].filter((event) => event.course === path.id);
	// Tomorrow is possible after a flight west. Later than that, the clock was wrong, and the event
	// waits for its day: otherwise a sentence would be gone until then.
	const latest = addDays(today, 1);
	const days = new Set(mine.map(({ day }) => day));
	for (const day of days) if (day > latest || !isDay(day)) days.delete(day);
	const events = mine
		.filter(({ day }) => days.has(day))
		.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));

	const tries = new Map<string, { day: string; got: boolean }[]>();
	const own = new Map<string, OwnSentence>();
	const outIds = new Set<string>();
	const notes = new Map<string, Note>();
	const talks: Talk[] = [];
	const reads = new Map<string, Read>();
	const putOff = new Map<string, string>();
	let readsToday = 0;
	const tracksToday: number[] = [];
	let track = 0;
	let seconds = 0;
	let lastDay: string | null = null;

	for (const event of events) {
		const { day } = event;
		const isToday = day >= today;
		const practice = ["say", "talk", "track", "read"].includes(event.type);
		if (practice && !isToday) lastDay = lastDay ? later(lastDay, day) : day;
		switch (event.type) {
			case "say": {
				const list = tries.get(event.sentence) ?? [];
				tries.set(event.sentence, list);
				list.push({ day, got: event.got });
				if (isToday) seconds += event.seconds;
				break;
			}
			case "track":
				track = event.number;
				if (event.done && isToday) tracksToday.push(event.number);
				break;
			case "talk":
				talks.unshift({ id: event.id, day, topic: event.topic, sentences: event.sentences });
				if (isToday) seconds += TALK_MINUTES * 60;
				break;
			case "read": {
				const before = reads.get(event.story);
				if (!before || day > before.lastDay)
					reads.set(event.story, { days: (before?.days ?? 0) + 1, lastDay: day });
				if (isToday) {
					readsToday++;
					seconds += event.seconds;
				}
				break;
			}
			case "note":
				notes.set(event.id, { id: event.id, day, en: event.en });
				break;
			case "own":
				own.set(event.sentence, {
					id: event.sentence,
					topic: OWN,
					en: event.en,
					text: event.text,
					accept: [],
					note: null,
					day: own.get(event.sentence)?.day ?? day,
				});
				break;
			case "later":
				putOff.set(event.what, day);
				break;
			case "out":
				if (event.out) outIds.add(event.sentence);
				else outIds.delete(event.sentence);
				break;
		}
	}

	const everything = [...own.values(), ...path.sentences];
	const sentences = new Map(
		everything.filter((s) => !outIds.has(s.id)).map((sentence) => [sentence.id, sentence]),
	);
	const known = new Map<string, Known>();
	const triedToday = { got: 0, notYet: 0 };
	let newToday = 0;
	let aheadToday = 0;
	for (const [id, list] of tries) {
		const result = follow(list);
		if (!result) continue;
		if (result.lastDay >= today) triedToday[result.got ? "got" : "notYet"]++;
		if (result.firstDay >= today) newToday++;
		else if (result.lastDay >= today && result.early) aheadToday++;
		if (sentences.has(id)) known.set(id, result);
	}
	// A track that was tapped by mistake and corrected doesn't count.
	const reallyDone = tracksToday.filter((number) => number <= track).length;

	return {
		today,
		sentences,
		known,
		own: [...own.values()].reverse(),
		out: everything.filter((s) => outIds.has(s.id)),
		notes: [...notes.values()].filter((note) => !own.has(note.id)).reverse(),
		talks,
		track,
		tracksToday: reallyDone,
		reads,
		readsToday,
		later: putOff,
		triedToday,
		newToday,
		aheadToday,
		minutesToday: seconds / 60 + reallyDone * (path.outsideCourse?.minutes ?? 0),
		lastDay,
	};
}
