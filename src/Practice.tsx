import { useEffect, useRef, useState } from "react";
import type { Sentence } from "../shared/course.ts";
import type { NewEvent } from "../shared/event.ts";
import { hear } from "./api.ts";
import type { OpenCourse } from "./course.ts";
import {
	afterCard,
	type Card as BlockCard,
	cardsOf,
	nextAnswer,
	type Sitting,
	withoutSentence,
} from "./learn/block.ts";
import type { Step } from "./learn/next.ts";
import type { Progress } from "./learn/progress.ts";
import { Mic, useMic } from "./Mic.tsx";
import { playFile, stopPlaying } from "./playback.ts";
import { Button, Card, foreign, PlayButton, Screen, TextButton, Title } from "./ui.tsx";
import type { Voice } from "./useVoice.ts";

/** A whisper where you can't talk, or out loud: with the microphone, or without it. */
export type Way = "quiet" | "mic" | "aloud";

/** Somebody who puts the phone down in the middle of a sentence isn't practising. */
const MOST_SECONDS = 60;

type Props = {
	course: OpenCourse;
	p: Progress;
	step: Step;
	voice: Voice;
	way: Way;
	onWay(way: Way): void;
	/** Whether the voice starts by itself. A tap on an arrow always plays. */
	autoplay: boolean;
	onAutoplay(on: boolean): void;
	add(event: NewEvent, day: string): void;
	onClose(): void;
};

export function Practice(props: Props) {
	const { course, p, step, voice, way, onWay, autoplay, onAutoplay, add, onClose } = props;
	// They stay as they were at the start: what is said on the way changes the next step.
	const [cards, setCards] = useState(() => (step.do === "say" ? cardsOf(step) : []));
	const sitting = useRef<Sitting>({ day: p.today, at: Date.now() });
	const [turn, setTurn] = useState(0);
	const [takenOut, setTakenOut] = useState<{ sentence: Sentence; cards: BlockCard[] } | null>(null);
	const wrong = useRef(new Map<string, number>());
	const heardFor = useRef(new Map<string, number>());

	const card = cards[0];
	const over = !card && !takenOut;
	useEffect(() => {
		if (over) onClose();
	}, [over, onClose]);

	function save(event: NewEvent) {
		sitting.current = nextAnswer(sitting.current);
		add(event, sitting.current.day);
	}
	/** Straight from the tap, so the voice may start for a new sentence. */
	function show(next: BlockCard[]) {
		setCards(next);
		setTurn((n) => n + 1);
		if (next[0]?.hear && autoplay) voice.say(next[0].sentence.text);
	}
	function heard(seconds: number) {
		if (!card) return;
		setTakenOut(null);
		heardFor.current.set(card.sentence.id, seconds);
		show(afterCard(cards, true, 0));
	}
	function answer(got: boolean, seconds: number) {
		if (!card) return;
		const { id } = card.sentence;
		setTakenOut(null);
		save({
			type: "say",
			sentence: id,
			got,
			aloud: way !== "quiet",
			seconds: Math.round(seconds + (heardFor.current.get(id) ?? 0)),
		});
		heardFor.current.delete(id);
		const tries = (wrong.current.get(id) ?? 0) + (got ? 0 : 1);
		wrong.current.set(id, tries);
		show(afterCard(cards, got, tries));
	}
	function soundsWrong() {
		if (!card) return;
		save({ type: "out", sentence: card.sentence.id, out: true });
		setTakenOut({ sentence: card.sentence, cards });
		show(withoutSentence(cards, card.sentence.id));
	}
	function undo() {
		if (!takenOut) return;
		save({ type: "out", sentence: takenOut.sentence.id, out: false });
		setTakenOut(null);
		show(takenOut.cards);
	}

	if (over) return null;
	return (
		<Screen>
			<div className="mb-4 flex items-center justify-between">
				<TextButton className="text-left" onClick={onClose}>
					Stop
				</TextButton>
				<div className="flex items-center gap-3">
					<p className="text-quiet tabular-nums">{cards.length} left</p>
					<VoiceButton
						on={autoplay}
						onChange={(on) => {
							if (!on) stopPlaying();
							onAutoplay(on);
						}}
					/>
				</div>
			</div>
			{takenOut && (
				<div
					role="status"
					className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-accent-soft px-4 py-1"
				>
					<p>Taken out of practice.</p>
					<TextButton onClick={undo}>Undo</TextButton>
				</div>
			)}
			{card ? (
				<OneCard
					key={turn}
					{...{ course, card, voice, way, onWay, autoplay }}
					onHeard={heard}
					onAnswer={answer}
					onSoundsWrong={soundsWrong}
				/>
			) : (
				<div className="mt-auto">
					<Button onClick={onClose}>Done</Button>
				</div>
			)}
		</Screen>
	);
}

