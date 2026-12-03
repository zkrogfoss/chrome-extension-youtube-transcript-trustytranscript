#!/bin/sh
# Zips the extension for the Chrome Web Store and a GitHub release: only what the browser loads, plus the licence.
set -eu
cd "$(dirname "$0")"
version=$(plutil -extract version raw manifest.json)
out="dist"
zip="TrustyTranscript-$version.zip"
rm -rf "$out"
mkdir -p "$out"
# -X leaves out macOS extra file attributes (owner ids, metadata) that the browser never needs.
zip -q -r -X "$out/$zip" LICENSE *.js *.html *.css icons
# The manifest goes in without its "key" line: the key only gives an unpacked copy the store item's id, and the store issues its own
# (whether it accepts a key in an upload is not documented, 2026-12-03).
mkdir "$out/stage"
grep -v '^  "key":' manifest.json > "$out/stage/manifest.json"
(cd "$out/stage" && zip -q -X "../$zip" manifest.json)
rm -rf "$out/stage"
(cd "$out" && shasum -a 256 "$zip" > "$zip.sha256")
echo "Built: $PWD/$out/$zip"
unzip -l "$out/$zip" | tail -n +4 | sed '$d' | sed '$d' | awk '{print "  " $4}'
