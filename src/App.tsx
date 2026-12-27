import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { NewEvent } from "../shared/event.ts";
import { CoursePage } from "./CoursePage.tsx";
import type { OpenCourse } from "./course.ts";
import { chooseCourse } from "./learn/choose.ts";
import { dayOf } from "./learn/day.ts";
import { nextStep } from "./learn/next.ts";
import { progress } from "./learn/progress.ts";
import { Practice, type Way } from "./Practice.tsx";
import { stopPlaying } from "./playback.ts";
import { Read } from "./Read.tsx";
import { SpeechTest } from "./SpeechTest.tsx";
import { useChoice } from "./settings.ts";
import type { Snapshot, Store } from "./store.ts";
import { Talk } from "./Talk.tsx";
import { Talked } from "./Talked.tsx";
import { Today } from "./Today.tsx";
import { Problem, Screen } from "./ui.tsx";
import { useVoice } from "./useVoice.ts";
import { Write } from "./Write.tsx";

/** Today's date, also when the app stays open over midnight or wakes up the next morning. */
function useToday() {
	const [today, setToday] = useState(() => dayOf(new Date()));
	useEffect(() => {
		const look = () => setToday(dayOf(new Date()));
		const timer = setInterval(look, 20_000);
		document.addEventListener("visibilitychange", look);
		return () => {
			clearInterval(timer);
			document.removeEventListener("visibilitychange", look);
		};
	}, []);
	return today;
}

const placeNow = () => location.hash.slice(1);

/** The place is in the address, so the phone's own way back works. */
function usePlace() {
	const [place, setPlace] = useState(placeNow);
	useEffect(() => {
		const moved = () => {
			// A new sentence starts to sound on the tap that leads here.
			if (placeNow() !== "practice") stopPlaying();
			setPlace(placeNow());
		};
		window.addEventListener("hashchange", moved);
		return () => window.removeEventListener("hashchange", moved);
	}, []);
	return place;
}
const go = (place: string) => {
	location.hash = place;
};
/** When something is finished, the way back doesn't lead into it again. */
const finish = (place = "") => location.replace(`#${place}`);

export function App({ courses, store }: { courses: OpenCourse[]; store: Store }) {
	const saved = useSyncExternalStore(store.subscribe, store.get);
	const course = useMemo(() => chooseCourse(courses, saved.events), [courses, saved.events]);
	if (saved.ready) return <Opened key={course.id} {...{ course, store, saved }} />;
	if (!saved.notSaved) return null;
	return (
		<Screen>
			<Problem>This phone can’t open what it saved. Trying again.</Problem>
		</Screen>
	);
}

type OpenedProps = { course: OpenCourse; store: Store; saved: Snapshot };

function Opened({ course, store, saved }: OpenedProps) {
	const today = useToday();
	const place = usePlace();
	const voice = useVoice(course);
	// Most of the time there is somebody around, so a whisper is what it begins with.
	const [talk, setTalk] = useChoice("tala:talk", ["quiet", "loud"], "quiet");
	const [voiceStarts, setVoiceStarts] = useChoice("tala:voice", ["on", "off"], "on");
	const autoplay = voiceStarts === "on";
	/** The phone may refuse the microphone. That is not a choice to remember. */
	const [mic, setMic] = useState(course.speechModel !== null);
	const way: Way = talk === "quiet" ? "quiet" : mic ? "mic" : "aloud";
	function setWay(next: Way) {
		setTalk(next === "quiet" ? "quiet" : "loud");
		if (next !== "quiet") setMic(next === "mic");
	}
	const p = useMemo(() => progress(course, saved.events, today), [course, saved.events, today]);
	const step = useMemo(() => nextStep(course, p), [course, p]);
	const add = (event: NewEvent, day = today) => store.add(course.id, event, day);

	const [page, id = ""] = place.split("/");
	const all = { course, p, voice, add };
	switch (page) {
		case "practice":
			return (
				<Practice
					{...{ ...all, step, way, autoplay }}
					onWay={setWay}
					onAutoplay={(on) => setVoiceStarts(on ? "on" : "off")}
					onClose={() => finish()}
				/>
			);
		case "story": {
			const story = course.stories.find((story) => story.id === id);
			if (story) return <Read key={id} {...{ course, p, story, add }} onClose={() => finish()} />;
			break;
		}
		case "talk":
			return <Talk {...all} onClose={() => finish()} onTalked={() => finish("talked")} />;
		case "talked":
			return <Talked {...all} onClose={() => finish()} />;
		case "note":
		case "write":
			return <Write {...all} id={id} onClose={() => finish(page === "write" ? "course" : "")} />;
		case "course":
			return <CoursePage {...all} saved={saved} onGo={go} onClose={() => finish()} />;
		case "speech-test":
			return <SpeechTest course={course} onClose={() => finish("course")} />;
	}
	// Another step is a new screen, also when a tap on this one brought it.
	const key =
		step.do === "track"
			? `track-${step.number}`
			: step.do === "read"
				? `story-${step.story.id}`
				: step.do;
	return <Today {...{ ...all, step, saved, autoplay }} key={key} onGo={go} />;
}
