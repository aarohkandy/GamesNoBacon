#!/bin/sh
# crops.sh out.jpg "W:H:X:Y" img...   2x nearest-neighbour crops side by side
out=$1; box=$2; shift 2; a=; f=; i=0
for x in "$@"; do a="$a -i $x"; f="$f[$i]crop=$box,scale=iw*2:ih*2:flags=neighbor,pad=iw+6:ih:0:0:red[c$i];"; i=$((i+1)); done
s=; j=0; while [ $j -lt $i ]; do s="$s[c$j]"; j=$((j+1)); done
if [ $i = 1 ]; then tail="${f%\;}"; ffmpeg -v error -y $a -filter_complex "$tail" -map "[c0]" -q:v 2 $out; exit; fi
ffmpeg -v error -y $a -filter_complex "${f}${s}hstack=inputs=$i" -q:v 2 $out
