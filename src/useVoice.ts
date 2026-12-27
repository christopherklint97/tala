import { useState } from "react";
import type { Course } from "../shared/course.ts";
import { findVoice, sayAloud } from "./playback.ts";

export type Voice = ReturnType<typeof useVoice>;

/**
 * The phone's own voice, and what to tell when it stays silent. The iPhone only lets it start
 * straight from a tap, so `say` belongs in a click handler, before anything is waited for.
 */
export function useVoice(course: Course) {
	const [problem, setProblem] = useState<string | null>(null);
	return {
		problem,
		say(text: string) {
			setProblem(null);
			void sayAloud(course, text).then((spoke) => {
				if (spoke) return;
				const missing = typeof speechSynthesis === "undefined" || !findVoice(course);
				setProblem(
					missing
						? `This phone has no voice for ${course.name}. You can add one in its Settings, under Accessibility.`
						: "The voice didn’t start. Tap the arrow to try again.",
				);
			});
		},
	};
}
