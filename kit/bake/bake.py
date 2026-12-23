#!/usr/bin/env python3
"""Lightmaps for one or more sets, baked on the render box.   python3 kit/bake/bake.py [--box render-1] <game> <set>...
Output: kit/bake/maps/<game>/<set>/{lamp.webp, sky.webp, uv.bin, bake.json}. Per-set knobs: kit/bake/sets.json."""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
here = os.path.dirname(os.path.abspath(__file__))
farm = os.path.join(here, "..", "farm.py")
args = sys.argv[1:]
box = args[1] if args[:1] == ["--box"] else "render-1"
args = args[2:] if args[:1] == ["--box"] else args
if len(args) < 2:
    sys.exit(__doc__)
game, sets = args[0], args[1:]
config = json.load(open(os.path.join(here, "sets.json"))).get(game, {})

def one(name):
    dump, out = os.path.join(here, "dump", game, name), os.path.join(here, "maps", game, name)
    cfg = {**config.get("default", {}), **config.get(name, {})}
    steps = [["shot", game, "--box", box, "--", "node", os.path.join(here, "export.mjs"), game, name, dump],
             ["bake", "--box", box, "--timeout", "1800", os.path.join(here, "bake_blender.py"), "--", dump, out, json.dumps(cfg)]]
    for step in steps:
        r = subprocess.run([sys.executable, farm, *step], capture_output=True, text=True)
        keep = [l for l in r.stdout.splitlines() if l.startswith(("[", "export", "farm:", "Error", "Traceback", "  File"))]
        print(f"--- {name} {step[0]}\n" + "\n".join(keep if r.returncode == 0 else r.stdout.splitlines()[-30:] + [r.stderr[-800:]]), flush=True)
        if r.returncode:
            return name

with ThreadPoolExecutor(6) as pool:
    failed = [n for n in pool.map(one, sets) if n]
sys.exit(f"failed: {failed}" if failed else 0)
