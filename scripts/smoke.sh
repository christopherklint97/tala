#!/usr/bin/env bash
# Start an image as it runs in production. Save an event and read it back, make a backup, and send
# every course a second of silence. The answer must be an empty text: that takes the library, the
# model and the whole route.
#
#   ./scripts/smoke.sh <image>
set -euo pipefail
[ $# = 1 ] || { sed -n '2,6p' "$0"; exit 2; }

container=$(docker run -d --read-only --tmpfs /tmp --tmpfs /data --cap-drop ALL --memory 300m "$1")
trap 'docker logs "$container" | tail -20; docker rm -f "$container" >/dev/null' EXIT

docker exec "$container" bun -e '
	const { encodeWav } = await import("/app/shared/wav.ts");
	const { readdirSync } = await import("node:fs");
	const headers = { "content-type": "audio/wav", "tailscale-user-login": "smoke" };
	const at = "http://127.0.0.1:3330";
	for (let i = 0; i < 50 && !(await fetch(`${at}/api/health`).catch(() => null)); i++) await Bun.sleep(200);
	if (!(await fetch(at, { headers })).ok) throw new Error("no page");
	const event = { id: crypto.randomUUID(), course: "smoke", at: Date.now(), day: "2027-01-04", type: "note", en: "smoke" };
	const sync = await fetch(`${at}/api/sync`, {
		method: "POST",
		headers: { ...headers, "content-type": "application/json" },
		body: JSON.stringify({ last: null, events: [event] }),
	});
	console.log("sync", sync.status, await sync.json());
	if (!sync.ok) process.exit(1);
	for (const course of readdirSync("/app/content")) {
		const body = encodeWav(new Int16Array(16000));
		const response = await fetch(`${at}/api/speech?course=${course}`, { method: "POST", headers, body });
		const answer = await response.json();
		console.log(course, response.status, answer);
		// A course can come before its speech model; then the server says so.
		if (answer.text !== "" && answer.error !== "no-speech-model") process.exit(1);
	}
'
docker exec "$container" bun server/backup.ts smoke-1
