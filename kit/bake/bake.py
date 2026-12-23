#!/usr/bin/env python3
"""Lightmaps for one or more sets, made wholly on a render box; only the finished maps cross the network.
  python3 kit/bake/bake.py [--box render-2] [--views DIR] <game> <set>...
Output: kit/bake/maps/<game>/<set>/{lamp.webp, sky.webp, ao.webp, uv.bin, bake.json}. Per-set knobs: kit/bake/sets.json.
--views DIR: also bring back before/after stills (cameras: views.json, else from the set's anchors).
The job is a systemd unit on the box, so it survives a dropped link: run the same command with --fetch <unit>."""
import os, subprocess, sys, time
here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(os.path.dirname(here))
args = sys.argv[1:]
opt = {"--box": "render-2", "--views": None, "--fetch": None}
while args[:1] and args[0] in opt:
    opt[args[0]], args = args[1], args[2:]
if len(args) < 2:
    sys.exit(__doc__)
game, sets = args[0], args[1:]
box, ssh = opt["--box"], ["ssh", "-F", os.path.join(root, "downloads", "render-ssh.conf")]
B = "gamesnobacon/bake"  # relative to the box's home

def remote(script):
    return subprocess.run(ssh + [box, script], check=True, capture_output=True, text=True).stdout

def sync(src, dst, *extra):
    subprocess.run(["rsync", "-az", "-e", " ".join(ssh), *extra, src, dst], check=True)

unit = opt["--fetch"] or f"bake-{int(time.time())}"
if not opt["--fetch"]:
    # big files (assets, node_modules) come from the copy farm.py keeps on the box; code comes straight from here
    remote(f"mkdir -p {B}/GamesNoBacon {B}/kit/bake && L=$HOME/gamesnobacon/live/GamesNoBacon/{game}; "
           f"[ -d {B}/GamesNoBacon/{game} ] || cp -al $L {B}/GamesNoBacon/{game}")
    game_dir = os.path.join(root, "GamesNoBacon", game) + "/"
    skip = ["--exclude=node_modules", "--exclude=dist", "--exclude=test-results", "--exclude=assets/audio", "--exclude=assets/voices"]
    sync(game_dir, f"{box}:{B}/GamesNoBacon/{game}/", *skip)
    sync(here + "/", f"{box}:{B}/kit/bake/", "--exclude=maps", "--exclude=__pycache__")
    views = f"/var/tmp/{unit}-views" if opt["--views"] else "-"
    remote(f"cd {B}/GamesNoBacon/{game} && sudo -n systemd-run --quiet --unit={unit} --uid=$(id -u) --gid=$(id -g) "
           f"--setenv=HOME=$HOME --setenv=PATH=$HOME/gamesnobacon/tools/node/bin:/usr/bin:/bin -p WorkingDirectory=$PWD "
           f"-p Nice=5 -p RuntimeMaxSec=3600 -p StandardOutput=file:$HOME/{B}/{unit}.log -p StandardError=file:$HOME/{B}/{unit}.log "
           f"/bin/bash $HOME/{B}/kit/bake/job.sh {game} {views} {' '.join(sets)}")
    print(f"{box}: {unit} started", flush=True)
while remote(f"systemctl is-active {unit} || true").strip() in ("active", "activating"):
    time.sleep(10)
log = remote(f"cat {B}/{unit}.log")
print("\n".join(l for l in log.splitlines() if l.startswith(("export", "FAILED", "before:", "after:")) or l.endswith("done") or "Error" in l or "packed" in l))
done = [s for s in sets if f"FAILED {s}" not in log]
for s in done:
    out = os.path.join(here, "maps", game, s)
    os.makedirs(out, exist_ok=True)
    sync(f"{box}:{B}/kit/bake/maps/{game}/{s}/", out + "/")
if opt["--views"]:
    os.makedirs(opt["--views"], exist_ok=True)
    sync(f"{box}:/var/tmp/{unit}-views/", opt["--views"] + "/")
sys.exit(0 if len(done) == len(sets) else f"failed: {sorted(set(sets) - set(done))}")
