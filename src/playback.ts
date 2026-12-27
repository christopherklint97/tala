import type { Course } from "../shared/course.ts";
import { encodeWav, RATE } from "../shared/wav.ts";
import type { Clip, OpenCourse } from "./course.ts";
import { audioSession } from "./microphone.ts";

let player: HTMLAudioElement | null = null;
let context: AudioContext | null = null;

export function stopPlaying() {
	player?.pause();
	player = null;
	globalThis.speechSynthesis?.cancel();
}

/** Starts it, and stops whatever else is playing. On the iPhone only straight from a tap. */
export function start(audio: HTMLAudioElement): Promise<void> {
	if (player !== audio) stopPlaying();
	audioSession("playback");
	player = audio;
	return audio.play();
}

/** Before `start`, in the same tap. */
export function goTo(audio: HTMLAudioElement, at: number) {
	audio.currentTime = at;
	// The iPhone loads nothing before the first tap, and then forgets where to begin.
	if (!audio.readyState)
		audio.addEventListener("loadedmetadata", () => (audio.currentTime = at), { once: true });
}

/** False when it can't be played, such as without a network before it was ever fetched. */
async function playClip({ url, from, to }: Clip): Promise<boolean> {
	const audio = new Audio(url);
	// Not with #t= in the address: WebKit then plays the beginning of the file.
	if (from !== undefined) goTo(audio, from);
	audio.ontimeupdate = () => {
		// This comes up to a quarter of a second late, and every part ends with a longer silence.
		if (to && audio.currentTime >= to - 0.3) audio.pause();
	};
	try {
		await start(audio);
		return true;
	} catch {
		// Another sound took over, which is no problem.
		return player !== audio;
	}
}

/** Plays samples as an ordinary sound file. Resolves when it ends or is stopped. */
export function playFile(
	samples: Int16Array,
	onElement?: (audio: HTMLAudioElement) => void,
): Promise<void> {
	stopPlaying();
	audioSession("playback");
	const url = URL.createObjectURL(new Blob([encodeWav(samples)], { type: "audio/wav" }));
	const audio = new Audio(url);
	player = audio;
	onElement?.(audio);
	return new Promise<void>((done, fail) => {
		audio.onended = audio.onpause = () => done();
		audio.onerror = () => fail(new Error("The sound did not play"));
		audio.play().catch(fail);
	}).finally(() => URL.revokeObjectURL(url));
}

/** Plays samples through Web Audio, which the iPhone treats differently from a sound file. */
export async function playDirect(samples: Int16Array): Promise<void> {
	audioSession("playback");
	context ??= new AudioContext();
	await context.resume();
	const buffer = context.createBuffer(1, samples.length, RATE);
	buffer.getChannelData(0).set(Float32Array.from(samples, (v) => v / 32_768));
	const source = context.createBufferSource();
	source.buffer = buffer;
	source.connect(context.destination);
	await new Promise<void>((done) => {
		source.onended = () => done();
		source.start();
	});
}

/** Short beeps with gaps, `count` of them. */
export function beeps(count: number, { pitch = 660, gap = 0.25 } = {}): Int16Array {
	const on = Math.round(0.2 * RATE);
	const each = on + Math.round(gap * RATE);
	const samples = new Int16Array(count * each);
	for (let i = 0; i < samples.length; i++) {
		const t = i % each;
		if (t >= on) continue;
		const fade = Math.min(1, t / 200, (on - t) / 200);
		samples[i] = Math.round(Math.sin((2 * Math.PI * pitch * t) / RATE) * fade * 14_000);
	}
	return samples;
}

/** The phone's best voice for the course, or null. */
export function findVoice(course: Pick<Course, "voices">, voices = speechSynthesis.getVoices()) {
	const code = (voice: SpeechSynthesisVoice) => voice.lang.replace("_", "-").toLowerCase();
	for (const wanted of course.voices.map((lang) => lang.toLowerCase())) {
		const found = voices.find((v) => code(v) === wanted || code(v).startsWith(`${wanted}-`));
		if (found) return found;
	}
	return null;
}

// Safari fills its list of voices after the first time it is asked.
if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices();

let speaking: SpeechSynthesisUtterance | null = null; // Safari forgets one nobody holds on to

/** Which voice said a text the last time. The next time it is the other one. */
const lastVoice = new Map<string, number>();

/** Says it with one of the course's voices, or else the phone's. False when neither can. */
export async function sayAloud(course: OpenCourse, text: string): Promise<boolean> {
	const clips = course.clips.get(text) ?? [];
	const turn = (lastVoice.get(text) ?? Math.floor(Math.random() * clips.length)) + 1;
	lastVoice.set(text, turn);
	const clip = clips[turn % clips.length];
	return (clip && (await playClip(clip))) || sayWithPhone(course, text);
}

/** Says it with the phone's own voice. False when the phone has no voice for the course. */
export async function sayWithPhone(course: Course, text: string): Promise<boolean> {
	if (typeof speechSynthesis === "undefined") return false;
	stopPlaying();
	audioSession("playback");
	const voice = findVoice(course);
	if (!voice && speechSynthesis.getVoices().length) return false;
	const utterance = new SpeechSynthesisUtterance(text);
	speaking = utterance;
	utterance.lang = voice?.lang ?? course.voices[0] ?? course.id;
	if (voice) utterance.voice = voice;
	utterance.rate = 0.9;
	return new Promise<boolean>((done) => {
		const silent = setTimeout(() => done(false), 3000);
		utterance.onstart = () => clearTimeout(silent);
		utterance.onend = () => done(true);
		utterance.onerror = ({ error }) => done(error === "canceled" || error === "interrupted");
		speechSynthesis.speak(utterance);
	}).finally(() => {
		if (speaking === utterance) speaking = null;
	});
}
