/**
 * Checks a course folder against the writing rules. Knows no language: everything that is special
 * to one is in the folder's rules.json.
 *
 *   bun scripts/check-course.ts [es-MX]     without a name: every course
 */
import { readdirSync, readFileSync } from "node:fs";

type Sentence = {
	id: string;
	topic: string;
	pattern: string;
	new: { kind: "word" | "form" | "phrase" | "pattern"; item: string };
	en: string;
	text: string;
	accept: string[];
	/** All the ways to say it, when the words depend on who speaks. */
	forms?: string[];
	note: string | null;
	sounds: string[];
};
type Test = Pick<Sentence, "id" | "topic" | "en" | "text" | "accept" | "forms" | "sounds">;
type Rules = {
	maxWords: number;
	letters: string;
	punctuation: string;
	/** Marks that may stand before the capital. */
	opening: string;
	names: string[];
	families: string[][];
	notReused: Record<string, string>;
	banned: { find: string; why: string }[];
};
type Evidence = Record<"sentences" | "tests", { id: string; text: string; verdict: string }[]>;

const root = `${import.meta.dir}/..`;
const folder = process.argv[2] ?? "";
if (!folder) {
	const failed = readdirSync(`${root}/content`).filter(
		(name) =>
			!Bun.spawnSync([process.execPath, import.meta.path, name], {
				stdio: ["ignore", "inherit", "inherit"],
			}).success,
	);
	process.exit(failed.length ? 1 : 0);
}
const parse = <T>(path: string): T => JSON.parse(readFileSync(`${root}/${path}`, "utf8"));
const read = <T>(file: string) => parse<T>(`content/${folder}/${file}`);
const course = read<{ id: string; topics: { id: string }[] }>("course.json");
const rules = read<Rules>("rules.json");
const sentences = read<Sentence[]>("sentences.json");
const tests = read<Test[]>("tests.json");
const evidence = parse<Evidence>(`evidence/${folder}.json`);

const problems: string[] = [];
const fail = (id: string, text: string) => problems.push(`${id}  ${text}`);

const wordsIn = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
const plain = (text: string) => wordsIn(text).join(" ");
const names = new Set(rules.names);
const familyOf = new Map(rules.families.flatMap((f) => f.map((word) => [word, f[0] as string])));
const family = (word: string) => familyOf.get(word) ?? word;
// \b only knows a-z, so a word edge is spelled out with real letters.
const edge = "(?:(?<=[\\p{L}])(?![\\p{L}])|(?<![\\p{L}])(?=[\\p{L}]))";
const banned = rules.banned.map(({ find, why }) => ({
	why,
	regex: new RegExp(find.replaceAll("\\b", edge), "iu"),
}));
const start = new RegExp(`^[${rules.opening}]*\\p{Lu}`, "u");
const letters = new RegExp(`^[${rules.letters}${rules.punctuation}]+$`, "iu");

if (course.id !== folder) fail("course", `is called ${course.id} but sits in ${folder}`);

// Every sentence and every test: complete, short, spelled right, no forms from elsewhere.
const topics = new Set(course.topics.map((topic) => topic.id));
const ids = new Set<string>();
for (const s of [...sentences, ...tests]) {
	if (ids.has(s.id)) fail(s.id, "id used twice");
	ids.add(s.id);
	if (!topics.has(s.topic)) fail(s.id, `unknown topic ${s.topic}`);
	if (!s.en || !s.text || !Array.isArray(s.accept) || !Array.isArray(s.sounds))
		fail(s.id, "a field is missing");
	if (wordsIn(s.text).length > rules.maxWords) fail(s.id, `longer than ${rules.maxWords} words`);
	if (s.forms && (s.forms.length < 2 || !s.forms.includes(s.text)))
		fail(s.id, "forms must hold the sentence itself and at least one more");
	for (const text of [s.text, ...s.accept, ...(s.forms ?? [])]) {
		if (!letters.test(text)) fail(s.id, `odd character in "${text}"`);
		if (!start.test(text) || !/[.?!]$/.test(text)) fail(s.id, `no capital or end mark: "${text}"`);
		for (const { regex, why } of banned) if (regex.test(text)) fail(s.id, `"${text}": ${why}`);
	}
}

