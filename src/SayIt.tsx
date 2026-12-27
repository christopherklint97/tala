import { useEffect, useRef, useState } from "react";
import type { TestSentence } from "../shared/course.ts";
import { MAX_SECONDS } from "../shared/wav.ts";
import { hear, type Trouble } from "./api.ts";
import type { OpenCourse } from "./course.ts";
import { Mic, useMic } from "./Mic.tsx";
import { playFile, sayAloud, stopPlaying } from "./playback.ts";
import { type Answer, seconds } from "./score.ts";
import { Button, Card, PlayButton, Problem, TextButton } from "./ui.tsx";

const TROUBLE: Record<Trouble, string> = {
	down: "The home server doesn’t answer. Check that Tailscale is on. Your recording is still here.",
	busy: "The home server is busy with another recording. Yours is still here.",
	unavailable: "The speech model didn’t answer. Your recording is still here.",
};

type Phase =
	| { at: "say" }
	| { at: "listening" }
	| { at: "failed"; samples: Int16Array; trouble: Trouble }
	| { at: "heard"; samples: Int16Array; text: string; ms: number; serverMs: number };

type Props = {
	course: OpenCourse;
	sentence: TestSentence;
	onAnswer(answer: Answer, samples: Int16Array): void;
	onSkip(): void;
};

export function SayIt({ course, sentence, onAnswer, onSkip }: Props) {
	const [phase, setPhase] = useState<Phase>({ at: "say" });
	const [noVoice, setNoVoice] = useState(false);
	const [cut, setCut] = useState(false);
	const tries = useRef(0);
	const shown = useRef(performance.now());
	const mic = useMic({
		onSound(samples, from, cut) {
			tries.current++;
			setCut(cut);
			void send(samples, from);
		},
	});

	useEffect(() => stopPlaying, []);

	function again() {
		setPhase({ at: "say" });
		void mic.start();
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

	const quiet = mic.phase === "ready" && phase.at !== "listening";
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
						<TextButton className="w-full text-center" onClick={again}>
							Say it again
						</TextButton>
					</div>
				</>
			) : phase.at === "failed" ? (
				<div className="mt-auto space-y-3 pt-6">
					<Problem>{TROUBLE[phase.trouble]}</Problem>
					<Button onClick={() => void send(phase.samples)}>Send it again</Button>
					<TextButton className="w-full text-center" onClick={again}>
						Say it again
					</TextButton>
				</div>
			) : (
				<div className="mt-auto flex flex-col items-center pt-6">
					<Mic mic={mic} busy={phase.at === "listening"} />
					<TextButton
						className="mt-4 px-4 text-center"
						disabled={!quiet}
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
