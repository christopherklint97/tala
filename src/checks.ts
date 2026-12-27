export const CHECKS = [
	{ id: "microphone", title: "Microphone in the installed app" },
	{ id: "volume", title: "Volume after recording" },
	{ id: "silent", title: "Sound with silent mode on" },
	{ id: "locked", title: "Sound with the screen locked" },
] as const;

export type CheckId = (typeof CHECKS)[number]["id"];
/** What was found, as a short sentence. */
export type CheckResults = Partial<Record<CheckId, string>>;
