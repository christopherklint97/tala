import { expect, test } from "bun:test";
import { decodeWav, encodeWav, MAX_SECONDS, MAX_WAV_BYTES, RATE } from "./wav.ts";

test("what goes in comes out", () => {
	const samples = Int16Array.from([0, 1, -1, 32_767, -32_768]);
	expect(decodeWav(encodeWav(samples))).toEqual(samples);
});

test("the longest recording is exactly the largest request", () => {
	expect(encodeWav(new Int16Array(MAX_SECONDS * RATE)).byteLength).toBe(MAX_WAV_BYTES);
});

test("anything else is refused", () => {
	const good = () => encodeWav(new Int16Array(100));
	expect(decodeWav(new ArrayBuffer(0))).toBeNull();
	expect(decodeWav(encodeWav(new Int16Array(0)))).toBeNull();
	expect(decodeWav(new ArrayBuffer(200))).toBeNull();
	expect(decodeWav(good().slice(0, -2))).toBeNull(); // cut short
	const fast = good();
	new DataView(fast).setUint32(24, 48_000, true);
	expect(decodeWav(fast)).toBeNull();
	const stereo = good();
	new DataView(stereo).setUint16(22, 2, true);
	expect(decodeWav(stereo)).toBeNull();
});
