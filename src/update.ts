import type { Store } from "./store.ts";

/**
 * Keeps the page's own files on the phone, so that it opens without a network, and looks for a new
 * version each time the app comes to the front. The new one starts only on Today and with
 * everything saved, so it never interrupts a block or loses a text half written.
 */
export function keepUpToDate(store: Store) {
	const workers = navigator.serviceWorker;
	if (!workers) return;
	let running = workers.controller;
	let outdated = false;

	const onToday = () => location.hash.length <= 1 && document.visibilityState === "visible";
	async function renew() {
		if (outdated && onToday() && (await store.save()) && onToday()) location.reload();
	}
	workers.addEventListener("controllerchange", () => {
		// The first one ever only keeps what is on the screen already.
		if (running) outdated = true;
		running = workers.controller;
		void renew();
	});
	window.addEventListener("hashchange", renew);
	document.addEventListener("visibilitychange", async () => {
		if (document.visibilityState !== "visible") return;
		void renew();
		const registration = await workers.getRegistration();
		await registration?.update().catch(() => {});
	});
	void workers.register("/sw.js").catch(() => {});
}
