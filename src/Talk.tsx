import { useState } from "react";
import type { Sentence } from "../shared/course.ts";
import type { NewEvent } from "../shared/event.ts";
import type { OpenCourse } from "./course.ts";
import type { Progress } from "./learn/progress.ts";
import { prepareTalk, talkTopic } from "./learn/talk.ts";
import { Button, Card, foreign, PlayButton, Screen, TextButton, Title } from "./ui.tsx";
import type { Voice } from "./useVoice.ts";

type Props = {
	course: OpenCourse;
	p: Progress;
	voice: Voice;
	add(event: NewEvent): void;
	onClose(): void;
	onTalked(): void;
};

/** What to bring to a talk. After this the phone goes away. */
export function Talk({ course, p, voice, add, onClose, onTalked }: Props) {
	const [topic] = useState(() => talkTopic(course, p));
	const [turn, setTurn] = useState(0);
	const ready = topic === null ? null : prepareTalk(course, p, topic, turn);
	const note = p.notes[0];

	function talked() {
		const sentences = ready ? [...ready.tell, ready.ask].map(({ id }) => id) : [];
		add({ type: "talk", topic, sentences });
		onTalked();
	}

	const row = (sentence: Sentence) => (
		<li key={sentence.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
			<div className="min-w-0 flex-1 basis-36">
				<p lang={course.id} className={`text-xl leading-snug wrap-break-word ${foreign}`}>
					{sentence.forms?.join(" / ") ?? sentence.text}
				</p>
				<p className="text-quiet">{sentence.en}</p>
			</div>
			<PlayButton label={`Hear “${sentence.text}”`} onClick={() => voice.say(sentence.text)} />
		</li>
	);

	return (
		<Screen>
			<TextButton className="self-start text-left" onClick={onClose}>
				Back
			</TextButton>
			<Title className="mt-2 text-3xl font-bold">
				{topic === null ? "A talk" : course.topics.find(({ id }) => id === topic)?.name}
			</Title>
			{ready ? (
				<>
					<Card className="mt-4">
						<h2 className="font-semibold text-quiet">Say</h2>
						<ul>{ready.tell.map(row)}</ul>
						<h2 className="mt-3 font-semibold text-quiet">Then ask</h2>
						<ul>{row(ready.ask)}</ul>
						{ready.rescue && (
							<>
								<h2 className="mt-3 font-semibold text-quiet">If you get stuck</h2>
								<ul>{row(ready.rescue)}</ul>
							</>
						)}
					</Card>
					<TextButton className="mt-1 self-center px-4" onClick={() => setTurn(turn + 1)}>
						Pick others
					</TextButton>
				</>
			) : (
				<p className="mt-4 text-lg">
					Use what you have. The app picks sentences for you when you can say enough of them.
				</p>
			)}
			{voice.problem && (
				<p role="status" className="mt-2 text-quiet">
					{voice.problem}
				</p>
			)}
			{note && (
				<p className="mt-3">
					Ask them how to say: <span className="font-semibold">“{note.en}”</span>
				</p>
			)}
			<p className="mt-3 text-quiet">
				Look once, put the phone away and talk. Nobody around? Send a voice message, or say it to
				yourself.
			</p>
			<div className="mt-auto pt-6">
				<Button onClick={talked}>I had the talk</Button>
			</div>
		</Screen>
	);
}
