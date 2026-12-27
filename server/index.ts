import { createApp } from "./app.ts";
import { loadCourses } from "./courses.ts";
import { openDatabase } from "./database.ts";
import { createRecordings } from "./recordings.ts";
import { createSpeech } from "./speech.ts";

const root = `${import.meta.dir}/..`;
const { HOST = "127.0.0.1", PORT = "3330", DATA_DIR = `${root}/data` } = process.env;
const SPEECH_DIR = process.env.SPEECH_DIR ?? `${root}/vendor/speech`;

process.umask(0o077);

const files = new Map<string, string>();
for (const path of new Bun.Glob("**/*").scanSync(`${root}/dist`))
	files.set(`/${path}`, `${root}/dist/${path}`);

const events = openDatabase(`${DATA_DIR}/tala.db`);
const speech = createSpeech({ speechDir: SPEECH_DIR });
const server = Bun.serve({
	hostname: HOST,
	port: Number(PORT),
	// The most that is ever sent: a full request of events with the longest texts.
	maxRequestBodySize: 2_500_000,
	idleTimeout: 30,
	fetch: createApp({
		courses: await loadCourses(`${root}/content`),
		speech,
		recordings: createRecordings(`${DATA_DIR}/recordings`),
		events,
		files,
	}),
	error(error) {
		console.error(error);
		return Response.json({ error: "server" }, { status: 500 });
	},
});
console.log(`Tala on ${server.url}`);

for (const signal of ["SIGINT", "SIGTERM"] as const)
	process.on(signal, () => {
		speech.stop();
		events.close();
		process.exit();
	});
