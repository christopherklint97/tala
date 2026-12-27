import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { sendEvents } from "./api.ts";
import { openCourse } from "./course.ts";
import { openDisk } from "./disk.ts";
import { createStore } from "./store.ts";
import "./styles.css";

const course = openCourse();
const store = createStore({ course: course.id, disk: openDisk(), send: sendEvents });
void store.open();
window.addEventListener("online", store.sync);
document.addEventListener("visibilitychange", () => void store.sync());
// Asks the browser not to clear what is saved when the phone runs out of space.
void navigator.storage?.persist?.().catch(() => {});

// The page's own files are kept on the phone, so that it opens without a network.
if (import.meta.env.PROD) void navigator.serviceWorker?.register("/sw.js").catch(() => {});

const root = document.getElementById("root");
if (root)
	createRoot(root).render(
		<StrictMode>
			<App course={course} store={store} />
		</StrictMode>,
	);
