import { MAX_SECONDS, RATE } from "../shared/wav.ts";
import { resample, toInt16 } from "./resample.ts";

export type MicProblem = "refused" | "missing" | "insecure" | "no-sound" | "interrupted";

export class MicError extends Error {
	constructor(readonly problem: MicProblem) {
		super(problem);
	}
}

/** Safari only: decides whether the phone is set up for playing, or for recording as well. */
export function audioSession(type: "playback" | "play-and-record") {
	const session = (navigator as { audioSession?: { type: string } }).audioSession;
	if (session) session.type = type;
}

type Listeners = {
	/** How loud it is now, 0 to 1, and the seconds so far. */
	onLevel(level: number, seconds: number): void;
	/** The longest recording is reached. The sound so far is still there: call finish. */
	onFull(): void;
	/** A phone call, or the app was left. The recording is gone. */
	onLost(): void;
};

export type Recording = { finish(): Promise<Int16Array>; cancel(): void };

/** Opens the microphone for one recording, and closes it again after. */
export async function record({ onLevel, onFull, onLost }: Listeners): Promise<Recording> {
	if (!navigator.mediaDevices?.getUserMedia) throw new MicError("insecure");
	audioSession("play-and-record");
	let stream: MediaStream;
	try {
		stream = await navigator.mediaDevices.getUserMedia({
			// Echo cancelling is made for calls. On the iPhone it also turns other sound down.
			audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false },
		});
	} catch (error) {
		audioSession("playback");
		const name = error instanceof DOMException ? error.name : "";
		throw new MicError(
			name === "NotAllowedError" ? "refused" : name === "NotFoundError" ? "missing" : "no-sound",
		);
	}

	const context = new AudioContext();
	let open = true;
	function close() {
		if (!open) return;
		open = false;
		document.removeEventListener("visibilitychange", hidden);
		for (const track of stream.getTracks()) track.stop();
		void context.close();
		audioSession("playback");
	}
	function lost() {
		if (!open) return;
		close();
		onLost();
	}
	function hidden() {
		if (document.hidden) lost();
	}
	document.addEventListener("visibilitychange", hidden);
	stream.getAudioTracks()[0]?.addEventListener("ended", lost);

	const parts: Float32Array[] = [];
	let length = 0;
	const most = MAX_SECONDS * context.sampleRate;
	try {
		await context.audioWorklet.addModule("/recorder-worklet.js");
		const recorder = new AudioWorkletNode(context, "recorder", { numberOfOutputs: 0 });
		recorder.port.onmessage = ({ data }: MessageEvent<Float32Array[]>) => {
			if (!open || length >= most) return;
			let loudest = 0;
			for (const part of data) {
				parts.push(part);
				length += part.length;
				for (const v of part) loudest = Math.max(loudest, Math.abs(v));
			}
			onLevel(loudest, Math.min(length, most) / context.sampleRate);
			if (length >= most) onFull();
		};
		context.createMediaStreamSource(stream).connect(recorder);
		await context.resume();
	} catch {
		close();
		throw new MicError("no-sound");
	}

	return {
		cancel: close,
		async finish() {
			// The last piece of sound is still on its way.
			if (length < most) await new Promise((done) => setTimeout(done, 150));
			const rate = context.sampleRate;
			const wasOpen = open;
			close();
			if (!wasOpen) throw new MicError("interrupted");
			const sound = new Float32Array(Math.min(length, most));
			let at = 0;
			for (const part of parts) {
				sound.set(part.subarray(0, sound.length - at), at);
				at += part.length;
				if (at >= sound.length) break;
			}
			// A working microphone always has some noise. Exactly nothing means it is not ours.
			if (sound.every((v) => Math.abs(v) < 0.0001)) throw new MicError("no-sound");
			return toInt16(resample(sound, rate, RATE)).subarray(0, MAX_SECONDS * RATE);
		},
	};
}
