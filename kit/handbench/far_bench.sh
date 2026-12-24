#!/bin/sh
# far_bench.sh APP_LABEL VIDEOS_DIR OUT CLIP...  (on the server, from kit/handbench): builds hands.html of the app at
# /dev/shm/parallax-far/apps/APP_LABEL, plays each clip into it as the webcam, leaves traces in OUT.
# APP_LABEL "now" is copied fresh from the working tree first.
set -e
HERE=$(pwd)
D=/dev/shm/parallax-far
L=$HOME/gamesnobacon/live/GamesNoBacon/parallax
LABEL=$1; VIDEOS=$2; OUT=$3; shift 3
APP=$D/apps/$LABEL
mkdir -p $D/apps $OUT
rm -rf $D/apps/kit && cp -r $HERE/../../GamesNoBacon/kit $D/apps/kit
if [ $LABEL != before ]; then
  rm -rf $APP && mkdir -p $APP/tactical
  P=$HERE/../../GamesNoBacon/parallax
  cp -r $P/src $P/hands.html $P/package.json $APP/
  # FROZEN=1: the game's rules as they were in apps/before (others edit them), so that only the follow zoom differs
  if [ "$FROZEN" ]; then
    cp -r $D/apps/before/tactical/client $D/apps/before/tactical/shared $APP/tactical/
    sed -i 's/campaign: true, body: lean,/campaign: true, body: true,/' $APP/tactical/client/camera-source.ts
    grep -q 'campaign: true, body: true,' $APP/tactical/client/camera-source.ts
  else
    cp -r $P/tactical/client $P/tactical/shared $APP/tactical/
  fi
  # a label like w32 tries a window 3.2 shoulder widths wide
  case $LABEL in w[0-9][0-9]) n=${LABEL#w}; sed -i "s/^  wide: 4.5,/  wide: ${n%?}.${n#?},/" $APP/src/follow.ts; grep -q "wide: ${n%?}.${n#?}," $APP/src/follow.ts ;; esac
fi
cd $APP
ln -sfn $L/node_modules node_modules; ln -sfn $L/public public
cat > bench.vite.config.mjs <<'C'
import { defineConfig } from 'vite'
export default defineConfig({ publicDir: false, worker: { format: 'es' }, logLevel: 'warn', resolve: { dedupe: ['three'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, rollupOptions: { input: { hands: 'hands.html' } } } })
C
export PATH=$HOME/gamesnobacon/tools/node/bin:$PATH
export PLAYWRIGHT_BROWSERS_PATH=$HOME/gamesnobacon/pw
# a shared server can take minutes to start a model: the copy under test must not give up on it
sed -i 's/^const FRAME_TIMEOUT = 4000/const FRAME_TIMEOUT = 600000/; s/^const INITIALIZATION_TIMEOUT = 60000/const INITIALIZATION_TIMEOUT = 600000/' src/camera.ts
# the clips play at 6 frames a second on a slowed clock: not the slow camera that gets asked for a smaller picture
sed -i 's/?? 30) < 24) {/?? 30) < 1) {/' src/camera.ts
node node_modules/vite/bin/vite.js build -c bench.vite.config.mjs > build.log 2>&1 < /dev/null || { cat build.log; exit 1; }
node $HERE/trace.mjs --app $APP --videos $VIDEOS --out $OUT --jobs ${JOBS:-5} "$@" < /dev/null
