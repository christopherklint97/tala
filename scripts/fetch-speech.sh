#!/usr/bin/env bash
# Download the speech library and every speech model listed in speech/models/ into <dir>.
#
#   ./scripts/fetch-speech.sh <dir>
#
# speech/*.txt pin each file as "<sha256> <url>". A file that doesn't match stops the script.
# The library is taken out of its Python package: only the two .so files and the licence are kept,
# so nothing here needs Python. It is built for 64-bit Arm Linux with glibc (Debian, not Alpine).
set -euo pipefail
[ $# = 1 ] || { sed -n '2,4p' "$0"; exit 2; }
here=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$1"
out=$(cd "$1" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

get() { # <list> <dir>
	mkdir -p "$2"
	while read -r sum url; do
		file="$2/$(basename "$url")"
		if [ ! -f "$file" ] || ! echo "$sum  $file" | sha256sum --check --status; then
			echo "get $(basename "$url")"
			curl -fsSL --retry 3 -o "$file.part" "$url"
			echo "$sum  $file.part" | sha256sum --check --quiet
			mv "$file.part" "$file"
		fi
	done <"$1"
}

get "$here/speech/library.txt" "$tmp"
unzip -q "$tmp"/*.whl -d "$tmp/lib"
mkdir -p "$out/moonshine_voice" "$out/moonshine_voice.libs"
cp "$tmp/lib/moonshine_voice/libmoonshine.so" "$out/moonshine_voice/"
cp "$tmp"/lib/moonshine_voice.libs/libonnxruntime-*.so* "$out/moonshine_voice.libs/"
cp "$tmp"/lib/moonshine_voice-*.dist-info/licenses/LICENSE "$out/moonshine_voice/LICENSE"

for list in "$here"/speech/models/*.txt; do
	get "$list" "$out/models/$(basename "$list" .txt)"
done
chmod -R a+rX "$out"
du -sh "$out"
