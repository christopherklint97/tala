import type { ReactNode } from "react";
import type { Sentence } from "../shared/course.ts";
import type { NewEvent } from "../shared/event.ts";
import type { OpenCourse } from "./course.ts";
import { dayName } from "./learn/day.ts";
import type { Progress } from "./learn/progress.ts";
import { openStories, sentencesBefore } from "./learn/story.ts";
import type { Snapshot } from "./store.ts";
import { Card, foreign, PlayButton, Problem, Screen, TextButton, Title } from "./ui.tsx";
import type { Voice } from "./useVoice.ts";

type Props = {
	course: OpenCourse;
	p: Progress;
	saved: Snapshot;
	voice: Voice;
	add(event: NewEvent): void;
	onGo(place: string): void;
	onClose(): void;
};

export function CoursePage({ course, p, saved, voice, add, onGo, onClose }: Props) {
	const outside = course.outsideCourse;
	const started = [...p.sentences.values()].filter(({ id }) => p.known.has(id));
	const own = p.own.filter(({ id }) => p.sentences.has(id));
	const canSay = (sentence: Sentence) => p.known.get(sentence.id)?.canSay === true;
	const topicName = (id: string | null) =>
		course.topics.find((topic) => topic.id === id)?.name ?? "A talk";
	const topics = course.topics
		.map(({ id, name }) => ({ id, name, all: started.filter(({ topic }) => topic === id) }))
		.filter(({ all }) => all.length);

	const stories = openStories(course, p);
	const nextStory = course.stories.find((story) => !stories.includes(story));
	const before = nextStory ? sentencesBefore(course, p, nextStory) : 0;

	const row = (sentence: Sentence, more?: ReactNode) => (
		<li
			key={sentence.id}
			className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line py-3"
		>
			<div className="min-w-0 flex-1 basis-36">
				<p lang={course.id} className={`text-lg leading-snug wrap-break-word ${foreign}`}>
					{sentence.forms?.join(" / ") ?? sentence.text}
				</p>
				<p className="wrap-break-word text-quiet">{sentence.en}</p>
				{more}
			</div>
			<PlayButton label={`Hear “${sentence.text}”`} onClick={() => voice.say(sentence.text)} />
		</li>
	);

	return (
		<Screen>
			<TextButton className="self-start text-left" onClick={onClose}>
				Back
			</TextButton>
			<Title className="mt-2 text-3xl font-bold">{course.name}</Title>
			{voice.problem && (
				<p role="status" className="mt-2 text-quiet">
					{voice.problem}
				</p>
			)}

			<Section title="What you can say">
				<p className="text-quiet">
					{started.some(canSay)
						? "Sentences you said right on a later day than the first."
						: "A sentence comes here when you say it right on a later day than the first."}
				</p>
				{topics.map(({ id, name, all }) => {
					const can = all.filter(canSay);
					const learning = all.filter((sentence) => !canSay(sentence));
					return (
						<Fold
							key={id}
							title={name}
							line={`${can.length} you can say${learning.length ? `, ${learning.length} you’re learning` : ""}`}
						>
							<ul>{can.map((sentence) => row(sentence))}</ul>
							{learning.length > 0 && (
								<>
									<h3 className="border-t border-line pt-3 pb-1 font-semibold text-quiet">
										Still learning
									</h3>
									<ul>{learning.map((sentence) => row(sentence))}</ul>
								</>
							)}
						</Fold>
					);
				})}
				{own.length + p.notes.length > 0 && (
					<Fold
						title="Your own sentences"
						line={`${own.length} with ${course.language} words${p.notes.length ? `, ${p.notes.length} without` : ""}`}
					>
						<ul>
							{p.notes.map((note) => (
								<li key={note.id} className="border-t border-line py-3">
									<p className="wrap-break-word">“{note.en}”</p>
									<TextButton
										aria-label={`Write how to say “${note.en}”`}
										onClick={() => onGo(`write/${note.id}`)}
									>
										Write how to say it
									</TextButton>
								</li>
							))}
							{own.map((sentence) =>
								row(
									sentence,
									<TextButton
										aria-label={`Change “${sentence.text}”`}
										onClick={() => onGo(`write/${sentence.id}`)}
									>
										Change
									</TextButton>,
								),
							)}
						</ul>
					</Fold>
				)}
			</Section>

			{course.stories.length > 0 && (
				<Section title="Stories">
					{stories.length > 0 && (
						<Card className="py-0!">
							<ul>
								{stories.map(({ id, title, titleEn }) => (
									<li key={id} className="border-t border-line first:border-t-0">
										<button
											type="button"
											onClick={() => onGo(`story/${id}`)}
											className="min-h-11 w-full py-3 text-left"
										>
											<span lang={course.id} className={`block text-lg ${foreign}`}>
												{title}
											</span>
											<span className="text-quiet">
												{titleEn}
												{p.reads.has(id) ? "" : " · New"}
											</span>
										</button>
									</li>
								))}
							</ul>
						</Card>
					)}
					{nextStory && (
						<p className="mt-3 text-quiet">
							{stories.length ? "The next one" : "The first one"} opens after {before} more{" "}
							{before === 1 ? "sentence" : "sentences"}.
						</p>
					)}
				</Section>
			)}

			<Section title="Your talks">
				{p.talks[0] && (
					<Fold
						title={`${p.talks.length} ${p.talks.length === 1 ? "talk" : "talks"}`}
						line={`The last one: ${dayName(p.talks[0].day, p.today)}`}
					>
						<ul>
							{p.talks.map((talk) => (
								<li key={talk.id} className="border-t border-line py-3">
									{topicName(talk.topic)}
									<span className="block text-quiet">{dayName(talk.day, p.today)}</span>
								</li>
							))}
						</ul>
					</Fold>
				)}
				<TextButton className="mt-1" onClick={() => onGo("talk")}>
					Prepare a talk
				</TextButton>
			</Section>

			{outside && (
				<Section title={outside.name}>
					<label className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
						The last track you finished
						<select
							value={p.track}
							onChange={(event) =>
								add({ type: "track", number: Number(event.target.value), done: false })
							}
							className="min-h-12 rounded-2xl border-2 border-line bg-card px-4 text-lg"
						>
							{[...Array(outside.tracks + 1).keys()].map((number) => (
								<option key={number} value={number}>
									{number || "None"}
								</option>
							))}
						</select>
					</label>
				</Section>
			)}

			{p.out.length > 0 && (
				<Section title="Taken out of practice">
					<ul>
						{p.out.map((sentence) =>
							row(
								sentence,
								<TextButton
									aria-label={`Put back “${sentence.text}”`}
									onClick={() => add({ type: "out", sentence: sentence.id, out: false })}
								>
									Put back
								</TextButton>,
							),
						)}
					</ul>
				</Section>
			)}

			<Section title="About">
				<p>{course.about}</p>
				{saved.notSaved ? (
					<Problem>This phone can’t save anything now. Is it full?</Problem>
				) : (
					<p className="mt-3">
						{saved.unsent
							? "Saved on this phone. The rest goes to your home server when it answers."
							: "Saved on this phone and on your home server."}
					</p>
				)}
				{course.speechModel && (
					<TextButton className="mt-2" onClick={() => onGo("speech-test")}>
						Test how well it hears you
					</TextButton>
				)}
			</Section>
		</Screen>
	);
}

function Section({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="mt-8">
			<h2 className="mb-2 text-xl font-bold">{title}</h2>
			{children}
		</section>
	);
}

function Fold({ title, line, children }: { title: string; line: string; children: ReactNode }) {
	return (
		<Card className="mt-3 py-2!">
			<details>
				<summary className="min-h-11 cursor-pointer py-2 text-lg font-semibold">
					{title}
					<span className="block font-normal text-quiet">{line}</span>
				</summary>
				{children}
			</details>
		</Card>
	);
}
