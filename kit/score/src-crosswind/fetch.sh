#!/bin/bash
# Crosswind score: everything needed to render, on a render server, in /dev/shm/score-crosswind (RAM disk; wiped
# at shutdown, rerun this). VSCO 2 CE and VCSL are CC0, from their authors' GitHub. Accordion and reed organ:
# FluidR3 GM (MIT, Ubuntu package fluid-soundfont-gm), single notes rendered by sf2notes.py.
set -e
D=/dev/shm/score-crosswind; mkdir -p $D/{src,repos,samples,licences,logs}; cd $D/repos
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -q --no-install-recommends fluidsynth fluid-soundfont-gm python3-venv >$D/logs/apt.log 2>&1
[ -x $D/venv/bin/python ] || { python3 -m venv $D/venv; $D/venv/bin/pip install -q numpy scipy soundfile matplotlib; }
B=Brass; W=Woodwinds; T=Strings
I="Idiophones/Struck Idiophones"; M="Membranophones/Struck Membranophones"
get() {  # repo name, then folders
  r=$1; shift
  [ -d $r ] || git clone -q --filter=blob:none --no-checkout --depth 1 https://github.com/sgossner/$r.git
  git -C $r sparse-checkout set --no-cone $(printf '%s\n' "$@" | sed 's/ /?/g;s/^/\//;s/$/\//') /LICENSE /README.md
  git -C $r checkout -q
  cp $r/LICENSE $D/licences/$r-LICENSE.txt
}
get VSCO-2-CE "$B/OldTrombone" "$B/Trumpet/susvib" "$B/Trumpet/stac" "$B/Trumpet/sus" "$B/Tenor Trombone/sus" \
  "$B/Tenor Trombone/stac" "$B/F Horn/sus" "$B/F Horn/stac" "$B/Tuba/sus" "$B/Tuba/stac" "$W/Clarinet/susLong" \
  "$W/Clarinet/stac" "$W/Bassoon/vib" "$T/Solo Violin/Arco Vib" "$T/Solo Violin/spic" "$T/Solo Contrabass/Pizz" \
  "$T/Solo Contrabass/SusNV" "$T/Cello Section/susvib" "$T/Cello Section/trem" "VSCO 1 Percussion/drums/bass"
get VCSL "$I/Claps" "$I/Anvil" "$I/Brake Drum" "$I/Woodblock" "$I/Suspended Cymbal 1" "$I/Clash Cymbals 1" \
  "$I/Tambourine 1" "$I/Tubular Bells 1" "$I/Cajon" "Aerophones/Edge-blown Aerophones/Train Whistle, Toy" "$M/Snare Drum, Rope Tension" "$M/Bass Drum 2" "$M/Frame Drum" \
  "Chordophones/Zithers/Upright Piano, Knight/Sustains"
ln -sfn $D/repos/VSCO-2-CE $D/samples/VSCO; ln -sfn $D/repos/VCSL $D/samples/VCSL
cp /usr/share/doc/fluid-soundfont-gm/copyright $D/licences/FluidR3-GM-MIT.txt
[ -d $D/samples/gm/tango ] || $D/venv/bin/python $D/src/sf2notes.py $D/samples/gm
du -sh $D
