import { type ReactNode, useState } from "react";
import { CHECKS, type CheckId, type CheckResults } from "./checks.ts";
import type { OpenCourse } from "./course.ts";
import { MIC_PROBLEMS } from "./Mic.tsx";
import { MicError, record } from "./microphone.ts";
import { beeps, playDirect, playFile, sayWithPhone } from "./playback.ts";
import { Button, Card, Problem, TextButton } from "./ui.tsx";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const installed = () =>
	matchMedia("(display-mode: standalone)").matches ||
	(navigator as { standalone?: boolean }).standalone === true;

/** Opens the microphone for a moment. Returns the loudest sound, 0 to 1. */
async function listen(ms: number): Promise<number> {
	let loudest = 0;
	const recording = await record({
		onLevel: (level) => {
			loudest = Math.max(loudest, level);
		},
		onFull: () => {},
		onLost: () => {},
	});
	await wait(ms);
	recording.cancel();
	return loudest;
}

type Props = {
	course: OpenCourse;
	results: CheckResults;
	onResult(id: CheckId, result: string | undefined): void;
	onClose(): void;
};

export function PhoneChecks({ course, results, onResult, onClose }: Props) {
	const bodies: Record<CheckId, (done: (result: string) => void) => ReactNode> = {
		microphone: (done) => <Microphone done={done} />,
		volume: (done) => <Volume done={done} />,
		silent: (done) => <Silent course={course} done={done} />,
		locked: (done) => <Locked done={done} />,
	};
	return (
		<>
			<TextButton className="self-start text-left" onClick={onClose}>
				Back
			</TextButton>
			<h1 className="mt-3 font-serif text-3xl font-semibold">Four questions about this phone</h1>
			<p className="mt-2 text-quiet">
				Only a real phone can answer these. They decide how the app plays sound later.
			</p>
			{CHECKS.map(({ id, title }) => {
				const result = results[id];
				return (
					<Card key={id} className="mt-4 space-y-3">
						<h2 className="text-lg font-bold">{title}</h2>
						{result === undefined ? (
							bodies[id]((found) => onResult(id, found))
						) : (
							<div className="flex items-center justify-between gap-4">
								<p>{result}</p>
								<TextButton onClick={() => onResult(id, undefined)}>Again</TextButton>
							</div>
						)}
					</Card>
				);
			})}
		</>
	);
}

type Check = { done(result: string): void };

/** A button that runs something once, and shows it when the microphone fails. */
function useRun(action: () => Promise<void>) {
	const [state, setState] = useState<"ready" | "running" | "asked">("ready");
	const [problem, setProblem] = useState<string>();
	async function run() {
		setState("running");
		setProblem(undefined);
		try {
			await action();
			setState("asked");
		} catch (error) {
			setState("ready");
			setProblem(
				error instanceof MicError
					? MIC_PROBLEMS[error.problem]
					: "The sound did not play. Try again.",
			);
		}
	}
	return { state, run, problem: problem && <Problem>{problem}</Problem> };
}

function Microphone({ done }: Check) {
	const app = installed();
	const { state, run, problem } = useRun(async () => {
		const loudest = await listen(3000);
		if (loudest < 0.0001) throw new MicError("no-sound");
		const where = app ? "in the installed app" : "in the browser, not in the installed app";
		done(`Works ${where}. ${loudest < 0.02 ? "The sound was very quiet." : "It heard you."}`);
	});
	return (
		<>
			{!app && (
				<p>
					This is the browser. For the real answer, tap Share, then Add to Home Screen, open Tala
					from there and come back to this question.
				</p>
			)}
			<p>Tap, then say anything for three seconds.</p>
			{problem}
			<Button look="other" disabled={state === "running"} onClick={run}>
				{state === "running" ? "Say anything" : "Test the microphone"}
			</Button>
		</>
	);
}

function Volume({ done }: Check) {
	const { state, run, problem } = useRun(async () => {
		await playDirect(beeps(3));
		await listen(1500);
		await wait(300);
		await playDirect(beeps(3));
	});
	return (
		<>
			<p>You hear three beeps, the microphone opens for a moment, then three beeps again.</p>
			{problem}
			{state === "asked" ? (
				<>
					<p className="font-semibold">How loud were the last three?</p>
					<Button look="other" onClick={() => done("The same after recording.")}>
						The same
					</Button>
					<Button look="other" onClick={() => done("Quieter after recording.")}>
						Quieter
					</Button>
					<Button look="other" onClick={() => done("No sound after recording.")}>
						I didn’t hear them
					</Button>
				</>
			) : (
				<Button look="other" disabled={state === "running"} onClick={run}>
					{state === "running" ? "Listen" : "Play the beeps"}
				</Button>
			)}
		</>
	);
}

