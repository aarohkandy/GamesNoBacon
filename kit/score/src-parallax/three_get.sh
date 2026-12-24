#!/bin/bash
# What three.py and three_hands.py need, on a render server. All CC0 (VCSL, VSCO 2 CE) or CC BY 4.0 (VocalSet),
# and Iowa MIS. First ../src/fetch.sh, then this, with the same SCORE_ROOT:
#     SCORE_ROOT=/dev/shm/score bash src-parallax/three_get.sh
# then, with engine.py, band.py, hands.py, main.py and places.py beside them:
#     venv/bin/python three.py works|ward|sleep && venv/bin/python three_hands.py
# The new files and their manifest entries (add.json: stems, pieces, hands) land in $SCORE_ROOT/out/add.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
cd "${SCORE_ROOT:?set SCORE_ROOT to the folder fetch.sh filled}"
M="Membranophones/Struck Membranophones"; I="Idiophones/Struck Idiophones"; A="Aerophones"
printf '%s\n' "$M/Frame Drum" "$M/Darbuka" "$M/Conga" "$M/Bass Drum 1" "$M/Tom 1" "$M/Tom 2" \
  "$I/Cajon" "$I/Claps" "$I/Slit Drum" "$I/Gong 1" "$I/Gong 2" "$I/Shaker, Small" "$I/Shaker, Large" "$I/Woodblock" \
  "$I/Hand Chimes" "$I/Suspended Cymbal 1" "$I/Vibraphone" "$I/Marimba" "Idiophones/Plucked Idiophones" \
  "Membranophones/Other Membranophones/Ocean Drum" "Chordophones/Composite Chordophones/Folk Harp" \
  "$A/Lip Aerophones/Didgeridoo" "$A/Reed Aerophones/Tenor Saxophone/Vibrato" \
  | sed 's/ /?/g;s/^/\//;s/$/\//' | xargs git -C samples/VCSL sparse-checkout add
git -C samples/VCSL checkout -q
printf '%s\n' "Brass/F Horn/mute" "Woodwinds/Bassoon/vib" "Woodwinds/Clarinet/susLong" "Woodwinds/Clarinet/stac" \
  "Woodwinds/Flute/susNV" | sed 's/ /?/g;s/^/\//;s/$/\//' | xargs git -C samples/VSCO-2-CE sparse-checkout add
git -C samples/VSCO-2-CE checkout -q
mkdir -p own
ln -sfn ../samples/VCSL own/VCSL
[ -d own/vocal ] || (cd own && python3 "$HERE/rz.py" "$HERE/vocal-list.txt")
