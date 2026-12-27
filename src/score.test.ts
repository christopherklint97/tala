import { describe, expect, test } from "bun:test";
import { report } from "./report.ts";
import { type Answer, type Answers, compare, score, verdict } from "./score.ts";

const course = {
	id: "es-MX",
	name: "Mexican Spanish",
	voices: ["es-MX"],
	speechModel: "tiny-streaming-es",
	sameLetters: { á: "a", é: "e", í: "i", ó: "o", ú: "u", ü: "u" },
};

describe("compare", () => {
	test("exactly the same", () => {
		expect(compare("¿Cómo te llamas?", "¿Cómo te llamas?", course)).toBe("same");
	});
	test("accents, punctuation and capitals are small", () => {
		expect(compare("¿Cómo te llamas?", "como te llamas", course)).toBe("small");
		expect(compare("La cuenta, por favor.", "la cuenta por favor", course)).toBe("small");
		expect(compare("Está aquí.", "Está aquí.".normalize("NFD"), course)).toBe("small");
	});
	test("another letter, word or nothing is different", () => {
		expect(compare("Mañana.", "manana", course)).toBe("different"); // ñ is a letter of its own
		expect(compare("El perro es grande.", "El pero es grande.", course)).toBe("different");
		expect(compare("No soy de aquí.", "soy de aquí", course)).toBe("different");
		expect(compare("Hola.", "", course)).toBe("different");
	});
	test("the course decides which letters are close", () => {
		const german = { id: "de-DE", sameLetters: {} };
		expect(compare("schön", "schon", german)).toBe("different");
	});
});

const answer = (heard: string, said: Answer["said"], ms = 500, tries = 1): Answer => ({
	heard,
	said,
	ms,
	serverMs: 400,
	tries,
});
const sentences = [
	{ text: "Uno.", en: "One." },
	{ text: "Dos.", en: "Two." },
	{ text: "Tres.", en: "Three." },
	{ text: "Cuatro.", en: "Four." },
	{ text: "Cinco.", en: "Five." },
];

test("only what was said well counts", () => {
	const answers: Answers = [
		answer("Uno.", "well", 400),
		answer("dos", "well", 900, 2),
		answer("trece", "well", 600),
		answer("cuatro", "wrong"),
		"skipped",
	];
	const s = score(answers, sentences, course);
	expect(s).toMatchObject({ well: 3, right: 2, same: 1, small: 1, percent: 67 });
	expect(s).toMatchObject({ wrong: 1, hidden: 1, skipped: 1, typicalMs: 600, longestMs: 900 });
	expect(verdict(s)).toBe("unknown");

	const text = report(course, 5, s, { microphone: "Works." }, "1 January 2027");
	expect(text).toContain("Said well: 3 of 5. The machine got 2 of them right (67%)");
	expect(text).toContain("3. Tres. → trece");
	expect(text).toContain("2. Dos. → dos (2 tries)");
	expect(text).toContain("Microphone in the installed app: Works.");
	expect(text).toContain("Sound with the screen locked: not checked");
});

test("80 percent of at least ten is enough", () => {
	const ten = Array(10).fill({ text: "Uno.", en: "One." });
	const right = (n: number) =>
		score(
			ten.map((_, i) => answer(i < n ? "uno" : "otro", "well")),
			ten,
			course,
		);
	expect(verdict(right(8))).toBe("good");
	expect(verdict(right(7))).toBe("poor");
});

test("nothing said well is not zero percent", () => {
	const s = score([answer("uno", "wrong")], sentences, course);
	expect(s.percent).toBeNull();
	expect(verdict(s)).toBe("unknown");
});
