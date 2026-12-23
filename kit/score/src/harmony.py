"""The stand-in for ears on the writing: list every place two parts sound a semitone (or major seventh,
or minor ninth) apart, and how loud each part of the Afterlight theme is against the others."""
import numpy as np

import engine as e
import afterlight
import crosswind
import parallax

log, names = [], 'C C# D D# E F F# G G# A A# B'.split()


class Note(np.ndarray):
    pass


def play(samples, midi, dur, vel=.5, **kw):
    x = np.zeros((int(dur * 100) + 1, 2), np.float32).view(Note)
    x.info = (midi, dur)
    return x


def add(self, sound, at, gain=1., pan=0., rev=.25):
    if hasattr(sound, 'info'):
        log.append((at, at + sound.info[1], sound.info[0]))


def clashes(min_overlap):
    found = []
    ev = sorted(log)
    for i, (a0, a1, p) in enumerate(ev):
        for b0, b1, q in ev[i + 1:]:
            if b0 >= a1:
                break
            d = abs(p - q)
            if (d == 1 or d % 12 == 11 or (d % 12 == 1 and d > 1)) and min(a1, b1) - b0 > min_overlap:
                found.append('%.1fs %s%d/%s%d' % (b0, names[p % 12], p // 12 - 1, names[q % 12], q // 12 - 1))
    return found


if __name__ == '__main__':
    real = e.play, e.Mix.add, e.Mix.render, e.export, e.filt, e.resample
    e.play, e.Mix.add = play, add
    e.filt = lambda x, *a: x
    e.Mix.render = lambda *a, **k: np.zeros((e.SR, 2), np.float32)
    e.export = lambda *a, **k: None
    crosswind.metal = lambda name: np.ones((10, 2), np.float32)
    e.resample = lambda x, r: x
    parallax._breath = np.zeros((e.SR * 60, 2), np.float32)
    pieces = [('afterlight ' + f.__name__, f) for f in (afterlight.whole, afterlight.title, afterlight.warm,
                                                         afterlight.rain, afterlight.hush)]
    pieces += [('crosswind ' + f.__name__, f) for f in (crosswind.menu, crosswind.quiet, crosswind.contact,
                                                        crosswind.won, crosswind.lost)]
    pieces += [('parallax title', lambda: parallax.tune('x', 0, False)),
               ('parallax ending', lambda: parallax.tune('x', 0, True))]
    for label, f in pieces:
        log.clear()
        f()
        c = clashes(.8)
        print('%-22s %3d notes, %2d semitone rubs: %s' % (label, len(log), len(c), ', '.join(c[:14])))
    e.play, e.Mix.add, e.Mix.render, e.export, e.filt, e.resample = real
    bow, key = afterlight.Piece.bow, afterlight.Piece.key
    for label, off in (('cello', 'key'), ('piano', 'bow')):
        setattr(afterlight.Piece, off, lambda *a, **k: None)
        out = {}
        e.export = lambda g, n, x, *a, **k: out.update(x=x)
        afterlight.whole()
        x = out['x']
        sec = [20 * np.log10(np.sqrt(np.mean(x[i * e.SR:(i + 8) * e.SR] ** 2)) + 1e-9) for i in range(8, 56, 8)]
        print('dawn %s alone, dB per 8 s from 8 s:' % label, ['%.1f' % v for v in sec])
        afterlight.Piece.bow, afterlight.Piece.key = bow, key
