#!/bin/sh
# The only way to put the cast into Afterlight:  [COLLAR=<shasum of the approved collar.js>] sh kit/humans/install.sh
# Heads come from out/ship (compressed; never the masters in out/), hair from hd/out/a2, plus kit/skin.js and kit/collar.js.
# The install counts only if the five then build and draw cleanly; otherwise the last set that did is put back (out/last-good).
set -eu
cd "$(dirname "$0")/.."
SHIP=humans/out/ship HAIR=${HAIR:-humans/hd/out/a2} # override only to hold the hair while it is being rebuilt
GAME=../GamesNoBacon/afterlight
DST=$GAME/assets/models/humans
GOOD=humans/out/last-good
MAX=5242880 # a full head above 5 MB is a master
LIST=$(mktemp)
LOG=$(mktemp)
trap 'rm -f "$LIST" "$LOG"' EXIT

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
# a collar.js that differs from the last good one goes in only by the hash its author gave with "ready"
if [ -f $GOOD/collar.js ] && ! cmp -s collar.js $GOOD/collar.js; then
  case "$(shasum <collar.js)" in
    "${COLLAR:-none}"*) ;;
    *) echo "FAIL: collar.js is not the approved copy (give COLLAR=<its shasum>). Nothing installed." >&2; exit 1 ;;
  esac
fi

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

# build all five (node), then draw them in a browser on the render server, and check it drew these very files
files=$(while read -r from to; do printf '%s/%s ' "$PWD" "$to"; done <"$LIST")
want=$(cat $files | shasum | cut -d' ' -f1)
if [ $bad = 0 ] && ! (cd $GAME && node --test tests/heads.test.mjs) >"$LOG" 2>&1; then
  bad=1
  grep -E "^not ok|rror|missing|unavailable" "$LOG" | head -5 >&2
fi
if [ $bad = 0 ]; then
  (cd $GAME && python3 ../../kit/farm.py shot afterlight --scale 1 --no-build --box render-2 --timeout 150 -- node scripts/check-faces.mjs $files) >"$LOG" 2>&1 || bad=1
  grep -q "^FACES ok" "$LOG" && grep -q "^FACES files $want" "$LOG" || bad=1
  grep -E "^FACES|rror|unavailable|MISSING|^farm: (ok|fail)" "$LOG" | cut -c1-200 | head -8
fi

if [ $bad != 0 ]; then
  if [ -f $GOOD/collar.js ]; then
    while read -r from to; do cp "$GOOD/${to##*/}" "$to"; done <"$LIST"
    echo "FAIL: not counted; the last good set is back in the game" >&2
  fi
  exit 1
fi
mkdir -p $GOOD
while read -r from to; do cp "$to" "$GOOD/${to##*/}"; done <"$LIST"
echo "installed $(grep -c . "$LIST") files, hashes match, all five build and draw"
