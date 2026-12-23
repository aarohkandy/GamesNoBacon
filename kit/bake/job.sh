#!/bin/bash
# Runs on the render box (bake.py sends it through farm.py): job.sh <game> <views-dir or -> <set>...
# Sets bake side by side. The geometry dump stays in this job's own /var/tmp and never crosses the network.
game=$1; views=$2; shift 2
here=$(cd "$(dirname "$0")" && pwd)
blender=$HOME/blender-5.3.1-linux-x64/blender
export BLENDER_USER_RESOURCES=/var/tmp/blender-user
one() {
  set -o pipefail
  local d=/var/tmp/dump-$1 cfg
  cfg=$(node -e 'const c=require(process.argv[1])[process.argv[2]]??{};console.log(JSON.stringify({...c.default,...c[process.argv[3]]}))' "$here/sets.json" "$game" "$1") &&
  timeout 600 node "$here/export.mjs" "$game" "$1" "$d" 2>&1 | grep -v 404 &&
  "$blender" -b --factory-startup --python-exit-code 1 -P "$here/bake_blender.py" -- "$d" "$here/maps/$game/$1" "$cfg" 2>&1 |
    grep -E '^\[|Error|Traceback|File ' | sed "s/^/$1 /" || { echo "FAILED $1"; return 1; }
  if [ "$views" != - ] && node -e 'process.exit(require(process.argv[1])[process.argv[2]]?.[process.argv[3]]?0:1)' "$here/views.json" "$game" "$1"; then
    timeout 900 node "$here/view.mjs" "$game" "$1" "$views" 2>&1 | grep -v 404
  fi
}
fail=0
for s in "$@"; do one "$s" & done
for _ in "$@"; do wait -n || fail=1; done
exit $fail
