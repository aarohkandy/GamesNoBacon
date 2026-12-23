"""The works band. Players with their own lateness, tuning and habits; a written-phrase parser that checks every
bar adds up; percussion made of real hits; the bus (footstep carve, glue, soft limit). Uses engine.py."""
import functools
import re

import numpy as np
from scipy.signal import butter, lfilter, sosfiltfilt

import engine as e
from engine import m, SR

PC = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'E#': 5, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7,
      'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11, 'B#': 0}
NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
KINDS = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'dim': (0, 3, 6)}


def note(n):
    """midi from 'F#4' (also E#, B#, flats)."""
    g = re.fullmatch(r'([A-G][#b]?)(-?\d)', n)
    base = {'E#': 17 - 12, 'B#': 12}.get(g[1], PC[g[1]])
    return 12 * (int(g[2]) + 1) + base


def chord(sym):
    """'C#7' -> (root pitch class, [pitch classes])"""
    g = re.fullmatch(r'([A-G][#b]?)(m7|m|7|dim)?', sym)
    r = PC[g[1]]
    return r, [(r + i) % 12 for i in KINDS[g[2] or '']]


def near(pc, target):
    """The midi note with pitch class pc closest to target."""
    return int(pc + 12 * round((target - pc) / 12))


def below(midi, sym, k=1):
    """k-th chord tone under midi, never closer than a minor third: the second and third parts of a band."""
    _, pcs = chord(sym)
    n, found = midi - 2, 0
    while True:
        n -= 1
        if n % 12 in pcs:
            found += 1
            if found == k:
                return n


def above(midi, sym, k=1):
    _, pcs = chord(sym)
    n, found = midi + 2, 0
    while True:
        n += 1
        if n % 12 in pcs:
            found += 1
            if found == k:
                return n


def voicing(sym, centre, count=3, rootless=False):
    """count chord tones around centre; keeping the centre fixed gives smooth voice leading between bars."""
    r, pcs = chord(sym)
    if rootless and len(pcs) > 3:
        pcs = pcs[1:]
    opts = sorted((near(pc, centre) for pc in pcs), key=lambda n: abs(n - centre))
    out = opts[:count]
    k = 0
    while len(out) < count:
        out.append(opts[k] + 12)
        k += 1
    return sorted(out)


def parse(text, bar, transpose=0):
    """'A4:2> F4:1 r:1 | ...' -> [(beat, midi, beats, flags)], total beats. Flags: > accent, . short,
    ~ scoop up into it, \\ fall off, * cracked, / slide from the note before. Every bar must add up."""
    out, at = [], 0.
    bars = [b.split() for b in text.split('|') if b.strip()]
    for i, tokens in enumerate(bars):
        start = at
        for tok in tokens:
            g = re.fullmatch(r'(r|[A-G][#b]?\d):(\d*\.?\d+(?:/\d+)?)([>.~\\*/]*)', tok)
            dur = float(eval(g[2]))
            if g[1] != 'r':
                out.append((at, note(g[1]) + transpose, dur, g[3]))
            at += dur
        assert abs(at - start - bar) < 1e-6, 'bar %d has %.3f beats, not %g: %s' % (i + 1, at - start, bar, tokens)
    return out, at


# ---------------------------------------------------------------- instruments

def bank(folder, pattern='*.wav'):
    return e.bank(folder, pattern)


