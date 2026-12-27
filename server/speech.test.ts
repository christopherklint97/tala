import { afterEach, expect, test } from "bun:test";
import { createSpeech, type Speech } from "./speech.ts";

const worker = `${import.meta.dir}/fixtures/fake-worker.ts`;
const does = { answer: Int16Array.of(0), crash: Int16Array.of(1), hang: Int16Array.of(2) };
let speech: Speech;
const start = (options = {}) => {
	speech = createSpeech({ speechDir: "", worker, ...options });
	return speech;
};
afterEach(() => speech.stop());

test("one at a time, and the model stays loaded", async () => {
	const { hear } = start();
	const first = hear("a", does.answer);
	expect(hear("a", does.answer)).rejects.toThrow("busy");
	expect(await hear("a", await first.then(() => does.answer))).toBe(await first);
});

test("another model replaces the first", async () => {
	const { hear } = start();
	expect(await hear("a", does.answer)).toStartWith("a ");
	expect(await hear("b", does.answer)).toStartWith("b ");
});

test("after a crash or a hang the next sentence works", async () => {
	const { hear } = start({ timeoutMs: 1500 });
	expect(hear("a", does.crash)).rejects.toThrow("unavailable");
	await Bun.sleep(1000);
	expect(await hear("a", does.answer)).toStartWith("a ");
	const from = performance.now();
	expect(await hear("a", does.hang).catch((e) => e.message)).toBe("unavailable");
	expect(performance.now() - from).toBeLessThan(2500);
	expect(await hear("a", does.answer)).toStartWith("a ");
});

test("the model is let go when it is quiet", async () => {
	const { hear } = start({ idleMs: 50 });
	const first = await hear("a", does.answer);
	await Bun.sleep(200);
	expect(await hear("a", does.answer)).not.toBe(first);
});
