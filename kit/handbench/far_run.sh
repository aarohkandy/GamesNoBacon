#!/bin/sh
# far_run.sh  (on the server, from kit/handbench, after far_render.sh): the far clips of this box through the app
# before the follow zoom (apps/before, at 640x480) and as it is now (1280x720), then the table. APPS limits it.
set -e
D=/dev/shm/parallax-far
PY=$HOME/gamesnobacon/handbench/venv/bin/python; [ -x $PY ] || PY=/dev/shm/parallax-hands/venv/bin/python
[ "$POSTED" ] || $PY far.py post $D/hb
names=$(cd $D/hb/videos && ls far-*.json | sed 's/\.json//')
[ "$ONLY" ] && names=$(for n in $names; do case " $ONLY " in *" $n "*) echo $n;; esac; done)
for L in ${APPS:-before now}; do
  V=$D/hb/videos; [ $L = before ] && V=$D/hb/videos-before
  for n in $names; do rm -f $D/far-$L/$n.trace.json; done
  JOBS=${JOBS:-4} sh far_bench.sh $L $V $D/far-$L $names | grep -E "FAILED|ERRORS" | cut -c1-300 || true
done
for L in ${APPS:-before now}; do
  V=$D/hb/videos; [ $L = before ] && V=$D/hb/videos-before
  $PY far.py score $V $D/far-$L
done
