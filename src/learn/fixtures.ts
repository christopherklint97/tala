import type { Sentence, Story } from "../../shared/course.ts";
import type { Event, NewEvent } from "../../shared/event.ts";
import { momentOf } from "./day.ts";
import type { Path } from "./progress.ts";

/** A made-up course: one topic to talk about and one for getting unstuck. Every fourth asks. */
export function makePath(count = 40, tracks = 5): Path {
	const sentences = Array.from({ length: count }, (_, i): Sentence => {
		const id = `s${String(i + 1).padStart(3, "0")}`;
		const asks = i % 4 === 3;
		return {
			id,
			topic: i % 10 === 9 ? "stuck" : "home",
			en: asks ? `Is it ${i + 1}?` : `It is ${i + 1}.`,
			text: asks ? `Ist es ${i + 1}?` : `Es ist ${i + 1}.`,
			accept: [],
			note: null,
		};
	});
	return {
		id: "xx-XX",
		topics: [
			{ id: "home", name: "At home" },
			{ id: "stuck", name: "Stuck", rescue: true },
		],
		outsideCourse: { name: "Outside", link: "https://example.org", tracks, minutes: 10 },
		sentences,
		stories: [],
	};
}

/** A story that opens after a sentence, called after it. */
export const makeStory = (after: string): Story => ({
	id: `story-${after}`,
	title: "Eins",
	titleEn: "One",
	after,
	words: [],
	lines: [{ who: null, voice: "man", text: "Es ist 1.", en: "It is 1." }],
});

/** Writes a history in short: `log.on("2027-01-04").got("s001", "s002").track(1)`. */
export function makeLog(course = "xx-XX") {
	const events: Event[] = [];
	let day = "2027-01-04";
	const add = (event: NewEvent) => {
		// The clock never goes back, also when the date does.
		const nine = momentOf(day).getTime() + 9 * 3_600_000;
		const at = Math.max(nine, (events.at(-1)?.at ?? 0) + 1000);
		events.push({ ...event, id: `e${events.length}`, course, at, day });
		return log;
	};
	const say =
		(got: boolean) =>
		(...ids: string[]) => {
			for (const sentence of ids) add({ type: "say", sentence, got, aloud: true, seconds: 20 });
			return log;
		};
	const log = {
		events,
		add,
		on(next: string) {
			day = next;
			return log;
		},
		got: say(true),
		notYet: say(false),
		track: (number: number, done = true) => add({ type: "track", number, done }),
		read: (...stories: string[]) => {
			for (const story of stories) add({ type: "read", story, seconds: 180 });
			return log;
		},
		later: (what: string) => add({ type: "later", what }),
		talk: (...sentences: string[]) => add({ type: "talk", topic: "home", sentences }),
		/** The id of the note is the id of its event. */
		note: (en: string) => add({ type: "note", en }),
	};
	return log;
}

export const ids = (from: number, to: number) =>
	Array.from({ length: to - from + 1 }, (_, i) => `s${String(from + i).padStart(3, "0")}`);
