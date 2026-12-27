import type { Event } from "../../shared/event.ts";

/**
 * The course on the screen: the one with the most history, so that a new course in the app never
 * hides the learner's own. A few events on the wrong one, before a new phone has synced, change
 * nothing.
 */
export function chooseCourse<C extends { id: string }>(courses: C[], events: Event[]): C {
	const counts = new Map(courses.map(({ id }) => [id, 0]));
	for (const { course } of events) {
		const count = counts.get(course);
		if (count !== undefined) counts.set(course, count + 1);
	}
	const most = Math.max(...counts.values());
	const chosen = courses.find(({ id }) => counts.get(id) === most);
	if (!chosen) throw new Error("No course is installed");
	return chosen;
}
