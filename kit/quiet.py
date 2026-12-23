#!/usr/bin/env python3
"""Keep agents' leftover work on the Mac off its fast cores: every 4 s, move their busy processes to background priority.
Touches only processes started under this session (pid argument) or by Playwright. Never the owner's apps or the game host."""
import re, subprocess, sys, time
root = int(sys.argv[1])
BUSY = re.compile(r"(^|/)(node|tsc|ffmpeg|Blender|Python|python3?|Google Chrome[^/]*|rsync)( |$)")
SKIP = re.compile(r"startHost|pyright|broker/|slot\.py|quiet\.py")
done = set()
while True:
    rows = {}
    for line in subprocess.run(["ps", "-Ao", "pid=,ppid=,pcpu=,args="], capture_output=True, text=True).stdout.splitlines():
        pid, parent, cpu, args = line.split(None, 3); rows[int(pid)] = (int(parent), float(cpu), args)
    def chain(pid):
        while pid in rows and pid > 1: yield pid; pid = rows[pid][0]
    for pid, (_, cpu, args) in rows.items():
        if cpu < 15 or pid in done or not BUSY.search(args) or SKIP.search(args): continue
        up = list(chain(pid)); line = " ".join(rows[q][2] for q in up)
        if root in up[1:] or "playwright_chromiumdev" in line:
            if "slot.py perf" in line or "slot.py play" in line: continue
            if subprocess.run(["taskpolicy", "-b", "-p", str(pid)], capture_output=True).returncode == 0: done.add(pid)
    time.sleep(4)
