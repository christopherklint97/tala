import { useEffect, useRef, useState } from "react";
import type { Course, TestSentence } from "../shared/course.ts";
import { MAX_SECONDS } from "../shared/wav.ts";
import { hear, type Trouble } from "./api.ts";
import { MicError, type MicProblem, type Recording, record } from "./microphone.ts";
import { playFile, sayAloud, stopPlaying } from "./playback.ts";
import { type Answer, seconds } from "./score.ts";
import { Button, Card, PlayButton, Problem, TextButton } from "./ui.tsx";

export const MIC_PROBLEMS: Record<MicProblem, string> = {
	refused:
		"The microphone is not allowed. Tap again and choose Allow. If the phone doesn’t ask, close the app fully and open it again.",
	missing: "No microphone was found.",
	insecure: "The microphone only works when the address starts with https.",
	"no-sound": "No sound came from the microphone. Tap to try again.",
	interrupted: "The recording was interrupted. Tap to say it again.",
};
const TROUBLE: Record<Trouble, string> = {
	down: "The home server doesn’t answer. Check that Tailscale is on. Your recording is still here.",
	busy: "The home server is busy with another recording. Yours is still here.",
	unavailable: "The speech model didn’t answer. Your recording is still here.",
};

type Phase =
	| { at: "ready"; problem?: MicProblem }
	| { at: "opening" }
	| { at: "recording" }
	| { at: "listening" }
	| { at: "failed"; samples: Int16Array; trouble: Trouble }
	| { at: "heard"; samples: Int16Array; text: string; ms: number; serverMs: number };

type Props = {
	course: Course;
	sentence: TestSentence;
	onAnswer(answer: Answer, samples: Int16Array): void;
	onSkip(): void;
};

