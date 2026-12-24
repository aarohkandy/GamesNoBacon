#!/bin/sh
# far_m3.sh  (on the M3, from the parallax folder, after its build): time per camera frame, real speed, real graphics
# card, before and after the follow zoom. Needs the app before at .far-m3/before beside this script. Time depends on
# the picture's size, not on what is in it: the arm's length clips serve, set in the middle of 1280x720 for "after".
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
V=$TMPDIR/v; mkdir -p $V/before $V/after
CLIPS="fast-bright-light slow-bright-light"
for c in $CLIPS; do
  cp $H/clips/$c.json $V/before/; cp $H/clips/$c.json $V/after/
  ffmpeg -y -loglevel error -i $H/clips/$c.mp4 -c:v mjpeg -q:v 3 -f mjpeg $V/before/$c.mjpeg
  # the frame number in the bottom-left corner is drawn again at the large picture's size
  ffmpeg -y -loglevel error -i $H/clips/$c.mp4 -filter_complex '[0:v]split[a][b];[a]scale=960:720,pad=1280:720:160:0[p];[b]crop=140:10:0:470,scale=280:20:flags=neighbor[s];[p][s]overlay=0:700' \
    -c:v mjpeg -q:v 3 -f mjpeg $V/after/$c.mjpeg
done
for round in 1 2; do
  node $H/trace.mjs --speed --app $B --videos $V/before --out $TMPDIR/before-$round $CLIPS
  node $H/trace.mjs --speed --app $P --videos $V/after --out $TMPDIR/after-$round $CLIPS
done
python3 - $TMPDIR <<'PY'
import glob, json, os, sys
import statistics as st
for label in ('before', 'after'):
    for clip in ('fast-bright-light', 'slow-bright-light'):
        track, age, rate, hands, size = [], [], [], [], None
        for p in glob.glob(f'{sys.argv[1]}/{label}-*/{clip}.trace.json'):
            T = json.load(open(p))
            raw = [x for x in T['raw'] if x['t'] >= T['from']]
            events = [x['type'] for x in T['events'] if x['t'] >= T['from']]
            age += [x['age'] for x in raw]
            rate.append(1000 * (len(raw) - 1) / (raw[-1]['t'] - raw[0]['t']))
            track.append(T['stats']['trackMs'])
            hands.append(sum(bool(x['hands']) for x in raw) / len(raw))
            size = raw[-1]['size']
            print(label, clip, 'throws', events.count('burst'), 'span', T['stats'].get('span'), T['stats'].get('tracker'), T.get('errors', [])[3:4])
        q = lambda v, f: sorted(v)[int(f * (len(v) - 1))]
        print(f'{label:6} {clip:18} picture {size}  results/s {st.mean(rate):5.1f}  capture to result ms median {q(age, .5):5.1f} p90 {q(age, .9):5.1f}'
              f'  hand model ms {st.mean(track):5.1f}  frames with a hand {100 * st.mean(hands):3.0f}%')
PY
