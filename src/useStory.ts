import { useEffect, useRef, useState } from "react";
import type { OpenStory } from "./course.ts";
import { goTo, start, stopPlaying } from "./playback.ts";

/** Plays a story, or one line of it, and tells which line is heard. */
export function useStory({ title, url, starts }: OpenStory) {
	const [audio] = useState(() => Object.assign(new Audio(url), { preload: "auto" }));
	const [playing, setPlaying] = useState(false);
	const [line, setLine] = useState<number | null>(null);
	const [failed, setFailed] = useState(false);
	/** Where to stop, when only one line is played. */
	const stopAt = useRef<number | null>(null);

	useEffect(() => {
		let frame = 0;
		function look() {
			const { currentTime: now } = audio;
			if (stopAt.current !== null) {
				if (now >= stopAt.current) audio.pause();
				return;
			}
			// A moment early, so the eyes are there when the voice is.
			setLine(
				Math.max(
					0,
					starts.findLastIndex((at) => at <= now + 0.1),
				),
			);
		}
		function follow() {
			cancelAnimationFrame(frame);
			look();
			if (!audio.paused) frame = requestAnimationFrame(follow);
		}
		const events: [string, () => void][] = [
			["play", () => setPlaying(true)],
			["playing", follow],
			// Nothing is drawn on a locked phone, but the sound goes on.
			["timeupdate", () => !audio.paused && look()],
			["pause", () => setPlaying(false)],
			[
				"ended",
				() => {
					cancelAnimationFrame(frame);
					setLine(null);
				},
			],
		];
		for (const [name, listener] of events) audio.addEventListener(name, listener);
		return () => {
			for (const [name, listener] of events) audio.removeEventListener(name, listener);
			cancelAnimationFrame(frame);
			stopPlaying();
			if (navigator.mediaSession) navigator.mediaSession.metadata = null;
		};
	}, [audio, starts]);

	/** Straight from a tap. */
	function play(from?: number) {
		setFailed(false);
		// After a failure it needs to be fetched again.
		if (audio.error) audio.load();
		if (from !== undefined) goTo(audio, from);
		// For the locked screen.
		if (navigator.mediaSession)
			navigator.mediaSession.metadata = new MediaMetadata({ title, artist: "Tala" });
		start(audio).catch((error: unknown) => {
			// Stopped before it began is not a failure.
			if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true);
		});
	}
	return {
		playing,
		line,
		failed,
		toggle() {
			if (playing) return audio.pause();
			// After a single line the story goes on from there.
			stopAt.current = null;
			play();
		},
		playLine(index: number) {
			stopAt.current = starts[index + 1] ?? null;
			setLine(index);
			play(starts[index] ?? 0);
		},
		setSlow(slow: boolean) {
			audio.defaultPlaybackRate = audio.playbackRate = slow ? 0.75 : 1;
		},
	};
}
