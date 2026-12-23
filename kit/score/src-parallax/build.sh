#!/bin/bash
# Render everything on the server. From ~/gamesnobacon/score-parallax:  bash src/build.sh
# Needs samples/ (../src/fetch.sh), own/ (get.sh), playwright-core for the recording. Result: out/parallax, out/demo.
set -e
cd "$(dirname "$0")/.."
export OMP_NUM_THREADS=2
V=${PY:-$HOME/gamesnobacon/score/venv/bin/python}
PW=${PW:-$HOME/gamesnobacon/live/GamesNoBacon/parallax/node_modules/playwright-core}
NODE=${NODE:-$HOME/gamesnobacon/tools/node/bin/node}
rm -rf out/px-* out/demo
pids=()
for job in "main.py linear" "main.py players" "places.py rain" "places.py aphelion" "places.py port" "ending.py" "hands.py"; do
  $V src/$job > "log-${job// /-}.txt" 2>&1 & pids+=($!)
done
for p in "${pids[@]}"; do wait "$p"; done
$V src/pack.py
cp src/score.js out/parallax/score.js
$V src/mixes.py
PLAYWRIGHT_BROWSERS_PATH=$HOME/gamesnobacon/pw $NODE src/demo.mjs "$PW"
ffmpeg -v error -y -i out/demo/hands.wav -c:a aac -b:a 112k -movflags +faststart out/demo/hands.m4a
$V src/check.py
