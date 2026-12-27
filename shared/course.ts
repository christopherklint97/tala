/**
 * A course is a folder in content/, named by language and region. Everything that differs between
 * languages lives there, so the code never names one.
 */
export type Course = {
	id: string;
	/** What the learner reads, such as "Mexican Spanish". */
	name: string;
	/** Language codes for the phone's own voice, best first. */
	voices: string[];
	/** A folder in speech/models, or null when no model knows the language. */
	speechModel: string | null;
	/** Letters whose difference is only an accent here, such as é and e. */
	sameLetters: Record<string, string>;
};

export type TestSentence = { text: string; en: string };
