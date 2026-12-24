#!/bin/sh
# Take in an accepted piece for the cast:  sh take.sh <delivery folder>
# mouth:    <dir>/mouth.js + <dir>/assets/mouth/   (people.js already calls it)
# clothes:  <dir>/glb/<name>_<lod>.glb             (whole people, replacing the built ones)
# anything under <dir>/assets/ is laid over assets/. Changes to people.js or materials.js are never copied:
# apply those by hand. After taking clothes, do not rebuild those names with run.sh or they revert.
set -e
[ -d "$1" ] || { echo "usage: sh take.sh <delivery folder>"; exit 1; }
HERE=$(cd "$(dirname "$0")/.." && pwd)
WAS="${TMPDIR:-/tmp}/people-was-$$"; mkdir -p "$WAS"
put() {  # source, path inside kit/people
  [ -f "$HERE/$2" ] && { mkdir -p "$WAS/$(dirname "$2")"; cp "$HERE/$2" "$WAS/$2"; }
  mkdir -p "$HERE/$(dirname "$2")"; cp "$1" "$HERE/$2"; echo "  $2"
}
for f in "$1"/mouth.js "$1"/hair.js "$1"/headwear.js; do [ -f "$f" ] && put "$f" "$(basename "$f")"; done
[ -d "$1/assets" ] && (cd "$1/assets" && find . -type f ! -name .DS_Store) | while read -r f; do put "$1/assets/${f#./}" "assets/${f#./}"; done
for f in "$1"/glb/*.glb; do [ -f "$f" ] && put "$f" "assets/people/$(basename "$f")"; done
for f in "$HERE"/*.js; do node --check "$f"; done
echo "taken. replaced files kept in $WAS"
