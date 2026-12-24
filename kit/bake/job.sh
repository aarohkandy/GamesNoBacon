#!/bin/bash
# One set, on a render box, queued as a Blender job by farm.py (bake.py sends it). cwd = the game folder.
#   job.sh <game> <set> <viewsdir or ->      The geometry dump stays in this job's own folder, never crosses the network.
game=$1; set=$2; views=$3
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d /var/tmp/bake.XXXXXX)
trap 'rm -rf "$work"' EXIT
set -o pipefail
command -v timeout >/dev/null || timeout() { shift; "$@"; }  # macOS
blender="$HOME/blender-5.3.1-linux-x64/blender"; [ -x "$blender" ] || blender=blender  # the M3 Pro's own
cfg=$(node -e 'const c=require(process.argv[1])[process.argv[2]]??{};console.log(JSON.stringify({...c.default,...c[process.argv[3]],...JSON.parse(process.env.BAKE_CFG||"{}")}))' "$here/sets.json" "$game" "$set") || exit 1
timeout 900 node "$here/export.mjs" "$game" "$set" "$work" 2>&1 | grep -v 404 || exit 1
if [ -n "$BAKE_CHECK" ]; then  # no render: do the shipped maps still fit the set's meshes?
  node "$here/check.mjs" "$work/dump.json" "$here/maps/$game/$set/bake.json"; exit
fi
BLENDER_USER_RESOURCES=$work/blender-user "$blender" -b --factory-startup -t 16 \
  --python-exit-code 1 -P "$here/bake_blender.py" -- "$work" "$here/maps/$game/$set" "$cfg" 2>&1 |
  tee "$work/blender.log" | grep -E '^\[|Error|Traceback|File ' || exit 1
if grep -q 'Insufficient Memory\|MTLCommandBufferError\|out of memory' "$work/blender.log"; then
  # Cycles goes on after the GPU refuses work and writes black maps: never let those pass for a bake
  echo "Error: the GPU ran out of memory, these maps are unusable. Run again when the machine is less busy, or without --m3."
  rm -rf "$here/maps/$game/$set"; exit 1
fi
if [ "$views" != - ]; then timeout 900 node "$here/view.mjs" "$game" "$set" "$views" 2>&1 | grep -v 404; fi
