#!/bin/sh
# far_render.sh WORKERS [CHUNK]  (on the server, from kit/handbench): the far clips of clips.FAR at 1280x720,
# split by frames, into /dev/shm/parallax-far/hb. Safe to run again: finished frames are kept. ONLY="name ..." limits it.
set -e
H=/dev/shm/parallax-far/hb
mkdir -p $H/logs $H/frames $H/truth $H/videos
cp render.py clips.py $H/
[ -e $H/assets ] || cp -r /dev/shm/parallax-hands-throw/hb/assets $H/assets
cd $H
export OMP_NUM_THREADS=${THREADS:-4} OMP_WAIT_POLICY=PASSIVE
python3 - "${2:-25}" <<'P' > todo.txt
import sys, os, clips
chunk = int(sys.argv[1])
for c in clips.FAR:
    if os.environ.get("ONLY") and c["name"] not in os.environ["ONLY"].split():
        continue
    n = int(round(clips.build(c['name'])[3] * 30))
    missing = [i for i in range(n) if not os.path.exists(f"frames/{c['name']}/{i:04d}.png")]
    for a in range(0, len(missing), chunk):
        print(c['name'], ','.join(map(str, missing[a:a + chunk])))
P
wc -l todo.txt
THREADS=${THREADS:-4} nice -n 5 xargs -P $1 -n 2 sh -c '$HOME/blender-5.3.1-linux-x64/blender -b --python-exit-code 1 --python render.py -- "$0" --frames "$1" --samples 2 --threads ${THREADS:-4} > logs/$0-${1%%,*}.log 2>&1 || echo FAIL $0 ${1%%,*}' < todo.txt
echo ALL RENDERED
