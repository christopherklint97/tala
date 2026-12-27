import type { Course } from "../shared/course.ts";
import { CHECKS, type CheckResults } from "./checks.ts";
import { type Line, type Score, seconds, verdict } from "./score.ts";

const VERDICT = {
	good: "Good enough to build on.",
	poor: "Not good enough to build on.",
	unknown: "Too few sentences to tell.",
};

function line({ number, sentence, answer, match }: Line): string {
	const heard = match === "same" ? "" : ` → ${answer.heard || "(nothing)"}`;
	const tries = answer.tries > 1 ? ` (${answer.tries} tries)` : "";
	return `${number}. ${sentence.text}${heard}${tries}`;
}

/** The result as plain text, to paste into a message. */
export function report(
	course: Pick<Course, "name" | "speechModel">,
	total: number,
	s: Score,
	checks: CheckResults,
	day: string,
) {
	const group = (title: string, lines: Line[]) =>
		lines.length ? ["", `${title}:`, ...lines.map(line)] : [];
	const well = s.lines.filter((l) => l.answer.said === "well");
	return [
		`Tala speech test, ${course.name}, ${day}`,
		`Model: ${course.speechModel ?? "none"}`,
		`Said well: ${s.well} of ${total}. The machine got ${s.right} of them right${
			s.percent === null ? "" : ` (${s.percent}%)`
		}: ${s.same} exactly, ${s.small} with only small differences. ${VERDICT[verdict(s)]}`,
		`Said wrong: ${s.wrong}. The machine wrote ${s.hidden} of them as if they were right.`,
		...(s.skipped ? [`Skipped: ${s.skipped}`] : []),
		`Time: usually ${seconds(s.typicalMs)}, at most ${seconds(s.longestMs)}`,
		...group(
			"Said well, heard something else",
			well.filter((l) => l.match === "different"),
		),
		...group(
			"Said well, small differences",
			well.filter((l) => l.match === "small"),
		),
		...group(
			"Said well, exactly right",
			well.filter((l) => l.match === "same"),
		),
		...group(
			"Said wrong",
			s.lines.filter((l) => l.answer.said === "wrong"),
		),
		"",
		"This phone:",
		...CHECKS.map(({ id, title }) => `${title}: ${checks[id] ?? "not checked"}`),
	].join("\n");
}
