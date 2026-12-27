import type { Sentence } from "../../shared/course.ts";
import { dayOf } from "./day.ts";
import type { Say } from "./next.ts";

/** When the last card was answered, and the day it counted for. */
export type Sitting = { day: string; at: number };
/** After this long away it is another sitting, in milliseconds. */
const AWAY = 60 * 60_000;

/** A block over midnight belongs to the day it began, but not one that was left open overnight. */
export const nextAnswer = ({ day, at }: Sitting, now = new Date()): Sitting => ({
	day: now.getTime() - at > AWAY ? dayOf(now) : day,
	at: now.getTime(),
});

/** One card: a new sentence to hear, or a sentence to say. */
export type Card = { sentence: Sentence; hear: boolean };

/** After this many tries in one sitting it is left for another day. */
const MOST_TRIES = 3;
/** How many others come before a sentence that went wrong is tried again. */
const LATER = 3;

/**
 * The cards of a block. A new sentence is heard, said a moment later, and said once more at the
 * end. What is due goes in between, so there is always something to forget it with.
 */
export function cardsOf({ review, fresh }: Pick<Say, "review" | "fresh">): Card[] {
	const say = (sentence: Sentence): Card => ({ sentence, hear: false });
	const between = review.map(say);
	const cards: Card[] = [];
	fresh.forEach((sentence, i) => {
		cards.push({ sentence, hear: true }, ...between.splice(0, 1));
		const before = fresh[i - 1];
		if (before) cards.push(say(before));
	});
	const last = fresh.at(-1);
	cards.push(...between.splice(0, 2));
	if (last) cards.push(say(last));
	return [...cards, ...between, ...(fresh.length > 1 ? fresh.map(say) : [])];
}

/** What is left after the first card was answered. `tries` counts the wrong ones so far. */
export function afterCard(cards: Card[], got: boolean, tries: number): Card[] {
	const [card, ...rest] = cards;
	if (!card || got || card.hear || tries >= MOST_TRIES) return rest;
	// A new one that comes back at the end anyway needs no extra turn.
	if (rest.some((c) => c.sentence.id === card.sentence.id)) return rest;
	return rest.toSpliced(LATER, 0, card);
}

/** Without a sentence that was taken out. */
export const withoutSentence = (cards: Card[], id: string) =>
	cards.filter((card) => card.sentence.id !== id);
