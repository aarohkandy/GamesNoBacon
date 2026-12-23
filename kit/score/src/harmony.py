"""What can be checked about the writing without ears: minor seconds and minor ninths held against each
other, and whether each melody instrument sits above what accompanies it.

    python harmony.py [piece ...]
"""
import collections
import sys

import numpy as np

import engine as e
import players
import afterlight

LEADS = {'cello', 'violin', 'clarinet', 'horn', 'bassoon', 'harmonica'}
NAMES = 'C C# D D# E F F# G G# A A# B'.split()
songs = []
players.Song.master = lambda s, *a, **k: songs.append(s) if not songs or songs[-1] is not s else None


def name(n):
    return NAMES[n % 12] + str(n // 12 - 1)


for piece in sys.argv[1:] or afterlight.PIECES:
    songs.clear()
    afterlight.PIECES[piece]()
    if not songs:
        continue
    s = songs[-1]
    log = sorted(s.log, key=lambda x: x[2])
    rubs = []
    for i, a in enumerate(log):
        for b in log[i + 1:]:
            if b[2] >= a[3]:
                break
            if abs(a[1] - b[1]) in (1, 13) and min(a[3], b[3]) - b[2] > .45:
                rubs.append((round(b[2], 1), a[0], name(a[1]), b[0], name(b[1])))
    print('== %s: %d notes, %d minor-second or minor-ninth overlaps' % (piece, len(log), len(rubs)))
    for r in rubs[:12]:
        print('   %6.1fs  %s %s against %s %s' % r)
    # level of each lead against everything else, over the stretches where it plays
    n = int((log[-1][3] + 12) * 100)
    power = collections.defaultdict(lambda: np.zeros(n))
    playing = collections.defaultdict(lambda: np.zeros(n, bool))
    for who, midi, t0, t1, x, gain in log:
        p = (x.mean(axis=1) * gain) ** 2
        p = p[:len(p) // 441 * 441].reshape(-1, 441).mean(axis=1)
        i = max(0, int(t0 * 100))
        p = p[:n - i]
        power[who][i:i + len(p)] += p
        playing[who][i:int(t1 * 100)] = True
    total = sum(power.values())
    for who in sorted(LEADS & set(power)):
        on = playing[who]
        mine, rest = power[who][on].sum(), (total - power[who])[on].sum()
        print('   %-10s %+5.1f dB against the rest while it plays' % (who, 10 * np.log10(mine / (rest + 1e-12) + 1e-12)))
