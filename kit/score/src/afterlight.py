"""Afterlight: one theme for felt piano and solo cello, 3/4, D minor.

The theme opens with three repeated notes (the knocks), leaps up a sixth and sinks home. It is only heard
whole in 'dawn' (dawn endings). Everywhere else it is in pieces:
  title   the knocks and the leap on piano, a long gap, the cello tries them and stops
  rain    bars 3-4, high and far apart, piano alone
  warm    the first four bars, then four more that break off before they can resolve
  machine the knocks alone, low and muted, like a pump
  tension the leap, pulled a semitone out of true
  storm   the second bar dragged down into the cello's lowest string
  hush    five notes a minute
  grief   nothing. DESIGN-afterlight.md gives grief endings no score.
"""
import numpy as np

import engine as e
from engine import m

GAME = 'afterlight'
BEAT = 60 / 56
BAR = 3 * BEAT
KNIGHT = 'VCSL/Chordophones/Zithers/Upright Piano, Knight/Sustains'

# (beat, note, beats, velocity) for the cello; four-bar phrases.
A = [(0, 'A3', .92, .30), (1, 'A3', .92, .34), (2, 'A3', .95, .40),
     (3, 'F4', 2, .62), (5, 'E4', 1.05, .46),
     (6, 'D4', 1, .46), (7, 'E4', 1, .44), (8, 'C4', 1.05, .40),
     (9, 'A3', 2.9, .36)]
B = [(12, 'A3', .92, .34), (13, 'A3', .92, .39), (14, 'A3', .95, .45),
     (15, 'G4', 2, .70), (17, 'F4', 1.05, .54),
     (18, 'E4', 1, .52), (19, 'D4', 1, .46), (20, 'F4', 1.05, .52),
     (21, 'E4', 2.85, .44)]
C = [(24, 'F4', 1, .52), (25, 'G4', 1, .60), (26, 'A4', 1.05, .70),
     (27, 'C5', 2, .86), (29, 'A#4', 1.05, .66),
     (30, 'A4', 1.5, .66), (31.5, 'G4', .5, .52), (32, 'F4', 1.05, .50),
     (33, 'G4', 2, .56), (35, 'E4', 1, .40)]
D = [(36, 'A3', .92, .28), (37, 'A3', .92, .30), (38, 'A3', .95, .34),
     (39, 'F4', 2, .56), (41, 'E4', 1.05, .40),
     (42, 'D4', 2, .42), (44, 'C#4', 1.1, .32),
     (45, 'D4', 3.6, .34)]

# Piano under the theme: one bar each, bass on the first beat, two or three upper notes after it.
CHORDS = [('D2', ['A2', 'F3']), ('A#1', ['F3', 'A3', 'D4']), ('G2', ['D3', 'A#3']), ('A2', ['E3', 'G3']),
          ('F2', ['A2', 'D3']), ('D#2', ['A#2', 'G3', 'D4']), ('G2', ['D3', 'A#3']), ('A2', ['E3', 'G3', 'C#4']),
          ('F2', ['C3', 'A3']), ('A#1', ['F3', 'C4', 'D4']), ('A2', ['C3', 'F3']), ('C2', ['G2', 'E3']),
          ('D2', ['A2', 'F3']), ('A#1', ['F3', 'A3', 'D4']), ('A1', ['E3', 'G3', 'C#4']),
          ('D2', ['A2', 'F#3', 'D4'])]


def piano_bank():
    return e.bank(KNIGHT)


