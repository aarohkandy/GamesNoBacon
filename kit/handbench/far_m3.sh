#!/bin/sh
# far_m3.sh  (on the M3, from the parallax folder, after its build): time per camera frame, real speed, real graphics
# card, before and after the follow zoom. Needs .far-m3/{before,videos,videos-before} beside this script.
set -e
H=$(cd $(dirname $0) && pwd)
P=$(pwd)
B=$P/../parallax-before
rm -rf $B; cp -r $H/.far-m3/before $B
ln -s $P/node_modules $B/node_modules; ln -s $P/public $B/public
cat > $B/bench.vite.config.mjs <<'C'
import { defineConfig } from 'vite'
export default defineConfig({ publicDir: false, worker: { format: 'es' }, logLevel: 'warn', resolve: { dedupe: ['three'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, rollupOptions: { input: { hands: 'hands.html' } } } })
C
(cd $B && node node_modules/vite/bin/vite.js build -c bench.vite.config.mjs > build.log 2>&1) || { cat $B/build.log; exit 1; }
for round in 1 2; do
  node $H/trace.mjs --speed --app $B --videos $H/.far-m3/videos-before --out $TMPDIR/before-$round far-060-bright far-200-bright
  node $H/trace.mjs --speed --app $P --videos $H/.far-m3/videos --out $TMPDIR/after-$round far-060-bright far-200-bright
done
python3 - $TMPDIR <<'PY'
import glob, json, os, sys
import statistics as st
for label in ('before', 'after'):
    for clip in ('far-060-bright', 'far-200-bright'):
        track, age, rate, hands, size = [], [], [], [], None
        for p in glob.glob(f'{sys.argv[1]}/{label}-*/{clip}.trace.json'):
            T = json.load(open(p))
            raw = [x for x in T['raw'] if x['t'] >= T['from']]
            age += [x['age'] for x in raw]
            rate.append(1000 * (len(raw) - 1) / (raw[-1]['t'] - raw[0]['t']))
            track.append(T['stats']['trackMs'])
            hands.append(sum(bool(x['hands']) for x in raw) / len(raw))
            size = raw[-1]['size']
        q = lambda v, f: sorted(v)[int(f * (len(v) - 1))]
        print(f'{label:6} {clip:15} picture {size}  results/s {st.mean(rate):5.1f}  capture to result ms median {q(age, .5):5.1f} p90 {q(age, .9):5.1f}'
              f'  hand model ms {st.mean(track):5.1f}  frames with a hand {100 * st.mean(hands):3.0f}%')
PY