type CardProps = Pick<Props, "course" | "voice" | "way" | "onWay" | "autoplay"> & {
	card: BlockCard;
	onHeard(seconds: number): void;
	onAnswer(got: boolean, seconds: number): void;
	onSoundsWrong(): void;
};

function OneCard(props: CardProps) {
	const { course, card, voice, way, onWay, autoplay, onHeard, onAnswer, onSoundsWrong } = props;
	const { sentence } = card;
	const [shown, setShown] = useState(card.hear);
	const [recording, setRecording] = useState<Int16Array | null>(null);
	/** What the server made of it. It may come late, or never, and nothing waits for it. */
	const [mirror, setMirror] = useState<string | null>(null);
	const from = useRef(performance.now());
	const mic = useMic({
		onSound(samples) {
			setRecording(samples);
			setShown(true);
			void hear(course.id, samples).then((answer) => {
				if (typeof answer !== "string") setMirror(answer.text);
			});
		},
		onProblem(problem) {
			if (problem !== "no-sound" && problem !== "interrupted") onWay("aloud");
		},
	});
	const busy = mic.phase !== "ready";

	const seconds = () => Math.min(MOST_SECONDS, (performance.now() - from.current) / 1000);
	const [, english = sentence.en, hint] = sentence.en.match(/^(.*?)\s*\((.*)\)$/) ?? [];
	const quiet = way === "quiet";

	if (!shown)
		return (
			<>
				<p className="text-lg text-quiet">Say this in {course.language}</p>
				<Title className="mt-2 text-3xl leading-tight font-bold">
					{english}
					{hint && <span className="mt-1 block text-lg font-medium text-quiet">({hint})</span>}
				</Title>
				<div className="mt-auto flex flex-col items-center gap-2 pt-8">
					{way === "mic" ? (
						<Mic mic={mic} />
					) : (
						<p className="mb-3 text-center text-lg text-quiet">
							{quiet ? "Whisper it, or just move your lips." : "Say it out loud."}
						</p>
					)}
					<Button
						look={way === "mic" ? "other" : "main"}
						disabled={busy}
						onClick={() => {
							if (autoplay) voice.say(sentence.text);
							setShown(true);
						}}
					>
						Show me
					</Button>
					<WayButton {...{ course, way, onWay }} disabled={busy} />
				</div>
			</>
		);

	return (
		<>
			<p className="text-lg text-quiet">
				{card.hear
					? `New. ${autoplay ? "Listen" : "Read it"}, then ${quiet ? "whisper it" : "say it out loud"}.`
					: sentence.en}
			</p>
			<Card className="mt-3 space-y-3">
				{(sentence.forms ?? [sentence.text]).map((text, i) => {
					const Line = i ? "p" : Title;
					return (
						<div key={text} className="flex flex-wrap items-center gap-x-4 gap-y-2">
							<Line
								lang={course.id}
								className={`min-w-0 flex-1 basis-36 text-2xl leading-snug wrap-break-word min-[360px]:text-3xl ${foreign}`}
							>
								{text}
							</Line>
							<PlayButton label={`Hear “${text}”`} onClick={() => voice.say(text)} />
						</div>
					);
				})}
				{sentence.forms && <p className="text-quiet">It depends on who speaks.</p>}
			</Card>
			{card.hear && <p className="mt-3 text-xl">{sentence.en}</p>}
			{voice.problem && (
				<p role="status" className="mt-3 text-quiet">
					{voice.problem}
				</p>
			)}
			{sentence.note && <p className="mt-3">{sentence.note}</p>}
			{!card.hear && sentence.accept.length > 0 && (
				<div className="mt-3">
					<p className="text-quiet">Also right</p>
					<ul lang={course.id}>
						{sentence.accept.map((text) => (
							<li key={text} className="text-lg">
								{text}
							</li>
						))}
					</ul>
				</div>
			)}
			{recording && (
				<Card className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 bg-transparent">
					<div className="min-w-0 flex-1 basis-36" aria-live="polite">
						{mirror === null ? (
							<p className="text-quiet">Your recording</p>
						) : (
							<>
								<h2 className="text-[0.95rem] font-semibold text-quiet">What I heard</h2>
								<p lang={mirror ? course.id : undefined} className="text-xl">
									{mirror || "Nothing"}
								</p>
								<p className="mt-1 text-[0.95rem] text-quiet">
									I can be wrong. Trust your own ears.
								</p>
							</>
						)}
					</div>
					<PlayButton
						label="Play my recording"
						caption="You"
						onClick={() => void playFile(recording).catch(() => {})}
					/>
				</Card>
			)}
			<div className="mt-auto flex flex-col items-center gap-2 pt-8">
				{card.hear ? (
					<>
						<Button onClick={() => onHeard(seconds())}>Next</Button>
						<WayButton {...{ course, way, onWay }} />
					</>
				) : (
					<>
						<p className="text-lg font-semibold">Did you say it?</p>
						<div className="flex w-full flex-wrap gap-3 *:w-auto! *:flex-1 *:basis-28">
							<Button look="other" onClick={() => onAnswer(false, seconds())}>
								Not yet
							</Button>
							<Button onClick={() => onAnswer(true, seconds())}>Got it</Button>
						</div>
					</>
				)}
				<TextButton className="px-4 text-quiet!" onClick={onSoundsWrong}>
					Sounds wrong
				</TextButton>
			</div>
		</>
	);
}

