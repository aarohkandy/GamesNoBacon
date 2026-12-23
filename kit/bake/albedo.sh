#!/bin/bash
# Average linear reflectance of every mesh of each set (colour x texture x tint), to catch base colours too dark to
# bounce light. On a render box:  python3 kit/farm.py run <game> -- bash kit/bake/albedo.sh <game> <set>...
here=$(cd "$(dirname "$0")" && pwd)
game=$1; shift
for s in "$@"; do
  d=$(mktemp -d /var/tmp/albedo.XXXXXX)
  node "$here/export.mjs" "$game" "$s" "$d" 2>&1 | grep '^albedo' || echo "FAILED $s"
  rm -rf "$d"
done
