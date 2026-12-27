import { expect, test } from "bun:test";
import { resample, toInt16 } from "./resample.ts";

const tone = (hz: number, rate: number) =>
	Float32Array.from({ length: rate }, (_, i) => Math.sin((2 * Math.PI * hz * i) / rate));
const loudness = (x: Float32Array) => {
	const middle = x.subarray(1000, -1000);
	return Math.sqrt(middle.reduce((sum, v) => sum + v * v, 0) / middle.length);
};

for (const rate of [48_000, 44_100, 24_000]) {
	test(`speech from ${rate} keeps its length and strength`, () => {
		const out = resample(tone(1000, rate), rate, 16_000);
		expect(out.length).toBe(16_000);
		expect(loudness(out)).toBeCloseTo(Math.SQRT1_2, 2);
	});
}

test("sounds too high for 16 kHz are removed, not folded down into speech", () => {
	expect(loudness(resample(tone(12_000, 48_000), 48_000, 16_000))).toBeLessThan(0.01);
});

test("too loud is cut off, not wrapped around", () => {
	expect([...toInt16(Float32Array.from([0, 1, -1, 3, -3]))]).toEqual([
		0, 32_767, -32_767, 32_767, -32_767,
	]);
});
