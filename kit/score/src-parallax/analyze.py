"""The stand-in for ears on the sound. For every finished piece: level, peak, clipping, loudness per 8 s
(does the form move), spectral shape (mud: how much sits at 150-400 Hz; brightness), note onsets per second
and the strongest pulse; and one spectrogram each on a single sheet.   analyze.py out.png file [file ...]"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.signal import stft

import engine as e


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '2', '-ar', str(e.SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2)


def measure(path):
    x = read(path)
    mono = x.mean(axis=1)
    f, t, z = stft(mono, e.SR, nperseg=2048, noverlap=1536)
    p = (np.abs(z) ** 2).astype(np.float64)
    total = p.sum() + 1e-12
    band = lambda a, b: 100 * p[(f >= a) & (f < b)].sum() / total
    centroid = float((f[:, None] * p).sum() / total)
    # onset strength from rises in the log spectrum
    logp = np.log10(p + 1e-10)
    flux = np.maximum(0, np.diff(logp, axis=1)).mean(axis=0)
    hop = 512 / e.SR
    thr = flux.mean() + 1.2 * flux.std()
    peaks = [i for i in range(2, len(flux) - 2) if flux[i] > thr and flux[i] == flux[i - 2:i + 3].max()]
    d = flux - flux.mean()
    ac = np.correlate(d, d, 'full')[len(d) - 1:]
    lo, hi = int(.25 / hop), int(1.5 / hop)
    pulse = (lo + int(np.argmax(ac[lo:hi]))) * hop
    lufs, tp = e.loudness(path)
    sec = 8 * e.SR
    curve = [20 * np.log10(np.sqrt(np.mean(mono[i:i + sec] ** 2)) + 1e-9) for i in range(0, len(mono) - sec // 2, sec)]
    side = np.sqrt(np.mean((x[:, 0] - x[:, 1]) ** 2)) / (np.sqrt(np.mean((x[:, 0] + x[:, 1]) ** 2)) + 1e-9)
    return dict(sec=len(mono) / e.SR, lufs=lufs, tp=tp, clip=int((np.abs(x) > .999).sum()), centroid=centroid,
                sub=band(0, 80), low=band(80, 150), mud=band(150, 400), mid=band(400, 2000), high=band(2000, 20000),
                onsets=len(peaks) / (len(mono) / e.SR), pulse=pulse, curve=curve, width=float(side)), (f, t, p)


def main():
    from PIL import Image, ImageDraw
    out, files = sys.argv[1], sys.argv[2:]
    panels = []
    for path in files:
        r, (f, t, p) = measure(path)
        name = Path(path).stem
        print('%-16s %6.1fs %6.1f LUFS %5.1f dBTP clip %d | centroid %4.0f Hz | %%sub %2.0f low %2.0f mud %2.0f mid %2.0f high %2.0f | '
              'onsets/s %.1f pulse %.2fs width %.2f' % (name, r['sec'], r['lufs'], r['tp'], r['clip'], r['centroid'],
                                                      r['sub'], r['low'], r['mud'], r['mid'], r['high'],
                                                      r['onsets'], r['pulse'], r['width']))
        print('   dB per 8 s:', ' '.join('%.0f' % v for v in r['curve']))
        # log-frequency spectrogram, 40 Hz to 12 kHz
        W, H = 1400, 300
        fr = 40 * (12000 / 40) ** (np.arange(H) / H)
        rows = np.clip(np.searchsorted(f, fr), 0, len(f) - 1)
        cols = (np.arange(W) * p.shape[1] // W)
        img = 10 * np.log10(p[rows][:, cols][::-1] + 1e-10)
        img = np.clip((img - img.max() + 70) / 62, 0, 1) ** .8
        rgb = (np.stack([img ** .7 * 255, img ** 1.8 * 230, img ** .4 * 90 * (img < .6) + img ** 3 * 200 * (img >= .6)],
                        axis=2)).astype(np.uint8)
        im = Image.fromarray(rgb)
        dr = ImageDraw.Draw(im)
        dr.rectangle([0, 0, 420, 14], fill=(0, 0, 0))
        dr.text((3, 1), '%s  %.0fs  centroid %.0f Hz' % (name, r['sec'], r['centroid']), fill=(255, 255, 255))
        panels.append(im)
    sheet = Image.new('RGB', (1400, 306 * len(panels)), (40, 40, 40))
    for i, im in enumerate(panels):
        sheet.paste(im, (0, 306 * i))
    sheet.save(out)


if __name__ == '__main__':
    main()
