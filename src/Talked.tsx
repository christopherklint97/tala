import { useState } from "react";
import type { NewEvent } from "../shared/event.ts";
import type { OpenCourse } from "./course.ts";
import { Button, Screen, TextArea, Title } from "./ui.tsx";

type Props = { course: OpenCourse; add(event: NewEvent): string; onClose(): void };

/** The one question after a talk. */
export function Talked({ course, add, onClose }: Props) {
	const [en, setEn] = useState("");
	const [text, setText] = useState("");
	const wanted = en.trim();

	function save() {
		if (wanted) {
			const id = add({ type: "note", en: wanted });
			if (text.trim()) add({ type: "own", sentence: id, en: wanted, text: text.trim() });
		}
		onClose();
	}
	return (
		<Screen>
			<Title className="mt-10 text-3xl leading-tight font-bold">
				What did you want to say, but couldn’t?
			</Title>
			<p className="mt-2 text-lg text-quiet">One thing, in English. It comes back tomorrow.</p>
			<div className="mt-5 space-y-5">
				<TextArea label="I wanted to say" value={en} onText={setEn} />
				{wanted && (
					<TextArea
						label={`In ${course.language}, if somebody told you`}
						lang={course.id}
						value={text}
						onText={setText}
					/>
				)}
			</div>
			<div className="mt-auto pt-8">
				<Button onClick={save}>{wanted ? "Save" : "Nothing this time"}</Button>
			</div>
		</Screen>
	);
}
