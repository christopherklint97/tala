# Tala

A small self-hosted app for learning to speak a language by saying whole sentences out loud. The
first course is Mexican Spanish. _Tala_ is Swedish for "speak".

**Today it is only a speech test.** You say 20 short sentences, see what a small speech model on
your own server heard, and decide yourself if you said each one well. That tells you whether
speech recognition is useful for your voice before anything is built on it. It does not measure
pronunciation.

## Keep it off the open internet

**Tala has no login. Run it only inside your own [Tailscale](https://tailscale.com) network, and
never put it on the open internet**: no port forwarding, no public tunnel, no Tailscale Funnel.

The server listens on `127.0.0.1` only. It also refuses every request without the
`Tailscale-User-Login` header, which `tailscale serve` adds for people on your network. That
catches a mistake in the setup. It is not a login, since anyone who reaches the port directly can
write that header themselves. Tailscale leaves the header out for tagged devices, so open Tala
from a device that belongs to a user.

## Your voice

- A recording goes from the phone to your server, becomes text there, and is thrown away.
- The page keeps your recordings in memory until you close it, so you can listen to them.
- If you turn on "Keep my recordings on the home server", they are saved under `data/recordings/`
  so other speech models can be compared later. It is off from the start, and one button deletes
  them all. `07-well.wav` is sentence 7 in the course's `speech-test.json`, said well.
- Nothing is sent anywhere else. The page's content security policy blocks it too.

## Run it

You need 64-bit Arm Linux with glibc (a Raspberry Pi 5 is plenty), Docker and Tailscale. The
container uses about 35 MB of memory, and about 155 MB more while the speech model is loaded. The
model loads at the first sentence and is let go after ten quiet minutes.

GitHub Actions builds the image. On the server:

```sh
./scripts/deploy.sh --wait
tailscale serve --bg --https=8451 http://127.0.0.1:3330
```

`./scripts/deploy.sh --rollback` puts the previous image back.

## Develop

```sh
bun install
bun run speech    # the speech library and model, about 60 MB, into vendor/ (needs curl and unzip)
bun run server    # the server, on port 3330
bun run dev       # the page, in a second terminal
```

`bun run lint`, `bun run typecheck` and `bun run test` are what CI runs. Without the speech
library, or on another kind of computer, everything works except the text.

## How it is put together

| Folder     | Holds                                                              |
| ---------- | ------------------------------------------------------------------ |
| `content/` | One folder per course, named by language and region                |
| `src/`     | The page: React and Tailwind, built to static files                |
| `server/`  | A small Bun server. The speech model runs in a process of its own. |
| `shared/`  | The sound format and the course type, used by both                 |
| `speech/`  | Which speech library and models to download, with checksums        |

**A language is data, not code.** A course folder holds its name, its sentences, the language codes
for the phone's voice, which accents count as small differences, and the speech model to use. To
add a speech model, list its files in `speech/models/<name>.txt`.

## Licence

[AGPL-3.0](LICENSE). The speech library and model are [Moonshine](https://github.com/moonshine-ai/moonshine),
under the MIT licence. All third-party notices are in [public/notices.txt](public/notices.txt).
