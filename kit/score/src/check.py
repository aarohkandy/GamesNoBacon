"""Measure the finished files: level, true peak, clipped samples, loop seam, silent stretches, size.
usage: check.py game [game ...]. Nobody can hear these files here, so this is all that is known about them."""
import json
import subprocess
import sys

import numpy as np

import engine as e

bad = []
for game in sys.argv[1:]:
    d = e.OUT / game
    man = json.loads((d / 'manifest.json').read_text())['stems']
    total = 0
    print('%-22s %6s %7s %6s %5s %9s %8s' % (game, 'sec', 'LUFS', 'peak', 'clip', 'seam', 'gap s'))
    for name, meta in man.items():
        path = d / meta['file']
        total += path.stat().st_size
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '2', '-ar', str(e.SR), '-'],
                             capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float32).reshape(-1, 2)
        a = int(round(meta['start'] * e.SR))
        n = int(round(meta['length'] * e.SR))
        body = x[a:a + n]
        if np.abs(body).max() < 2e-3:
            print('%-22s %6.1f  silent by design' % (name, meta['length']))
            continue
        lufs, tp = e.loudness(path)
        clip = int((np.abs(x) > .999).sum())
        seam = ''
        if meta['loop']:
            # jump across the wrap, against the largest sample-to-sample step within 50 ms of it
            near = np.concatenate([body[-2205:], body[:2205]])
            step = np.abs(np.diff(near, axis=0)).max()
            jump = np.abs(body[0] - body[-1]).max()
            seam = '%.2f' % (jump / (step + 1e-9))
            if jump > step * 1.2 + 1e-4:
                bad.append(name + ' seam')
        win = e.SR // 20
        rms = np.sqrt((body[:len(body) // win * win].mean(axis=1).reshape(-1, win) ** 2).mean(axis=1))
        quiet = rms < 10 ** (-66 / 20)
        longest = run = 0
        for q in np.concatenate([quiet, quiet if meta['loop'] else []]):
            run = run + 1 if q else 0
            longest = max(longest, run)
        print('%-22s %6.1f %7.1f %6.1f %5d %9s %8.2f' % (name, meta['length'], lufs, tp, clip, seam, longest / 20))
        if clip or tp > -.5:
            bad.append(name + ' peak')
    print('%s total %.2f MB' % (game, total / 1e6))
    if total > 12e6:
        bad.append(game + ' over 12 MB')
print('PROBLEMS:', bad or 'none')
