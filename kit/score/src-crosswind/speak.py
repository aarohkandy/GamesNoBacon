"""How long each instrument takes to speak (to half its body level), and how far notes are transposed."""
import numpy as np

import band
import engine as e

far = {}
real = e.play


def play(samples, midi, *a, **k):
    near = min(abs(s.midi - midi) for s in samples)
    key = id(samples)
    far[key] = max(far.get(key, (0, 0)), (round(near, 1), midi))
    return real(samples, midi, *a, **k)


e.play = play
band.Piece.done = lambda *a, **k: None
import blackwater, cape, ridge, strike  # noqa: E402

for f in {**strike.PIECES, **blackwater.PIECES, **cape.PIECES, **ridge.PIECES}.values():
    f()
for name, (folder, pattern) in band.B.items():
    bank = band.bank(folder, pattern)
    t = []
    for s in bank:
        x = np.abs(s.audio.mean(axis=1))
        win = 441
        env = np.sqrt((x[:len(x) // win * win].reshape(-1, win) ** 2).mean(axis=1))
        t.append(np.argmax(env > .5 * np.percentile(env[:300], 90)) * win / e.SR)
    print('%-10s speaks after %.3f s (median), %.3f (90th)   furthest transposition %s' % (
        name, np.median(t), np.percentile(t, 90), far.get(id(bank), '-')))
