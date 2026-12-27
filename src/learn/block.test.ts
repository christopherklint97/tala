import { expect, test } from "bun:test";
import { afterCard, type Card, cardsOf, nextAnswer, withoutSentence } from "./block.ts";
import { makePath } from "./fixtures.ts";

const { sentences } = makePath();
const show = (cards: Card[]) =>
	cards.map(({ sentence, hear }) => (hear ? "hear " : "") + Number(sentence.id.slice(1)));

test("new ones are heard, said soon after, and once more at the end", () => {
	expect(show(cardsOf({ review: [], fresh: sentences.slice(0, 3) }))).toEqual([
		"hear 1",
		"hear 2",
		"1",
		"hear 3",
		"2",
		"3",
		"1",
		"2",
		"3",
	]);
	expect(show(cardsOf({ review: [], fresh: sentences.slice(0, 1) }))).toEqual(["hear 1", "1"]);
});

test("what is due goes in between the new ones", () => {
	expect(show(cardsOf({ review: sentences.slice(10, 16), fresh: sentences.slice(0, 2) }))).toEqual([
		"hear 1",
		"11",
		"hear 2",
		"12",
		"1",
		"13",
		"14",
		"2",
		"15",
		"16",
		"1",
		"2",
	]);
	expect(show(cardsOf({ review: sentences.slice(0, 3), fresh: [] }))).toEqual(["1", "2", "3"]);
});

test("every sentence is there, whatever the mix", () => {
	for (let r = 0; r < 16; r++)
		for (let f = 0; f < 4; f++) {
			const review = sentences.slice(10, 10 + r);
			const fresh = sentences.slice(0, f);
			const cards = cardsOf({ review, fresh });
			for (const s of [...review, ...fresh])
				expect(cards.some((c) => c.sentence === s && !c.hear)).toBe(true);
			for (const s of fresh) {
				const heard = cards.findIndex((c) => c.sentence === s && c.hear);
				expect(cards.findIndex((c) => c.sentence === s)).toBe(heard);
			}
		}
});

test("Not yet comes again a little later, but not for ever", () => {
	const cards = cardsOf({ review: sentences.slice(0, 5), fresh: [] });
	expect(show(afterCard(cards, true, 0))).toEqual(["2", "3", "4", "5"]);
	expect(show(afterCard(cards, false, 1))).toEqual(["2", "3", "4", "1", "5"]);
	expect(show(afterCard(cards, false, 3))).toEqual(["2", "3", "4", "5"]);
	expect(show(afterCard(cards.slice(0, 1), false, 1))).toEqual(["1"]);
});

test("a sentence that sounds wrong leaves the block", () => {
	const cards = cardsOf({ review: [], fresh: sentences.slice(0, 2) });
	expect(show(withoutSentence(cards, "s001"))).toEqual(["hear 2", "2", "2"]);
});

test("a block over midnight stays on its day, one left open overnight goes on today", () => {
	const at = (day: number, hour: number, minute = 0) => new Date(2027, 0, day, hour, minute);
	const start = { day: "2027-01-04", at: at(4, 23, 50).getTime() };
	const midnight = nextAnswer(start, at(5, 0, 10));
	expect(midnight.day).toBe("2027-01-04");
	expect(nextAnswer(midnight, at(5, 1, 10)).day).toBe("2027-01-04");
	const morning = nextAnswer(midnight, at(5, 7));
	expect(morning.day).toBe("2027-01-05");
	expect(nextAnswer(morning, at(5, 7, 1)).day).toBe("2027-01-05");
});
