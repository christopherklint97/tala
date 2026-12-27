/**
 * Everything that happens is one event. Events are only added, never changed, so the same one can
 * be sent twice and two devices can't disagree. What is due and what comes next is worked out from
 * them.
 */
type Happened =
	/** One try at a sentence. `seconds` is the time it took, with hearing it first if it was new. */
	| { type: "say"; sentence: string; got: boolean; aloud: boolean; seconds: number }
	/** `done`: finished this track today. Otherwise only a correction of how far they are. */
	| { type: "track"; number: number; done: boolean }
	/** `sentences` holds the question too. Topic is null when the app prepared nothing. */
	| { type: "talk"; topic: string | null; sentences: string[] }
	/** A story, read or listened to until the end. */
	| { type: "read"; story: string; seconds: number }
	/** What the learner wanted to say in a talk, but couldn't. */
	| { type: "note"; en: string }
	/** The learner's own sentence. The newest with the same `sentence` counts. */
	| { type: "own"; sentence: string; en: string; text: string }
	/** Not today: a track, a story, a talk, or a note whose words nobody has given yet (its id). */
	| { type: "later"; what: string }
	/** "Sounds wrong": out of practice, or back in. */
	| { type: "out"; sentence: string; out: boolean };

export type NewEvent = Happened;
export type Event = Happened & {
	id: string;
	course: string;
	/** Milliseconds since 1970. */
	at: number;
	/** The date where the learner was, such as 2027-01-31. Days are counted with this. */
	day: string;
};

/** Longer text than this is refused, on the phone and on the server. */
export const MAX_TEXT = 300;
/** How many events one request may carry, either way. */
export const MAX_EVENTS = 500;

/** An event's number in the server's list, with its id to show that it is still the same list. */
export type Place = { seq: number; id: string };
/** `last` is where the phone's last sync ended, or null for the first time. */
export type SyncRequest = { last: Place | null; events: Event[] };
export type SyncAnswer = {
	events: Event[];
	/** Where to go on from next time. */
	last: Place | null;
	more: boolean;
	/** The server was put back from an older copy, took nothing in, and needs everything again. */
	lost?: true;
};
