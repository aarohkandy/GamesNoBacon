"""Watch only the current Afterlight voice generation process group."""
import datetime
import os
from pathlib import Path
import signal
import subprocess
import sys
import time

group=int(sys.argv[1])
paused=False
stable=0
sample=0
while True:
    try:
        os.killpg(group,0)
    except ProcessLookupError:
        break
    status=subprocess.check_output(['/usr/sbin/sysctl','-n','kern.memorystatus_vm_pressure_level'],text=True)
    level=int(status.strip())
    try:
        if level != 1:
            stable=0
            if not paused:
                os.killpg(group,signal.SIGSTOP)
                paused=True
                print(datetime.datetime.now().isoformat(),'suspended',group,'pressure',level,flush=True)
        elif paused:
            stable+=1
            if stable>=4:
                os.killpg(group,signal.SIGCONT)
                paused=False
                print(datetime.datetime.now().isoformat(),'resumed',group,flush=True)
    except ProcessLookupError:
        break
    if sample%6==0:
        swap=subprocess.check_output(['/usr/sbin/sysctl','-n','vm.swapusage'],text=True)
        print(datetime.datetime.now().isoformat(),'level',level,swap.strip(),flush=True)
    sample+=1
    time.sleep(3)
