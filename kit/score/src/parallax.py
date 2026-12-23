"""Parallax: light carried in bare hands through a blackout. Bowed glass, breath, low strings, in D.

The player plays the piece. There is a tune of eight notes, "carry it home"; each burst sounds the next
one. Closing a fist raises a suspended chord (chargeN, then holdN loops while it stays closed), and the
burst resolves that same chord (burstN-spark / -lance / -full). 'give' is the soft way to resolve it.
'title' and 'ending' play the whole tune; 'explore' and 'fight' are beds on D that every chord sits in.

Glass is real wine glasses and bowed vibraphone. Breath is the air in real flute notes with the pitch
taken out.
"""
import numpy as np
from scipy.signal import istft, stft

import engine as e
from engine import m

GAME = 'parallax'
BPM = 72
BEAT = 60 / BPM

# (melody, chord tones low to high, the note that hangs before it resolves)
STEPS = [
    ('A4', ['D2', 'A2', 'F#3', 'D4', 'E4'], 'G3'),
    ('B4', ['B1', 'F#2', 'D3', 'A3', 'F#4'], 'E3'),
    ('D5', ['G1', 'D2', 'B2', 'F#3', 'A4'], 'C#3'),
    ('C#5', ['A1', 'E2', 'C#3', 'B3', 'E4'], 'D3'),
    ('A4', ['F#1', 'C#2', 'A2', 'E3', 'C#4'], 'B2'),
    ('B4', ['G1', 'D2', 'B2', 'A3', 'D4'], 'C3'),
    ('E5', ['A1', 'E2', 'C#3', 'A3', 'C#4'], 'D3'),
    ('D5', ['D2', 'A2', 'F#3', 'A3', 'F#4'], 'G3'),
]


_vibes = None


def vibes():
    global _vibes
    if _vibes is None:
        folder = 'VCSL/Idiophones/Struck Idiophones/Vibraphone/Bowed'
        # its third partial is louder than its fundamental, so the pitch detector cannot place the low bar: A3
        low = e.trim(e.load(e.SAMPLES / folder / 'Vibes_bowed_A2_rr1_Main.wav'))
        _vibes = e.bank(folder) + [e.Sample(low, 57., 0.)]
    return _vibes


def glasses():
    return e.bank('VCSL/Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow')


def cellos():
    return e.bank('VSCO-2-CE/Strings/Cello Section/susvib')


def basses():
    return e.bank('VSCO-2-CE/Strings/Solo Contrabass/SusVib')


_breath = None


