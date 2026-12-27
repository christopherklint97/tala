import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CHECKS, type CheckId } from "./checks.ts";
import type { OpenCourse } from "./course.ts";
import { KeepRecordings } from "./KeepRecordings.tsx";
import { PhoneChecks } from "./PhoneChecks.tsx";
import { Results } from "./Results.tsx";
import { SayIt } from "./SayIt.tsx";
import { load, save } from "./saved.ts";
import { type Answer, score } from "./score.ts";
import { Button, Screen, TextButton } from "./ui.tsx";
import { type Takes, useKeeping } from "./useKeeping.ts";

type Place = "start" | "test" | "checks";

const sentences = (course: OpenCourse) => course.test.map(({ text }) => text);

export function SpeechTest({ course, onClose }: { course: OpenCourse; onClose(): void }) {
	const total = course.test.length;
	const [saved, setSaved] = useState(() => load(course.id, sentences(course)));
	const [takes, setTakes] = useState<Takes>(new Map());
	const [place, setPlace] = useState<Place>("start");
	const top = useRef<HTMLDivElement>(null);

	useEffect(() => save(course.id, sentences(course), saved), [course, saved]);
	const setKeep = useCallback((keep: boolean) => setSaved((s) => ({ ...s, keep })), []);
	const keeping = useKeeping(course.id, takes, saved.keep, setKeep);

	const { answers, checks } = saved;
	const index = answers.indexOf(null);
	const finished = index === -1;
	const result = useMemo(() => score(answers, course.test, course), [answers, course]);
	const sentence = course.test[index];

	// A new screen starts at its top, for the eyes and for a screen reader.
	const screen = `${place}-${index}`;
	useEffect(() => {
		if (!screen) return;
		window.scrollTo(0, 0);
		top.current?.focus({ preventScroll: true });
	}, [screen]);

	function answer(value: Answer | "skipped", samples?: Int16Array) {
		setSaved((s) => ({ ...s, answers: s.answers.with(index, value) }));
		if (value === "skipped" || !samples) return;
		setTakes((old) => new Map(old).set(index + 1, { said: value.said, samples }));
	}
	function restart() {
		setSaved((s) => ({ ...s, answers: Array(total).fill(null) }));
		setTakes(new Map());
		setPlace("start");
	}
	function check(id: CheckId, found: string | undefined) {
		setSaved((s) => ({ ...s, checks: { ...s.checks, [id]: found } }));
	}

	return (
		<Screen>
			<div ref={top} tabIndex={-1} className="flex flex-1 flex-col outline-none!">
				{place === "checks" ? (
					<PhoneChecks
						course={course}
						results={checks}
						onResult={check}
						onClose={() => setPlace("start")}
					/>
				) : finished ? (
					<Results
						{...{ course, total, score: result, checks, takes, keeping }}
						onChecks={() => setPlace("checks")}
						onRestart={restart}
					/>
				) : place === "test" && sentence ? (
					<>
						<div className="flex items-center justify-between">
							<TextButton onClick={() => setPlace("start")}>Stop</TextButton>
							<p className="text-quiet">
								{index + 1} of {total}
							</p>
						</div>
						<SayIt
							key={index}
							course={course}
							sentence={sentence}
							onAnswer={answer}
							onSkip={() => answer("skipped")}
						/>
					</>
				) : (
					<>
						<TextButton className="self-start text-left" onClick={onClose}>
							Back
						</TextButton>
						<h1 className="mt-2 font-serif text-4xl font-semibold">Can it hear you?</h1>
						<p className="mt-4 text-lg">
							Say {total} short sentences. After each one you see what the machine heard, and you
							decide if you said it well.
						</p>
						<p className="mt-3 text-quiet">
							This shows if speech recognition is useful for your voice. It doesn’t measure your
							pronunciation: nobody who grew up with the language is listening, and you mark
							yourself.
						</p>
						<p className="mt-3 mb-6 text-quiet">
							Your voice goes to your own home server and becomes text there.{" "}
							{saved.keep
								? "The recordings stay there until you delete them."
								: "Then it is thrown away. This page remembers your recordings only until you close it."}{" "}
							It never goes anywhere else.
						</p>
						<KeepRecordings keeping={keeping} />
						<div className="mt-auto space-y-3 pt-6">
							<Button onClick={() => setPlace("test")}>
								{index === 0 ? "Start" : `Go on with sentence ${index + 1}`}
							</Button>
							<Button look="other" onClick={() => setPlace("checks")}>
								Four questions about this phone
								{Object.values(checks).some(Boolean) &&
									`, ${Object.values(checks).filter(Boolean).length} of ${CHECKS.length} done`}
							</Button>
						</div>
					</>
				)}
			</div>
		</Screen>
	);
}
