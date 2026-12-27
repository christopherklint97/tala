/**
 * What the days look like for made-up learners, through the app's own next step:
 *
 *   bun scripts/simulate.ts es-MX [days]
 */
import type { Course, Sentence, Story } from "../shared/course.ts";
import { type Learner, simulate } from "../src/learn/simulate.ts";

const [, , id = "", length = "60"] = process.argv;
const read = (file: string) => Bun.file(`${import.meta.dir}/../content/${id}/${file}`).json();
const course: Course = await read("course.json");
const sentences: Sentence[] = await read("sentences.json");
const stories: Story[] = await read("stories.json");
const path = { ...course, sentences, stories };

const usual = { days: Number(length), memory: 1, talks: 0.6, tracks: 1 };
const learners: Record<string, Learner> = {
	"Every day, until the goal": { ...usual, minutes: () => 25 },
	"Every day, forgets more": { ...usual, memory: 0.4, minutes: () => 25 },
	"Five minutes a day": { ...usual, minutes: () => 5 },
	"Four days of five, 5 to 25 minutes": {
		...usual,
		minutes: (_, chance) => (chance() < 0.8 ? 5 + 20 * chance() : 0),
	},
	"Two weeks away after a month": { ...usual, minutes: (day) => (day >= 30 && day < 44 ? 0 : 25) },
	"Never the outside course or a talk": { ...usual, talks: 0, tracks: 0, minutes: () => 25 },
};

for (const [name, learner] of Object.entries(learners)) {
	const days = simulate(path, learner);
	const used = days.filter((day) => day.steps.length);
	const minutes = used.map((day) => day.minutes).sort((a, b) => a - b);
	const last = days.at(-1);
	console.log(`\n${name}: ${used.length} days of ${days.length}`);
	console.log(
		`  started ${days.reduce((sum, day) => sum + day.fresh, 0)}, can say ${last?.canSay}, minutes ${minutes[0]?.toFixed(0)} to ${minutes.at(-1)?.toFixed(0)}, usually ${minutes[minutes.length >> 1]?.toFixed(0)}, most waiting ${Math.max(...days.map((d) => d.left))}`,
	);
	for (const day of days)
		console.log(
			`  ${String(day.number + 1).padStart(3)}  ${day.minutes.toFixed(0).padStart(3)} min  ${String(day.canSay).padStart(3)} known  ${String(day.left).padStart(3)} left  ${day.steps.join(" · ") || "–"}`,
		);
}