class Piece:
    def __init__(self, bars, seed):
        self.length = bars * BAR
        self.mix = e.Mix(self.length)
        self.rng = np.random.default_rng(seed)

    def at(self, beat):
        """Seconds for a beat, breathing with each four-bar phrase: a touch slower into its end."""
        phrase = (beat % 12) / 12
        sway = .16 * np.sin(np.pi * phrase) * -1 + .22 * max(0, phrase - .75) * 4
        return beat * BEAT + sway * BEAT + self.rng.normal(0, .011)

    def key(self, beat, note, beats=3., vel=.3, pan=None, gain=1., late=0.):
        """One felt-piano note: soft hammer, dark top, long pedal."""
        n = m(note)
        v = float(np.clip(vel + self.rng.normal(0, .025), .08, 1))
        x = e.play(piano_bank(), n, beats * BEAT, v, attack=.009, release=1.6, detune=self.rng.normal(0, 1.5),
                   rng=self.rng)
        x = e.filt(x, 'lowpass', 750 + 1700 * v + max(0, n - 60) * 28)
        if pan is None:
            pan = float(np.clip((n - 56) / 70, -.3, .3))
        self.mix.add(x, self.at(beat) + late, .75 * gain, pan, rev=.34)

    def bow(self, line, shift=0., octave=0, gain=1.45, swell=.34, vib=19.):
        """A cello phrase. Notes overlap slightly (legato); repeated notes get their own bow stroke."""
        # one bow, one tone colour: the whole phrase comes from the same dynamic layer of the recordings
        layer = 1. if max(v for *_, v in line) > .4 else 0.
        cello = [s for s in e.iowa_cello() if s.vel == layer]
        prev = None
        for i, (beat, note, beats, vel) in enumerate(line):
            n = m(note) + 12 * octave
            nxt = line[i + 1] if i + 1 < len(line) else None
            legato = prev is not None and abs(prev[0] - (beat + shift)) < .08 and prev[1] != n
            repeat = prev is not None and prev[1] == n
            start = self.at(beat + shift) - (.05 if legato else 0)
            dur = beats * BEAT + (.07 if nxt and nxt[1] != note else -.09)
            x = e.play(cello, n, dur, vel, attack=.14 if legato else (.075 if repeat else .2),
                       release=.3 if nxt else 1.3, loop=True, vib=0 if beats < 1 else vib * (.5 + vel),
                       vib_hz=4.9 + vel * .7, swell=swell if beats >= 2 else .12,
                       offset=.09 if legato else .02, detune=self.rng.normal(0, 2.5),
                       slide_from=prev[1] if legato and abs(prev[1] - n) >= 3 else None, rng=self.rng)
            x = e.filt(e.filt(x, 'lowpass', 5200, 1), 'highpass', 55)
            self.mix.add(x, start, gain, -.14, rev=.42)
            prev = (beat + shift + beats, n)

    def chords(self, first, last, vel=.26, shift=0, arpeggio=.55):
        for bar in range(first, last):
            bass, upper = CHORDS[bar]
            beat = (bar + shift) * 3
            self.key(beat, bass, 2.9, vel)
            for k, note in enumerate(upper):
                # the pedal lifts at the barline, so one bar's harmony does not smear into the next
                self.key(beat + 1 + k * arpeggio, note, 1.75 - k * arpeggio, vel - .07)

    def done(self, name, lufs):
        e.export(GAME, name, self.mix.render(rt=2.9, dark=3600), lufs)


def whole():
    """The only complete statement: two bars of piano, sixteen of theme, two to let it go."""
    p = Piece(20, 1)
    for beat, note, v in [(0, 'D2', .24), (1, 'A2', .18), (2, 'F3', .2), (3, 'A3', .2), (4, 'D3', .16),
                          (5, 'E4', .2)]:
        p.key(beat, note, 4, v)
    p.chords(0, 16, .29, shift=2)
    p.bow(A + B + C + D, shift=6)
    for beat, note, v in [(10.6, 'D5', .2), (11.4, 'C5', .17), (22.5, 'A4', .2), (34.5, 'E5', .18),
                          (46.0, 'F#4', .2), (46.7, 'A4', .18), (47.5, 'D5', .22)]:
        p.key(beat + 6, note, 3, v)  # the piano answers in the gaps
    p.done('dawn', -20)


def title():
    p = Piece(16, 2)
    p.key(0, 'D2', 8, .22)
    for beat, note, v in [(1, 'A3', .22), (2, 'A3', .26), (3, 'A3', .32), (4, 'F4', .42), (6, 'E4', .3)]:
        p.key(beat, note, 2 if note == 'F4' else 3, v)
    p.key(4.6, 'A#2', 5, .16)
    p.bow([(x[0], x[1], x[2], x[3] * .9) for x in A[:5]], shift=18)
    p.key(18, 'D2', 9, .18)
    p.key(21, 'A2', 6, .14)
    p.key(21.6, 'F3', 6, .14)
    for beat, note, v in [(33, 'A3', .18), (34, 'A3', .2), (35, 'A3', .22)]:
        p.key(beat, note, 4, v)  # the knocks again, unanswered
    p.done('title', -23)


def rain():
    p = Piece(18, 3)
    for beat, note, beats, v in [
            (0, 'G2', 9, .2), (1, 'D4', 3, .24), (2, 'E4', 3, .22), (3, 'C4', 5, .2),
            (12, 'A2', 8, .18), (13, 'A3', 7, .22),
            (24, 'A#1', 9, .2), (25.5, 'F4', 2.4, .24), (28, 'E4', 6, .17),
            (39, 'D2', 8, .17), (40, 'D5', 3, .16), (41, 'E5', 3, .15), (42, 'C5', 6, .14)]:
        p.key(beat, note, beats, v)
    p.done('rain', -25)