type WayProps = Pick<Props, "course" | "way" | "onWay"> & { disabled?: boolean };

function WayButton({ course, way, onWay, disabled }: WayProps) {
	const [label, next]: [string, Way] =
		way === "quiet"
			? ["I can say it out loud now", course.speechModel ? "mic" : "aloud"]
			: ["I can’t talk now", "quiet"];
	return (
		<>
			{way === "aloud" && course.speechModel && (
				<p className="text-center text-quiet">
					The microphone didn’t open, so just say it.{" "}
					<TextButton onClick={() => onWay("mic")}>Try it again</TextButton>
				</p>
			)}
			<TextButton className="px-4" disabled={disabled} onClick={() => onWay(next)}>
				{label}
			</TextButton>
		</>
	);
}

function VoiceButton({ on, onChange }: { on: boolean; onChange(on: boolean): void }) {
	return (
		<button
			type="button"
			aria-label="The voice starts by itself"
			aria-pressed={on}
			onClick={() => onChange(!on)}
			className={`-mr-2 flex size-11 items-center justify-center rounded-full ${on ? "text-accent" : "text-quiet"}`}
		>
			<svg
				viewBox="0 0 24 24"
				className="size-7"
				fill="none"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
				aria-hidden="true"
			>
				<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
				<path
					d={on ? "M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11" : "m16 9.5 5 5m0-5-5 5"}
				/>
			</svg>
		</button>
	);
}
