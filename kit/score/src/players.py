"""Afterlight's players: a tempo map, a compact way to write lines, and the instruments with their noises.

A line is written as "A3:1 A3:1 r:1 | F4~:2.5 E4:1.5". '|' marks a barline and is checked, so a
miscounted bar stops the build. Marks on a note: ! leans on it, ~ arrives late with a scoop (it is hard
to play), ' is short, , takes a breath or lifts the bow before it.
"""
import functools
import re

import numpy as np
from scipy.signal import istft, stft

import engine as e
from engine import SR, hz, m

VCSL, VSCO = 'VCSL/', 'VSCO-2-CE/'
STRUCK = VCSL + 'Idiophones/Struck Idiophones/'
HARMONICA = VCSL + 'Aerophones/Free Aerophones/Harmonica-Hohner-Special20-C/Sustains/'
FOLDERS = {
    'piano': VCSL + 'Chordophones/Zithers/Upright Piano, Knight/Sustains',
    'violin': VSCO + 'Strings/Solo Violin/Arco Vib',
    'clarinet': VSCO + 'Woodwinds/Clarinet/susLong',
    'bassoon': VSCO + 'Woodwinds/Bassoon/vib',
    'horn': VSCO + 'Brass/F Horn/sus',
    'trombone': VSCO + 'Brass/Tenor Trombone/sus',
    'tuba': VSCO + 'Brass/Tuba/sus',
    'trumpet': VSCO + 'Brass/Trumpet/sus',
    'harmonica': HARMONICA + 'Vib',
    'mouthorgan': HARMONICA + 'Normal',
    'cellos': VSCO + 'Strings/Cello Section/susvib',
    'trem': VSCO + 'Strings/Cello Section/trem',
    'basses': VSCO + 'Strings/Solo Contrabass/SusNV',
    'pizz': VSCO + 'Strings/Solo Contrabass/Pizz',
    'marimba': STRUCK + 'Marimba',
    'harp': VCSL + 'Chordophones/Composite Chordophones/Folk Harp',
    'glock': VSCO + 'Percussion/Glock',
    'glass': VCSL + 'Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow',
}


def bank(name):
    return e.bank(FOLDERS[name], vel_re=r'_(v\d|pp|p|mp|mf|f|ff|vl\d|soft|med|loud)(?:_|$)')


@functools.lru_cache(None)
def raw(path, db=-50):
    x = e.trim(e.load(e.SAMPLES / path), db)
    return x / (np.abs(x).max() + 1e-9)


def residual(x):
    """The noise in a held note with its pitch taken out: the player's air, or the hair on the string."""
    _, _, z = stft(x, SR, nperseg=4096)
    mag = np.abs(z)
    floor = np.median(np.stack([np.roll(mag, k, axis=0) for k in range(-8, 9)]), axis=0)
    _, y = istft(z * np.minimum(1, floor * 1.4 / (mag + 1e-9)), SR, nperseg=4096)
    y = y[:len(x)].astype(np.float32)
    return y / (np.abs(y).max() + 1e-9)


