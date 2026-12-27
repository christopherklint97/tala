import { decodeWav, MAX_WAV_BYTES } from "../shared/wav.ts";
import type { InstalledCourse } from "./courses.ts";
import type { EventStore } from "./database.ts";
import { readSync } from "./events.ts";
import type { createRecordings } from "./recordings.ts";
import { type Speech, SpeechError } from "./speech.ts";

type Parts = {
	courses: Map<string, InstalledCourse>;
	speech: Pick<Speech, "hear">;
	recordings: ReturnType<typeof createRecordings>;
	events: Pick<EventStore, "sync">;
	/** The built page: path to file. */
	files: Map<string, string>;
};

const SECURITY = {
	// connect-src: the page itself can't send sound anywhere but here.
	"content-security-policy":
		"default-src 'self'; media-src 'self' blob:; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
	"permissions-policy": "microphone=(self), camera=(), geolocation=()",
	"referrer-policy": "no-referrer",
	"x-content-type-options": "nosniff",
};

const reply = (body: unknown, status = 200) =>
	Response.json(body, { status, headers: { ...SECURITY, "cache-control": "no-store" } });
const refuse = (status: number, error: string) => reply({ error }, status);

export function createApp({ courses, speech, recordings, events, files }: Parts) {
	/** The sound in the request, or the answer that refuses it. */
	async function readSound(request: Request): Promise<ArrayBuffer | Response> {
		// Another website can't send this type without asking first, and nothing here says yes.
		if (request.headers.get("content-type") !== "audio/wav") return refuse(415, "not-wav");
		if (Number(request.headers.get("content-length")) > MAX_WAV_BYTES)
			return refuse(413, "too-long");
		const body = await request.arrayBuffer();
		if (body.byteLength > MAX_WAV_BYTES) return refuse(413, "too-long");
		return body;
	}

	return async function handle(request: Request): Promise<Response> {
		const { pathname: path, searchParams } = new URL(request.url);
		const { method } = request;
		if (path === "/api/health") return reply({ ok: true });

		// There is no login. Tailscale puts this on every request from its own network and never on
		// one from the open internet, so a wrong setup shows a closed door instead of the app.
		if (!request.headers.get("tailscale-user-login")) return refuse(403, "open-through-tailscale");

		if (!path.startsWith("/api/")) {
			const file = files.get(path === "/" ? "/index.html" : path);
			if (!file || method !== "GET") return refuse(404, "not-found");
			const cache = path.startsWith("/assets/")
				? "public, max-age=31536000, immutable"
				: "no-cache";
			return new Response(Bun.file(file), { headers: { ...SECURITY, "cache-control": cache } });
		}

		if (path === "/api/sync" && method === "POST") {
			// As with sound: no other website can send this type.
			if (request.headers.get("content-type") !== "application/json")
				return refuse(415, "not-json");
			const wanted = readSync(await request.json().catch(() => null));
			return wanted ? reply(events.sync(wanted.after, wanted.events)) : refuse(400, "not-events");
		}

		const course = courses.get(searchParams.get("course") ?? "");
		if (!course) return refuse(404, "unknown-course");

		if (path === "/api/speech" && method === "POST") {
			if (!course.speechModel) return refuse(404, "no-speech-model");
			const sound = await readSound(request);
			if (sound instanceof Response) return sound;
			const samples = decodeWav(sound);
			if (!samples) return refuse(400, "not-wav");
			const start = performance.now();
			try {
				const text = await speech.hear(course.speechModel, samples);
				return reply({ text, ms: Math.round(performance.now() - start) });
			} catch (error) {
				if (!(error instanceof SpeechError)) throw error;
				return refuse(error.reason === "busy" ? 429 : 503, error.reason);
			}
		}

		if (path === "/api/recordings" && method === "GET")
			return reply({ count: await recordings.count(course.id) });
		if (path === "/api/recordings" && method === "DELETE") {
			await recordings.remove(course.id);
			return reply({ count: 0 });
		}
		const number = Number(path.match(/^\/api\/recordings\/(\d{1,3})$/)?.[1]);
		if (number && method === "PUT") {
			const said = searchParams.get("said");
			if (number > course.test.length || (said !== "well" && said !== "wrong"))
				return refuse(400, "unknown-recording");
			const sound = await readSound(request);
			if (sound instanceof Response) return sound;
			if (!decodeWav(sound)) return refuse(400, "not-wav");
			await recordings.keep(course.id, number, said, sound);
			return reply({ count: await recordings.count(course.id) });
		}
		return refuse(404, "not-found");
	};
}
