#!/bin/bash
# Runs on a render box (bake.py sends it): job.sh <game> <viewsdir or -> <set>...      cwd = the game folder
# Three sets at a time, 24 threads each: the box is shared. The geometry dump stays in this job's own folder.
game=$1; views=$2; shift 2
here=$(cd "$(dirname "$0")" && pwd)
blender=$HOME/blender-5.3.1-linux-x64/blender
export FARM_CHROME=${FARM_CHROME:-$(ls $HOME/gamesnobacon/pw/chromium-*/chrome-linux64/chrome | sort -V | tail -1)}
work=$(mktemp -d /var/tmp/bake.XXXXXX)
export BLENDER_USER_RESOURCES=$work/blender-user
one() {
  set -o pipefail
  local d=$work/$1 cfg
  cfg=$(node -e 'const c=require(process.argv[1])[process.argv[2]]??{};console.log(JSON.stringify({...c.default,...c[process.argv[3]]}))' "$here/sets.json" "$game" "$1") &&
  timeout 900 node "$here/export.mjs" "$game" "$1" "$d" 2>&1 | grep -v 404 &&
  "$blender" -b --factory-startup -t ${BAKE_THREADS:-24} --python-exit-code 1 -P "$here/bake_blender.py" -- "$d" "$here/maps/$game/$1" "$cfg" 2>&1 |
    grep -E '^\[|Error|Traceback|File ' | sed "s/^/$1 /" || { echo "FAILED $1"; return 1; }
  if [ "$views" != - ]; then
    timeout 900 node "$here/view.mjs" "$game" "$1" "$views" 2>&1 | grep -v 404
  fi
}
fail=0
for s in "$@"; do
  one "$s" &
  while [ $(jobs -rp | wc -l) -ge ${BAKE_PARALLEL:-3} ]; do wait -n || fail=1; done
done
while [ $(jobs -rp | wc -l) -gt 0 ]; do wait -n || fail=1; done
rm -rf "$work"
exit $fail
