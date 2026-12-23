#!/bin/bash
# Once, on the render server: the sounds this score adds to ../src/fetch.sh, from their official sources.
set -e
mkdir -p ~/gamesnobacon/score-parallax/{src,own,licences,out}
cd ~/gamesnobacon/score-parallax
ln -sfn ~/gamesnobacon/score/samples samples
cp ~/gamesnobacon/score/licences/* licences/
cd own
[ -d VCSL ] || git clone -q --depth 1 --filter=blob:none --sparse https://github.com/sgossner/VCSL.git
M="Membranophones/Struck Membranophones"; I="Idiophones/Struck Idiophones"
git -C VCSL sparse-checkout set --no-cone $(printf '%s\n' "$M/Frame Drum" "$M/Darbuka" "$M/Conga" "$M/Bass Drum 1" "$M/Tom 1" "$M/Tom 2" "$I/Cajon" "$I/Claps" "$I/Slit Drum" "$I/Gong 1" "$I/Gong 2" "$I/Shaker, Small" "$I/Shaker, Large" "$I/Woodblock" "$I/Hand Chimes" "$I/Suspended Cymbal 1" "Idiophones/Plucked Idiophones" "Membranophones/Other Membranophones/Ocean Drum" "Chordophones/Zithers/Upright Piano, Knight/Releases" "Chordophones/Zithers/Dan Tranh/Normal" "Aerophones/Lip Aerophones/Didgeridoo" "Aerophones/Reed Aerophones/Tenor Saxophone/Vibrato" "Aerophones/Reed Aerophones/Tenor Saxophone/Non-Vibrato" "Aerophones/Free Aerophones/Harmonica-Hohner-Special20-C/Sustains/Soft" | sed 's/ /?/g;s/^/\//;s/$/\//') /LICENSE /README.md
git -C VCSL checkout -q
cp VCSL/LICENSE ../licences/VCSL-LICENSE.txt
curl -sS https://zenodo.org/api/records/1193957 > vocalset.json
python3 -c "import json;d=json.load(open('vocalset.json'));m=d['metadata'];print(m['title'],m.get('license'),[(f['key'],f['size'],f['checksum']) for f in d['files']])"
# the 80 VocalSet takes we use, pulled one by one out of the 2 GB zip
HERE=~/gamesnobacon/score-parallax
python3 "$HERE/src/rz.py" "$HERE/src/vocal-list.txt"
