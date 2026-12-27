import { useState } from "react";
import type { NewEvent } from "../shared/event.ts";
import type { OpenCourse } from "./course.ts";
import type { Progress } from "./learn/progress.ts";
import { Button, Screen, TextArea, TextButton, Title } from "./ui.tsx";

type Props = {
	course: OpenCourse;
	p: Progress;
	/** Of a note without its words yet, or of a sentence of their own. */
	id: string;
	add(event: NewEvent): void;
	onClose(): void;
};

/** Gives a note its words, so that it becomes a sentence of their own, or changes one. */
export function Write({ course, p, id, add, onClose }: Props) {
	const [note] = useState(() => p.notes.find((note) => note.id === id));
	const own = p.own.find((sentence) => sentence.id === id);
	const [en, setEn] = useState(own?.en ?? note?.en ?? "");
	const [text, setText] = useState(own?.text ?? "");
	const complete = en.trim() !== "" && text.trim() !== "";

	return (
		<Screen>
			<TextButton className="self-start text-left" onClick={onClose}>
				Back
			</TextButton>
			<Title className="mt-2 text-3xl leading-tight font-bold">
				{note ? "What you wanted to say" : "Your own sentence"}
			</Title>
			{note && (
				<p className="mt-2 text-lg text-quiet">
					Do you know how to say it now? Then it joins your practice. Ask somebody who speaks{" "}
					{course.language} if you can.
				</p>
			)}
			<div className="mt-5 space-y-5">
				<TextArea label="In English" value={en} onText={setEn} />
				<TextArea label={`In ${course.language}`} lang={course.id} value={text} onText={setText} />
			</div>
			<div className="mt-auto space-y-3 pt-8">
				<Button
					disabled={!complete}
					onClick={() => {
						add({ type: "own", sentence: id, en: en.trim(), text: text.trim() });
						onClose();
					}}
				>
					Save
				</Button>
				{note && (
					<TextButton
						className="w-full"
						onClick={() => {
							add({ type: "later", what: id });
							onClose();
						}}
					>
						I don’t know yet
					</TextButton>
				)}
			</div>
		</Screen>
	);
}