const SOUNDS = ["One beep", "Two beeps", "The voice"] as const;
/** What each sound tells the builder. */
const WAYS = { "One beep": "Web Audio", "Two beeps": "sound file", "The voice": "phone voice" };

function Silent({ course, done }: Check & { course: OpenCourse }) {
	const [heard, setHeard] = useState<ReadonlySet<string>>(new Set());
	const [spoke, setSpoke] = useState(true);
	const beeped = useRun(async () => {
		await playDirect(beeps(1));
		await wait(700);
		await playFile(beeps(2));
	});
	// The iPhone only lets the voice start straight from a tap, so it has its own button.
	const voice = useRun(async () =>
		setSpoke(await sayWithPhone(course, course.test[0]?.text ?? "")),
	);
	const sounds = SOUNDS.filter((sound) => spoke || sound !== "The voice");
	function toggle(sound: string) {
		const next = new Set(heard);
		if (!next.delete(sound)) next.add(sound);
		setHeard(next);
	}
	function save() {
		const list = (yes: boolean) =>
			sounds
				.filter((s) => heard.has(s) === yes)
				.map((s) => WAYS[s])
				.join(", ") || "nothing";
		const silent = spoke ? "" : " The phone voice did not start.";
		done(`Heard: ${list(true)}. Not heard: ${list(false)}.${silent}`);
	}
	return (
		<>
			<p>
				Turn silent mode on and the volume halfway up. First you should hear one beep, then two
				beeps. After that comes a voice.
			</p>
			{beeped.problem}
			{voice.problem}
			{beeped.state !== "asked" ? (
				<Button look="other" disabled={beeped.state === "running"} onClick={beeped.run}>
					{beeped.state === "running" ? "Listen" : "Play the beeps"}
				</Button>
			) : voice.state !== "asked" ? (
				<Button look="other" disabled={voice.state === "running"} onClick={voice.run}>
					{voice.state === "running" ? "Listen" : "Now play the voice"}
				</Button>
			) : (
				<>
					{!spoke && (
						<>
							<Problem>The voice did not start.</Problem>
							<TextButton onClick={voice.run}>Try the voice again</TextButton>
						</>
					)}
					<fieldset className="space-y-3">
						<legend className="mb-3 font-semibold">Which did you hear?</legend>
						{sounds.map((sound) => (
							<label
								key={sound}
								className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border-2 border-line px-4 has-checked:border-accent has-checked:bg-accent-soft"
							>
								<input
									type="checkbox"
									className="size-5 accent-accent"
									checked={heard.has(sound)}
									onChange={() => toggle(sound)}
								/>
								{sound}
							</label>
						))}
						<Button look="other" onClick={save}>
							{heard.size ? "Save" : "I heard nothing"}
						</Button>
					</fieldset>
				</>
			)}
		</>
	);
}

const LOCKED_SECONDS = 20;

function Locked({ done }: Check) {
	const [measured, setMeasured] = useState("");
	const { state, run, problem } = useRun(async () => {
		let audio: HTMLAudioElement | undefined;
		let left: { at: number; clock: number } | undefined;
		function watch() {
			if (!audio) return;
			if (document.hidden) left = { at: audio.currentTime, clock: Date.now() };
			else if (left) {
				const away = Math.min((Date.now() - left.clock) / 1000, LOCKED_SECONDS - left.at);
				const played = audio.currentTime - left.at;
				setMeasured(` It played ${played.toFixed(0)} of ${away.toFixed(0)} seconds while away.`);
				left = undefined;
			}
		}
		document.addEventListener("visibilitychange", watch);
		try {
			await playFile(beeps(LOCKED_SECONDS, { gap: 0.8 }), (element) => {
				audio = element;
			});
		} finally {
			// Ended while locked: the page only hears about it when the phone is opened again.
			if (!document.hidden) watch();
			document.removeEventListener("visibilitychange", watch);
		}
	});
	return (
		<>
			<p>
				Tap, then lock the phone with the side button. It beeps once a second, {LOCKED_SECONDS}{" "}
				times. Open the phone again after that.
			</p>
			{problem}
			{state === "asked" ? (
				<>
					<p className="font-semibold">With the screen locked, did you hear the beeps?</p>
					<Button look="other" onClick={() => done(`Went on to the end.${measured}`)}>
						Yes, to the end
					</Button>
					<Button look="other" onClick={() => done(`Stopped.${measured}`)}>
						No, they stopped
					</Button>
				</>
			) : (
				<Button look="other" disabled={state === "running"} onClick={run}>
					{state === "running" ? "Lock the phone now" : "Start the beeps"}
				</Button>
			)}
		</>
	);
}
