import type { Sentence } from "../../shared/course.ts";
import { OWN, type Path, type Progress } from "./progress.ts";

const TELL = 3;

export type Preparation = { tell: Sentence[]; ask: Sentence; rescue: Sentence | undefined };

const isQuestion = ({ en }: Sentence) => en.includes("?");

/** Sentences the learner can say, those least used in talks first, then the newest. */
function ready(path: Path, p: Progress, topic: string): Sentence[] {
	const used = new Map<string, number>();
	for (const id of p.talks.flatMap((talk) => talk.sentences)) used.set(id, (used.get(id) ?? 0) + 1);
	const place = new Map(path.sentences.map((s, i) => [s.id, i]));
	const late = (s: Sentence) => place.get(s.id) ?? Number.MAX_SAFE_INTEGER;
	return [...p.sentences.values()]
		.filter((s) => s.topic === topic && p.known.get(s.id)?.canSay)
		.sort((a, b) => (used.get(a.id) ?? 0) - (used.get(b.id) ?? 0) || late(b) - late(a));
}

/** The topic to talk about: the one that was longest ago, among those they know enough of. */
export function talkTopic(path: Path, p: Progress): string | null {
	const last = (id: string) => p.talks.findIndex((talk) => talk.topic === id);
	const topics = path.topics
		.filter((topic) => !topic.rescue)
		.filter(({ id }) => {
			const all = ready(path, p, id);
			return all.some(isQuestion) && all.filter((s) => !isQuestion(s)).length >= TELL;
		})
		.map(({ id }) => ({ id, ago: last(id) === -1 ? Number.POSITIVE_INFINITY : last(id) }));
	return topics.sort((a, b) => (b.ago === a.ago ? 0 : b.ago - a.ago))[0]?.id ?? null;
}

/** Three things to say and one to ask. `turn` 1, 2, 3… gives others. */
export function prepareTalk(path: Path, p: Progress, topic: string, turn = 0): Preparation | null {
	const all = ready(path, p, topic);
	const own = ready(path, p, OWN).filter((s) => !isQuestion(s));
	const round = <T>(list: T[], start: number, count: number) =>
		Array.from(
			{ length: Math.min(count, list.length) },
			(_, i) => list[(start + i) % list.length] as T,
		);
	const tell = all.filter((s) => !isQuestion(s));
	const ask = round(all.filter(isQuestion), turn, 1)[0];
	if (!ask) return null;
	const rescueTopics = new Set(path.topics.filter((t) => t.rescue).map((t) => t.id));
	const rescue = [...rescueTopics].flatMap((id) => ready(path, p, id));
	return {
		tell: [...round(own, turn, 1), ...round(tell, turn * TELL, TELL)],
		ask,
		rescue: round(rescue, turn, 1)[0],
	};
}
