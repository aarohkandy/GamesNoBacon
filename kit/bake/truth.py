#!/usr/bin/env python3
"""truth.py: the game's own picture beside a path-traced picture of the same scene, same camera. Runs on the M3 Pro.
  python3 kit/bake/truth.py <game> <segment> [--out DIR] [options]
<segment>: from `node kit/segments.mjs <game>` (first-start is the title). Out: DIR/{game,truth,compare}.jpg, report.json
(default round2/light/<game>/truth/<segment>/). Options: --play  press Continue/Start first;  --wait S (8);
--cam x,y,z:x,y,z:fov  a named camera (from:to:vertical fov, game metres);  --drive file.mjs (export default async page => {}),
  to get to any moment;  --samples N (256);  --exposure X (the game's);  --strict  also drop lamps with no glowing thing
  within 0.8 m;  --drop RE  drop lights by name;  --keep-dir  keep unshadowed directional lights;  --no-fog
  --no-build  (only if the job's copy already has a dist, which it does not by default)"""
import os, shutil, subprocess, sys, tempfile
here = os.path.dirname(os.path.abspath(__file__))
gb = os.path.dirname(os.path.dirname(here))
a = sys.argv[1:]
if len(a) < 2 or a[0] not in ("crosswind", "parallax", "afterlight"):
    sys.exit(__doc__)
game, seg, rest = a[0], a[1], a[2:]
dest = os.path.join(gb, "round2", "light", game, "truth", seg)
if "--out" in rest:
    i = rest.index("--out"); dest = os.path.abspath(rest[i + 1]); del rest[i:i + 2]
if "--drive" in rest:
    i = rest.index("--drive") + 1; rest[i] = os.path.abspath(rest[i])
with tempfile.TemporaryDirectory() as tmp:
    stage = os.path.join(here, ".out")  # inside gb, so m3.py translates it; nothing is written here on the Mac
    rc = subprocess.run([sys.executable, os.path.join(gb, "kit", "m3.py"), "shot", game, "--with", here, "--out", tmp,
                         "--timeout", "1500", "--", "node", os.path.join(here, "truth.mjs"), game, seg, stage, *rest]).returncode
    got = os.path.join(tmp, os.path.relpath(stage, gb))
    if os.path.isdir(got):
        shutil.copytree(got, dest, dirs_exist_ok=True)
        print("->", dest)
sys.exit(rc)
