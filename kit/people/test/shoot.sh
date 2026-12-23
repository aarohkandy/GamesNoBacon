#!/bin/sh
# Pictures of the cast from the render box:  sh shoot.sh jobs.json out-dir   (software GL: looks only, never speed)
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
CONF=${CONF:-/Users/aaroh/gamebacon/downloads/render-ssh.conf}
BOX=${BOX:-render-2}
W=/dev/shm/kitpeople/site
mkdir -p "$2"
ssh -F "$CONF" "$BOX" "mkdir -p $W && rm -rf $W/out && [ -e $W/three ] || cp -r \$HOME/gamesnobacon/live/GamesNoBacon/crosswind/node_modules/three $W/three"
(cd "$HERE/.." && COPYFILE_DISABLE=1 tar -cz --exclude=build --exclude=clips.json.bak . ) | ssh -F "$CONF" "$BOX" "rm -rf $W/people && mkdir -p $W/people && tar -xzf - -C $W/people"
scp -q -F "$CONF" "$1" "$BOX:$W/jobs.json"
ssh -F "$CONF" "$BOX" "cd $W && PATH=\$HOME/gamesnobacon/tools/node/bin:\$PATH LP_NUM_THREADS=16 nice node people/test/shoot.mjs $W $W/out jobs.json"
ssh -F "$CONF" "$BOX" "cd $W/out && tar -cz ." | tar -xzf - -C "$2"
