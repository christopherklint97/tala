import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { sendEvents } from "./api.ts";
import { COURSES } from "./course.ts";
import { openDisk } from "./disk.ts";
import { createStore } from "./store.ts";
import "./styles.css";
import { keepUpToDate } from "./update.ts";

const store = createStore({ disk: openDisk(), send: sendEvents });
void store.open();
window.addEventListener("online", store.sync);
document.addEventListener("visibilitychange", () => void store.sync());
// Asks the browser not to clear what is saved when the phone runs out of space.
void navigator.storage?.persist?.().catch(() => {});

if (import.meta.env.PROD) keepUpToDate(store);

const root = document.getElementById("root");
if (root)
	createRoot(root).render(
		<StrictMode>
			<App courses={COURSES} store={store} />
		</StrictMode>,
	);
