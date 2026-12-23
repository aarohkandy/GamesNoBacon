"""Measured comparison of the finished files: where the energy sits, brightness, how busy, how dynamic."""
import json
import subprocess

import numpy as np

import engine as e

d = e.OUT / 'crosswind'
man = json.loads((d / 'manifest.json').read_text())['stems']
BANDS = ((30, 120), (120, 400), (400, 2000), (2000, 5000), (5000, 16000))
print('%-14s %6s %6s %7s ' % ('', 'sec', 'LUFS', 'centr') + ''.join('%8s' % ('%d-%d' % b if b[0] < 1000 else '%dk-%dk' % (b[0] // 1000, b[1] // 1000)) for b in BANDS) + '  onsets/s  range')
for name, meta in man.items():
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(d / meta['file']), '-f', 'f32le', '-ac', '1', '-ar', str(e.SR), '-'],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32)
    a = int(meta['start'] * e.SR)
    x = x[a:a + int(meta['length'] * e.SR)]
    n, hop = 4096, 1024
    fr = np.lib.stride_tricks.sliding_window_view(x, n)[::hop] * np.hanning(n)
    s = np.abs(np.fft.rfft(fr, axis=1)) ** 2
    f = np.fft.rfftfreq(n, 1 / e.SR)
    tot = s.sum()
    centroid = (s.sum(axis=0) * f).sum() / tot
    share = [10 * np.log10(s[:, (f >= lo) & (f < hi)].sum() / tot + 1e-12) for lo, hi in BANDS]
    flux = np.maximum(np.diff(np.log1p(np.sqrt(s) * 50), axis=0), 0).sum(axis=1)
    peaks = (flux[1:-1] > flux[:-2]) & (flux[1:-1] >= flux[2:]) & (flux[1:-1] > flux.mean() + .8 * flux.std())
    rms = 10 * np.log10((fr ** 2).mean(axis=1) + 1e-12)
    lufs, _ = e.loudness(d / meta['file'])
    print('%-14s %6.1f %6.1f %7.0f ' % (name, meta['length'], lufs, centroid) + ''.join('%8.1f' % v for v in share)
          + '  %6.1f  %5.1f' % (peaks.sum() / meta['length'], np.percentile(rms, 95) - np.percentile(rms, 20)))
