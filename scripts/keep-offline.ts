import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { Plugin } from "vite";

/**
 * Writes /sw.js after the build: it keeps every file of the page on the phone, so the app opens
 * without a network. Answers from the server are never kept.
 */
export function keepOffline(): Plugin {
	return {
		name: "keep-offline",
		apply: "build",
		generateBundle: {
			order: "post",
			handler(_, bundle) {
				const own = readdirSync("public").filter((file) => file !== "notices.txt");
				const built = Object.keys(bundle).filter((file) => file !== "index.html");
				const files = ["/", ...[...built, ...own].sort().map((file) => `/${file}`)];
				// A new version is a new store, filled whole before the old one goes.
				const hash = createHash("sha256");
				for (const file of Object.values(bundle))
					hash.update(file.type === "chunk" ? file.code : file.source);
				for (const file of own) hash.update(readFileSync(`public/${file}`));
				const version = hash.digest("hex").slice(0, 12);
				this.emitFile({ type: "asset", fileName: "sw.js", source: worker(version, files) });
			},
		},
	};
}

const worker = (version: string, files: string[]) => `const KEPT = "tala-${version}";
const FILES = ${JSON.stringify(files)};
addEventListener("install", (event) => {
	skipWaiting();
	const requests = FILES.map((file) => new Request(file, { cache: "no-cache" }));
	event.waitUntil(caches.open(KEPT).then((kept) => kept.addAll(requests)));
});
addEventListener("activate", (event) => {
	event.waitUntil(
		caches.keys()
			.then((all) => Promise.all(all.filter((name) => name !== KEPT).map((name) => caches.delete(name))))
			.then(() => clients.claim()),
	);
});
addEventListener("fetch", (event) => {
	const { request } = event;
	const { origin, pathname } = new URL(request.url);
	if (request.method !== "GET" || origin !== location.origin || pathname.startsWith("/api/")) return;
	event.respondWith(
		caches.open(KEPT)
			.then((kept) => kept.match(request.mode === "navigate" ? "/" : pathname))
			.then((file) => file ?? fetch(request)),
	);
});
`;
