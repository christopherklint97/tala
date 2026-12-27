import { useState } from "react";
import { Problem, TextButton } from "./ui.tsx";
import type { Keeping } from "./useKeeping.ts";

export function KeepRecordings({ keeping }: { keeping: Keeping }) {
	const { on, setOn, count, failed, send, remove } = keeping;
	const [notDeleted, setNotDeleted] = useState(false);
	return (
		<div className="border-y border-line py-3">
			<label className="flex cursor-pointer items-center gap-4">
				<span className="flex-1">
					<span className="block font-semibold">Keep my recordings on the home server</span>
					<span className="block text-[0.95rem] leading-snug text-quiet">
						Then other speech models can be tried on them later, at home. They stay there until you
						delete them.
					</span>
				</span>
				<input
					type="checkbox"
					role="switch"
					aria-checked={on}
					checked={on}
					onChange={(event) => setOn(event.target.checked)}
					className="peer sr-only"
				/>
				<span
					aria-hidden="true"
					className="flex h-8 w-13 flex-none items-center rounded-full border-2 border-quiet px-1 transition-colors peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-accent *:size-5 *:rounded-full *:bg-quiet *:transition-transform peer-checked:*:translate-x-5 peer-checked:*:bg-accent-ink"
				>
					<span />
				</span>
			</label>
			{failed && (
				<div className="mt-2">
					<Problem>The home server didn’t answer, so not all recordings are kept.</Problem>
					<TextButton onClick={send}>Try again</TextButton>
				</div>
			)}
			{count > 0 && (
				<div className="mt-1 flex flex-wrap items-center justify-between gap-x-4">
					<span className="text-quiet">
						{count === 1 ? "1 recording is" : `${count} recordings are`} kept there.
					</span>
					<TextButton onClick={async () => setNotDeleted(!(await remove()))}>
						Delete {count === 1 ? "it" : "them"}
					</TextButton>
				</div>
			)}
			{notDeleted && <Problem>The home server didn’t answer. Nothing was deleted.</Problem>}
		</div>
	);
}
