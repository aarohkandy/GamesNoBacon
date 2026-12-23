#!/bin/sh
# Build the cast on a render box:  sh run.sh [name ...]   (run from this folder on the Mac)
# Needs /dev/shm/kitpeople on the box holding repo/ (Microsoft-Rocketbox, sparse), venv/ (numpy pillow) and
# tools/gp/gltfpack (meshoptimizer 1.3 release). Results land in ../assets/people/.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
CONF=${CONF:-/Users/aaroh/gamebacon/downloads/render-ssh.conf}
BOX=${BOX:-render-2}
W=/dev/shm/kitpeople
scp -q -F "$CONF" "$HERE/mesh.py" "$HERE/tex.py" "$HERE/pack.py" "$HERE/../cast.json" "$BOX:$W/"
ssh -F "$CONF" "$BOX" "set -e; cd $W; mkdir -p mesh tex final
A=$W/repo/Assets/Avatars
NAMES='$*'; [ -n \"\$NAMES\" ] || NAMES=\$(python3 -c 'import json;print(\" \".join(json.load(open(\"cast.json\"))[\"people\"]))')
for n in \$NAMES; do rm -f mesh/\${n}_*.glb mesh/\${n}.uv.json final/\${n}_*.glb; done
printf '%s\n' \$NAMES | xargs -P 8 -I{} sh -c '\$HOME/blender-5.3.1-linux-x64/blender -b --factory-startup -t 8 -P mesh.py -- '\$A' cast.json mesh {} 2>&1 | grep -E \"^(PERSON|FAILED|Traceback)|Error|line [0-9]\" || true'
venv/bin/python tex.py \$A cast.json mesh tex \$NAMES
venv/bin/python pack.py mesh tex final tools/gp/gltfpack \$NAMES
du -sh final"
mkdir -p "$HERE/../assets/people"
for n in "${@:-}"; do
  if [ -n "$n" ]; then scp -q -F "$CONF" "$BOX:$W/final/${n}_*.glb" "$HERE/../assets/people/"
  else scp -q -F "$CONF" "$BOX:$W/final/*.glb" "$HERE/../assets/people/"; fi
done
ls -l "$HERE/../assets/people" | tail -n +2 | awk '{s+=$5; n++} END {printf "%d files, %.1f MB\n", n, s/1e6}'
cp "$HERE/../cast.json" "$HERE/../assets/cast.json"
