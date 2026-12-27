/** A day is a date such as "2027-01-31": the date on the learner's own clock, with no time zone. */
export const dayOf = (time: Date) =>
	[time.getFullYear(), time.getMonth() + 1, time.getDate()]
		.map((part) => String(part).padStart(2, "0"))
		.join("-");

/** The day as a moment, always midnight UTC, so that summer time never makes a day shorter. */
export const momentOf = (day: string) => new Date(`${day}T00:00:00Z`);

/** False for text that looks like a date but isn't one, such as 2027-02-30. */
export function isDay(day: string): boolean {
	const time = momentOf(day).getTime();
	return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === day;
}

export const addDays = (day: string, days: number) =>
	new Date(momentOf(day).getTime() + days * 86_400_000).toISOString().slice(0, 10);

export const daysBetween = (from: string, to: string) =>
	Math.round((momentOf(to).getTime() - momentOf(from).getTime()) / 86_400_000);

/** "Today", "Yesterday", or the date. */
export function dayName(day: string, today: string): string {
	const ago = daysBetween(day, today);
	if (ago === 0) return "Today";
	if (ago === 1) return "Yesterday";
	const sameYear = day.slice(0, 4) === today.slice(0, 4);
	return momentOf(day).toLocaleDateString("en-GB", {
		timeZone: "UTC",
		weekday: ago > 0 && ago < 7 ? "long" : undefined,
		day: "numeric",
		month: "long",
		year: sameYear ? undefined : "numeric",
	});
}
