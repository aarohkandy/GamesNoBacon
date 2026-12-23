#!/usr/bin/env python3
"""The Mac belongs to its owner. slot.py shot|perf <cmd...>
shot = always runs on the render server (farm.py); nothing renders here.
perf = real frame timing on the Mac's GPU: one at a time, only while the owner is away from the mouse and keys
       (90 s idle), stopped the moment they come back, 60 s at most. Gives up after 15 min: carry on without it. FIRST=1 in front goes ahead of the others
       (only for the run the lead session named). Waits up to 40 s for other programs to use fewer than
       4 cores, prints that and the busiest processes before and after, and marks the result NOISY otherwise.
play = the owner is playing: goes first, holds everything until the command ends. Agents never use it."""
import fcntl, os, re, subprocess, sys, time
here = os.path.dirname(os.path.abspath(__file__))
if len(sys.argv) < 3 or sys.argv[1] not in ("shot", "perf", "play"):
    sys.exit(__doc__)
mode, cmd = sys.argv[1], sys.argv[2:]
GAMES = ("crosswind", "parallax", "afterlight")
if mode == "shot":
    where = " ".join([os.getcwd(), *cmd])
    game = next((g for g in GAMES if f"/GamesNoBacon/{g}" in os.getcwd() + "/"), None) or next((g for g in GAMES if g in where), None)
    if not game:
        sys.exit("slot.py: nothing renders on the Mac any more. Use: python3 kit/farm.py run <game> -- " + " ".join(cmd))
    print(f"slot.py: running on the render server ({game}); the Mac is the owner's", flush=True)
    sys.exit(subprocess.call([sys.executable, os.path.join(here, "farm.py"), "shot" if cmd[0] == "node" else "run", game, "--", *cmd]))

def idle():
    """Seconds since the owner last touched the mouse or keys."""
    out = subprocess.run(["ioreg", "-c", "IOHIDSystem", "-r", "-d", "1"], capture_output=True, text=True).stdout
    return int(re.search(r'"HIDIdleTime" = (\d+)', out).group(1)) / 1e9
AWAY = float(os.environ.get("AWAY", 90))

QUIET = 4  # cores. Not the load average: on this Mac that says 13 to 25 while under one core is busy.
def load():
    """Cores in use now, by all programs."""
    out = subprocess.run(["ps", "-Ao", "%cpu="], capture_output=True, text=True).stdout
    return sum(map(float, out.split())) / 100
def report(when):
    top = subprocess.run(["ps", "-Aro", "pid=,%cpu=,command="], capture_output=True, text=True).stdout.splitlines()[:3]
    print(f"slot.py: cores in use {when} {load():.1f}; busiest (pid %cpu command): " + " | ".join(" ".join(l.split())[:100] for l in top), flush=True)

queue = os.path.join(here, ".queue"); os.makedirs(queue, exist_ok=True)
ticket = os.path.join(queue, f"{0 if mode == 'play' else 1 if os.environ.get('FIRST') else time.time_ns()}-{os.getpid()}"); open(ticket, "w").close()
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
    give_up = time.time() + 900
    calm_by = None
    while True:
        if first() and (mode != "perf" or idle() >= AWAY):
            if mode != "perf" or load() < QUIET:
                break
            if calm_by is None:
                calm_by = time.time() + 40
                print(f"slot.py: {load():.1f} cores in use, waiting up to 40 s for fewer than {QUIET}", flush=True)
            if time.time() > calm_by:
                break  # measured anyway, marked NOISY
        elif mode == "perf" and time.time() > max(give_up, calm_by or 0):
            sys.exit("slot.py: the owner is using the Mac. Not measured; carry on without it and say so.")
        time.sleep(1)
    held = set()
    while len(held) < 2:
        for i, f in enumerate(files):
            if i not in held and grab(f):
                held.add(i)
        time.sleep(.2)
finally:
    os.remove(ticket)
if mode == "perf":
    before = load()
    report("before")
p = subprocess.Popen(cmd, start_new_session=True)
end = time.time() + 60
try:
    while p.poll() is None:
        if mode == "perf" and (idle() < 2 or time.time() > end):
            os.killpg(p.pid, 15); sys.exit("slot.py: stopped, " + ("over 60 s" if time.time() > end else "the owner is back"))
        time.sleep(.5)
    sys.exit(p.returncode)
except KeyboardInterrupt:
    os.killpg(p.pid, 15); raise
finally:
    if mode == "perf":
        report("after")
        if before > QUIET:
            print(f"slot.py: NOISY: {before:.1f} cores were in use before the start (over {QUIET}). Do not trust these timings.", flush=True)