def warm():
    p = Piece(16, 4)
    p.chords(0, 4, .26)
    p.bow([(x[0], x[1], x[2], x[3] * .85) for x in A])
    p.key(10.5, 'D5', 3, .17)
    p.key(11.3, 'C5', 3, .15)
    p.chords(4, 6, .24, shift=4)
    p.bow(B[:5], shift=12, gain=1.3)  # bars 5 and 6 of the theme, and no further
    for beat, note, v in [(30.5, 'E4', .2), (32, 'D4', .16), (36, 'D2', .17), (37.5, 'A2', .13),
                          (39, 'F3', .13), (42, 'E4', .15)]:
        p.key(beat, note, 6, v)
    p.done('warm', -22)


def machine():
    p = Piece(16, 5)
    for bar in range(0, 16, 2):
        for k, v in enumerate((.2, .24, .29)):
            p.key(bar * 3 + k * .75, 'D2', .5, v if bar % 8 else v + .03, pan=-.1, gain=.9)
        p.key(bar * 3 + 3.5, 'A1', 1.2, .17, pan=.1)
    p.bow([(0, 'D3', 11.7, .24)], swell=.55, vib=8)
    p.bow([(12, 'A#2', 11.7, .24)], swell=.55, vib=8)
    p.bow([(24, 'G2', 11.7, .26)], swell=.55, vib=8)
    p.bow([(36, 'A2', 11.7, .24)], swell=.55, vib=8)
    for beat, note in [(10, 'E4'), (22, 'D4'), (34, 'A#3'), (46, 'C#4')]:
        p.key(beat, note, 2, .18)
    p.done('machine', -23)


def tension():
    p = Piece(16, 6)
    p.bow([(0, 'D3', 8.6, .3), (9, 'D#3', 5.8, .42)], swell=.6, vib=7)
    p.bow([(18, 'C#3', 8.6, .32), (27, 'D3', 5.5, .28)], swell=.6, vib=7)
    p.bow([(36, 'A2', 8.8, .34)], swell=.65, vib=10)
    for beat, note, v in [(6, 'A4', .16), (6.8, 'A4', .2), (7.4, 'A4', .24), (16, 'F5', .2), (17, 'E5', .15),
                          (30, 'A#4', .15), (30.55, 'A#4', .18), (31, 'A#4', .22), (41, 'F4', .2),
                          (43, 'E4', .15)]:
        p.key(beat, note, 2.5, v)
    for beat in (0, 24):
        p.key(beat, 'D2', 8, .22)
    p.done('tension', -23)


def storm():
    p = Piece(16, 7)
    p.bow([(0, 'D2', 5.6, .55), (6, 'A#2', 3.8, .72), (10, 'A2', 6, .5)], swell=.6, vib=10)
    p.bow([(18, 'C2', 5.6, .56), (24, 'G#2', 3.8, .74), (28, 'G2', 7, .48)], swell=.6, vib=10)
    p.bow([(36, 'D2', 10.5, .5)], swell=.7, vib=12)
    for beat, note, v in [(0, 'D2', .5), (6, 'A#1', .45), (18, 'C2', .5), (24, 'G#1', .42), (36, 'D2', .4)]:
        p.key(beat, note, 8, v, gain=.9)
    for beat, note in [(14, 'F4'), (15.2, 'E4'), (33, 'D#4'), (34.2, 'D4')]:
        p.key(beat, note, 3, .26)
    p.done('storm', -21)


def hush():
    p = Piece(19, 8)
    for beat, note, beats, v in [(1, 'A3', 8, .2), (13, 'F4', 2.8, .22), (16, 'E4', 8, .16),
                                 (29, 'D3', 10, .14), (41, 'D4', 6, .14), (43, 'A2', 9, .12)]:
        p.key(beat, note, beats, v)
    p.done('hush', -27)


def grief():
    # Inaudible hiss at -80 dBFS, so the file is a normal AAC track that decoders and the game's tests accept.
    noise = np.random.default_rng(0).standard_normal((4 * e.SR, 2)).astype(np.float32) * 1e-4
    e.export(GAME, 'grief', noise, None, bitrate='96k')


if __name__ == '__main__':
    for piece in (whole, title, rain, warm, machine, tension, storm, hush, grief):
        piece()
    e.manifest(GAME, bpm=56, sync=False, fade=2.2)
    e.tuning_report()
