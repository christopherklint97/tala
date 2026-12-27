import type { Subprocess } from "bun";

export class SpeechError extends Error {
	constructor(readonly reason: "busy" | "unavailable") {
		super(reason);
	}
}

export type Speech = {
	/** Sound in, text out. One at a time: a second call while one runs throws "busy". */
	hear(model: string, samples: Int16Array): Promise<string>;
	stop(): void;
};

type Options = { speechDir: string; worker?: string; idleMs?: number; timeoutMs?: number };

/** Starts the model at the first sentence and lets it go after ten quiet minutes. */
export function createSpeech({
	speechDir,
	worker = `${import.meta.dir}/speech-worker.ts`,
	idleMs = 10 * 60_000,
	timeoutMs = 20_000,
}: Options): Speech {
	let running: { model: string; process: Subprocess } | null = null;
	let waiting: { resolve(text: string): void; reject(error: Error): void } | null = null;
	let idle: ReturnType<typeof setTimeout> | undefined;

	function stop() {
		clearTimeout(idle);
		running?.process.kill("SIGKILL");
		running = null;
		waiting?.reject(new SpeechError("unavailable"));
		waiting = null;
	}

	function start(model: string) {
		const process = Bun.spawn([Bun.argv[0] as string, worker, speechDir, model], {
			stdin: "ignore",
			stdout: "inherit",
			stderr: "inherit",
			serialization: "advanced",
			ipc(message: { text: string }, sender) {
				if (running?.process !== sender) return; // too late: this one was already stopped
				waiting?.resolve(message.text);
				waiting = null;
			},
			onExit(exited) {
				if (running?.process === exited) stop();
			},
		});
		running = { model, process };
		return running;
	}

	return {
		stop,
		async hear(model, samples) {
			if (waiting) throw new SpeechError("busy");
			clearTimeout(idle);
			if (running && running.model !== model) stop();
			const answer = Promise.withResolvers<string>();
			waiting = answer;
			const timeout = setTimeout(stop, timeoutMs);
			try {
				(running ?? start(model)).process.send(samples);
				return await answer.promise;
			} catch (error) {
				if (!(error instanceof SpeechError)) stop();
				throw new SpeechError("unavailable");
			} finally {
				clearTimeout(timeout);
				if (running) {
					idle = setTimeout(stop, idleMs);
					idle.unref();
				}
			}
		},
	};
}
