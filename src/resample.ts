/**
 * From the microphone's own rate (often 48 000 a second) down to `to`. Each new sample is a
 * weighted mean of its neighbours (a windowed sinc), so high sounds don't fold down into speech.
 */
export function resample(input: Float32Array, from: number, to: number): Float32Array {
	if (from === to) return input;
	const step = from / to;
	const width = Math.max(step, 1); // going down, the filter gets as wide as the step
	const reach = 12 * width;
	const output = new Float32Array(Math.floor(input.length / step));
	for (let i = 0; i < output.length; i++) {
		const centre = i * step;
		const first = Math.max(0, Math.ceil(centre - reach));
		const last = Math.min(input.length - 1, Math.floor(centre + reach));
		let sum = 0;
		let weights = 0;
		for (let j = first; j <= last; j++) {
			const x = (Math.PI * (j - centre)) / width;
			const window = 0.5 + 0.5 * Math.cos((Math.PI * (j - centre)) / reach);
			const weight = (x === 0 ? 1 : Math.sin(x) / x) * window;
			sum += (input[j] ?? 0) * weight;
			weights += weight;
		}
		output[i] = sum / weights;
	}
	return output;
}

export function toInt16(input: Float32Array): Int16Array {
	return Int16Array.from(input, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32_767));
}