// One new thing per sentence.
const known = new Set<string>();
const knownFamilies = new Set<string>();
const patterns = new Set<string>();
for (const s of sentences) {
	const fresh = [...new Set(wordsIn(s.text))].filter(
		(word) => !known.has(word) && !names.has(word),
	);
	const item = new Set(wordsIn(s.new.item));
	const extra = fresh.filter((word) => !item.has(word));
	const list = fresh.join(", ");
	if (s.new.kind === "pattern") {
		if (fresh.length) fail(s.id, `teaches a pattern but also has new words: ${list}`);
	} else {
		if (!fresh.length) fail(s.id, "has nothing new");
		if (extra.length) fail(s.id, `more than one new thing: ${extra.join(", ")}`);
		if (s.new.kind !== "phrase" && fresh.length > 1) fail(s.id, `more than one new word: ${list}`);
		const isForm = fresh.some((word) => knownFamilies.has(family(word)));
		if (s.new.kind === "word" && isForm) fail(s.id, `${list} is a form of a known word`);
		if (s.new.kind === "form" && !isForm) fail(s.id, `${list} is not a form of a known word`);
	}
	if (!patterns.has(s.pattern) && s.pattern !== "set phrase" && !s.note)
		fail(s.id, `new pattern without a note: ${s.pattern}`);
	patterns.add(s.pattern);
	for (const word of fresh) {
		known.add(word);
		knownFamilies.add(family(word));
	}
}

// Every word comes back later, in any of its forms.
const seenIn = new Map<string, string[]>();
for (const s of sentences)
	for (const root of new Set(
		wordsIn(s.text)
			.filter((word) => !names.has(word))
			.map(family),
	))
		seenIn.set(root, [...(seenIn.get(root) ?? []), s.id]);
const once = [...seenIn].filter(([, at]) => at.length === 1);
for (const [word, [id]] of once)
	if (!(word in rules.notReused)) fail(id as string, `"${word}" never comes back`);
for (const word of Object.keys(rules.notReused))
	if (seenIn.get(word)?.length !== 1)
		fail("rules", `"${word}" is listed as not reused, but that is not so`);

// Tests use only taught words, and no sentence is there twice.
for (const t of tests) {
	const untaught = wordsIn(t.text).filter((word) => !known.has(word) && !names.has(word));
	if (untaught.length) fail(t.id, `not taught: ${untaught.join(", ")}`);
}
const texts = new Map<string, string>();
const english = new Map<string, string>();
for (const s of [...sentences, ...tests]) {
	const same = texts.get(plain(s.text)) ?? english.get(s.en.toLowerCase());
	if (same) fail(s.id, `the same as ${same}`);
	texts.set(plain(s.text), s.id);
	english.set(s.en.toLowerCase(), s.id);
}
const practised = new Map(sentences.flatMap((s) => s.accept.map((text) => [plain(text), s.id])));
for (const t of tests)
	if (practised.has(plain(t.text)))
		fail(t.id, `is an accepted answer of ${practised.get(plain(t.text))}`);

// A sentence that was edited after it was checked must be checked again.
for (const [list, checked] of [
	[sentences, evidence.sentences],
	[tests, evidence.tests],
] as const) {
	const byId = new Map(checked.map((entry) => [entry.id, entry]));
	for (const s of list) {
		const entry = byId.get(s.id);
		if (entry?.text !== s.text) fail(s.id, "no evidence for this exact text");
		else if (entry.verdict !== "strong" && entry.verdict !== "fair")
			fail(s.id, `verdict is ${entry.verdict}`);
	}
}

console.log(
	`${sentences.length} sentences, ${tests.length} tests, ${known.size} words, ${patterns.size} patterns`,
);
console.log(`Not reused later (${once.length}):`);
for (const [word, [id]] of once)
	console.log(`  ${id}  ${word}: ${rules.notReused[word] ?? "NOT LISTED"}`);
console.log(
	problems.length ? `\n${problems.length} problems:\n${problems.join("\n")}` : "\nNo problems.",
);
process.exit(problems.length ? 1 : 0);