def breath():
    """Keep only what is noise in a soft flute note: the player's air."""
    global _breath
    if _breath is None:
        takes = sorted((e.SAMPLES / 'VSCO-2-CE/Woodwinds/Flute/susNV').glob('*.wav'))
        air = []
        for path in takes[:8]:
            x = e.trim(e.load(path)).mean(axis=1)
            _, _, z = stft(x, e.SR, nperseg=4096)
            mag = np.abs(z)
            # a partial is a narrow ridge in frequency; a running median across bins removes it
            floor = np.median(np.stack([np.roll(mag, k, axis=0) for k in range(-8, 9)]), axis=0)
            _, y = istft(z * np.minimum(1, floor * 1.4 / (mag + 1e-9)), e.SR, nperseg=4096)
            y = y[e.SR // 5:len(x) - e.SR // 5].astype(np.float32)
            if len(y) > e.SR:
                air.append(y / (np.sqrt(np.mean(y ** 2)) + 1e-9) * .1)
        x = np.concatenate(air)
        _breath = np.stack([x, np.roll(x, 3 * e.SR // 2)], axis=1)
    return _breath


def shift(note, octaves):
    return note[:-1] + str(int(note[-1]) + octaves)


class Piece:
    def __init__(self, seconds, seed, tail=7.):
        self.mix = e.Mix(seconds, tail)
        self.rng = np.random.default_rng(seed)

    def voice(self, bank, note, at, dur, vel, *, attack=.3, release=1.2, gain=1., pan=0., swell=0., cut=9000,
              rev=.4, loop=True):
        if bank is _vibes and m(note) < 55:
            note = shift(note, 1)  # the low bars run out at A3; slowed much below that they turn sour
        x = e.play(bank, m(note), dur, vel, attack=attack, release=release, loop=loop, swell=swell,
                   detune=self.rng.normal(0, 2), rng=self.rng)
        self.mix.add(e.filt(x, 'lowpass', cut), at + self.rng.normal(0, .007), gain, pan, rev=rev)

    def air(self, at, dur, gain, *, rise=None, fall=.6, low=250, high=5000):
        a = breath()
        start = int(self.rng.integers(0, len(a) - int((dur + fall) * e.SR) - 1))
        x = a[start:start + int((dur + fall) * e.SR)].copy()
        t = np.arange(len(x)) / e.SR
        env = np.minimum(1, t / (rise or dur * .5)) * np.clip((dur + fall - t) / fall, 0, 1)
        x = e.filt(e.filt(x * env[:, None].astype(np.float32), 'highpass', low), 'lowpass', high)
        self.mix.add(x, at, gain, 0, rev=.3)

    def done(self, name, lufs, *, loop=True, pad=.5, rt=3.4):
        x = self.mix.render(rt=rt, loop=loop, dark=6500, seed=23)
        e.export(GAME, name, x, lufs, pad=pad, loop=loop)


def charge(i):
    """1.6 s of light gathering, then the same chord held."""
    melody, chord, hang = STEPS[i]
    before = STEPS[i - 1][0]
    for name, length, loop in ((f'charge{i}', 1.85, False), (f'hold{i}', 6.0, True)):
        p = Piece(length, 100 + i, tail=4.)
        rising = not loop
        layers = [(basses(), chord[0], .45, 0, -.1, .8), (cellos(), chord[1], .42, .0, .2, .7),
                  (vibes(), hang, .5, .25, -.3, .8), (vibes(), chord[3], .45, .55, .3, .7),
                  (glasses(), before, .45, .9, .0, .55)]
        for bank, note, vel, enter, pan, gain in layers:
            at = enter if rising else 0
            p.voice(bank, note, at, length - at, vel, attack=(length - at) * .8 if rising else .5,
                    release=.25 if rising else 1.5, gain=gain, pan=pan, rev=.25 if rising else .4)
        p.air(0, length, .5 if rising else .2, rise=1.5 if rising else .6, fall=.25 if rising else 1,
              low=700 if rising else 350)
        if rising:
            # cut, not faded: the hold takes over where this ends
            x = p.mix.render(rt=1.6, loop=False, dark=6500, seed=23)[:int(2.1 * e.SR)]
            x[-int(.25 * e.SR):] *= np.linspace(1, 0, int(.25 * e.SR), dtype=np.float32)[:, None]
            e.export(GAME, name, x, -24, loop=False)
        else:
            p.done(name, -25, pad=.5)


def burst(i, tier):
    melody, chord, _ = STEPS[i]
    size = {'spark': 0, 'lance': 1, 'full': 2}[tier]
    p = Piece((1.6, 2.8, 4.2)[size], 200 + i * 3 + size)
    dur = (.9, 2.0, 3.2)[size]
    # the tune: one bright stroke of glass
    p.voice(glasses(), melody, 0, dur, .7, attack=.012, release=1.4, gain=1.1, rev=.5, loop=True)
    p.voice(vibes(), melody, 0, dur, .6, attack=.03, release=1.4, gain=.7, pan=.15)
    p.voice(vibes(), chord[3], .02, dur, .5, attack=.04, release=1.4, gain=.6, pan=-.35)
    if size >= 1:
        p.voice(vibes(), chord[2], .03, dur, .55, attack=.05, release=1.5, gain=.7, pan=.35)
        p.voice(cellos(), chord[1], 0, dur, .55, attack=.07, release=1.4, gain=.7, pan=.2)
        p.voice(basses(), chord[0], 0, dur, .6, attack=.05, release=1.4, gain=.9, pan=-.1)
    if size == 2:
        p.voice(glasses(), shift(melody, 1), .05, dur, .55, attack=.05, release=1.8, gain=.5, pan=.4, rev=.6)
        p.voice(vibes(), chord[4], .04, dur, .55, attack=.05, release=1.8, gain=.7, pan=-.45)
        p.voice(cellos(), chord[2], .0, dur, .6, attack=.09, release=1.6, gain=.65, pan=-.2)
        p.air(0, 1.4, .35, rise=.06, fall=1.8, low=500, high=7000)  # the breath let out
    p.done(f'burst{i}-{tier}', (-21, -19, -17)[size], loop=False, pad=0, rt=(2.2, 3., 4.)[size])


def give(i):
    melody, chord, _ = STEPS[i]
    p = Piece(4.5, 300 + i)
    p.voice(glasses(), melody, 0, 3.2, .35, attack=1.1, release=1.6, gain=1., rev=.55)
    p.voice(cellos(), chord[2], .2, 3., .3, attack=1.2, release=1.6, gain=.7, pan=.15)
    p.voice(vibes(), chord[3], .5, 2.6, .3, attack=.9, release=1.6, gain=.6, pan=-.25)
    p.done(f'give{i}', -23, loop=False, pad=0)


def bed_explore():
    p = Piece(32 * BEAT, 1)
    p.voice(basses(), 'D2', 0, 31.6 * BEAT, .34, attack=2, release=2.5, swell=.35)
    p.voice(cellos(), 'A2', 0, 15.6 * BEAT, .24, attack=2.5, release=2.5, swell=.5, pan=.25, gain=.6)
    p.voice(cellos(), 'A2', 16 * BEAT, 15.6 * BEAT, .24, attack=2.5, release=2.5, swell=.5, pan=-.2, gain=.6)
    for beat, note in [(6, 'E4'), (19, 'A3'), (27, 'F#4')]:
        p.voice(vibes(), note, beat * BEAT, 3.5, .3, attack=1.5, release=2.5, gain=.45,
                pan=float(p.rng.uniform(-.5, .5)), rev=.7)
    p.air(3 * BEAT, 4, .16, rise=1.8, fall=2)
    p.air(19 * BEAT, 4, .14, rise=1.8, fall=2)
    p.done('explore', -28)


def bed_fight():
    p = Piece(32 * BEAT, 2)
    p.voice(basses(), 'D2', 0, 15.8 * BEAT, .5, attack=1, release=1.5, swell=.25)
    p.voice(basses(), 'D2', 16 * BEAT, 15.8 * BEAT, .5, attack=1, release=1.5, swell=.25)
    figure = ['D3', 'D3', 'E3', 'D3', 'F#3', 'E3', 'D3', 'C#3']
    for i in range(16):
        p.voice(cellos(), figure[i % 8], i * 2 * BEAT, 1.8 * BEAT, .46, attack=.16, release=.3, swell=.55,
                pan=.2, gain=.8, cut=3000, rev=.25)
    for bar in range(0, 8, 2):
        p.air(bar * 4 * BEAT + 2 * BEAT, 1.6, .14, rise=1.2, fall=.5)
    p.done('fight', -25)


def tune(name, lufs, full):
    """The eight notes in order, two bars each, over their chords."""
    bars = 16
    p = Piece(bars * 4 * BEAT, 3 if full else 4)
    for i, (melody, chord, _) in enumerate(STEPS):
        at = i * 8 * BEAT
        long = 8 * BEAT
        lead = at + (1 if i % 2 else 0) * BEAT
        p.voice(glasses(), melody, lead, long - BEAT * 1.4, .55, attack=.5, release=1.8, gain=1., rev=.55)
        p.voice(basses(), chord[0], at, long, .4, attack=.9, release=1.4, gain=.8, swell=.3)
        p.voice(cellos(), chord[1], at, long, .38, attack=1.1, release=1.4, gain=.65, pan=.25, swell=.3)
        for k, note in enumerate(chord[2:4]):
            p.voice(vibes(), note, at + (k + 1) * BEAT, long - (k + 1) * BEAT, .34, attack=.8, release=2,
                    gain=.55, pan=-.35 + .7 * k)
        if full:
            p.voice(cellos(), shift(melody, -1), lead, long - BEAT * 1.4, .55, attack=.4, release=1.2, gain=.75,
                    pan=-.2, swell=.25)
            p.voice(vibes(), chord[4], at + 3 * BEAT, 4 * BEAT, .32, attack=1, release=2, gain=.45, pan=.45)
            p.air(at + 6 * BEAT, 1.4, .13, rise=1, fall=.8)
    p.done(name, lufs)


if __name__ == '__main__':
    bed_explore()
    bed_fight()
    tune('title', -21, False)
    tune('ending', -19, True)
    for i in range(len(STEPS)):
        charge(i)
        for tier in ('spark', 'lance', 'full'):
            burst(i, tier)
        give(i)
    e.manifest(GAME, bpm=BPM, sync=True, fade=2.0, chords=len(STEPS))
    e.tuning_report()
