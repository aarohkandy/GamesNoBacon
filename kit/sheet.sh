#!/bin/bash
# sheet.sh out.jpg cols cellwidth img1 img2 ... : 16:9 contact sheet
out=$1; cols=$2; w=$3; shift 3; h=$((w*9/16)); a=(); n=$#; fc=""; v=""; lay=""; i=0
for f in "$@"; do a+=(-i "$f"); fc+="[${i}:v]scale=${w}:${h}[v${i}];"; v+="[v${i}]"; lay+="$((i%cols*w))_$((i/cols*h))|"; i=$((i+1)); done
ffmpeg -v error -y "${a[@]}" -filter_complex "${fc}${v}xstack=inputs=${n}:fill=black:layout=${lay%|}" -frames:v 1 -update 1 "$out"
