import { useEffect, useRef, useState } from "react";
import { MAX_SECONDS } from "../shared/wav.ts";
import { MicError, type MicProblem, type Recording, record } from "./microphone.ts";
import { stopPlaying } from "./playback.ts";
import { Problem } from "./ui.tsx";

export const MIC_PROBLEMS: Record<MicProblem, string> = {
	refused:
		"The microphone is not allowed. Tap again and choose Allow. If the phone doesn’t ask, close the app fully and open it again.",
	missing: "No microphone was found.",
	insecure: "The microphone only works when the address starts with https.",
	"no-sound": "No sound came from the microphone. Tap to try again.",
	interrupted: "The recording was interrupted. Tap to say it again.",
};

type Listeners = {
	/** `from` is the moment they were done. `cut`: it reached the longest it can take. */
	onSound(samples: Int16Array, from: number, cut: boolean): void;
	onProblem?(problem: MicProblem): void;
};

/** One recording at a time, for as long as the part of the screen that uses it is there. */
export function useMic({ onSound, onProblem }: Listeners) {
	const [phase, setPhase] = useState<"ready" | "opening" | "recording" | "listening">("ready");
	const [problem, setProblem] = useState<MicProblem | null>(null);
	const [level, setLevel] = useState({ loud: 0, time: 0 });
	const recording = useRef<Recording | null>(null);
	const here = useRef(true);

	useEffect(() => {
		here.current = true;
		return () => {
			here.current = false;
			recording.current?.cancel();
		};
	}, []);

	function fail(error: unknown) {
		const problem = error instanceof MicError ? error.problem : "no-sound";
		setProblem(problem);
		setPhase("ready");
		onProblem?.(problem);
	}
	async function start() {
		stopPlaying();
		setPhase("opening");
		setProblem(null);
		setLevel({ loud: 0, time: 0 });
		try {
			const opened = await record({
				onLevel: (loud, time) => setLevel({ loud, time }),
				onFull: () => void finish(true),
				onLost: () => {
					recording.current = null;
					fail(new MicError("interrupted"));
				},
			});
			if (!here.current) return opened.cancel();
			recording.current = opened;
			setPhase("recording");
		} catch (error) {
			fail(error);
		}
	}
	async function finish(cut = false) {
		const current = recording.current;
		if (!current) return;
		recording.current = null;
		const from = performance.now();
		setPhase("listening");
		try {
			const samples = await current.finish();
			if (!here.current) return;
			setPhase("ready");
			onSound(samples, from, cut);
		} catch (error) {
			fail(error);
		}
	}
	return { phase, problem, level, start, finish };
}

type MicProps = { mic: ReturnType<typeof useMic>; busy?: boolean };

/** The round button with what to do under it. `busy`: the server is still listening. */
export function Mic({ mic, busy }: MicProps) {
	const phase = busy ? "listening" : mic.phase;
	return (
		<>
			{phase === "ready" && mic.problem && (
				<div className="mb-5 self-stretch">
					<Problem>{MIC_PROBLEMS[mic.problem]}</Problem>
				</div>
			)}
			<MicButton
				phase={phase}
				loud={mic.level.loud}
				onClick={() => void (phase === "recording" ? mic.finish() : mic.start())}
			/>
			<p className="mt-4 text-lg font-semibold" aria-live="polite">
				{phase === "ready" && "Tap and say it"}
				{phase === "opening" && "Opening the microphone"}
				{phase === "recording" && "Tap when you’re done"}
				{phase === "listening" && "One moment"}
			</p>
			<p className="min-h-6 text-quiet tabular-nums">
				{phase === "recording" && `${Math.floor(mic.level.time)} of ${MAX_SECONDS} seconds`}
			</p>
		</>
	);
}

type MicButtonProps = {
	phase: "ready" | "opening" | "recording" | "listening";
	loud: number;
	onClick(): void;
};

function MicButton({ phase, loud, onClick }: MicButtonProps) {
	const recording = phase === "recording";
	return (
		<button
			type="button"
			aria-label={recording ? "Done" : "Say it"}
			disabled={phase === "opening" || phase === "listening"}
			onClick={onClick}
			className="relative isolate flex size-28 items-center justify-center rounded-full bg-accent text-accent-ink disabled:opacity-50"
		>
			{recording && (
				<span
					aria-hidden="true"
					className="absolute inset-0 -z-10 rounded-full bg-accent opacity-30"
					style={{ transform: `scale(${1.08 + 0.4 * Math.min(1, loud * 1.5)})` }}
				/>
			)}
			{recording ? (
				<span aria-hidden="true" className="size-9 rounded-lg bg-current" />
			) : (
				<svg
					viewBox="0 0 44 56"
					className="h-14"
					fill="none"
					stroke="currentColor"
					strokeWidth="4"
					strokeLinecap="round"
					aria-hidden="true"
				>
					<rect x="13" y="3" width="18" height="30" rx="9" fill="currentColor" />
					<path d="M4 26c0 10 8 17 18 17s18-7 18-17M22 43v10" />
				</svg>
			)}
		</button>
	);
}
