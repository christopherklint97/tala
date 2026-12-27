import { useState } from "react";
import type { Course } from "../shared/course.ts";
import type { CheckResults } from "./checks.ts";
import { KeepRecordings } from "./KeepRecordings.tsx";
import { playFile } from "./playback.ts";
import { report } from "./report.ts";
import {
	ENOUGH_PERCENT,
	ENOUGH_SENTENCES,
	type Line,
	type Score,
	seconds,
	verdict,
} from "./score.ts";
import { Button, PlayButton, Problem, TextButton } from "./ui.tsx";
import type { Keeping, Takes } from "./useKeeping.ts";

type Props = {
	course: Course;
	total: number;
	score: Score;
	checks: CheckResults;
	takes: Takes;
	keeping: Keeping;
	onChecks(): void;
	onRestart(): void;
};

const VERDICT = {
	good: "That is enough to build speaking exercises on.",
	poor: `That is under ${ENOUGH_PERCENT}%, so it would mislead you too often.`,
	unknown: `Say at least ${ENOUGH_SENTENCES} well before this means anything.`,
};

export function Results(props: Props) {
	const { course, total, score: s, checks, takes, keeping, onChecks, onRestart } = props;
	const [copied, setCopied] = useState<"yes" | "no">();
	const day = new Date().toLocaleDateString("en-GB", { dateStyle: "long" });
	const text = report(course, total, s, checks, day);
	const well = s.lines.filter((l) => l.answer.said === "well");

	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
			setCopied("yes");
		} catch {
			setCopied("no");
		}
	}

	return (
		<>
			<p className="font-semibold text-quiet">Tala, {course.name}</p>
			<h1 className="mt-2 font-serif text-3xl font-semibold">
				{s.well
					? `It understood ${s.right} of the ${s.well} you said well`
					: "You marked none as said well"}
			</h1>
			<p className="mt-2 text-lg">{VERDICT[verdict(s)]}</p>
			<p className="mt-2 text-quiet">
				Twenty sentences and your own ears are a small test. It says if this is useful, not how good
				your pronunciation is.
			</p>

			<dl className="mt-5 divide-y divide-line border-y border-line">
				<Fact name="Exactly right" value={s.same} />
				<Fact
					name="Right, small differences"
					note="Accents, punctuation, capitals"
					value={s.small}
				/>
				<Fact name="Heard something else" value={s.well - s.right} />
				<Fact name="You said it wrong" note="Not counted above" value={s.wrong} />
				{s.skipped > 0 && <Fact name="Skipped" value={s.skipped} />}
				<Fact
					name="Usual time"
					note={`At most ${seconds(s.longestMs)}`}
					value={seconds(s.typicalMs)}
				/>
			</dl>

			<div className="mt-6 space-y-3">
				<Button onClick={copy}>{copied === "yes" ? "Copied" : "Copy the result"}</Button>
				<Button look="other" onClick={onChecks}>
					Four questions about this phone
				</Button>
			</div>
			{copied === "no" && (
				<div className="mt-4">
					<Problem>Copying didn’t work. Hold a finger on the text and choose Select All.</Problem>
					<pre className="mt-2 rounded-2xl border border-line p-3 text-sm whitespace-pre-wrap select-all">
						{text}
					</pre>
				</div>
			)}

			<div className="mt-6">
				<KeepRecordings keeping={keeping} />
			</div>

			<Group
				title="Heard something else"
				lines={well.filter((l) => l.match === "different")}
				{...{ course, takes }}
			/>
			<Group
				title="Small differences"
				lines={well.filter((l) => l.match === "small")}
				{...{ course, takes }}
			/>
			<Group
				title="You said it wrong"
				lines={s.lines.filter((l) => l.answer.said === "wrong")}
				{...{ course, takes }}
			/>
			<TextButton className="mt-6 text-center" onClick={onRestart}>
				Start again from the first sentence
			</TextButton>
		</>
	);
}

function Fact({ name, note, value }: { name: string; note?: string; value: number | string }) {
	return (
		<div className="flex items-center justify-between gap-4 py-2.5">
			<dt>
				{name}
				{note && <span className="block text-[0.95rem] text-quiet">{note}</span>}
			</dt>
			<dd className="flex-none text-xl font-bold tabular-nums">{value}</dd>
		</div>
	);
}

type GroupProps = { title: string; lines: Line[]; course: Course; takes: Takes };

function Group({ title, lines, course, takes }: GroupProps) {
	if (!lines.length) return null;
	return (
		<section className="mt-6">
			<h2 className="text-lg font-bold">{title}</h2>
			<ul className="mt-1 divide-y divide-line">
				{lines.map(({ number, sentence, answer }) => {
					const take = takes.get(number);
					return (
						<li key={number} className="flex items-center gap-4 py-3">
							<div className="flex-1">
								<p lang={course.id} className="font-serif text-lg font-semibold text-foreign">
									{sentence.text}
								</p>
								<p className="text-quiet">
									Heard: <span lang={course.id}>{answer.heard || "nothing"}</span>
								</p>
							</div>
							{take && (
								<PlayButton
									label={`Play my recording of sentence ${number}`}
									onClick={() => void playFile(take.samples).catch(() => {})}
								/>
							)}
						</li>
					);
				})}
			</ul>
		</section>
	);
}
