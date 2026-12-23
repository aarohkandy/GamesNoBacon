#!/bin/bash
# Crosswind samples, on render-1 in ~/gamesnobacon/score/cw/samples. Extracts from the shared clones without
# touching their working trees. VSCO 2 CE and VCSL are CC0. Accordion/harmonium: FluidR3 GM (MIT, Ubuntu package
# fluid-soundfont-gm), single notes rendered by sf2notes.py.
set -e
S=~/gamesnobacon/score; D=$S/cw/samples; mkdir -p $D/VSCO $D/VCSL $S/cw/licences
B="Brass"; W="Woodwinds"; T="Strings"
git -C $S/samples/VSCO-2-CE archive HEAD "$B/OldTrombone" "$B/Trumpet/susvib" "$B/Trumpet/stac" "$B/Trumpet/sus" \
  "$B/Tenor Trombone/sus" "$B/Tenor Trombone/stac" "$B/F Horn/sus" "$B/F Horn/stac" "$B/Tuba/sus" "$B/Tuba/stac" \
  "$W/Clarinet/susLong" "$W/Clarinet/stac" "$W/Bassoon/vib" "$T/Solo Violin/Arco Vib" "$T/Solo Violin/spic" \
  "$T/Solo Contrabass/Pizz" "$T/Solo Contrabass/SusNV" "$T/Cello Section/susvib" "$T/Cello Section/trem" \
  "VSCO 1 Percussion/drums/bass" | tar -x -C $D/VSCO
I="Idiophones/Struck Idiophones"; M="Membranophones/Struck Membranophones"
git -C $S/samples/VCSL archive HEAD "$I/Claps" "$I/Anvil" "$I/Brake Drum" "$I/Woodblock" "$I/Suspended Cymbal 1" \
  "$I/Clash Cymbals 1" "$I/Tambourine 1" "$I/Tubular Bells 1" "$I/Cajon" "$I/Sleigh Bells" \
  "$M/Snare Drum, Rope Tension" "$M/Bass Drum 2" "$M/Frame Drum" "Chordophones/Zithers/Upright Piano, Knight/Sustains" \
  | tar -x -C $D/VCSL
cp /usr/share/doc/fluid-soundfont-gm/copyright $S/cw/licences/FluidR3-GM-MIT.txt
du -sh $D
