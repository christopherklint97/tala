"""Makes the sound files of a course: every sentence in both voices, and every story as one file.

  python3 scripts/make-sounds.py es-MX <folder with the voice models>

Needs ffmpeg and `pip install sherpa-onnx numpy`. Which voices, and where to get them, is in
content/<course>/voices.json. Only what is new is made: a new text, or a text in a new voice. What
no text needs any more is deleted. sounds.json says which file is for what.
"""

import hashlib
import json
import subprocess
import sys
from functools import cache
from pathlib import Path

import numpy as np

RATE = 24_000
LOUDNESS = 0.08  # The same for every clip, so nobody has to reach for the volume
SAME_SPEAKER, NEW_SPEAKER = 0.55, 0.75  # Seconds of silence between two lines of a story

course, models = Path(__file__).parent.parent / "content" / sys.argv[1], Path(sys.argv[2])
sounds = course / "sounds"
voices = json.loads((course / "voices.json").read_text())


def read(name):
    file = course / name
    return json.loads(file.read_text()) if file.exists() else []


@cache
def kokoro(model, language):
    import sherpa_onnx as sherpa

    at = models / model
    files = sherpa.OfflineTtsKokoroModelConfig(
        model=f"{at}/model.onnx",
        voices=f"{at}/voices.bin",
        tokens=f"{at}/tokens.txt",
        data_dir=f"{at}/espeak-ng-data",
        dict_dir=f"{at}/dict",
        lexicon=f"{at}/lexicon-us-en.txt,{at}/lexicon-zh.txt",
        lang=language,
    )
    return sherpa.OfflineTts(
        sherpa.OfflineTtsConfig(model=sherpa.OfflineTtsModelConfig(kokoro=files, num_threads=1))
    )


def ffmpeg(sound, *options):
    command = ["ffmpeg", "-v", "error", *options]
    return subprocess.run(command, input=sound.tobytes(), capture_output=True, check=True).stdout


def speak(text, who):
    """Samples at RATE, without silence around them."""
    voice = voices[who]
    made = kokoro(voice["model"], voice["language"]).generate(
        text, sid=voice["speaker"], speed=1 / voice["slower"]
    )
    sound, rate = np.array(made.samples), made.sample_rate
    raw = ["-f", "f32le", "-ac", "1"]
    sound = ffmpeg(
        sound.astype("<f4"), *raw, "-ar", str(rate), "-i", "-", *raw, "-ar", str(RATE), "-"
    )
    sound = np.frombuffer(sound, "<f4")
    loud = np.flatnonzero(np.abs(sound) > 0.01 * np.abs(sound).max())
    # A soft s at the end is quieter than the limit, so leave some room.
    sound = sound[max(0, loud[0] - RATE // 20) : loud[-1] + RATE // 8]
    spoken = sound[np.abs(sound) > 0.05 * np.abs(sound).max()]
    louder = min(LOUDNESS / np.sqrt(np.mean(spoken**2)), 0.9 / np.abs(sound).max())
    return sound * louder


def save(sound, name):
    file = sounds / name
    # A moment of silence first: headphones take a while to wake up and swallow the first sound.
    sound = np.concatenate([np.zeros(RATE // 10, "f4"), sound]).astype("<f4")
    file.write_bytes(
        ffmpeg(
            sound,
            *("-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-"),
            *("-c:a", "libmp3lame", "-b:a", "48k", "-map_metadata", "-1", "-f", "mp3", "-"),
        )
    )
    print(name, f"{len(sound) / RATE:.1f} s", flush=True)


def name_of(*lines):
    """Changes with every word, and with the voice that says it."""
    parts = ("model", "speaker", "language", "slower")
    text = "\n".join(
        "\t".join([*(str(voices[who][part]) for part in parts), text]) for who, text in lines
    )
    return f"{hashlib.sha256(text.encode()).hexdigest()[:12]}.mp3"


sounds.mkdir(exist_ok=True)
before = json.loads((course / "sounds.json").read_text()) if (course / "sounds.json").exists() else {}
made = {"sentences": {}, "stories": {}}

for sentence in [*read("sentences.json"), *read("speech-test.json")]:
    for text in sentence.get("forms", [sentence["text"]]):
        who = [voices["only"][text]] if text in voices["only"] else ["man", "woman"]
        files = made["sentences"][text] = {one: name_of((one, text)) for one in who}
        for one, name in files.items():
            if not (sounds / name).exists():
                save(speak(text, one), name)

for story in read("stories.json"):
    name = name_of(*((line["voice"], line["text"]) for line in story["lines"]))
    old = before.get("stories", {}).get(story["id"])
    if old and old["file"] == name and (sounds / name).exists():
        made["stories"][story["id"]] = old
        continue
    parts, starts, at = [], [], 0.1
    for line, following in zip(story["lines"], [*story["lines"][1:], None]):
        said = speak(line["text"], line["voice"])
        pause = NEW_SPEAKER if following and following["who"] != line["who"] else SAME_SPEAKER
        part = np.concatenate([said, np.zeros(int(pause * RATE), "f4")])
        starts.append(round(at, 2))
        parts.append(part)
        at += len(part) / RATE
    save(np.concatenate(parts), name)
    made["stories"][story["id"]] = {"file": name, "starts": starts, "seconds": round(at, 2)}

(course / "sounds.json").write_text(json.dumps(made, ensure_ascii=False, indent="\t") + "\n")
used = {name for files in made["sentences"].values() for name in files.values()}
used |= {story["file"] for story in made["stories"].values()}
for file in sounds.iterdir():
    if file.name not in used:
        file.unlink()
        print("deleted", file.name)