export function SayIt({ course, sentence, onAnswer, onSkip }: Props) {
	const [phase, setPhase] = useState<Phase>({ at: "ready" });
	const [level, setLevel] = useState({ loud: 0, time: 0 });
	const [noVoice, setNoVoice] = useState(false);
	const [cut, setCut] = useState(false);
	const recording = useRef<Recording | null>(null);
	const tries = useRef(0);
	const here = useRef(true);
	const shown = useRef(performance.now());

	useEffect(() => {
		here.current = true;
		return () => {
			here.current = false;
			recording.current?.cancel();
			stopPlaying();
		};
	}, []);

	async function start() {
		stopPlaying();
		setPhase({ at: "opening" });
		setLevel({ loud: 0, time: 0 });
		setCut(false);
		try {
			const opened = await record({
				onLevel: (loud, time) => setLevel({ loud, time }),
				onFull: () => {
					setCut(true);
					void finish();
				},
				onLost: () => {
					recording.current = null;
					setPhase({ at: "ready", problem: "interrupted" });
				},
			});
			if (!here.current) return opened.cancel();
			recording.current = opened;
			setPhase({ at: "recording" });
		} catch (error) {
			setPhase({ at: "ready", problem: error instanceof MicError ? error.problem : "no-sound" });
		}
	}

	async function finish() {
		const current = recording.current;
		if (!current) return;
		recording.current = null;
		const from = performance.now();
		setPhase({ at: "listening" });
		try {
			const samples = await current.finish();
			tries.current++;
			await send(samples, from);
		} catch (error) {
			setPhase({ at: "ready", problem: error instanceof MicError ? error.problem : "no-sound" });
		}
	}

	async function send(samples: Int16Array, from = performance.now()) {
		setPhase({ at: "listening" });
		const answer = await hear(course.id, samples);
		if (typeof answer === "string") setPhase({ at: "failed", samples, trouble: answer });
		else {
			const { text, ms: serverMs } = answer;
			setPhase({ at: "heard", samples, text, serverMs, ms: Math.round(performance.now() - from) });
		}
	}

	function mark(said: Answer["said"]) {
		if (phase.at !== "heard") return;
		const { samples, text, ms, serverMs } = phase;
		onAnswer({ heard: text, said, ms, serverMs, tries: tries.current }, samples);
	}

	const quiet = phase.at === "ready" || phase.at === "heard" || phase.at === "failed";
	return (
		<>
			<p className="mt-4 text-lg text-quiet">{sentence.en}</p>
			<Card className="mt-2 flex items-center gap-4">
				<p
					lang={course.id}
					className="flex-1 font-serif text-2xl min-[360px]:text-3xl font-semibold text-foreign"
				>
					{sentence.text}
				</p>
				<div className={quiet ? "" : "invisible"}>
					<PlayButton
						label="Hear it"
						caption="Hear it"
						onClick={async () => setNoVoice(!(await sayAloud(course, sentence.text)))}
					/>
				</div>
			</Card>
			{noVoice && (
				<p className="mt-2 text-quiet">
					This phone has no voice for {course.name}. You can add one in its Settings, under
					Accessibility.
				</p>
			)}

			{phase.at === "heard" ? (
				<>
					<div aria-live="polite">
						<Card className="mt-4 flex items-center gap-4 bg-transparent">
							<div className="flex-1">
								<h2 className="text-[0.95rem] font-semibold text-quiet">What I heard</h2>
								<p lang={course.id} className="text-xl">
									{phase.text || <span className="text-quiet">Nothing</span>}
								</p>
								<p className="mt-1 text-[0.95rem] text-quiet">It took {seconds(phase.ms)}.</p>
							</div>
							<PlayButton
								label="Play my recording"
								caption="You"
								onClick={() => void playFile(phase.samples).catch(() => {})}
							/>
						</Card>
						<p className="mt-3 text-[0.95rem] text-quiet">
							{cut && `It stopped at ${MAX_SECONDS} seconds, the longest it can take. `}
							This can be wrong even when you are right. Trust your own ears.
						</p>
					</div>
					<div className="mt-auto space-y-3 pt-6">
						<div className="flex gap-3">
							<Button look="other" onClick={() => mark("wrong")}>
								I said it wrong
							</Button>
							<Button onClick={() => mark("well")}>I said it well</Button>
						</div>
						<TextButton className="w-full text-center" onClick={start}>
							Say it again
						</TextButton>
					</div>
				</>
			) : phase.at === "failed" ? (
				<div className="mt-auto space-y-3 pt-6">
					<Problem>{TROUBLE[phase.trouble]}</Problem>
					<Button onClick={() => void send(phase.samples)}>Send it again</Button>
					<TextButton className="w-full text-center" onClick={start}>
						Say it again
					</TextButton>
				</div>
			) : (
				<div className="mt-auto flex flex-col items-center pt-6">
					{phase.at === "ready" && phase.problem && (
						<div className="mb-5 self-stretch">
							<Problem>{MIC_PROBLEMS[phase.problem]}</Problem>
						</div>
					)}
					<MicButton
						phase={phase.at}
						loud={level.loud}
						onClick={phase.at === "recording" ? () => void finish() : () => void start()}
					/>
					<p className="mt-4 text-lg font-semibold" aria-live="polite">
						{phase.at === "ready" && "Tap and say it"}
						{phase.at === "opening" && "Opening the microphone"}
						{phase.at === "recording" && "Tap when you’re done"}
						{phase.at === "listening" && "One moment"}
					</p>
					<p className="h-6 text-quiet tabular-nums">
						{phase.at === "recording" && `${Math.floor(level.time)} of ${MAX_SECONDS} seconds`}
					</p>
					<TextButton
						className="mt-4 px-4 text-center"
						disabled={phase.at !== "ready"}
						onClick={() => {
							// The second tap of a double tap lands on the next sentence.
							if (performance.now() - shown.current > 400) onSkip();
						}}
					>
						Skip this one
					</TextButton>
				</div>
			)}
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
