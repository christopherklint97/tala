import type { SyncAnswer, SyncRequest } from "../shared/event.ts";
import { encodeWav } from "../shared/wav.ts";

/** Why the server gave no text. "down" also covers no network and an answer from someone else. */
export type Trouble = "down" | "busy" | "unavailable";

async function call<T>(path: string, course: string, init?: RequestInit): Promise<T> {
	const url = new URL(path, location.origin);
	url.searchParams.set("course", course);
	const response = await fetch(url, { ...init, signal: AbortSignal.timeout(25_000) });
	if (!response.ok) throw new Error(String(response.status), { cause: response.status });
	return response.json();
}

const wav = (samples: Int16Array) => ({
	headers: { "content-type": "audio/wav" },
	body: encodeWav(samples),
});

export async function hear(
	course: string,
	samples: Int16Array,
): Promise<{ text: string; ms: number } | Trouble> {
	try {
		return await call("/api/speech", course, { method: "POST", ...wav(samples) });
	} catch (error) {
		const status = error instanceof Error ? error.cause : 0;
		return status === 429 ? "busy" : status === 503 ? "unavailable" : "down";
	}
}

type Count = { count: number };
export const countKept = (course: string) => call<Count>("/api/recordings", course);
export const deleteKept = (course: string) =>
	call<Count>("/api/recordings", course, { method: "DELETE" });
export const keep = (course: string, number: number, said: string, samples: Int16Array) =>
	call<Count>(`/api/recordings/${number}?said=${said}`, course, { method: "PUT", ...wav(samples) });

export async function sendEvents(request: SyncRequest): Promise<SyncAnswer> {
	const response = await fetch("/api/sync", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(request),
		signal: AbortSignal.timeout(15_000),
	});
	if (!response.ok) throw new Error(String(response.status));
	return response.json();
}