@functools.lru_cache(None)
def spoken(kind):
    """The bank with each recording started where the note has begun to speak. Some of these players take a
    second to bloom, which at dance speed means the note never arrives."""
    out = []
    for s in e.bank(*B[kind]):
        x = np.abs(s.audio.mean(axis=1))
        win = 441
        env = np.sqrt((x[:len(x) // win * win].reshape(-1, win) ** 2).mean(axis=1))
        start = int(np.argmax(env > .42 * np.percentile(env[:200], 92)))
        cut = s.audio[max(0, start - 1) * win:]
        if len(cut) > e.SR // 3:
            s = e.Sample(cut, s.midi, s.vel)
        out.append(s)
    return out


# these are meant to creep in
SLOW = {'cellos', 'trem'}


B = {
    'cornet': ('VSCO/Brass/Trumpet/susvib', '*.wav'),
    'trumpet': ('VSCO/Brass/Trumpet/sus', '*.wav'),
    'cornet_s': ('VSCO/Brass/Trumpet/stac', '*.wav'),
    'growl': ('VSCO/Brass/OldTrombone/Vibrato', '*.wav'),
    'oldbone': ('VSCO/Brass/OldTrombone/Sustain', '*.wav'),
    'bone': ('VSCO/Brass/Tenor Trombone/sus', '*.wav'),
    'bone_s': ('VSCO/Brass/Tenor Trombone/stac', '*.wav'),
    'horn': ('VSCO/Brass/F Horn/sus', '*.wav'),
    'horn_s': ('VSCO/Brass/F Horn/stac', '*.wav'),
    'tuba': ('VSCO/Brass/Tuba/sus', '*.wav'),
    'tuba_s': ('VSCO/Brass/Tuba/stac', '*.wav'),
    'clarinet': ('VSCO/Woodwinds/Clarinet/susLong', '*.wav'),
    'clar_s': ('VSCO/Woodwinds/Clarinet/stac', '*.wav'),
    'bassoon': ('VSCO/Woodwinds/Bassoon/vib', '*.wav'),
    'fiddle': ('VSCO/Strings/Solo Violin/Arco Vib', '*.wav'),
    'fiddle_s': ('VSCO/Strings/Solo Violin/spic', '*.wav'),
    'pizz': ('VSCO/Strings/Solo Contrabass/Pizz', '*.wav'),
    'arco': ('VSCO/Strings/Solo Contrabass/SusNV', '*.wav'),
    'cellos': ('VSCO/Strings/Cello Section/susvib', '*.wav'),
    'trem': ('VSCO/Strings/Cello Section/trem', '*.wav'),
    'accordion': ('gm/accordion', '*.wav'),
    'tango': ('gm/tango', '*.wav'),
    'reed': ('gm/reed', '*.wav'),
    'piano': ('VCSL/Chordophones/Zithers/Upright Piano, Knight/Sustains', '*.wav'),
}
WIND = {'cornet', 'trumpet', 'growl', 'oldbone', 'bone', 'horn', 'clarinet', 'bassoon', 'tuba'}
# attack, release, pan, gain, lowpass, reverb, lateness (s), looseness (s), vibrato cents, rate
HABITS = {
    'cornet': (.03, .14, -.2, 1.0, 5200, .26, -.004, .012, 25, 6.1),
    'trumpet': (.03, .14, -.3, .9, 4800, .26, .006, .012, 9, 5.2),
    'cornet_s': (.004, .1, -.2, 1.0, 5200, .26, -.004, .010, 0, 5),
    'growl': (.045, .18, .25, 1.05, 3400, .24, .016, .016, 10, 4.6),
    'oldbone': (.04, .18, .32, .85, 3000, .26, .012, .016, 6, 4.8),
    'bone': (.04, .18, .42, .75, 2800, .28, .004, .014, 0, 5),
    'bone_s': (.004, .12, .42, .8, 3000, .28, .004, .012, 0, 5),
    'horn': (.07, .25, -.45, .68, 2400, .42, .020, .016, 0, 5),
    'horn_s': (.006, .14, -.45, .72, 2400, .4, .010, .014, 0, 5),
    'tuba': (.04, .12, .08, .78, 1500, .18, .018, .012, 0, 5),
    'tuba_s': (.004, .1, .08, .82, 1600, .18, .012, .012, 0, 5),
    'clarinet': (.03, .14, -.38, .72, 5000, .3, -.008, .014, 9, 5.0),
    'clar_s': (.004, .1, -.38, .75, 5000, .3, -.006, .012, 0, 5),
    'bassoon': (.03, .14, -.12, .7, 2600, .25, .006, .012, 0, 5),
    'fiddle': (.035, .16, -.15, 1.0, 6500, .3, -.006, .012, 14, 5.6),
    'fiddle_s': (.002, .12, -.15, 1.0, 6500, .3, -.004, .009, 0, 5),
    'pizz': (.002, .25, -.05, .62, 3200, .12, .004, .009, 0, 5),
    'arco': (.08, .3, -.05, .9, 2500, .2, .01, .012, 0, 5),
    'cellos': (.3, .7, .2, .75, 4000, .34, 0, .015, 0, 5),
    'trem': (.8, 1.0, .25, .6, 3500, .4, 0, .02, 0, 5),
    'accordion': (.025, .12, .35, .72, 5200, .2, -.002, .012, 0, 5),
    'tango': (.02, .1, -.08, 1.35, 5600, .22, -.004, .012, 0, 5),
    'reed': (.12, .35, .18, .55, 3200, .36, 0, .02, 0, 5),
    'piano': (.003, .12, -.3, .66, 4200, .22, .006, .008, 0, 5),
}


def growl(x, amount, rng):
    """Flutter and rasp: the player singing into the horn."""
    t = np.arange(len(x), dtype=np.float32) / SR
    rate = 27 + 5 * np.sin(2 * np.pi * 1.7 * t + rng.uniform(0, 6))
    on = np.clip(t / .18, 0, 1)
    am = 1 - amount * .55 * on * (.5 + .5 * np.sin(2 * np.pi * np.cumsum(rate) / SR))
    y = x * am[:, None].astype(np.float32)
    peak = float(np.abs(y).max()) + 1e-9
    drive = 1 + 3.5 * amount
    return (np.tanh(drive * y / peak) / np.tanh(drive) * peak * (1 - .22 * amount)).astype(np.float32)


class Player:
    def __init__(self, piece, kind, gain=1., pan=None, rasp=0., seed=None):
        self.p, self.kind, self.rasp = piece, kind, rasp
        atk, rel, p0, g0, cut, rev, late, loose, vib, rate = HABITS[kind]
        self.atk, self.rel, self.cut, self.rev, self.vib, self.rate = atk, rel, cut, rev, vib, rate
        self.pan = p0 if pan is None else pan
        self.gain = g0 * gain
        self.rng = np.random.default_rng(seed if seed is not None else piece.seed * 131 + len(piece.players))
        self.late, self.loose = late + self.rng.normal(0, .004), loose
        self.tune = self.rng.normal(0, 3.5)
        self.last = None  # midi of the previous note, for slides
        self.free = 0.    # beat at which the last note ended, for breaths
        piece.players.append(self)

    def note(self, beat, midi, beats, vel=.6, flags='', gain=1.):
        p, rng = self.p, self.rng
        at = p.sec(beat)
        dur = p.sec(beat + beats) - at
        kind = self.kind
        if '.' in flags and kind + '_s' in B:
            kind = kind + '_s'
        stac = kind.endswith('_s') or '.' in flags
        atk, rel = (HABITS[kind][0], HABITS[kind][1]) if kind != self.kind else (self.atk, self.rel)
        if '>' in flags:
            vel, atk = vel + .14, atk * .5
        vel = float(np.clip(vel + rng.normal(0, .035), .08, 1))
        bend = []
        if '~' in flags:
            bend = [(0, -170), (.05, -60), (.11, 8), (.16, 0)]
        if '*' in flags:  # the lip gives way: grabs from under, splits, recovers
            bend = [(0, -240), (.045, 70), (.08, -130), (.14, 20), (.2, 0)]
            vel *= .92
        slide = None
        if '/' in flags and self.last is not None:
            slide = self.last
        if '\\' in flags:
            fall_at = dur * .55
            bend = (bend or [(0, 0)]) + [(fall_at, 0), (dur * .8, -90), (dur + rel, -420)]
        hold = dur * (.55 if stac else .94)
        vib = self.vib * (1.5 if beats >= 2 else 1) if beats >= .9 else 0
        x = e.play(bank(*B[kind]) if kind in SLOW else spoken(kind), midi, max(.05, hold), vel, attack=atk, release=rel, loop=not stac,
                   vib=vib, vib_hz=self.rate + rng.normal(0, .25), slide_from=slide, bend=bend or None,
                   swell=.22 if beats >= 2 and not stac else 0, detune=self.tune + rng.normal(0, 3), rng=rng)
        if self.rasp and not stac:
            x = growl(x, self.rasp, rng)
        x = e.filt(x, 'lowpass', self.cut, 1)
        start = at + self.late + rng.normal(0, self.loose)
        if self.kind in WIND and beat - self.free >= .5 and beats >= .5 and rng.random() < .8:
            breathe(p, start, self.pan, .5 if self.kind in ('tuba', 'growl') else .35)
        self.free = beat + beats
        self.last = midi
        p.add(x, start, self.gain * gain, self.pan, self.rev)

    def line(self, at, text, vel=.6, bar=4, transpose=0, gain=1., shape=True):
        """A written part, starting at beat `at`. Each four-bar phrase leans toward its middle."""
        notes, length = parse(text, bar, transpose)
        for beat, midi, beats, flags in notes:
            v = vel
            if shape:
                v += .09 * np.sin(np.pi * ((beat % (4 * bar)) / (4 * bar))) - .03
                if beat % bar < .01:
                    v += .04
            self.note(at + beat, midi, beats, v, flags, gain)
        return length


def breathe(piece, at, pan, level):
    n = int(.24 * SR)
    noise = piece.rng.standard_normal(n).astype(np.float32)
    noise = e.filt(noise, 'bandpass', [350, 1700], 2)
    env = np.sin(np.linspace(0, np.pi, n)) ** 2 * np.linspace(.3, 1, n)
    x = np.repeat((noise * env.astype(np.float32))[:, None], 2, axis=1)
    piece.add(x * .022 * level, at - .26, 1, pan, .15)


# ---------------------------------------------------------------- percussion

LEVELS = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff']


@functools.lru_cache(None)
def hits(folder, pattern):
    out = []
    for path in sorted((e.SAMPLES / folder).glob(pattern)):
        x = e.trim(e.load(path), -46)
        x = x / (np.abs(x).max() + 1e-9)
        g = re.search(r'_(ppp|pp|p|mp|mf|f|ff|fff)\d*(?:_|$)', path.stem)
        h = re.search(r'_(?:vl|v)(\d)', path.stem)
        rank = LEVELS.index(g[1]) if g else int(h[1]) if h else 4
        out.append((rank, x))
    assert out, 'no samples %s/%s' % (folder, pattern)
    ranks = sorted({r for r, _ in out})
    return [(ranks.index(r) / max(1, len(ranks) - 1), x) for r, x in out]


S = 'VCSL/Idiophones/Struck Idiophones/'
M = 'VCSL/Membranophones/Struck Membranophones/'
BD = 'VSCO/VSCO 1 Percussion/drums/bass'
# folder, pattern, gain, pan, reverb, lowpass, speed
KIT = {
    'boot': (BD, 'bdrum_muted_[mf]*.wav', .50, 0, .22, 900, 1.15),
    'floor': (S + 'Cajon', 'Cajon_hit1_*.wav', .32, .1, .25, 700, .8),
    'bassdrum': (M + 'Bass Drum 2', 'bassdrum_hit_*.wav', .42, -.05, .3, 2500, 1),
    'clap': (S + 'Claps', 'Clap_rr*.wav', .27, -.15, .3, 5000, .94),
    'solo_clap': (S + 'Claps', 'SoloClap_*.wav', .2, .3, .3, 5000, .97),
    'snare': (M + 'Snare Drum, Rope Tension', '**/RopeSnare_low_sn_*.wav', .23, .12, .22, 7000, 1),
    'rim': (M + 'Snare Drum, Rope Tension', '**/RopeSnare_low_ns_*.wav', .17, .12, .2, 6000, 1),
    'anvil': (S + 'Anvil', 'Anvil_Hit*.wav', .19, .45, .4, 6500, .9),
    'rail': (S + 'Brake Drum', 'BrakeDrum2_Hammer*.wav', .18, .5, .55, 5000, .62),
    'bowed': (S + 'Brake Drum', 'BrakeDrum1_Bowed_*.wav', .06, -.4, .55, 1300, .65),
    'crash': (S + 'Clash Cymbals 1', 'cymbal_crash1_[mf]*.wav', .26, .2, .35, 7000, 1),
    'cym': (S + 'Suspended Cymbal 1', 'susCymb1_hit_stick_*.wav', .07, .3, .3, 7000, 1),
    'swell': (S + 'Suspended Cymbal 1', 'susCymb1_cresc_2s.wav', .10, .25, .3, 6000, 1),
    'wood': (S + 'Woodblock', 'wood_click*.wav', .15, -.35, .3, 4000, .85),
    'tamb': (S + 'Tambourine 1', 'Tamb1_Hit_*.wav', .12, .38, .25, 8000, 1),
    'frame': (M + 'Frame Drum', 'HDrumL_Hit*.wav', .2, -.2, .3, 3000, 1),
    'frame_hi': (M + 'Frame Drum', 'HDrumS_Hit*.wav', .11, -.25, .28, 4000, 1),
}


class Piece:
    def __init__(self, beats, tempo, seed, swing=None, grid=1.):
        """tempo: bpm or [(beat, bpm), ...]; beat is whatever unit the piece is written in. swing: where the
        off-eighth falls (0.5 straight)."""
        self.tempo = tempo if isinstance(tempo, list) else [(0, tempo)]
        self.beats, self.swing, self.seed = beats, swing, seed
        self.players = []
        self.rng = np.random.default_rng(seed)
        self.length = self._sec(beats)
        self.mix = e.Mix(self.length)

    def _sec(self, beat):
        out, marks = 0., self.tempo + [(1e9, 0)]
        for (a, bpm), (b, _) in zip(marks, marks[1:]):
            out += (min(beat, b) - a) * 60 / bpm
            if beat <= b:
                break
        return out

    def sec(self, beat):
        if self.swing:
            whole, frac = divmod(beat, 1)
            s = self.swing
            frac = frac * s / .5 if frac <= .5 else s + (frac - .5) * (1 - s) / .5
            beat = whole + frac
        return self._sec(beat)

    def add(self, sound, at, gain, pan, rev):
        self.mix.add(sound, at, gain, pan, rev)

    def who(self, kind, **kw):
        return Player(self, kind, **kw)

    def hit(self, what, beat, vel=.6, gain=1., pan=None, loose=.007, speed=1., late=0., cut=None):
        folder, pattern, g0, p0, rev, lp, sp = KIT[what]
        pool = hits(folder, pattern)
        best = min(abs(v - vel) for v, _ in pool)
        choices = [x for v, x in pool if abs(v - vel) <= best + .2]
        x = choices[self.rng.integers(len(choices))]
        rate = sp * speed * 2 ** (self.rng.normal(0, .12) / 12)
        if abs(rate - 1) > 1e-3:
            x = e.resample(x, np.full(int(len(x) / rate) + 2, rate))
        x = e.filt(x, 'lowpass', cut or lp, 1)
        self.add(x * (.2 + .8 * vel), self.sec(beat) + late + self.rng.normal(0, loose), g0 * gain,
                 p0 if pan is None else pan, rev)

    def stomp(self, beat, vel=.7, gain=1.):
        """Five pairs of boots on a plank floor, not quite together."""
        for i in range(3):
            self.hit('boot', beat, vel, gain * (.62 if i else 1), pan=(-.35, .1, .4)[i], loose=.011,
                     speed=(1, .93, 1.08)[i])
        self.hit('floor', beat, vel, gain * .8, late=.006)

    def claps(self, beat, vel=.6, gain=1.):
        self.hit('clap', beat, vel, gain, pan=-.3, loose=.010)
        self.hit('clap', beat, vel, gain * .7, pan=.35, loose=.014, speed=1.06)
        if self.rng.random() < .6:
            self.hit('solo_clap', beat, vel, gain * .8, loose=.022)

    def roll(self, beat, beats, v0=.2, v1=.8, per=8, gain=1.):
        """A snare roll as single strokes, growing."""
        n = int(beats * per)
        for i in range(n):
            u = i / max(1, n - 1)
            self.hit('snare', beat + i / per, v0 + (v1 - v0) * u, gain * (.45 + .55 * u), loose=.004)

    def whistle(self, beat, take='Sus', speed=.7, gain=1., pan=-.5, cut=2600):
        """A real (toy) train whistle slowed down: at .7 a works hooter, at .35 a foghorn across the water."""
        folder = 'VCSL/Aerophones/Edge-blown Aerophones/Train Whistle, Toy'
        _, x = hits(folder, 'Main_TrainLow_%s-*.wav' % take)[0]
        x = e.resample(x, np.full(int(len(x) / speed), speed))
        k = min(len(x) // 3, SR // 5)
        x[:k] *= np.linspace(0, 1, k, dtype=np.float32)[:, None]
        x[-k:] *= np.linspace(1, 0, k, dtype=np.float32)[:, None]
        self.add(e.filt(x, 'lowpass', cut, 2), self.sec(beat), .11 * gain, pan, .6)

    def lips(self, at, text, gain=1., pan=.28, bar=4, octave=24):
        """A striker whistling to himself: a nearly pure tone, a late vibrato, air round the edges, and he
        scoops up to the long notes."""
        notes, _ = parse(text, bar, octave)
        for beat, midi, beats, flags in notes:
            a = self.sec(at + beat) + self.rng.normal(0, .018)
            dur = (self.sec(at + beat + beats) - self.sec(at + beat)) * .86
            n = int((dur + .08) * SR)
            t = np.arange(n) / SR
            cents = self.rng.normal(0, 7) + 22 * np.clip((t - .16) / .25, 0, 1) * np.sin(2 * np.pi * 5.3 * t)
            cents -= (190 if beats >= 1 else 70) * np.clip(1 - t / .09, 0, 1) ** 2
            phase = 2 * np.pi * np.cumsum(e.hz(midi) * 2 ** (cents / 1200)) / SR
            tone = np.sin(phase) + .025 * np.sin(2 * phase)
            air = e.filt(self.rng.standard_normal(n).astype(np.float32), 'bandpass',
                         [e.hz(midi) * .93, e.hz(midi) * 1.07], 2)
            env = np.minimum(np.clip(t / .035, 0, 1), np.clip((dur + .08 - t) / .08, 0, 1))
            y = ((tone + 1.6 * air) * env * (.85 + .15 * np.sin(np.pi * np.clip(t / dur, 0, 1)))).astype(np.float32)
            self.add(np.repeat(y[:, None], 2, axis=1) * .055 * gain, a, 1, pan, .45)

    def bell(self, beat, name='C3', vel=.5, gain=1., cut=2500):
        x = self._bell(name)
        self.add(e.filt(x, 'lowpass', cut, 2) * (.2 + .8 * vel), self.sec(beat) + self.rng.normal(0, .01),
                 .16 * gain, -.45, .55)

    @staticmethod
    @functools.lru_cache(None)
    def _bell(name):
        paths = sorted((e.SAMPLES / (S + 'Tubular Bells 1')).glob('chimes_*.wav'))
        want = note(name)
        src = min(paths, key=lambda p: abs(note(p.stem.split('_')[1]) - want))
        x = e.trim(e.load(src), -55)
        rate = 2 ** ((want - note(src.stem.split('_')[1])) / 12)
        x = e.resample(x, np.full(int(len(x) / rate) + 2, rate))[:6 * SR]
        x[-SR:] *= np.linspace(1, 0, SR, dtype=np.float32)[:, None]
        return x / (np.abs(x).max() + 1e-9)

    # ------------------------------------------------------------ bus

    def done(self, name, lufs, *, loop=True, carve=None, ceiling=None, bitrate='112k', rt=1.7, pad=.5,
             game='crosswind', ratio=2.4):
        """carve: how far to pull 2-5 kHz down (footsteps). ceiling: low-pass the whole layer."""
        x = self.mix.render(rt=rt, loop=loop, dark=5200, seed=11)
        lap = int(3 * SR)
        y = np.concatenate([x[-lap:], x, x[:lap]]) if loop else x
        y = y / (np.abs(y).max() + 1e-9)
        if carve:
            band = sosfiltfilt(butter(2, [1900, 5200], 'bandpass', fs=SR, output='sos'), y, axis=0)
            y = y - (1 - 10 ** (-carve / 20)) * band
        if ceiling:
            y = sosfiltfilt(butter(3, ceiling, 'lowpass', fs=SR, output='sos'), y, axis=0)
        y = glue(y.astype(np.float32), ratio)
        x = y[lap:-lap] if loop else y
        print(name, 'seconds %.1f' % (len(x) / SR))
        e.export(game, name, x.astype(np.float32), lufs, pad=pad if loop else 0, bitrate=bitrate, loop=loop)


def glue(x, ratio=2.4):
    """Bus compression (about 90 ms, looking both ways) and a soft ceiling, so the band sits together and
    the boots do not decide the level of everything else."""
    a = np.exp(-1 / (.045 * SR))
    p = (x ** 2).mean(axis=1)
    env = lfilter([1 - a], [1, -a], p)
    env = lfilter([1 - a], [1, -a], env[::-1])[::-1]
    db = 10 * np.log10(env + 1e-10)
    loud = db[db > db.max() - 40]
    thr = np.percentile(loud, 60)
    gain = 10 ** (-np.maximum(db - thr, 0) * (1 - 1 / ratio) / 20)
    y = x * gain[:, None]
    ref = np.sqrt(np.percentile(lfilter([1 - a], [1, -a], (y ** 2).mean(axis=1)), 90)) + 1e-9
    y = y * (.2 / ref)
    t = .55
    over = np.abs(y) > t
    y = np.where(over, np.sign(y) * (t + (1 - t) * np.tanh((np.abs(y) - t) / (1 - t))), y)
    return y.astype(np.float32)
