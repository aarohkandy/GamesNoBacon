#!/bin/bash
# Fetch the sampled instruments from their official sources (run on the render server, ~/gamesnobacon/score).
# VSCO 2 CE and VCSL are CC0. University of Iowa MIS: "used for any projects, without restrictions".
set -e
cd ~/gamesnobacon/score; mkdir -p samples/iowa licences; cd samples
S="Strings/Cello Section/susvib
Strings/Cello Section/trem
Strings/Cello Section/pizzT
Strings/Solo Contrabass/SusNV
Strings/Solo Contrabass/SusVib
Strings/Solo Contrabass/Pizz
Strings/Viola Section/susvib
Brass/F Horn/sus
Brass/Tenor Trombone/sus
Brass/Tuba/sus
Brass/Trumpet/sus
Brass/Trumpet/straightM-sus
Woodwinds/Flute/susNV"
git -C VSCO-2-CE sparse-checkout set --no-cone $(printf '%s\n' "$S" | sed 's/ /?/g;s/^/\//;s/$/\//') /LICENSE /README.md
git -C VSCO-2-CE checkout -q
V="Chordophones/Zithers/Upright Piano, Knight/Sustains
Chordophones/Zithers/Psaltery, Bowed and Plucked/LongBow
Idiophones/Friction Idiophones/Wine Glasses
Idiophones/Struck Idiophones/Vibraphone/Bowed
Idiophones/Struck Idiophones/Anvil
Idiophones/Struck Idiophones/Brake Drum
Idiophones/Struck Idiophones/Tubular Bells 1
Membranophones/Struck Membranophones/Bass Drum 2"
git -C VCSL sparse-checkout set --no-cone $(printf '%s\n' "$V" | sed 's/ /?/g;s/^/\//;s/$/\//') /LICENSE /README.md
git -C VCSL checkout -q
cp VSCO-2-CE/LICENSE ../licences/VSCO-2-CE-LICENSE.txt; cp VCSL/LICENSE ../licences/VCSL-LICENSE.txt
cd iowa
curl -sSL -A score-render https://theremin.music.uiowa.edu/MIS.html | sed 's/<[^>]*>/ /g' | tr -s ' \t' ' ' | grep -A2 -E "Musical Instrument Samples \(MIS\) are created" > ~/gamesnobacon/score/licences/Iowa-MIS-terms.txt
curl -sSL -A score-render https://theremin.music.uiowa.edu/MIScello2012.html -o page.html
grep -oE 'sound files/MIS/Strings/cello2012/Cello\.arco\.(pp|mf)\.sul[CGDA]\.[A-Za-z0-9]+\.stereo\.aif' page.html | sort -u | while read -r f; do
  b=$(basename "$f"); [ -s "$b" ] || curl -sSfL -A score-render "https://theremin.music.uiowa.edu/${f// /%20}" -o "$b"
done
echo DONE; du -sh . ../VSCO-2-CE ../VCSL; ls | wc -l
