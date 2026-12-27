import { CString, dlopen, FFIType, type Pointer, ptr, read } from "bun:ffi";
import { RATE } from "../shared/wav.ts";

// Without silence around it the model cuts off the last word.
const BEFORE = Math.round(0.3 * RATE);
const AFTER = Math.round(0.7 * RATE);
/** Size of transcript_line_t in the C header of version 0.1.6; the text pointer comes first. */
const LINE_BYTES = 88;
/** The library wants to be told the size of the model as well as its folder. */
const SIZES: Record<string, number> = { tiny: 2, small: 4 };

/** Loads one model (about half a second) and returns the function that turns sound into text. */
export function loadModel(speechDir: string, model: string): (samples: Int16Array) => string {
	const size = SIZES[model.split("-streaming-")[0] ?? ""];
	if (size === undefined) throw new Error(`unknown kind of speech model: ${model}`);
	const { symbols: lib } = dlopen(`${speechDir}/moonshine_voice/libmoonshine.so`, {
		moonshine_get_version: { args: [], returns: FFIType.i32 },
		moonshine_load_transcriber_from_files: {
			args: [FFIType.cstring, FFIType.u32, FFIType.ptr, FFIType.u64, FFIType.i32],
			returns: FFIType.i32,
		},
		moonshine_transcribe_without_streaming: {
			args: [FFIType.i32, FFIType.ptr, FFIType.u64, FFIType.i32, FFIType.u32, FFIType.ptr],
			returns: FFIType.i32,
		},
	});
	const path = Buffer.from(`${speechDir}/models/${model}\0`);
	const handle = lib.moonshine_load_transcriber_from_files(
		path,
		size,
		null,
		0,
		lib.moonshine_get_version(),
	);
	if (handle < 0) throw new Error(`the speech model did not load (${handle})`);

	return (samples) => {
		const sound = new Float32Array(BEFORE + samples.length + AFTER);
		for (let i = 0; i < samples.length; i++) sound[BEFORE + i] = (samples[i] ?? 0) / 32_768;
		const out = new BigUint64Array(1);
		const error = lib.moonshine_transcribe_without_streaming(
			handle,
			ptr(sound),
			sound.length,
			RATE,
			0,
			ptr(out),
		);
		if (error) throw new Error(`the speech model failed (${error})`);
		// transcript_t { lines, line_count }. A pause makes a new line. The library owns the memory.
		const transcript = Number(out[0]) as Pointer;
		if (!transcript) return "";
		const lines = read.ptr(transcript, 0);
		const count = Number(read.u64(transcript, 8));
		const text: string[] = [];
		for (let i = 0; i < count; i++) {
			const line = read.ptr(lines as Pointer, i * LINE_BYTES);
			if (line) text.push(new CString(line as Pointer).toString().trim());
		}
		return text.filter(Boolean).join(" ");
	};
}
