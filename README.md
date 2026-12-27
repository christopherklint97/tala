# Tala

A small self-hosted app for learning to speak a language by saying whole sentences, out loud or in
a whisper. The
first course is Mexican Spanish. _Tala_ is Swedish for "speak".

- **Today** has one button for what is best to do next, and says when you have done about 25
  minutes. There are no points and no streaks.
- **Say it:** you see a sentence in English, say it, and hear it said by one of two voices. Then you
  decide: got it, or not yet. That decides when it comes back
  ([FSRS](https://github.com/open-spaced-repetition/ts-fsrs)). It begins in quiet mode, where you
  whisper or only move your lips. One tap changes to out loud, with the microphone.
- **Stories:** short ones to read and hear at the same time, in words you already know. Tap a line to
  hear it alone and see what it means, and save the ones you want to be able to say. A story comes
  back after a few days, to be followed by ear first.
- **A talk:** three things to say and one to ask, all sentences you already know. Afterwards you
  write down what you couldn't say. Once somebody tells you the words, it becomes a sentence of
  your own.
- **The explaining** is left to a free course by somebody else, such as
  [Language Transfer](https://www.languagetransfer.org). The app only links to it and remembers
  how far you are.

A computer drafted the sentences and stories, and they were checked against films and interviews, but
no native speaker has approved them. The voices are made by a computer too. [How that was done](content/es-MX/README.md).

With a microphone, Tala also shows what a small speech model on your own server heard. That is a
mirror, not a grade: it can be wrong when you are right, and everything works without it. A speech
test with 20 sentences, on the course page, tells you how well it hears you. It does not measure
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
- The page keeps a recording in memory so you can listen to it, until the next sentence. In the
  speech test that is until you close it.
- If you turn on, in the speech test, "Keep my recordings on the home server", they are saved under `data/recordings/`
  so other speech models can be compared later. It is off from the start, and one button deletes
  them all. `07-well.wav` is sentence 7 in the course's `speech-test.json`, said well.
- Nothing is sent anywhere else. The page's content security policy blocks it too.

## What is saved

Everything you do is one line in a list that only grows. It is saved on the phone first, then sent
to a database on your server, `data/tala.db`. The app opens and works without a network, except
for what the speech model heard, and catches up later. Phones and computers on the same server end
up the same.

**One Tala is for one learner.** Everybody who can open it adds to the same list. For a second
person, run a second one.

## Run it

You need 64-bit Arm Linux with glibc (a Raspberry Pi 5 is plenty), Docker and Tailscale. The
container uses about 35 MB of memory, and about 155 MB more while the speech model is loaded. The
model loads at the first sentence and is let go after ten quiet minutes.

GitHub Actions builds the image. On the server:

```sh
./scripts/deploy.sh --wait
tailscale serve --bg --https=8451 http://127.0.0.1:3330
```

`./scripts/deploy.sh --rollback` puts the previous image back. The database stays as it is.

Every deploy first copies the database to `data/backups/` and keeps the ten newest copies. Make
one yourself at any time, while the app is running:

```sh
docker exec tala bun server/backup.ts manual-$(date +%Y%m%d-%H%M%S)
```

The copies are on the same disk, so also copy the folder somewhere else now and then. To put one
back:

```sh
docker compose stop
rm -f data/tala.db-wal data/tala.db-shm
cp data/backups/<name>.db data/tala.db
docker compose start
```

A phone notices when the server has lost something and sends it again, so an old copy fills up
by itself when the phone opens the app.

## Develop

```sh
bun install
bun run speech    # the speech library and model, about 60 MB, into vendor/ (needs curl and unzip)
bun run server    # the server, on port 3330
bun run dev       # the page, in a second terminal
```

`bun run lint`, `bun run typecheck`, `bun run check:content` and `bun run test` are what CI runs.
`bun scripts/simulate.ts es-MX 70` lets made-up learners use the course for 70 days and shows how
long their days get. Without the speech
library, or on another kind of computer, everything works except the text.

### Make the sound files

Every sentence and story in a course has its sound in `content/<course>/sounds/`. After you change a
text, make the new ones:

```sh
python3 -m venv voices && voices/bin/pip install sherpa-onnx numpy
voices/bin/python scripts/make-sounds.py es-MX <folder with the voice models>
```

`content/<course>/voices.json` says which voices to download. Only what is new is made, and
`bun run check:content` tells you if something was forgotten. Listen to what you made: a computer
voice sometimes says a short sentence badly.

## How it is put together

| Folder       | Holds                                                                 |
| ------------ | --------------------------------------------------------------------- |
| `content/`   | One folder per course, named by language and region                   |
| `evidence/`  | What was searched for each sentence, for whoever checks the course    |
| `src/`       | The page: React and Tailwind, built to static files                   |
| `src/learn/` | What to do next, and when a sentence comes back. No clock, no screen. |
| `server/`    | A small Bun server. The speech model runs in a process of its own.    |
| `shared/`    | The sound format, the course and the events, used by both             |
| `speech/`    | Which speech library and models to download, with checksums           |

**A language is data, not code.** A course folder holds its name, its sentences, stories and topics,
the sound files, the language codes for the phone's voice (used for what has no sound file, such as
your own sentences), which accents count as small differences, and the speech
model to use. To add a speech model, list its files in `speech/models/<name>.txt`.

## Licence

[AGPL-3.0](LICENSE) for the code, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) for
the sentences, stories and sound files in `content/`. The speech library and model are [Moonshine](https://github.com/moonshine-ai/moonshine),
under the MIT licence. All third-party notices are in [public/notices.txt](public/notices.txt).
