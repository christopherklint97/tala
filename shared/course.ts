/**
 * A course is a folder in content/, named by language and region. Everything that differs between
 * languages lives there, so the code never names one.
 */
export type Course = {
	id: string;
	/** What the learner reads, such as "Mexican Spanish". */
	name: string;
	/** The language alone, such as "Spanish". */
	language: string;
	/** Language codes for the phone's own voice, best first. */
	voices: string[];
	/** A folder in speech/models, or null when no model knows the language. */
	speechModel: string | null;
	/** Letters whose difference is only an accent here, such as é and e. */
	sameLetters: Record<string, string>;
	topics: Topic[];
	/** A free course by somebody else that explains the language. Linked, never copied. */
	outsideCourse: OutsideCourse | null;
	/** Where the sentences come from, for the learner to read. */
	about: string;
};

/** A rescue topic is for getting unstuck. It is never what a talk is about. */
export type Topic = { id: string; name: string; rescue?: boolean };
export type OutsideCourse = { name: string; link: string; tracks: number; minutes: number };

export type Sentence = {
	id: string;
	topic: string;
	en: string;
	text: string;
	/** Other answers that are just as good. */
	accept: string[];
	/** All the ways to say it, when the words depend on who speaks. */
	forms?: string[];
	note: string | null;
};

export type TestSentence = { text: string; en: string };

export type Voice = "man" | "woman";

/** A short story in words the learner knows, to read and hear at the same time. */
export type Story = {
	id: string;
	title: string;
	titleEn: string;
	/** Opens when this sentence and all before it have been started. */
	after: string;
	/** The few words that no sentence has taught. */
	words: { text: string; en: string }[];
	/** `who` is the speaker's name, or null for the storyteller. */
	lines: { who: string | null; voice: Voice; text: string; en: string }[];
};

/** sounds.json, made by scripts/make-sounds.py: which file in sounds/ is for what. */
export type Sounds = {
	sentences: Record<string, Partial<Record<Voice, string>>>;
	/** One file for a whole story, with the second at which each line begins. */
	stories: Record<string, { file: string; starts: number[]; seconds: number }>;
};
