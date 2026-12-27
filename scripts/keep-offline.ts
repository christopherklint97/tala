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
	event.waitUntil(caches.open(KEPT).then((kept) => Promise.all(FILES.map((file) => keep(kept, file)))));
});
// A file in /assets/ has a new name when it changes, so an old copy is as good as a new one.
async function keep(kept, file) {
	const had = file.startsWith("/assets/") && (await caches.match(file));
	return had ? kept.put(file, had) : kept.add(new Request(file, { cache: "no-cache" }));
}
// The iPhone asks for a sound in parts, and plays nothing when it gets the whole file.
async function part(file, range) {
	const [, from, to] = /^bytes=(\\d+)-(\\d*)$/.exec(range ?? "") ?? [];
	if (from === undefined) return file;
	const all = await file.blob();
	const end = Math.min(to ? Number(to) : all.size, all.size - 1);
	if (Number(from) > end) return new Response(null, { status: 416 });
	return new Response(all.slice(Number(from), end + 1), {
		status: 206,
		headers: {
			"content-type": file.headers.get("content-type") ?? "",
			"content-range": "bytes " + from + "-" + end + "/" + all.size,
			"accept-ranges": "bytes",
		},
	});
}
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
			.then((file) => (file ? part(file, request.headers.get("range")) : fetch(request))),
	);
});
`;
