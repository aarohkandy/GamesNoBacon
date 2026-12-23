"""The stand-in for ears on the mix: how loud each player is, section by section, before the reverb.
usage: python balance.py module piece sectionbeats"""
import sys

import numpy as np

import band
import engine as e

mod, name, per = sys.argv[1], sys.argv[2], int(sys.argv[3])
energy, tag, at_sec = {}, ['?'], {}
note, hit, add = band.Player.note, band.Piece.hit, band.Piece.add
piece_ref = []


def n(self, *a, **k):
    tag[0] = self.kind
    note(self, *a, **k)


def h(self, what, *a, **k):
    tag[0] = what
    hit(self, what, *a, **k)


def ad(self, sound, at, gain, pan, rev):
    if not piece_ref:
        piece_ref.append(self)
    energy.setdefault(tag[0], []).append((at, float((sound.astype(np.float64) ** 2).sum()) * gain ** 2))


band.Player.note, band.Piece.hit, band.Piece.add = n, h, ad
e.Mix.render = lambda self, **k: np.zeros((e.SR, 2), np.float32)
band.Piece.done = lambda *a, **k: None
__import__(mod).PIECES[name]()
p = piece_ref[0]
edges = [p.sec(b) for b in range(0, int(p.beats) + per, per)]
table = {}
for who, ev in energy.items():
    row = np.zeros(len(edges) - 1)
    for at, en in ev:
        i = min(max(int(np.searchsorted(edges, at + .05) - 1), 0), len(row) - 1)
        row[i] += en
    table[who] = row / np.maximum(np.diff(edges) * e.SR * 2, 1)
print('dB rms per section of %d beats' % per)
print('%-10s' % '' + ''.join('%5d' % i for i in range(len(edges) - 1)))
for who, row in sorted(table.items(), key=lambda kv: -kv[1].max()):
    print('%-10s' % who + ''.join('%5.0f' % (10 * np.log10(v)) if v > 1e-9 else '    .' for v in row))
