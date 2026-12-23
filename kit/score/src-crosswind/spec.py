"""Spectrograms of the finished files (0-8 kHz, footstep band marked). usage: python spec.py out.png file.m4a ..."""
import subprocess
import sys

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
from scipy.signal import spectrogram

files = sys.argv[2:]
fig, ax = plt.subplots(len(files), 1, figsize=(16, 2.4 * len(files)), squeeze=False)
for a, path in zip(ax[:, 0], files):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', '22050', '-'],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32)
    f, t, s = spectrogram(x, 22050, nperseg=2048, noverlap=1024)
    a.pcolormesh(t, f, 10 * np.log10(s + 1e-12), vmin=-110, vmax=-35, shading='auto', cmap='magma')
    a.set_yscale('symlog', linthresh=200)
    a.set_ylim(30, 9000)
    a.set_yticks([50, 100, 200, 500, 1000, 2000, 5000])
    a.set_yticklabels(['50', '100', '200', '500', '1k', '2k', '5k'])
    for y in (2000, 5000):
        a.axhline(y, color='cyan', lw=.6, ls=':')
    a.set_title(path.split('/')[-1])
plt.tight_layout()
plt.savefig(sys.argv[1], dpi=90)
