#!/bin/sh
# The whole cast as two pictures: faces.jpg (24 heads) and cast.jpg (24 full bodies):  sh sheet.sh out-dir [light]
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
CONF=${CONF:-/Users/aaroh/gamebacon/downloads/render-ssh.conf}
BOX=${BOX:-render-2}
mkdir -p "$1"
python3 - "$HERE/../cast.json" "$1/jobs.json" "${2:-cabin}" <<'PY'
import json, sys
c = list(json.load(open(sys.argv[1]))["people"])
jobs = [{"file": f"line{i}.jpg", "names": c[i*6:i*6+6], "view": "full", "light": "dawn", "width": 1600, "height": 760, "yaw": 0} for i in range(4)]
jobs += [{"file": f"face_{i:02d}_{n}.jpg", "names": [n], "view": "face", "light": sys.argv[3], "width": 600, "height": 600, "yaw": 22} for i, n in enumerate(c)]
json.dump(jobs, open(sys.argv[2], "w"))
PY
sh "$HERE/shoot.sh" "$1/jobs.json" "$1/shots" 2>&1 | grep -E "page error|FAILED" || true
ssh -F "$CONF" "$BOX" "rm -rf /dev/shm/kitpeople/sheets && mkdir -p /dev/shm/kitpeople/sheets"
(cd "$1/shots" && COPYFILE_DISABLE=1 tar -cz *.jpg) | ssh -F "$CONF" "$BOX" "cd /dev/shm/kitpeople/sheets && tar -xzf - 2>/dev/null &&
  ffmpeg -v error -y -pattern_type glob -i 'face_*.jpg' -vf scale=400:400,tile=6x4 -frames:v 1 -q:v 3 faces.jpg &&
  ffmpeg -v error -y -pattern_type glob -i 'line*.jpg' -vf tile=1x4 -frames:v 1 -q:v 3 cast.jpg"
scp -q -F "$CONF" "$BOX:/dev/shm/kitpeople/sheets/faces.jpg" "$BOX:/dev/shm/kitpeople/sheets/cast.jpg" "$1/"
