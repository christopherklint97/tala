import type { NewEvent } from "../shared/event.ts";
import type { OpenCourse } from "./course.ts";
import { cardsOf } from "./learn/block.ts";
import { dayName, momentOf } from "./learn/day.ts";
import { GOAL_MINUTES, goalReached, type Say, type Step } from "./learn/next.ts";
import { type Progress, TALK_MINUTES } from "./learn/progress.ts";
import type { Snapshot } from "./store.ts";
import { Button, Card, Problem, Screen, TextButton, Title } from "./ui.tsx";
import type { Voice } from "./useVoice.ts";

type Props = {
	course: OpenCourse;
	p: Progress;
	step: Step;
	saved: Snapshot;
	voice: Voice;
	/** Whether the voice starts by itself. */
	autoplay: boolean;
	add(event: NewEvent): void;
	onGo(place: string): void;
};

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (parts: (string | false)[]) => parts.filter(Boolean).join(", ");

/** The plain facts of the day so far. */
function did(p: Progress): string {
	const said = p.triedToday.got + p.triedToday.notYet;
	const talks = p.talks.filter((talk) => talk.day >= p.today).length;
	return list([
		said > 0 && count(said, "sentence") + (p.newToday ? ` (${p.newToday} new)` : ""),
		p.readsToday > 0 && count(p.readsToday, "story", "stories"),
		p.tracksToday > 0 && count(p.tracksToday, "track"),
		talks > 0 && count(talks, "talk"),
	]);
}

function sayCard({ why, review, fresh }: Say): { title: string; line: string } {
	const news = fresh.length > 0 && count(fresh.length, "new sentence");
	const again = review.length > 0 && count(review.length, "sentence");
	switch (why) {
		case "first":
			return {
				title: "Your first sentences",
				line: "Hear them, then say them. A whisper is enough.",
			};
		case "back":
			return { title: "Good to see you", line: `Start with ${again} you knew.` };
		case "own":
			return {
				title: "Your own sentences",
				line: list([`${fresh.length} you saved`, again && `${again} again`]),
			};
		case "due":
			return {
				title: "Say it again",
				line: `${again}, before you forget ${review.length === 1 ? "it" : "them"}.`,
			};
		case "new":
			return { title: "Something new", line: list([news, again && `${again} again`]) };
		case "ahead":
			return { title: "A few more", line: `${again}, a little early.` };
	}
}

/** A card takes about fifteen seconds. */
const minutesOf = (say: Say) => Math.max(1, Math.round(cardsOf(say).length / 4));

export function Today({ course, p, step, saved, voice, autoplay, add, onGo }: Props) {
	const done = did(p);
	const enough = goalReached(p);
	const start = enough || done ? "Keep going" : "Start";
	const outside = course.outsideCourse;
	const topic = step.do === "talk" && course.topics.find(({ id }) => id === step.topic)?.name;

	return (
		<Screen>
			<Title>Today</Title>
			<p className="text-lg text-quiet">
				{momentOf(p.today).toLocaleDateString("en-GB", {
					timeZone: "UTC",
					weekday: "long",
					day: "numeric",
					month: "long",
				})}
			</p>
			{saved.notSaved && (
				<div className="mt-4">
					<Problem>This phone can’t save anything now. Is it full?</Problem>
				</div>
			)}

			{done && (
				<div className="mt-6">
					<p className="text-lg">
						So far: {done}. About {count(Math.max(1, Math.round(p.minutesToday)), "minute")}.
					</p>
					{enough && step.do !== "nothing" && (
						<p className="mt-1 text-lg font-semibold">
							That’s your {GOAL_MINUTES} minutes for today. Stop here, or keep going.
						</p>
					)}
				</div>
			)}

			<div className="mt-auto pt-8">
				<Card className="py-6">
					{step.do === "say" && (
						<NextUp {...sayCard(step)} minutes={minutesOf(step)} sound={autoplay}>
							<Button
								onClick={() => {
									onGo("practice");
									const first = cardsOf(step)[0];
									if (first?.hear && autoplay) voice.say(first.sentence.text);
								}}
							>
								{start}
							</Button>
						</NextUp>
					)}
					{step.do === "note" && (
						<NextUp
							title="What you wanted to say"
							line={`${dayName(step.note.day, p.today)}: “${step.note.en}”`}
							minutes={1}
						>
							<Button onClick={() => onGo(`note/${step.note.id}`)}>{start}</Button>
						</NextUp>
					)}
					{step.do === "read" && (
						<NextUp
							title={`A story: ${step.story.titleEn}`}
							line={
								step.again
									? "You have read it. Now try to follow it by ear."
									: "Read it and hear it at the same time."
							}
							minutes={Math.max(1, Math.round(step.story.lines.length / 5))}
							sound
						>
							<Button onClick={() => onGo(`story/${step.story.id}`)}>{start}</Button>
							<TextButton className="w-full" onClick={() => add({ type: "later", what: "story" })}>
								Something else instead
							</TextButton>
						</NextUp>
					)}
					{step.do === "track" && outside && (
						<NextUp
							title={`${outside.name}, track ${step.number}`}
							line={`A free course that explains ${course.language}. Listen there, then come back.`}
							minutes={outside.minutes}
							sound
						>
							<a
								href={outside.link}
								target="_blank"
								rel="noreferrer"
								className="flex min-h-14 w-full items-center justify-center rounded-full bg-accent px-3 py-2 text-center text-lg leading-tight font-bold text-accent-ink"
							>
								Open {outside.name}
							</a>
							<Button
								look="other"
								onClick={() => add({ type: "track", number: step.number, done: true })}
							>
								I finished track {step.number}
							</Button>
							<TextButton className="w-full" onClick={() => add({ type: "later", what: "track" })}>
								Something else instead
							</TextButton>
						</NextUp>
					)}
					{step.do === "talk" && (
						<NextUp
							title={`A talk: ${topic}`}
							line="Three things to say and one to ask, with a real person."
							minutes={TALK_MINUTES}
						>
							<Button onClick={() => onGo("talk")}>{start}</Button>
							<TextButton className="w-full" onClick={() => add({ type: "later", what: "talk" })}>
								Not today
							</TextButton>
						</NextUp>
					)}
					{step.do === "nothing" && (
						<>
							<h2 className="text-2xl font-bold">That’s everything for today</h2>
							<p className="mt-1 text-lg text-quiet">
								The next sentences come back tomorrow or later.
							</p>
						</>
					)}
				</Card>
				<TextButton className="mt-3 w-full" onClick={() => onGo("course")}>
					{course.name}: what you can say
				</TextButton>
			</div>
		</Screen>
	);
}

type NextProps = {
	title: string;
	line: string;
	minutes: number;
	/** Something will sound, so this is the moment to find the headphones. */
	sound?: boolean;
	children: React.ReactNode;
};

function NextUp({ title, line, minutes, sound, children }: NextProps) {
	return (
		<>
			<h2 className="text-2xl font-bold text-balance">{title}</h2>
			<p className="mt-1 text-lg text-quiet">{line}</p>
			<p className="text-lg text-quiet">
				About {count(minutes, "minute")}
				{sound && ", with headphones if somebody is near"}
			</p>
			<div className="mt-5 space-y-3">{children}</div>
		</>
	);
}
