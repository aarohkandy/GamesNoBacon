#!/bin/sh
# far_repeat.sh CLIP [TIMES]  (on the server, from kit/handbench, after close_bench.sh): one arm's length clip again and
# again through both apps, to tell a real difference from run-to-run noise.
set -e
D=/dev/shm/parallax-far; CLIP=$1
for L in before now; do
  for i in $(seq ${2:-3}); do
    sh far_bench.sh $L $D/close $D/rep/$L-$i $CLIP | grep FAILED || true
    python3 - $D/rep/$L-$i/$CLIP.trace.json <<'PY'
import json, sys
T = json.load(open(sys.argv[1]))
e = [(x['type'], x['hand']) for x in T['events'] if x['t'] >= T['from'] and x['type'] in ('burst', 'fizzle')]
print(sys.argv[1].split('/')[-2], ' '.join(f'{a}:{b}' for a, b in e))
PY
  done
done
