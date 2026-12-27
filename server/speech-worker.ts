// A process of its own: the library blocks while it works, a crash in it can't take the server
// down, and all its memory comes back when it ends.
import { loadModel } from "./moonshine.ts";

const [speechDir = "", model = ""] = process.argv.slice(2);
const hear = loadModel(speechDir, model);

process.on("message", (samples: Int16Array) => {
	try {
		process.send?.({ text: hear(samples) });
	} catch (error) {
		console.error(error);
		process.exit(1);
	}
});
process.on("disconnect", () => process.exit());