@functools.lru_cache(None)
def air():
    takes = sorted((e.SAMPLES / 'VSCO-2-CE/Woodwinds/Flute/susNV').glob('*.wav'))[:8]
    parts = [residual(e.trim(e.load(p)).mean(axis=1)) for p in takes]
    y = np.concatenate([p[SR // 5:-SR // 5] for p in parts if len(p) > SR])
    return np.stack([y, np.roll(y, SR * 3 // 2)], axis=1)


@functools.lru_cache(None)
def scrape():
    """Bow noise: the first third of a second of real cello attacks, pitch removed."""
    takes = [s for s in e.iowa_cello() if 43 <= s.midi <= 62][::4]
    return [np.repeat(residual(s.audio[:SR // 2].mean(axis=1))[:SR // 3, None], 2, axis=1) for s in takes]


def parse(text, start, bar):
    """-> [(beat, note, beats, flags)], beats counted from start."""
    out, beat, mark = [], 0., 0.
    for tok in text.replace('|', ' | ').split():
        if tok == '|':
            assert abs(beat - mark - bar) < 1e-6, 'bar of %s beats, not %s, before beat %s in %r' % (
                beat - mark, bar, beat, text[:40])
            mark = beat
            continue
        g = re.fullmatch(r"([A-G][#b]?-?\d|r)([!~',]*):([\d.]+)([!~',]*)", tok)
        assert g, 'cannot read %r' % tok
        note, beats, flags = g[1], float(g[3]), g[2] + g[4]
        if note != 'r':
            out.append((start + beat, note, beats, flags))
        beat += float(beats)
    return out


class Song:
    def __init__(self, bpm, bar, bars, seed, tempo=(), tail=8.):
        """tempo: [(bar_number, bpm)] points the speed glides between; bars are counted from 0."""
        self.bpm, self.bar, self.bars = bpm, bar, bars
        points = [(0, bpm)] + [(b * bar, t) for b, t in tempo] + [(bars * bar, (tempo[-1][1] if tempo else bpm))]
        grid = np.arange(0, bars * bar + 64, .05)
        speed = np.interp(grid, [p[0] for p in points], [p[1] for p in points])
        self.grid = grid
        self.seconds = np.concatenate([[0], np.cumsum(60 / speed[:-1] * .05)])
        self.rng = np.random.default_rng(seed)
        self.mix = e.Mix(float(self.t(bars * bar)), tail)
        self.log, self.role = [], 'other'  # (who, midi, start, end, sound, gain) for harmony.py

    def t(self, beat):
        return float(np.interp(beat, self.grid, self.seconds))

    def b(self, bar):
        return bar * self.bar

    def dur(self, beat, beats):
        return self.t(beat + beats) - self.t(beat)

    def jitter(self, sd):
        return float(self.rng.normal(0, sd))

    # -- noises ---------------------------------------------------------------------------------------------
    def breath(self, at, secs=.45, gain=.05, inhale=True, pan=0., low=500, high=4500):
        a = air()
        n = int(secs * SR)
        k = int(self.rng.integers(0, len(a) - n - 1))
        u = np.linspace(0, 1, n, dtype=np.float32)
        env = u ** 2 * np.clip((1 - u) * 6, 0, 1) if inhale else np.minimum(1, u * 7) * (1 - u) ** 1.5
        x = e.filt(e.filt(a[k:k + n] * env[:, None], 'highpass', low), 'lowpass', high)
        self.mix.add(x, at, gain, pan, rev=.2)

    def bow_noise(self, at, gain=.04, pan=0.):
        takes = scrape()
        x = takes[int(self.rng.integers(len(takes)))]
        x = x * np.sin(np.linspace(0, np.pi, len(x), dtype=np.float32))[:, None]
        self.mix.add(e.filt(x, 'highpass', 900), at - .03, gain, pan, rev=.25)

    def pedal(self, beat, gain=.1):
        """The piano's own pedal mechanism."""
        k = int(self.rng.integers(4))
        x = raw('VCSL/Chordophones/Zithers/Upright Piano, Knight/Pedal/On/Player_PedOn_%03d.wav' % k, -40)
        self.mix.add(x, self.t(beat) - .05 + self.jitter(.02), gain, -.1, rev=.2)

    # -- pitched players ------------------------------------------------------------------------------------
    def note(self, samples, note, at, secs, vel, *, attack=.04, release=.25, loop=True, vib=0., swell=0.,
             cut=8000, gain=1., pan=0., rev=.3, tune=3., slide=None, offset=0.):
        n = m(note) if isinstance(note, str) else note
        x = e.play(samples, n, secs, float(np.clip(vel, .05, 1)), attack=attack, release=release, loop=loop,
                   vib=vib, swell=swell, detune=self.jitter(tune), slide_from=slide, offset=offset, rng=self.rng)
        self.log.append((self.role, n, at, at + secs, x, gain))
        self.mix.add(e.filt(x, 'lowpass', cut), at, gain, pan, rev=rev)

    def line(self, who, start_bar, text, vel=.5, to=None, **kw):
        """A melody. vel..to is the hairpin across it."""
        notes = parse(text, self.b(start_bar), self.bar)
        first, last = notes[0][0], notes[-1][0]
        play = getattr(self, 'p_' + who)
        self.role = who
        prev = None
        for i, (beat, note, beats, flags) in enumerate(notes):
            v = vel if to is None else vel + (to - vel) * (beat - first) / max(1e-9, last - first)
            v += .14 * ('!' in flags) + self.jitter(.022) + .04 * (abs(beat % self.bar) < 1e-6)
            fresh = prev is None or beat - (prev[0] + prev[2]) > .2 or ',' in flags
            joins = prev is not None and not fresh and prev[1] != note
            play(note, beat, beats, v, fresh=fresh, joins=joins, late='~' in flags, short="'" in flags,
                 last=i == len(notes) - 1, prev=m(prev[1]) if prev else None, **kw)
            prev = (beat, note, beats)

    def _at(self, beat, late, spread=.012):
        return self.t(beat) + self.jitter(spread) + (.085 + self.jitter(.015) if late else 0)

    def _bowed(self, samples, note, beat, beats, v, fresh, joins, late, short, last, prev, gain, pan, vib,
               noise, cut=6000, rev=.36):
        at = self._at(beat, late) - (.05 if joins else 0)
        secs = self.dur(beat, beats) * (.55 if short else 1) + (.06 if joins else -.07)
        leap = joins and prev is not None and abs(prev - m(note)) >= 4
        slide = m(note) - 1.2 if late else (prev if leap else None)
        self.note(samples, note, at, secs, v, attack=.13 if joins else (.18 if fresh else .07),
                  release=1.1 if last else .28, vib=0 if beats < 1 else vib * (.5 + v),
                  swell=.3 if secs > 1.6 else .1, cut=cut, gain=gain, pan=pan, rev=rev, tune=3.,
                  slide=slide, offset=.08 if joins else .02)
        if fresh or self.rng.random() < .25:
            self.bow_noise(at, noise * (1.6 if fresh else 1), pan)

    def p_cello(self, note, beat, beats, v, gain=1.45, pan=-.12, vib=20., **kw):
        layer = [s for s in e.iowa_cello() if s.vel == (1. if v > .36 else 0.)]
        self._bowed(layer, note, beat, beats, v, gain=gain, pan=pan, vib=vib, noise=.05, **kw)

    def p_violin(self, note, beat, beats, v, gain=1., pan=.1, vib=6., **kw):
        self._bowed(bank('violin'), note, beat, beats, v, gain=gain, pan=pan, vib=vib, noise=.022, cut=7500, **kw)

    def _blown(self, samples, note, beat, beats, v, fresh, joins, late, short, last, prev, gain, pan, vib,
               air_gain, cut, rev=.3):
        at = self._at(beat, late, .014)
        secs = self.dur(beat, beats) * (.45 if short else .96)
        if fresh and air_gain:
            self.breath(at - .42, .44, air_gain, pan=pan)
        self.note(samples, note, at, secs, v, attack=.06 if joins else .045, release=.5 if last else .14,
                  loop=True, vib=vib if beats >= 1.5 else 0, swell=.2 if secs > 1.4 else 0, cut=cut, gain=gain,
                  pan=pan, rev=rev, tune=4., slide=m(note) - .9 if late else None)

    def p_clarinet(self, note, beat, beats, v, gain=1.9, pan=.15, **kw):
        self._blown(bank('clarinet'), note, beat, beats, v, gain=gain, pan=pan, vib=0, air_gain=.07, cut=5200, **kw)

    def p_horn(self, note, beat, beats, v, gain=1., pan=.25, **kw):
        self._blown(bank('horn'), note, beat, beats, v, gain=gain, pan=pan, vib=4, air_gain=.06, cut=2800,
                    rev=.45, **kw)

    def p_bassoon(self, note, beat, beats, v, gain=1.35, pan=-.2, **kw):
        self._blown(bank('bassoon'), note, beat, beats, v, gain=gain, pan=pan, vib=0, air_gain=.055, cut=4200, **kw)

    def p_harmonica(self, note, beat, beats, v, gain=1., pan=-.05, **kw):
        self._blown(bank('harmonica' if beats >= 1 else 'mouthorgan'), note, beat, beats, v, gain=gain, pan=pan,
                    vib=0, air_gain=.11, cut=6500, rev=.22, **kw)

    def key(self, beat, note, beats=2., vel=.35, *, gain=1., pan=None, felt=True, late=False, spread=.011,
            release=1.4):
        n = m(note)
        v = float(np.clip(vel + self.jitter(.025), .08, 1))
        x = e.play(bank('piano'), n, self.dur(beat, beats), v, attack=.008 if felt else .002, release=release,
                   detune=self.jitter(1.5), rng=self.rng)
        x = e.filt(x, 'lowpass', (750 + 1700 * v + max(0, n - 60) * 28) if felt else 7500)
        if pan is None:
            pan = float(np.clip((n - 56) / 70, -.35, .35))
        at = self._at(beat, late, spread)
        self.log.append(('piano', n, at, at + self.dur(beat, beats), x, .75 * gain))
        self.mix.add(x, at, .75 * gain, pan, rev=.32)

    def keys(self, start_bar, text, vel=.35, to=None, **kw):
        notes = parse(text, self.b(start_bar), self.bar)
        first, last = notes[0][0], notes[-1][0]
        for beat, note, beats, flags in notes:
            v = vel if to is None else vel + (to - vel) * (beat - first) / max(1e-9, last - first)
            self.key(beat, note, beats * (.5 if "'" in flags else 1.15), v + .14 * ('!' in flags),
                     late='~' in flags, **kw)

    def pluck(self, who, beat, note, beats=1., vel=.5, gain=1., pan=0., rev=.25, release=.5, cut=9000):
        x = e.play(bank(who), m(note), self.dur(beat, beats), float(np.clip(vel + self.jitter(.03), .08, 1)),
                   attack=.002, release=release, detune=self.jitter(2), rng=self.rng)
        self.log.append((who + ' pluck', m(note), self.t(beat), self.t(beat) + self.dur(beat, beats), x, gain))
        self.mix.add(e.filt(x, 'lowpass', cut), self.t(beat) + self.jitter(.007), gain, pan, rev=rev)

    def pad(self, who, beat, note, beats, vel=.35, *, attack=.8, release=1.2, swell=.4, gain=1., pan=0.,
            cut=4500, rev=.35):
        self.role = who + ' pad'
        self.note(bank(who), note, self.t(beat) + self.jitter(.02), self.dur(beat, beats), vel, attack=attack,
                  release=release, swell=swell, cut=cut, gain=gain, pan=pan, rev=rev)

    # -- struck ---------------------------------------------------------------------------------------------
    def hit(self, path, beat, gain=.5, speed=1., pan=0., rev=.4, cut=12000, late=0.):
        x = raw(path)
        if speed != 1:
            x = e.resample(x, np.full(int(len(x) / speed), speed))
        self.mix.add(e.filt(x, 'lowpass', cut), self.t(beat) + late + self.jitter(.006), gain * .3, pan, rev=rev)

    def timp(self, beat, gain=.6, drum=2, hard=4, speed=1., **kw):
        self.hit('VSCO-2-CE/Percussion/Timpani/Timpani%d_Hit_v%d_rr%d_Sum.wav'
                 % (drum, hard if drum > 1 else min(hard, 3), 1 + int(self.rng.integers(2))),
                 beat, gain, speed, **kw)

    def drum(self, beat, gain=.6, hard='ff', **kw):
        self.hit('VCSL/Membranophones/Struck Membranophones/Bass Drum 2/bassdrum_hit_%s.wav' % hard, beat, gain, **kw)

    def sea(self, beat, beats, gain=.3, k=1, cut=5000):
        x = raw('VCSL/Membranophones/Other Membranophones/Ocean Drum/OceanDrum_Sus_%d_Mid.wav' % k)
        n = int((self.dur(beat, beats) + 1.5) * SR)
        x = np.tile(x, (n // len(x) + 1, 1))[:n].copy()
        u = np.linspace(0, 1, n, dtype=np.float32)
        x *= np.sin(np.pi * np.clip(u * .9 + .05, 0, 1))[:, None] ** 1.5
        self.mix.add(e.filt(x, 'lowpass', cut), self.t(beat), gain * .3, 0, rev=.2)

    # -- finishing ------------------------------------------------------------------------------------------
    def master(self, game, name, lufs, rt=2.6, loop=False, pad=0., dark=4000, bitrate='128k', between=None):
        """between=(bar0, bar1) cuts that section out as a seamless loop."""
        mix = self.mix
        if between:
            mix, loop = mix.section(self.t(self.b(between[0])), self.t(self.b(between[1]))), True
        x = mix.render(rt=rt, loop=loop, dark=dark)
        if not loop:  # do not ship seconds of dead room after the last note
            loud = np.flatnonzero(np.abs(x).max(axis=1) > np.abs(x).max() * .002)
            x = x[:min(len(x), loud[-1] + int(1.5 * SR))].copy()
            x[-SR:] *= np.linspace(1, 0, SR, dtype=np.float32)[:, None]
        e.export(game, name, x, lufs, loop=loop, pad=pad, bitrate=bitrate)
