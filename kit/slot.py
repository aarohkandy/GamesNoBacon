#!/usr/bin/env python3
"""Share the Mac's GPU between agents: slot.py shot|perf <cmd...>
play = the owner is playing: goes first, holds both slots until the command ends. Agents never use it.
shot = one of two slots, first come first served. perf = exclusive, for frame timing and bakes. Killed after 180 s.
A node shot from a game named in kit/.farm-ok runs on the render server instead, so the Mac stays free.
Must be on the Mac's own GPU? MAC=1 slot.py shot ...  (final look, webcam, sound)"""
import fcntl, os, subprocess, sys, time
here = os.path.dirname(os.path.abspath(__file__))
if len(sys.argv) < 3 or sys.argv[1] not in ("shot", "perf", "play"):
    sys.exit(__doc__)
mode, cmd = sys.argv[1], sys.argv[2:]
game = next((g for g in ("crosswind", "parallax", "afterlight") if f"/GamesNoBacon/{g}" in os.getcwd() + "/"), None)
try: ready = open(os.path.join(here, ".farm-ok")).read().split()
except OSError: ready = []
if mode == "shot" and cmd[0] == "node" and game in ready and not os.environ.get("MAC"):
    print(f"slot.py: running on the render server ({game}). Need the Mac's GPU? Prefix MAC=1", flush=True)
    sys.exit(subprocess.call([sys.executable, os.path.join(here, "farm.py"), "shot", game, "--", *cmd]))

queue = os.path.join(here, ".queue"); os.makedirs(queue, exist_ok=True)
ticket = os.path.join(queue, f"{0 if mode == 'play' else time.time_ns()}-{os.getpid()}"); open(ticket, "w").close()
def first():
    for name in sorted(os.listdir(queue)):
        if name == os.path.basename(ticket): return True
        try: os.kill(int(name.split("-")[1]), 0); return False
        except ProcessLookupError:
            try: os.remove(os.path.join(queue, name))  # its owner died
            except FileNotFoundError: pass
files = [open(os.path.join(here, f".slot{i}"), "w") for i in (0, 1)]
def grab(f):
    try: fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB); return True
    except BlockingIOError: return False
try:
    while not first(): time.sleep(.4)
    held = set()
    while len(held) < (1 if mode == "shot" else 2):
        for i, f in enumerate(files):
            if i not in held and grab(f):
                held.add(i)
                if mode == "shot": break
        else: time.sleep(.2)
finally:
    os.remove(ticket)
p = subprocess.Popen(cmd, start_new_session=True)
try: sys.exit(p.wait(timeout=None if mode == "play" else 180))
except subprocess.TimeoutExpired:
    os.killpg(p.pid, 15); sys.exit("slot.py: over 180 s, stopped. Split the job.")
except KeyboardInterrupt:
    os.killpg(p.pid, 15); raise
