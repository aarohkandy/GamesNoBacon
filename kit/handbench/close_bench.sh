#!/bin/sh
# close_bench.sh  (on the server, from kit/handbench): the arm's length clips of clips/ through the app before the
# follow zoom (apps/before) and as it is now, scored by score.py. Nothing up close may get worse.
set -e
D=/dev/shm/parallax-far; V=$D/close
PY=$HOME/gamesnobacon/handbench/venv/bin/python; [ -x $PY ] || PY=/dev/shm/parallax-hands/venv/bin/python
mkdir -p $V
names=""
for f in clips/*.mp4; do n=$(basename $f .mp4); names="$names $n"; cp clips/$n.json $V/
  [ -s $V/$n.y4m ] || echo $f; done | xargs -P 8 -I{} sh -c 'ffmpeg -y -loglevel error -r 6 -i {} -pix_fmt yuv420p '$V'/$(basename {} .mp4).y4m'
names=$(for f in clips/*.mp4; do basename $f .mp4; done)
if [ ! -s $D/apps/before/hands.html ]; then echo "no snapshot of the app before"; exit 1; fi
for L in ${APPS:-before now}; do
  JOBS=${JOBS:-6} sh far_bench.sh $L $V $D/close-$L $names | grep -E "FAILED|ERRORS" || true
  echo "== $L"; # the table comes first; score.py then wants video frames for pictures of failures, which these clips do not have
  $PY score.py --videos $V --traces $D/close-$L > $D/close-$L/report.txt 2>&1 || true; sed "/^worst failures/,\$d" $D/close-$L/report.txt
done
