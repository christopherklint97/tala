import type { Event, NewEvent } from "../../shared/event.ts";
import { afterCard, cardsOf } from "./block.ts";
import { addDays, momentOf } from "./day.ts";
import { goalReached, nextStep } from "./next.ts";
import { type Path, type Progress, progress } from "./progress.ts";
import { prepareTalk } from "./talk.ts";

export type Learner = {
	days: number;
	/** Minutes they have on a day, by its number from 0. Zero is a day without practice. */
	minutes(day: number, chance: () => number): number;
	/** How well they remember, 1 is as the schedule expects. Lower forgets more. */
	memory: number;
	/** The share of offered talks and tracks they do. */
	talks: number;
	tracks: number;
};

export type SimulatedDay = {
	number: number;
	minutes: number;
	steps: string[];
	tries: number;
	fresh: number;
	/** Known sentences, and those still due when the day ended. */
	canSay: number;
	left: number;
};

const START = "2027-01-04";

/** Uses the real next step, day after day, with a made-up learner. The same seed gives the same days. */
export function simulate(path: Path, learner: Learner, seed = 7): SimulatedDay[] {
	let state = seed;
	const chance = () => {
		state = (state * 16_807) % 2_147_483_647;
		return state / 2_147_483_647;
	};
	const events: Event[] = [];
	const days: SimulatedDay[] = [];
	/** When each sentence was last said, and how many days it stays, for the learner's own memory. */
	const mind = new Map<string, { day: number; holds: number }>();

	for (let number = 0; number < learner.days; number++) {
		const today = addDays(START, number);
		const time = learner.minutes(number, chance);
		let at = momentOf(today).getTime() + 8 * 3_600_000;
		const add = (event: NewEvent, seconds = 0) => {
			at += seconds * 1000 + 1;
			events.push({ ...event, id: `e${events.length}`, course: path.id, at, day: today });
		};
		const now = (): Progress => progress(path, events, today);
		const steps: string[] = [];
		let tries = 0;

		// They stop at the goal or when their time is up. The guard catches a step that never ends.
		for (let guard = 0; time > 0; guard++) {
			if (guard > 60) throw new Error(`Day ${number} never ends: ${steps.join(", ")}`);
			const p = now();
			if (p.minutesToday >= time || goalReached(p)) break;
			const step = nextStep(path, p);
			if (step.do === "nothing") {
				steps.push("nothing");
				break;
			}
			if (step.do === "note") {
				steps.push("note");
				if (chance() < 0.5) {
					const { id, en } = step.note;
					add({ type: "own", sentence: id, en, text: `Own ${id}` }, 30);
				} else add({ type: "later", what: step.note.id });
				continue;
			}
			if (step.do === "track") {
				// Too long for the time that is left, or not in the mood.
				const fits = time - p.minutesToday >= (path.outsideCourse?.minutes ?? 0) / 2;
				if (fits && chance() < learner.tracks) {
					add({ type: "track", number: step.number, done: true }, 600);
					steps.push("track");
				} else add({ type: "later", what: "track" });
				continue;
			}
			if (step.do === "read") {
				const seconds = 12 * step.story.lines.length;
				add({ type: "read", story: step.story.id, seconds }, seconds);
				steps.push(step.again ? "story again" : "story");
				continue;
			}
			if (step.do === "talk") {
				if (chance() < learner.talks) {
					const ready = prepareTalk(path, p, step.topic);
					if (!ready) throw new Error(`Day ${number}: a talk with nothing to say`);
					const sentences = [...ready.tell, ready.ask].map((s) => s.id);
					add({ type: "talk", topic: step.topic, sentences }, 300);
					add({ type: "note", en: `Wanted ${events.length}` });
					steps.push("talk");
				} else add({ type: "later", what: "talk" });
				continue;
			}
			steps.push(`${step.why} ${step.review.length}+${step.fresh.length}`);
			const wrong = new Map<string, number>();
			let heard = 0;
			for (let cards = cardsOf(step); cards[0]; ) {
				const { sentence, hear } = cards[0];
				if (hear) {
					mind.set(sentence.id, { day: number, holds: 2 });
					heard += 15;
					cards = afterCard(cards, true, 0);
					continue;
				}
				const before = mind.get(sentence.id) ?? { day: number, holds: 1 };
				const away = number - before.day;
				// Forgetting by the same curve as the schedule: 90% left after `holds` days.
				const left = (1 + (0.2346 * away) / (before.holds * learner.memory)) ** -0.5;
				const got = chance() < (away ? left : 0.85);
				if (away) mind.set(sentence.id, { day: number, holds: got ? before.holds * 2.5 : 2 });
				add({ type: "say", sentence: sentence.id, got, aloud: true, seconds: 18 + heard }, 18);
				heard = 0;
				tries++;
				if (!got) wrong.set(sentence.id, (wrong.get(sentence.id) ?? 0) + 1);
				cards = afterCard(cards, got, wrong.get(sentence.id) ?? 0);
			}
		}

		const end = now();
		days.push({
			number,
			minutes: end.minutesToday,
			steps,
			tries,
			fresh: end.newToday,
			canSay: [...end.known.values()].filter((k) => k.canSay).length,
			left: [...end.known.values()].filter((k) => k.due <= today && k.lastDay < today).length,
		});
	}
	return days;
}
