"""Spawn one low priority, bounded local voice worker."""
import os
import subprocess
import sys
import time
import signal
import resource

begin = time.monotonic()
os.nice(15)
proc = subprocess.Popen([sys.executable, '-B', *sys.argv[1:]], start_new_session=True)
high = 0
paused = False
stable = 0
last_checked = -100
try:
    while proc.poll() is None:
        info = subprocess.check_output(['/bin/ps','-A','-o','pgid=,rss='],text=True)
        rss = sum(int(r.split()[1]) for r in info.splitlines() if r.split()[0] == str(proc.pid))
        high = max(high, rss)
        if rss >= 1900*1024 or time.monotonic()-begin > int(os.environ.get('AUDIO_MAX_SECONDS','2700')):
            raise RuntimeError(f'Voice production budget exhausted, current RSS {rss / 1024:.1f} MiB')
        if time.monotonic() - last_checked > 3:
            last_checked = time.monotonic()
            level = int(subprocess.check_output(['/usr/sbin/sysctl', '-n', 'kern.memorystatus_vm_pressure_level'], text=True))
            if level != 1:
                stable = 0
                if not paused:
                    os.killpg(proc.pid, signal.SIGSTOP)
                    paused = True
                    print('Pressure', level, 'paused', flush=True)
            elif paused:
                stable += 1
                if stable >= 4:
                    os.killpg(proc.pid, signal.SIGCONT)
                    paused = False
                    print('Pressure normal, resumed', flush=True)
        time.sleep(.25)
finally:
    if proc.poll() is None:
        os.killpg(proc.pid, signal.SIGTERM)
        os.killpg(proc.pid, signal.SIGCONT)
        proc.wait()
print(f'Wall {time.monotonic()-begin:.3f}s. Peak process group {high/1024:.1f} MiB',flush=True)
sys.exit(proc.returncode)
