import { mkdir, readdir, rm } from "node:fs/promises";

/**
 * The test recordings the owner chose to keep, one file per sentence: <course>/07-well.wav.
 * The number is the sentence's place in the course's speech-test.json.
 */
export function createRecordings(dir: string) {
	const list = (course: string) => readdir(`${dir}/${course}`).catch(() => [] as string[]);
	return {
		count: async (course: string) => (await list(course)).length,
		async keep(course: string, number: number, said: "well" | "wrong", wav: ArrayBuffer) {
			const name = String(number).padStart(2, "0");
			await mkdir(`${dir}/${course}`, { recursive: true });
			for (const old of await list(course)) {
				if (old.startsWith(`${name}-`)) await rm(`${dir}/${course}/${old}`);
			}
			await Bun.write(`${dir}/${course}/${name}-${said}.wav`, wav);
		},
		remove: (course: string) => rm(`${dir}/${course}`, { recursive: true, force: true }),
	};
}
