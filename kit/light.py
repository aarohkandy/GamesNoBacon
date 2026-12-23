#!/usr/bin/env python3
"""light.py img...   how dark or bright a frame really is, as a viewer sees it (sRGB, 0-100).
lost = % of the frame too black to read, blown = % burnt out, median, spread = 90th minus 10th percentile."""
import subprocess, sys
for f in sys.argv[1:] or sys.exit(__doc__):
    d = sorted(subprocess.run(["ffmpeg", "-loglevel", "error", "-i", f, "-frames:v", "1", "-vf", "scale=320:-1,format=gray",
                               "-f", "rawvideo", "-"], capture_output=True, check=True).stdout)
    n = len(d); at = lambda q: d[int(q * (n - 1))] / 2.55
    print(f"lost {sum(x < 10 for x in d)*100/n:3.0f}%  blown {sum(x > 247 for x in d)*100/n:4.1f}%  median {at(.5):3.0f}  spread {at(.9)-at(.1):3.0f}  {f.split('/')[-1]}")
