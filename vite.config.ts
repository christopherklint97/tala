import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { keepOffline } from "./scripts/keep-offline.ts";

export default defineConfig({
	plugins: [react(), tailwindcss(), keepOffline()],
	// Files stay files: the page may not load fonts from data: addresses.
	build: { assetsInlineLimit: 0 },
	server: {
		proxy: {
			// The server only answers requests that came through Tailscale.
			"/api": { target: "http://127.0.0.1:3330", headers: { "tailscale-user-login": "dev" } },
		},
	},
});
