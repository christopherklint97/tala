import { type Event, MAX_EVENTS, type Place, type SyncRequest } from "../shared/event.ts";

/** Room for the longest texts and for what a newer app may add. */
const LONGEST = 4000;

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);
const isWhole = (value: unknown): value is number =>
	Number.isSafeInteger(value) && Number(value) >= 0;
const fits = (value: unknown, shape: RegExp) => typeof value === "string" && shape.test(value);

const ID = /^[\w-]{1,64}$/;

/**
 * Only what every event has is checked. A phone may be newer than the server, and what it did must
 * be kept anyway. One refused event would hold up all the others, so the app is what passes over
 * an event that makes no sense.
 */
function isEvent(value: unknown): value is Event {
	return (
		isObject(value) &&
		fits(value.id, ID) &&
		fits(value.course, /^[\w-]{1,32}$/) &&
		fits(value.type, /^[\w-]{1,32}$/) &&
		fits(value.day, /^\d{4}-\d\d-\d\d$/) &&
		isWhole(value.at) &&
		JSON.stringify(value).length <= LONGEST
	);
}

const isPlace = (value: unknown): value is Place =>
	isObject(value) && isWhole(value.seq) && fits(value.id, ID);

export function readSync(body: unknown): SyncRequest | null {
	if (!isObject(body) || !Array.isArray(body.events)) return null;
	if (body.last !== null && !isPlace(body.last)) return null;
	if (body.events.length > MAX_EVENTS || !body.events.every(isEvent)) return null;
	return { last: body.last, events: body.events };
}
