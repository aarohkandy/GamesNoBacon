"""The stand-in for ears on the writing: every place two players hold notes a minor second, major seventh or
minor ninth apart for longer than 0.3 s, per piece, with bar number and who."""
import collections
import sys

import band
import engine as e

log, info = [], {}
note = band.Player.note


def n(self, beat, midi, beats, vel=.6, flags='', gain=1.):
    a = self.p.sec(beat)
    b = self.p.sec(beat + beats * (.5 if '.' in flags else .94))
    log.append((a, b, midi, self.kind, beat))


band.Player.note = n
band.Piece.hit = lambda *a, **k: None
band.Piece.bell = lambda *a, **k: None
band.Piece.add = lambda *a, **k: None
band.Piece.done = lambda *a, **k: None
import blackwater, cape, ridge, strike  # noqa: E402

BARS = {'menu': 4, 'won': 4, 'lost': 4, 'matchwon': 4, 'matchlost': 4, 'contact': 12, 'cape-contact': 8,
        'ridge-contact': 7, 'quiet': 12, 'cape-quiet': 8, 'ridge-quiet': 7, 'last': 12, 'cape-last': 8, 'ridge-last': 7}
names = 'C C# D D# E F F# G G# A A# B'.split()
ALL = {**strike.PIECES, **blackwater.PIECES, **cape.PIECES, **ridge.PIECES}
for name in sys.argv[1:] or BARS:
    log.clear()
    ALL[name]()
    ev = sorted(log)
    found = collections.Counter()
    for i, (a0, a1, p, k0, b0beat) in enumerate(ev):
        for b0, b1, q, k1, beat in ev[i + 1:]:
            if b0 >= a1:
                break
            d = abs(p - q)
            over = min(a1, b1) - max(a0, b0)
            if (d == 1 or d % 12 == 11 or (d % 12 == 1 and d > 1)) and over > .3:
                found[(int(beat // BARS[name]) + 1, '%s %s%d / %s %s%d' % (
                    k0, names[p % 12], p // 12 - 1, k1, names[q % 12], q // 12 - 1))] += 1
    print('%-14s %4d notes, %3d rubs' % (name, len(ev), sum(found.values())))
    for (bar, what), c in sorted(found.items())[:40]:
        print('     bar %3d  %s%s' % (bar, what, '  x%d' % c if c > 1 else ''))
