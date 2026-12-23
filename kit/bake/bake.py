#!/usr/bin/env python3
"""Lightmaps for one or more sets, made wholly on the render box.
  python3 kit/bake/bake.py [--box render-1] [--views DIR] <game> <set>...
Output: kit/bake/maps/<game>/<set>/{lamp.webp, sky.webp, uv.bin, bake.json}. Per-set knobs: kit/bake/sets.json.
--views DIR (a /private/tmp folder): also bring back before/after stills for sets that have cameras in views.json."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[1:]
opt = {"--box": "render-1", "--views": "-"}
while args[:1] and args[0] in opt:
    opt[args[0]], args = args[1], args[2:]
if len(args) < 2:
    sys.exit(__doc__)
farm = os.path.join(here, "..", "farm.py")
os.execv(sys.executable, [sys.executable, farm, "run", args[0], "--box", opt["--box"], "--timeout", "1800",
                          "--", "bash", os.path.join(here, "job.sh"), args[0], opt["--views"], *args[1:]])
