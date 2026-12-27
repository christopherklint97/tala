import { type Event, MAX_EVENTS, type SyncRequest } from "../shared/event.ts";

/** Room for the longest texts and for what a newer app may add. */
const LONGEST = 4000;

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);
const isWhole = (value: unknown): value is number =>
	Number.isSafeInteger(value) && Number(value) >= 0;
const fits = (value: unknown, shape: RegExp) => typeof value === "string" && shape.test(value);

/**
 * Only what every event has is checked. A phone may be newer than the server, and what it did must
 * be kept anyway.
 */
function isEvent(value: unknown): value is Event {
	return (
		isObject(value) &&
		fits(value.id, /^[\w-]{1,64}$/) &&
		fits(value.course, /^[\w-]{1,32}$/) &&
		fits(value.type, /^[\w-]{1,32}$/) &&
		fits(value.day, /^\d{4}-\d\d-\d\d$/) &&
		isWhole(value.at) &&
		JSON.stringify(value).length <= LONGEST
	);
}

export function readSync(body: unknown): SyncRequest | null {
	if (!isObject(body) || !isWhole(body.after) || !Array.isArray(body.events)) return null;
	if (body.events.length > MAX_EVENTS || !body.events.every(isEvent)) return null;
	return { after: body.after, events: body.events };
}
