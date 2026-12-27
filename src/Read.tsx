import { useEffect, useRef, useState } from "react";
import type { NewEvent } from "../shared/event.ts";
import type { OpenCourse, OpenStory } from "./course.ts";
import type { Progress } from "./learn/progress.ts";
import { Button, foreign, Screen, TextButton, Title } from "./ui.tsx";
import { useStory } from "./useStory.ts";

type Props = {
	course: OpenCourse;
	p: Progress;
	story: OpenStory;
	add(event: NewEvent): void;
	onClose(): void;
};

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");

/** A story to read and hear at the same time. */
export function Read({ course, p, story, add, onClose }: Props) {
	const { id, title, titleEn, words, lines, seconds } = story;
	const sound = useStory(story);
	const [hidden, setHidden] = useState(() => p.reads.has(id));
	const [slow, setSlow] = useState(false);
	/** The line that shows what it means. */
	const [open, setOpen] = useState<number | null>(null);
	const from = useRef(performance.now());
	const current = useRef<HTMLLIElement>(null);

	const { playing, line } = sound;
	useEffect(() => {
		if (playing && line !== null)
			current.current?.scrollIntoView({ block: "center", behavior: "smooth" });
	}, [playing, line]);

	function done() {
		// Somebody who left it open for an hour wasn't reading for an hour.
		const most = 4 * seconds + 60;
		const spent = Math.min(most, (performance.now() - from.current) / 1000);
		add({ type: "read", story: id, seconds: Math.round(spent) });
		onClose();
	}

	const inCourse = new Set(course.sentences.map(({ text }) => plain(text)));
	function practise(index: number) {
		const chosen = lines[index];
		if (!chosen || inCourse.has(plain(chosen.text))) return null;
		// The same line may be in another story, or in the learner's own sentences.
		const same = p.own.find(({ text }) => plain(text) === plain(chosen.text));
		const sentence = same?.id ?? `${id}-${index + 1}`;
		if (p.known.has(sentence)) return <p>In your practice.</p>;
		if (p.sentences.has(sentence))
			return (
				<p className="flex flex-wrap items-center gap-x-4">
					In your practice from tomorrow.
					<TextButton onClick={() => add({ type: "out", sentence, out: true })}>Undo</TextButton>
				</p>
			);
		return (
			<TextButton
				onClick={() => {
					const { en, text } = chosen;
					if (same) add({ type: "out", sentence, out: false });
					else add({ type: "own", sentence, en, text });
				}}
			>
				Practise this
			</TextButton>
		);
	}

	return (
		<Screen>
			<TextButton className="self-start text-left" onClick={onClose}>
				Back
			</TextButton>
			<Title lang={course.id} className={`mt-2 text-3xl leading-tight ${foreign}`}>
				{title}
			</Title>
			<p className="text-lg text-quiet">{titleEn}</p>
			{words.length > 0 && (
				<dl className="mt-4">
					{words.map(({ text, en }) => (
						<div key={text} className="flex flex-wrap gap-x-3 text-lg">
							<dt lang={course.id} className={foreign}>
								{text}
							</dt>
							<dd className="text-quiet">{en}</dd>
						</div>
					))}
				</dl>
			)}

			{hidden ? (
				<div className="my-auto py-10 text-center">
					<p className="text-xl">
						{p.reads.has(id) && "You have read this one. "}Try to follow it by ear.
					</p>
					<TextButton className="mt-2 px-4" onClick={() => setHidden(false)}>
						Show the text
					</TextButton>
				</div>
			) : (
				<ol className="mt-4 mb-6 space-y-1">
					{lines.map(({ who, text, en }, i) => {
						const isNow = line === i;
						return (
							<li
								// biome-ignore lint/suspicious/noArrayIndexKey: the lines of a story never move
								key={i}
								ref={isNow ? current : null}
								className={`-mx-3 rounded-2xl px-3 ${isNow ? "bg-accent-soft" : ""}`}
							>
								<button
									type="button"
									aria-expanded={open === i}
									onClick={() => {
										setOpen(i);
										sound.playLine(i);
									}}
									className="block min-h-11 w-full py-2 text-left"
								>
									{who && who !== lines[i - 1]?.who && (
										<span className="block text-sm font-semibold text-quiet">{who}</span>
									)}
									<span lang={course.id} className={`text-2xl leading-snug ${foreign}`}>
										{text}
									</span>
								</button>
								{open === i && (
									<div className="pb-2">
										<p className="text-lg">{en}</p>
										{practise(i)}
									</div>
								)}
							</li>
						);
					})}
				</ol>
			)}

			<div className="sticky bottom-0 mt-auto -mb-[max(1.25rem,env(safe-area-inset-bottom))] bg-page pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
				{sound.failed && (
					<p role="status" className="mb-2 text-quiet">
						The sound didn’t start. Tap Play to try again.
					</p>
				)}
				{!hidden && open === null && (
					<p className="mb-2 text-quiet">Tap a line to hear it alone and see what it means.</p>
				)}
				<div className="flex flex-wrap gap-3 *:w-auto! *:flex-1 *:basis-28">
					<Button onClick={sound.toggle}>{playing ? "Pause" : "Play"}</Button>
					<Button look="other" onClick={done}>
						Done
					</Button>
				</div>
				<div className="mt-1 flex flex-wrap justify-between gap-x-4">
					<TextButton
						aria-pressed={slow}
						onClick={() => {
							setSlow(!slow);
							sound.setSlow(!slow);
						}}
					>
						{slow ? "Normal speed" : "Slower"}
					</TextButton>
					{!hidden && <TextButton onClick={() => setHidden(true)}>Hide the text</TextButton>}
				</div>
			</div>
		</Screen>
	);
}
