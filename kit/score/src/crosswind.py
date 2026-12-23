"""Crosswind: the night of the tram strike, 1947. A works band, low strings, a prepared piano and the rails.

The strike song is eight bars in C minor. 'menu' states it (cello, then lone cornet, then the whole band);
'won' is its last phrase turned to C major, 'lost' its first phrase sunk onto the low brass.
In a live round (quiet, contact, last) nothing is struck or plucked and everything is filtered under
1.3 kHz: footsteps in this game are sharp clicks between 1.5 and 8 kHz, and the music stays out of their way.
"""
import numpy as np

import engine as e
from engine import m

GAME = 'crosswind'
BPM = 76
BEAT = 60 / BPM

# The strike song, four parts: cornet, horn, trombone, tuba. (beat, note, beats)
S = [(0, 'G3', 1.5), (1.5, 'C4', .5), (2, 'C4', 1), (3, 'D4', 1),
     (4, 'D#4', 2), (6, 'D4', 1), (7, 'C4', 1),
     (8, 'F4', 1.5), (9.5, 'F4', .5), (10, 'D#4', 1), (11, 'D4', 1),
     (12, 'G4', 3),
     (16, 'G#4', 1.5), (17.5, 'G4', .5), (18, 'F4', 1), (19, 'D#4', 1),
     (20, 'G4', 1.5), (21.5, 'F4', .5), (22, 'D#4', 1), (23, 'C4', 1),
     (24, 'D#4', 1.5), (25.5, 'D4', .5), (26, 'C4', 1), (27, 'B3', 1),
     (28, 'C4', 4)]
A = [(0, 'D#3', 2), (2, 'D#3', 1), (3, 'G3', 1),
     (4, 'G3', 2), (6, 'G3', 1), (7, 'G3', 1),
     (8, 'C4', 2), (10, 'C4', 1), (11, 'A#3', 1),
     (12, 'A#3', 2), (14, 'B3', 1),
     (16, 'D#4', 2), (18, 'C4', 1), (19, 'A#3', 1),
     (20, 'A#3', 2), (22, 'C4', 1), (23, 'G#3', 1),
     (24, 'G3', 3), (27, 'F3', 1),
     (28, 'G3', 4)]
T = [(0, 'C3', 2), (2, 'C3', 1), (3, 'B2', 1),
     (4, 'C3', 2), (6, 'B2', 1), (7, 'C3', 1),
     (8, 'G#3', 2), (10, 'G#3', 1), (11, 'F3', 1),
     (12, 'G3', 2), (14, 'F3', 1),
     (16, 'C4', 2), (18, 'G#3', 1), (19, 'G3', 1),
     (20, 'G3', 2), (22, 'G#3', 1), (23, 'F3', 1),
     (24, 'D#3', 3), (27, 'D3', 1),
     (28, 'D#3', 4)]
B = [(0, 'C2', 3), (3, 'G2', 1),
     (4, 'C2', 2), (6, 'G2', 1), (7, 'D#2', 1),
     (8, 'F2', 2), (10, 'G#2', 1), (11, 'A#2', 1),
     (12, 'D#2', 2), (14, 'G2', 1), (15, 'G1', 1),
     (16, 'G#2', 2), (18, 'F2', 1), (19, 'D#2', 1),
     (20, 'D#2', 2), (22, 'G#2', 1), (23, 'F2', 1),
     (24, 'G2', 2), (26, 'G2', 1), (27, 'G1', 1),
     (28, 'C2', 4)]


def cellos():
    return e.bank('VSCO-2-CE/Strings/Cello Section/susvib')


def basses():
    return e.bank('VSCO-2-CE/Strings/Solo Contrabass/SusNV')


BRASS = {'cornet': 'VSCO-2-CE/Brass/Trumpet/sus', 'horn': 'VSCO-2-CE/Brass/F Horn/sus',
         'trombone': 'VSCO-2-CE/Brass/Tenor Trombone/sus', 'tuba': 'VSCO-2-CE/Brass/Tuba/sus'}


def metal(name):
    return e.trim(e.load(e.SAMPLES / 'VCSL/Idiophones/Struck Idiophones' / name), -50)


