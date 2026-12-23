"""Every file that ships (out/parallax): clipping, loop seams, layers stacked, the hand notes' tuning, size."""
import json
import math
import re
import subprocess

import numpy as np

import engine as e

d = e.OUT / 'parallax'
man = json.loads((d / 'manifest.json').read_text())
audio, bad, cents = {}, [], []
for name, meta in man['stems'].items():
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(d / meta['file']), '-f', 'f32le', '-ac', '2', '-ar',
                          str(e.SR), '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).reshape(-1, 2)
    a, n = int(round(meta['start'] * e.SR)), int(round(meta['length'] * e.SR))
    body = audio[name] = x[a:a + n]
    peak = float(np.abs(x).max())
    if peak > .999:
        bad.append(name + ' clips')
    if meta['loop']:
        near = np.concatenate([body[-2205:], body[:2205]])
        step = np.abs(np.diff(near, axis=0)).max()
        jump = np.abs(body[0] - body[-1]).max()
        if jump > step * 1.2 + 1e-4:
            bad.append('%s seam %.2f' % (name, jump / (step + 1e-9)))
        if len(x) < a + n:
            bad.append(name + ' short')
    hit = re.match(r'(\w+)-n(\d+)$', name)
    if hit:
        midi = int(hit[2])
        f = e.detect_f0(x.mean(axis=1), e.hz(midi) / 1.3, e.hz(midi) * 1.3)
        cents.append((abs(1200 * math.log2(f / e.hz(midi))) if f else 999, name))
for piece, info in man['pieces'].items():
    if len(info['stems']) > 1:
        total = sum(audio[s] for s in info['stems'])
        peak = 20 * math.log10(np.abs(total).max())
        mud = []
        for s in info['stems']:
            mud.append('%.0f' % (20 * math.log10(np.sqrt((audio[s] ** 2).mean()) + 1e-9)))
        print('%-9s layers stacked: peak %.1f dBFS; rms per layer %s' % (piece, peak, ' '.join(mud)))
        if peak > -.2:
            bad.append(piece + ' stack %.1f' % peak)
cents.sort()
print('hand notes: %d, median %.0f cents off, worst %s' % (len(cents), cents[len(cents) // 2][0],
                                                          [(n, round(c)) for c, n in cents[-6:]]))
size = sum(f.stat().st_size for f in d.rglob('*') if f.is_file())
print('%d files, %.2f MB' % (len(man['stems']), size / 1e6))
print('PROBLEMS:', bad or 'none')
