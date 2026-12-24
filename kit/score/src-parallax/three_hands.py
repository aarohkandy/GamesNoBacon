"""The hands for the three pieces in three.py: their notes (one per throw), miss, give, lift and swell, built by
hands.py with each piece's own players, then the manifest entries score.js needs for the three pieces.

    python3 three_hands.py      out/px-new-hands (the sounds) and out/add (every new file and add.json)
"""
import json
import shutil

import numpy as np

import engine as e
import hands as H
import three as T
from band import m

PIECES = ('works', 'ward', 'sleep')
# seconds: the grid a throw lands on, and the boundary the layers come and go on
GRID = {'works': (60 / 96 / 4, 60 / 96), 'ward': (.25, 1.), 'sleep': (60 / 54 / 6, 60 / 54)}

H.GAME = 'px-new-hands'
# the works tune sits low for the bassoon; a throw has to ring over it, so its notes are an octave up
H.TUNES = {'works': [n[:-1] + str(int(n[-1]) + 1) for n in H.names(T.W_TUNE)],
           'ward': H.names(T.H_NAMES), 'sleep': H.names(T.L_HEAD + T.L_SECOND)}
H.EXTRA = {'works': ['D4', 'G5', 'A#5'], 'ward': ['G3', 'D#5', 'G5'], 'sleep': ['C4', 'F5', 'G5']}
H.HOME = {'works': ('G1', ['G2', 'D3', 'C4', 'G4']), 'ward': ('C2', ['C3', 'G3', 'D#4', 'C5']),
          'sleep': ('F2', ['F3', 'C4', 'A4', 'E5'])}


def note_voices(ctx, s, midi):
    at = .02
    if ctx == 'works':      # a wooden key and a small iron one
        s.n('all', 'marimba', midi, 1, at, 1.1, .9, 1.0, rev=.34)
        s.n('all', 'chimes', midi, 1, at, 1.1, .55, .55, .3, rev=.45)
        s.d('all', 'wood', 1, at, .5, .35, -.2, tune=-5)
    elif ctx == 'ward':     # one name: a short reed and a soft bar
        s.n('all', 'clar-s', midi, 1, at, .5, .85, 1.0, rev=.4)
        # (the vibraphone's lowest G rings sour: an octave up there)
        s.n('all', 'vibes', midi if midi >= m('C4') else midi + 12, 1, at, 1.2, .75, 1.0, -.25, rev=.4)
    else:                   # a harp string, and the rim of a glass far above it
        s.n('all', 'harp', midi, 1, at, 1.4, .85, 1.0, rev=.45)
        s.n('all', 'glass', midi + 12, 1, at, .9, .42, .08, .35, rev=.6)


H.note_voices = note_voices


def export(game, name, x, lufs, **kw):
    """A plucked or struck attack comes out of AAC up to 4 dB over its samples: keep true peaks under -1.5."""
    if '-n' in name:
        x = x * min(1., .45 / np.abs(x).max())
    _export(game, name, x, lufs, **kw)


_export, e.export = e.export, export


def _pin(sing):
    return lambda midi, dur, vel, rng: T.pinned(sing(midi, dur, vel, rng), midi)


# give, lift and swell are sung: hold those voices on the note
for who in ('bari', 'sop', 'alto-u', 'sop-u', 'ch-a', 'ch-s', 'ch-b'):
    T.band.INST[who] = _pin(T.band.INST[who])


def main():
    ladders = {}
    for name, tune in H.TUNES.items():
        H.context(name)
        notes = sorted({m(n) for n in tune + H.EXTRA[name]})
        ladders[name] = {'notes': notes, 'tune': [notes.index(m(n)) for n in tune]}
    out = e.OUT / 'add'
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    stems = {}
    for d in ['px-' + p for p in PIECES] + [H.GAME]:
        for name, meta in json.loads((e.OUT / d / 'manifest.json').read_text())['stems'].items():
            if name.split('-')[0] in PIECES:
                stems[name] = meta
                shutil.copy(e.OUT / d / meta['file'], out / meta['file'])
    pieces = {p: dict(stems=[p + '-' + layer for layer in T.LAYERS], step=GRID[p][0], change=GRID[p][1], hands=p)
              for p in PIECES}
    (out / 'add.json').write_text(json.dumps(dict(stems=stems, pieces=pieces, hands=ladders), separators=(',', ':')))
    print(len(stems), 'files, %.2f MB' % (sum(f.stat().st_size for f in out.glob('*.m4a')) / 1e6))
    for name, ladder in ladders.items():
        print(name, ladder['notes'], 'tune of', len(ladder['tune']))


if __name__ == '__main__':
    main()
    e.tuning_report()