class Piece:
    def __init__(self, beats, seed):
        self.mix = e.Mix(beats * BEAT)
        self.rng = np.random.default_rng(seed)

    def t(self, beat, loose=.012):
        return beat * BEAT + self.rng.normal(0, loose)

    def brass(self, who, line, vel, shift=0, gain=1., pan=0.):
        """One player: each note tongued, a hair late or early, a hair flat or sharp."""
        bank = e.bank(BRASS[who])
        for beat, note, beats in line:
            v = float(np.clip(vel + self.rng.normal(0, .03) + (.07 if (beat % 4) == 0 else 0), .1, 1))
            x = e.play(bank, m(note), beats * BEAT * .94, v, attack=.035, release=.22, loop=True,
                       vib=7 if beats > 1.5 and who != 'tuba' else 0, swell=.18 if beats >= 2 else 0,
                       detune=self.rng.normal(0, 4), rng=self.rng)
            x = e.filt(x, 'lowpass', 3600 if who == 'cornet' else 2600, 1)
            self.mix.add(x, self.t(beat + shift, .016), gain, pan, rev=.34)

    def band(self, vel, shift=0, lines=(S, A, T, B), gain=1.):
        for who, line, pan, g in zip(('cornet', 'horn', 'trombone', 'tuba'), lines, (-.25, .3, .12, -.05),
                                     (1., .7, .75, .9)):
            self.brass(who, line, vel, shift, g * gain, pan)

    def low(self, line, vel, shift=0, gain=1., bank=None, pan=.18, attack=.35, release=.7, swell=.3, cut=4500):
        for beat, note, beats in line:
            x = e.play(bank or cellos(), m(note), beats * BEAT, vel, attack=attack, release=release, loop=True,
                       swell=swell, detune=self.rng.normal(0, 3), rng=self.rng)
            self.mix.add(e.filt(x, 'lowpass', cut), self.t(beat + shift), gain, pan, rev=.3)

    def bass(self, line, vel, shift=0, gain=1., **kw):
        self.low(line, vel, shift, gain, bank=basses(), pan=-.1, **kw)

    def prepared(self, beat, note, vel=.4, gain=1., cut=2600):
        """An upright with felt and bolts in the strings: short, buzzing, slightly wrong overtones."""
        n = m(note)
        x = e.play(e.bank('VCSL/Chordophones/Zithers/Upright Piano, Knight/Sustains'), n, 1.3, vel,
                   attack=.004, release=.3, rng=self.rng)
        t = np.arange(len(x), dtype=np.float32) / e.SR
        x = x * np.exp(-t / .5)[:, None]
        x = x + .5 * x * np.sin(2 * np.pi * e.hz(n) * 2.76 * t)[:, None] * np.exp(-t / .22)[:, None]
        self.mix.add(e.filt(x, 'lowpass', cut), self.t(beat), gain * .8, -.3, rev=.3)

    def rail(self, beat, speed=.62, gain=.5, pan=.4, cut=9000):
        """A hammer on a brake drum slowed down until it is a length of tram rail."""
        x = metal('Brake Drum/BrakeDrum2_Hammer3_v2_rr1_Mid.wav')
        x = e.resample(x, np.full(int(len(x) / speed), speed))
        x = x / np.abs(x).max()
        self.mix.add(e.filt(x, 'lowpass', cut), self.t(beat, .006), gain * .3, pan, rev=.6)

    def ring(self, beat, speed=.7, gain=.3, pan=-.4, cut=1300):
        """The same iron bowed: a long whine with no strike in it, safe under footsteps."""
        x = metal('Brake Drum/BrakeDrum1_Bowed_rr2_Mid.wav')
        x = e.resample(x, np.full(int(len(x) / speed), speed))
        x = x / np.abs(x).max()
        k = min(len(x) // 2, e.SR)
        x[:k] *= np.linspace(0, 1, k, dtype=np.float32)[:, None] ** 2
        self.mix.add(e.filt(x, 'lowpass', cut), self.t(beat), gain * .25, pan, rev=.5)

    def done(self, name, lufs, *, loop=True, cut=None, pad=.5, rt=2.4):
        x = self.mix.render(rt=rt, loop=loop, dark=4800, seed=11)
        if cut:
            # filter two laps and keep the second, so the filter's memory joins the loop up
            x = e.filt(np.concatenate([x, x]), 'lowpass', cut, 4)[len(x):]
        e.export(GAME, name, x, lufs, pad=pad, loop=loop)


def menu():
    p = Piece(96, 1)
    # bars 1-8: the song on the cellos alone, basses under it
    p.low([(b, n, d) for b, n, d in S], .5, gain=1., attack=.12, release=.4, swell=.2)
    p.bass([(b, n, d) for b, n, d in B if d >= 2], .4, gain=.8)
    p.rail(0, .5, .45)
    p.rail(16, .5, .3)
    # bars 9-16: one cornet, the strings holding the harmony
    p.brass('cornet', S, .46, shift=32, pan=-.2)
    p.low(T, .34, shift=32, gain=.7)
    p.bass(B, .4, shift=32, gain=.8, attack=.1, release=.3)
    p.rail(32, .62, .35)
    for bar in range(8, 16):
        p.prepared(bar * 4 + 2, 'C3' if bar % 2 else 'G2', .34, .8)
    # bars 17-24: the whole band, and the rails marking the march
    p.band(.66, shift=64)
    p.bass(B, .55, shift=64, gain=.6, attack=.08, release=.25)
    for bar in range(16, 24):
        p.rail(bar * 4, .62, .5 if bar % 4 == 0 else .3)
        for beat, note in [(1, 'G2'), (2.5, 'G2'), (3, 'C3')]:
            p.prepared(bar * 4 + beat, note, .4, .7)
    p.done('menu', -18)


def quiet():
    p = Piece(32, 2)
    p.bass([(0, 'C2', 15.5), (16, 'G#1', 7.6), (24, 'G1', 7.6)], .34, attack=1.2, release=1.8, swell=.45)
    p.low([(0, 'G2', 7.8), (8, 'G#2', 7.8), (16, 'G#2', 7.8), (24, 'G2', 7.8)], .24, gain=.6, attack=1.5,
          release=1.8, swell=.5)
    p.low([(10, 'D#3', 5.5), (26, 'D3', 5.5)], .22, gain=.45, attack=1.6, release=1.8, swell=.55)
    p.ring(12, .62, .32)
    p.ring(27, .75, .22, pan=.45)
    p.done('quiet', -28, cut=1100)


def contact():
    p = Piece(32, 3)
    # a bowed pulse in the cellos, two to the bar, no accents sharp enough to pass for a boot
    figure = ['C3', 'C3', 'D#3', 'C3', 'C3', 'C3', 'F3', 'D#3',
              'C#3', 'C#3', 'F3', 'C#3', 'C3', 'C3', 'B2', 'B2']
    for i, note in enumerate(figure):
        p.low([(i * 2, note, 1.85)], .38 + .06 * (i % 4 == 0), attack=.3, release=.35, swell=.5)
    p.bass([(0, 'C2', 7.7), (8, 'C2', 7.7), (16, 'C#2', 7.7), (24, 'C2', 3.7), (28, 'G1', 3.7)], .44,
           attack=.8, release=1., swell=.35)
    p.ring(6, .7, .3)
    p.ring(21, .55, .3, pan=.4)
    p.done('contact', -26, cut=1300)


def last():
    p = Piece(32, 4)
    p.bass([(0, 'C2', 15.6), (16, 'C2', 15.6)], .38, attack=1.5, release=2, swell=.3)
    trem = e.bank('VSCO-2-CE/Strings/Cello Section/trem')
    p.low([(0, 'G2', 7.8), (8, 'G#2', 7.8), (16, 'G2', 7.8), (24, 'F#2', 7.8)], .28, bank=trem, attack=2,
          release=1.5, swell=.6)
    # the first line of the song, one horn, at a third of its speed
    for beat, note, beats in [(2, 'G2', 4), (6, 'C3', 3), (9, 'C3', 2), (11, 'D3', 3), (15, 'D#3', 8)]:
        x = e.play(e.bank(BRASS['horn']), m(note), beats * BEAT, .34, attack=.25, release=.8, loop=True,
                   swell=.4, vib=5, rng=p.rng)
        p.mix.add(e.filt(x, 'lowpass', 1200), p.t(beat), .75, .2, rev=.6)
    p.ring(25, .5, .26)
    p.done('last', -27, cut=1200)


def won():
    p = Piece(24, 5)
    tail = [[(b - 16, n, d) for b, n, d in line if b >= 16] for line in (S, A, T, B)]
    tail[1][-1] = (12, 'G3', 6)
    tail[2][-1] = (12, 'E3', 6)  # C major at last
    tail[0][-1] = (12, 'C4', 6)
    tail[3][-1] = (12, 'C2', 6)
    p.band(.7, lines=tail)
    p.rail(0, .62, .45)
    p.rail(12, .5, .7)
    p.rail(13, .62, .35, pan=-.3)
    p.bass([(12, 'C2', 6)], .5, gain=.7, attack=.05)
    p.done('won', -18, loop=False, pad=0)


def lost():
    p = Piece(16, 6)
    p.brass('trombone', [(0, 'G2', 1.5), (1.5, 'C3', .5), (2, 'C3', 1), (3, 'D3', 1), (4, 'D#3', 2),
                         (6, 'D3', 2), (8, 'C3', 5)], .42, pan=.15)
    p.brass('tuba', [(0, 'C2', 3), (3, 'G1', 1), (4, 'C2', 2), (6, 'G1', 2), (8, 'G#1', 2), (10, 'C2', 3)], .42)
    p.bass([(8, 'C2', 5)], .35, gain=.7)
    p.rail(8, .42, .55, pan=0, cut=3000)
    p.done('lost', -21, loop=False, pad=0)


if __name__ == '__main__':
    for piece in (menu, quiet, contact, last, won, lost):
        piece()
    e.manifest(GAME, bpm=BPM, sync=True, fade=1.6)
    e.tuning_report()
