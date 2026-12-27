import { afterEach, expect, setSystemTime, test } from "bun:test";
import { addDays, dayName, dayOf, daysBetween, isDay } from "./day.ts";

const zone = process.env.TZ;
afterEach(() => {
	process.env.TZ = zone;
	setSystemTime();
});

test("the day is the one on the learner's own clock", () => {
	const moment = new Date("2027-03-01T05:30:00Z");
	for (const [name, day] of [
		["America/Mexico_City", "2027-02-28"],
		["Europe/Stockholm", "2027-03-01"],
		["Pacific/Auckland", "2027-03-01"],
	] as const) {
		process.env.TZ = name;
		expect(dayOf(moment)).toBe(day);
	}
});

test("midnight starts a new day, one second does it", () => {
	process.env.TZ = "Europe/Stockholm";
	setSystemTime(new Date("2027-01-04T22:59:59Z"));
	expect(dayOf(new Date())).toBe("2027-01-04");
	setSystemTime(new Date("2027-01-04T23:00:00Z"));
	expect(dayOf(new Date())).toBe("2027-01-05");
});

test("days are counted right over summer time, months and leap years", () => {
	process.env.TZ = "Europe/Stockholm";
	expect(addDays("2027-03-27", 1)).toBe("2027-03-28"); // the short day
	expect(addDays("2027-03-28", 1)).toBe("2027-03-29");
	expect(addDays("2027-10-31", 1)).toBe("2027-11-01"); // the long day
	expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
	expect(daysBetween("2027-03-27", "2027-03-30")).toBe(3);
	expect(daysBetween("2027-01-01", "2026-12-31")).toBe(-1);
});

test("days have names people use", () => {
	const today = "2027-01-15"; // a Friday
	expect(dayName(today, today)).toBe("Today");
	expect(dayName("2027-01-14", today)).toBe("Yesterday");
	expect(dayName("2027-01-11", today)).toBe("Monday 11 January");
	expect(dayName("2027-01-01", today)).toBe("1 January");
	expect(dayName("2026-12-01", today)).toBe("1 December 2026");
});

test("only real dates are days", () => {
	expect(["2027-01-31", "2028-02-29"].every(isDay)).toBe(true);
	for (const wrong of ["9999-99-99", "2027-02-29", "2027-02-30", "0000-00-00", ""])
		expect(isDay(wrong)).toBe(false);
});
