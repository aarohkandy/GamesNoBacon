#!/usr/bin/env python3
"""Lightmaps for one or more sets, baked wholly on a render box or the M3 Pro; only the finished maps come back.
  python3 kit/bake/bake.py [--m3] [--check] [--views DIR] [--cfg JSON] <game> <set>...    sets bake in the order given, three at a time
--cfg overrides sets.json for a quick test, e.g. '{"size":1024,"samples":96,"probeSamples":24}'.
Output: kit/bake/maps/<game>/<set>/{lamp.webp, sky.webp, ao.webp, uv.bin, bake.json}. Per-set knobs: kit/bake/sets.json.
--views DIR (under /private/tmp): also bring back before/after stills (cameras: views.json, else from the anchors).
--m3: on the M3 Pro (Cycles on Metal) instead of the servers. --check: no render, fail if the maps no longer fit.
Each set is its own farm.py Blender job (farm.py queues them), printed as it lands."""
import glob, os, re, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
here = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[1:]
views, cfg = "-", "{}"
m3 = check = False
while args[:1] in (["--views"], ["--cfg"], ["--m3"], ["--check"]):
    if args[0] == "--m3":
        m3, args = True, args[1:]
    elif args[0] == "--check":
        check, args = True, args[1:]
    elif args[0] == "--views":
        views, args = args[1], args[2:]
    else:
        cfg, args = args[1], args[2:]
if len(args) < 2:
    sys.exit(__doc__)
game, sets = args[0], args[1:]
# the render boxes' mirror lags: without this the export reads old geometry and apply.js finds meshes stale
root = os.path.join(here, "..", "..", "GamesNoBacon", game)
sources = [f for d in ("client", "shared", "src/film", "src/film/sets", "src/film/sets/parts", "tactical/client", "tactical/client/places-art", "tactical/shared") for f in sorted(glob.glob(os.path.join(root, d, "*.js")))]

def one(name):
    # "KIND=blender" in the command is what makes farm.py queue it with the Blender jobs
    env = ["env", "KIND=blender", "BAKE_CFG=" + cfg] + (["BAKE_CHECK=1"] if check else [])
    if m3:  # the whole job (export and Cycles on Metal) on the M3 Pro; only the maps come back
        with tempfile.TemporaryDirectory() as tmp:
            r = subprocess.run([sys.executable, os.path.join(here, "..", "m3.py"), "run", game, "--with", here, "--out", tmp,
                                "--timeout", "3600", "--", *env, "bash", os.path.join(here, "job.sh"), game, name, views], capture_output=True, text=True)
            got = os.path.join(tmp, "kit", "bake", "maps", game, name)
            if os.path.isdir(got) and not check:
                shutil.copytree(got, os.path.join(here, "maps", game, name), dirs_exist_ok=True)
        return report(name, r)
    r = subprocess.run([sys.executable, os.path.join(here, "..", "farm.py"), "run", game, "--timeout", "1500", "--",
                        *env, "bash", os.path.join(here, "job.sh"), game, name, views,
                        # named so farm.py ships today's copy (job.sh ignores them)
                        *(os.path.join(here, f) for f in ("sets.json", "views.json", "bake_blender.py", "export.mjs", "check.mjs", "job.sh")), *sources,
                        *glob.glob(os.path.join(here, "maps", game, name, "bake.json"))], capture_output=True, text=True)
    # farm.py sets aside anything a game job writes outside its game; these maps are ours, so put them in place
    aside = re.search(r"copies are in (\S+)", r.stdout)
    if aside and os.path.isdir(kept := os.path.join(aside.group(1), "kit", "bake", "maps", game, name)):
        shutil.copytree(kept, os.path.join(here, "maps", game, name), dirs_exist_ok=True)
    return report(name, r)

def report(name, r):
    lines = r.stdout.splitlines()
    keep = [l for l in lines if l.startswith(("export", "albedo", "before:", "after:", "farm:", "STALE", "  ", "maps fit", "copied", "rc=")) or l.endswith("done") or "packed" in l or "turned" in l or "Error" in l]
    print(f"=== {name} {'ready' if r.returncode == 0 else 'FAILED'}\n" + "\n".join(keep if r.returncode == 0 else lines[-30:] + [r.stderr[-800:]]), flush=True)
    return r.returncode

with ThreadPoolExecutor(3) as pool:
    bad = [s for s, code in zip(sets, pool.map(one, sets)) if code]
sys.exit(f"failed: {bad}" if bad else 0)
