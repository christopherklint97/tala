import { useState } from "react";

/** A choice that stays on this phone. */
export function useChoice<T extends string>(name: string, options: readonly T[], usual: T) {
	const [choice, setChoice] = useState<T>(() => {
		try {
			const kept = localStorage.getItem(name);
			return options.find((option) => option === kept) ?? usual;
		} catch {
			return usual;
		}
	});
	function choose(next: T) {
		setChoice(next);
		try {
			localStorage.setItem(name, next);
		} catch {
			// Private browsing: it lasts until the app is closed.
		}
	}
	return [choice, choose] as const;
}
