#!/bin/sh
# render_all.sh PARALLEL CLIP...   (server) renders and posts each clip, PARALLEL at a time
cd "$(dirname "$0")"
P=$1; shift
printf '%s\n' "$@" | xargs -P "$P" -I{} sh -c '$HOME/blender-5.3.1-linux-x64/blender -b --python-exit-code 1 --python render.py -- {} --threads ${T:-12} > logs/{}.log 2>&1; grep -q "^DONE" logs/{}.log && touch frames/{}/.done && ./venv/bin/python post.py {} >> logs/{}.log 2>&1 || echo FAIL {}'
