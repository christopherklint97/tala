import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { openCourse } from "./course.ts";
import "./styles.css";

const root = document.getElementById("root");
if (root)
	createRoot(root).render(
		<StrictMode>
			<App course={openCourse()} />
		</StrictMode>,
	);
