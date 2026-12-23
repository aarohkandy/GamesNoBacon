"""Audition mixes of the places, layered the way a game would bring them in: walk alone, then danger on top,
then fight, then walk again. Changes land on bar lines. Writes out/demo/<place>.wav|m4a."""
import subprocess

import numpy as np
import soundfile as sf

import engine as e

# place: (bar seconds, bar where danger joins, bar where fight joins, bar where both leave)
PLAN = {'rain': (2.0, 29, 45, 61), 'aphelion': (2.0, 25, 41, 65), 'port': (60 / 132 * 3, 41, 57, 97)}


def stem(place, layer):
    x, _ = sf.read(e.OUT / ('px-' + place) / ('%s-%s.wav' % (place, layer)), dtype='float32')
    pad = int(.5 * e.SR)
    return x[pad:-pad]


def gate(n, on, off, beat):
    g = np.zeros(n, np.float32)
    a, b = int(on * e.SR), min(n, int(off * e.SR))
    g[a:b] = 1
    k = int(beat * e.SR)
    if a:
        g[max(0, a - k):a] = np.linspace(0, 1, a - max(0, a - k))
    if b < n:
        g[b:b + 2 * k] = np.linspace(1, 0, len(g[b:b + 2 * k]))
    return g[:, None]


def main():
    out = e.OUT / 'demo'
    out.mkdir(exist_ok=True)
    for place, (bar, d, f, end) in PLAN.items():
        walk = stem(place, 'walk')
        n = len(walk)
        x = walk + stem(place, 'danger') * gate(n, (d - 1) * bar, (end - 1) * bar, bar / 4) \
            + stem(place, 'fight') * gate(n, (f - 1) * bar, (end - 1) * bar, bar / 4)
        x[-e.SR * 2:] *= np.linspace(1, 0, e.SR * 2, dtype=np.float32)[:, None]
        x = x * min(1, .84 / np.abs(x).max())
        wav = out / (place + '.wav')
        sf.write(wav, x, e.SR, subtype='FLOAT')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(wav), '-c:a', 'aac', '-b:a', '112k',
                        '-movflags', '+faststart', str(out / (place + '.m4a'))], check=True)
        print(place, '%.1f s' % (n / e.SR))


if __name__ == '__main__':
    main()
