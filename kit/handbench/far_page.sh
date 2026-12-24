#!/bin/sh
# far_page.sh OUTDIR  (on render-2, from the parallax folder, after far_bench.sh): the hand practice page alone, with
# the rules the far bench measured (apps/before/tactical: others edit the live ones) and today's src/. Built without
# public/, which is copied beside it afterwards, for a frozen copy under try/.
set -e
P=$(pwd)
B=$P/../parallax-page
rm -rf $B && mkdir -p $B/tactical
cp -r $P/src $P/hands.html $P/package.json $B/
cp -r /dev/shm/parallax-far/apps/before/tactical/client /dev/shm/parallax-far/apps/before/tactical/shared $B/tactical/
sed -i 's/campaign: true, body: lean,/campaign: true, body: true,/' $B/tactical/client/camera-source.ts
grep -q 'campaign: true, body: true,' $B/tactical/client/camera-source.ts
ln -s $P/node_modules $B/node_modules
# SLOW=1, for a smoke test only: a shared server can take minutes to start a model
[ "$SLOW" ] && sed -i 's/^const FRAME_TIMEOUT = 4000/const FRAME_TIMEOUT = 600000/; s/^const INITIALIZATION_TIMEOUT = 60000/const INITIALIZATION_TIMEOUT = 600000/' $B/src/camera.ts
cat > $B/page.vite.config.mjs <<C
import people from '../kit/people/vite.js'
export default { publicDir: false, plugins: [people()], worker: { format: 'es' }, resolve: { dedupe: ['three'] },
  build: { outDir: '$1', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 4000, rollupOptions: { input: { hands: 'hands.html' } } } }
C
(cd $B && node node_modules/vite/bin/vite.js build -c page.vite.config.mjs)
