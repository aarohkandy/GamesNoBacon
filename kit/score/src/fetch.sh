#!/bin/bash
# Fetch the sampled instruments from their official sources and make the venv. Run on a render server:
#     SCORE_ROOT=/dev/shm/score bash fetch.sh
# VSCO 2 CE and VCSL are CC0. University of Iowa MIS: "used for any projects, without restrictions".
# Only ever adds folders to the checkouts, so it is safe to run where other renders already work.
set -e
ROOT=${SCORE_ROOT:-$HOME/gamesnobacon/score}
mkdir -p "$ROOT/samples/iowa" "$ROOT/licences" "$ROOT/out"; cd "$ROOT/samples"

checkout() {  # repo, folders on stdin
  [ -d "$1" ] || { git clone -q --filter=blob:none --no-checkout --depth 1 "https://github.com/sgossner/$1.git" "$1"
                   git -C "$1" sparse-checkout set --no-cone /LICENSE /README.md; }
  sed 's/ /?/g;s/^/\//;s/$/\//' | xargs git -C "$1" sparse-checkout add
  git -C "$1" checkout -q
  cp "$1/LICENSE" "$ROOT/licences/$1-LICENSE.txt"
}

checkout VSCO-2-CE <<'LIST'
Strings/Cello Section/susvib
Strings/Cello Section/trem
Strings/Cello Section/pizzT
Strings/Solo Contrabass/SusNV
Strings/Solo Contrabass/SusVib
Strings/Solo Contrabass/Pizz
Strings/Viola Section/susvib
Strings/Solo Violin/Arco Vib
Strings/Solo Violin/Pizz
Strings/Harp
Brass/F Horn/sus
Brass/Tenor Trombone/sus
Brass/Tuba/sus
Brass/Trumpet/sus
Brass/Trumpet/straightM-sus
Woodwinds/Flute/susNV
Woodwinds/Clarinet/susLong
Woodwinds/Clarinet/stac
Woodwinds/Bassoon/vib
Woodwinds/Bassoon/stac
Percussion/Timpani
Percussion/Glock
LIST

checkout VCSL <<'LIST'
Chordophones/Zithers/Upright Piano, Knight/Sustains
Chordophones/Zithers/Upright Piano, Knight/Pedal
Chordophones/Zithers/Psaltery, Bowed and Plucked/LongBow
Chordophones/Composite Chordophones/Folk Harp
Aerophones/Free Aerophones/Harmonica-Hohner-Special20-C/Sustains
Idiophones/Friction Idiophones/Wine Glasses
Idiophones/Struck Idiophones/Vibraphone/Bowed
Idiophones/Struck Idiophones/Anvil
Idiophones/Struck Idiophones/Brake Drum
Idiophones/Struck Idiophones/Marimba
Idiophones/Struck Idiophones/Tubular Bells 1
Membranophones/Struck Membranophones/Bass Drum 2
Membranophones/Other Membranophones/Ocean Drum
LIST

cd iowa
curl -sSL -A score-render https://theremin.music.uiowa.edu/MIS.html | sed 's/<[^>]*>/ /g' | tr -s ' \t' ' ' | grep -A2 -E "Musical Instrument Samples \(MIS\) are created" > "$ROOT/licences/Iowa-MIS-terms.txt"
curl -sSL -A score-render https://theremin.music.uiowa.edu/MIScello2012.html -o page.html
grep -oE 'sound files/MIS/Strings/cello2012/Cello\.arco\.(pp|mf)\.sul[CGDA]\.[A-Za-z0-9]+\.stereo\.aif' page.html | sort -u | while read -r f; do
  b=$(basename "$f"); [ -s "$b" ] || curl -sSfL -A score-render "https://theremin.music.uiowa.edu/${f// /%20}" -o "$b"
done

cd "$ROOT"
[ -x venv/bin/python ] || { python3 -m venv venv && venv/bin/pip install -q numpy scipy soundfile; }
echo DONE; du -sh samples/*; ls samples/iowa | wc -l
