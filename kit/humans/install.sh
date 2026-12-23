#!/bin/sh
# The only way to put the cast into Afterlight:  sh kit/humans/install.sh
# Heads come from out/ship (compressed; never the masters in out/), hair from hd/out/a2, plus kit/skin.js and kit/collar.js.
set -eu
cd "$(dirname "$0")/.."
SHIP=humans/out/ship HAIR=${HAIR:-humans/hd/out/a2} # override only to hold the hair while it is being rebuilt
GAME=../GamesNoBacon/afterlight
DST=$GAME/assets/models/humans
MAX=5242880 # a full head above 5 MB is a master
LIST=$(mktemp)
trap 'rm -f "$LIST"' EXIT

for w in sil mara teo ines oda; do
  for f in head_$w.glb head_${w}_lite.glb head_${w}_face_spec.jpg head_${w}_face_height.png head_${w}_head_spec.jpg head_${w}_head_height.png; do
    echo "$SHIP/$f $DST/$f" >>"$LIST"
  done
  for f in hair_$w.glb hair_${w}_far.glb hair_${w}_aux.png hair_${w}_scalp_aux.png; do
    echo "$HAIR/$f $DST/$f" >>"$LIST"
  done
  size=$(wc -c <"$SHIP/head_$w.glb")
  [ "$size" -le $MAX ] || { echo "FAIL: $SHIP/head_$w.glb is $size bytes. Nothing installed." >&2; exit 1; }
done
echo "skin.js $GAME/src/film/kit/skin.js" >>"$LIST"
echo "collar.js $GAME/src/film/kit/collar.js" >>"$LIST"

# refuse before the game is touched
while read -r from to; do
  [ -s "$from" ] || { echo "FAIL: missing or empty $from. Nothing installed." >&2; exit 1; }
done <"$LIST"
node --check skin.js
node --check collar.js

# copy beside each target first, then rename: the game is never left with half a file
while read -r from to; do cp "$from" "$to.new"; done <"$LIST"
while read -r from to; do mv "$to.new" "$to"; done <"$LIST"

bad=0
while read -r from to; do
  a=$(shasum <"$from") b=$(shasum <"$to")
  [ "$a" = "$b" ] || { echo "FAIL: hash differs: $to" >&2; bad=1; }
done <"$LIST"
for w in sil mara teo ines oda; do
  size=$(wc -c <"$DST/head_$w.glb")
  [ "$size" -le $MAX ] || { echo "FAIL: installed head_$w.glb is $size bytes" >&2; bad=1; }
  echo "head_$w.glb $((size / 1024)) KB $(shasum <"$DST/head_$w.glb" | cut -c1-10)  hair $(shasum <"$DST/hair_$w.glb" | cut -c1-10)"
done
[ $bad = 0 ] || exit 1
echo "installed $(grep -c . "$LIST") files, hashes match"
