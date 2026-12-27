import { MAX_WAV_BYTES } from "../shared/wav.ts";
import { createApp } from "./app.ts";
import { loadCourses } from "./courses.ts";
import { createRecordings } from "./recordings.ts";
import { createSpeech } from "./speech.ts";

const root = `${import.meta.dir}/..`;
const { HOST = "127.0.0.1", PORT = "3330", DATA_DIR = `${root}/data` } = process.env;
const SPEECH_DIR = process.env.SPEECH_DIR ?? `${root}/vendor/speech`;

process.umask(0o077);

const files = new Map<string, string>();
for (const path of new Bun.Glob("**/*").scanSync(`${root}/dist`))
	files.set(`/${path}`, `${root}/dist/${path}`);

const speech = createSpeech({ speechDir: SPEECH_DIR });
const server = Bun.serve({
	hostname: HOST,
	port: Number(PORT),
	maxRequestBodySize: MAX_WAV_BYTES,
	idleTimeout: 30,
	fetch: createApp({
		courses: await loadCourses(`${root}/content`),
		speech,
		recordings: createRecordings(`${DATA_DIR}/recordings`),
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
		process.exit();
	});
