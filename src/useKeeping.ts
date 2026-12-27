import { useCallback, useEffect, useRef, useState } from "react";
import { countKept, deleteKept, keep } from "./api.ts";

export type Take = { said: "well" | "wrong"; samples: Int16Array };
/** The recordings of this visit, by sentence number. They live only in this page's memory. */
export type Takes = ReadonlyMap<number, Take>;

/** Sends the recordings to the home server, only while the owner has that turned on. */
export function useKeeping(
	course: string,
	takes: Takes,
	on: boolean,
	setOn: (on: boolean) => void,
) {
	const [count, setCount] = useState(0);
	const [failed, setFailed] = useState(false);
	const sent = useRef(new Set<Take>());
	const allowed = useRef(on);
	// One after the other, so that deleting always comes after what was already on its way.
	const queue = useRef(Promise.resolve());
	allowed.current = on;

	const send = useCallback(() => {
		queue.current = queue.current.then(async () => {
			try {
				for (const [number, take] of takes) {
					if (!allowed.current || sent.current.has(take)) continue;
					setCount((await keep(course, number, take.said, take.samples)).count);
					sent.current.add(take);
				}
				setFailed(false);
			} catch {
				setFailed(true);
			}
		});
	}, [course, takes]);

	useEffect(() => {
		if (on) send();
	}, [on, send]);
	useEffect(() => {
		countKept(course).then(
			({ count }) => setCount(count),
			() => {},
		);
	}, [course]);

	/** False when the server didn't answer, so nothing was deleted. */
	const remove = useCallback(async () => {
		allowed.current = false;
		setOn(false);
		setFailed(false);
		await queue.current;
		try {
			setCount((await deleteKept(course)).count);
			sent.current.clear();
			return true;
		} catch {
			return false;
		}
	}, [course, setOn]);

	return { on, setOn, count, failed, send, remove };
}
export type Keeping = ReturnType<typeof useKeeping>;
