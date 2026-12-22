#!/usr/bin/env python3
"""Share the Mac's GPU between agents: slot.py shot|perf <cmd...>
shot = one of two slots. perf = exclusive, for frame timing and bakes. Killed after 180 s."""
import fcntl, os, subprocess, sys, time
here = os.path.dirname(os.path.abspath(__file__))
if len(sys.argv) < 3 or sys.argv[1] not in ("shot", "perf"):
    sys.exit(__doc__)
files = [open(os.path.join(here, f".slot{i}"), "w") for i in (0, 1)]
if sys.argv[1] == "perf":
    for f in files: fcntl.flock(f, fcntl.LOCK_EX)
else:
    held = False
    while not held:
        for f in files:
            try: fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB); held = True; break
            except BlockingIOError: pass
        else: time.sleep(.4)
p = subprocess.Popen(sys.argv[2:], start_new_session=True)
try: sys.exit(p.wait(timeout=180))
except subprocess.TimeoutExpired:
    os.killpg(p.pid, 15); sys.exit("slot.py: over 180 s, stopped. Split the job.")
except KeyboardInterrupt:
    os.killpg(p.pid, 15); raise
