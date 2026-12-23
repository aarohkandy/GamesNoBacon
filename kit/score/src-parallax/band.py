"""Parallax's players: who is in the room and how each one plays. engine.py (a copy of ../src/engine.py) does
the sampling. Samples: ../samples (shared, fetched by ../src/fetch.sh) and own/ (get.sh, rz.py)."""
import functools
import math
import re
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.ndimage import maximum_filter1d, uniform_filter1d

import engine as e
from engine import m

SR = e.SR
OWN = e.ROOT / 'own'
V = e.SAMPLES / 'VCSL'
OV = OWN / 'VCSL'
S = e.SAMPLES / 'VSCO-2-CE'
DRUM = 'Membranophones/Struck Membranophones/'
IDIO = 'Idiophones/Struck Idiophones/'

# ---------------------------------------------------------------- pitched banks

def B(path, pattern='*.wav'):
    return e.bank(str(path), pattern)


@functools.lru_cache(None)
def piano():
    return B(V / 'Chordophones/Zithers/Upright Piano, Knight/Sustains', 'Player_vl*_rr1_*.wav')


def cello():
    return B(S / 'Strings/Cello Section/susvib')


def trem():
    return B(S / 'Strings/Cello Section/trem')


def cpizz():
    return B(S / 'Strings/Cello Section/pizzT', '*RR1.wav')


def bass():
    return B(S / 'Strings/Solo Contrabass/SusVib')


def bpizz():
    return B(S / 'Strings/Solo Contrabass/Pizz', '*rr1.wav')


def viola():
    return B(S / 'Strings/Viola Section/susvib')


def horn():
    return B(S / 'Brass/F Horn/sus')


def bone():
    return B(S / 'Brass/Tenor Trombone/sus')


def psaltery():
    return B(V / 'Chordophones/Zithers/Psaltery, Bowed and Plucked/LongBow')


def glass():
    return B(V / 'Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow')


def sax():
    return B(OV / 'Aerophones/Reed Aerophones/Tenor Saxophone/Vibrato')


@functools.lru_cache(None)
def mbira():
    """Only the tines that ring at one pitch: some takes catch a neighbour a half step away and sound sour."""
    out = []
    for s in B(OV / 'Idiophones/Plucked Idiophones/Mbira dzaVadzimu Nyamaropa, Zimbabwe, Low B'):
        c = contour(s.audio[:int(.8 * SR)].mean(axis=1), 100, 2500)
        c = c[np.isfinite(c)]
        seg = s.audio[int(.03 * SR):int(.6 * SR)].mean(axis=1)
        mag = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), 1 << 17))
        pitch = 69 + 12 * np.log2(np.maximum(np.fft.rfftfreq(1 << 17, 1 / SR), 1) / 440)
        near = (np.abs(pitch - s.midi) > .5) & (np.abs(pitch - s.midi) < 2)
        if np.percentile(c, 75) - np.percentile(c, 25) < .5 and mag[near].max(initial=0) < .4 * mag.max():
            out.append(s)
    return out


def chimes():
    return B(OV / IDIO / 'Hand Chimes')


def didge():
    return B(OV / 'Aerophones/Lip Aerophones/Didgeridoo', '*Sus*.wav')


# ---------------------------------------------------------------- voices (VocalSet, CC BY 4.0)

SINGERS = {'sop': ('f1', 'f5', 'f3'), 'alto': ('f2', 'f9'), 'ten': ('m4', 'm11'), 'bari': ('m1', 'm4', 'm11', 'm7'),
           'bass': ('m2',)}


def contour(mono, lo=70., hi=1100.):
    """Semitone (midi) value every 20 ms, by YIN on short frames; nan where there is no clear pitch."""
    hop, w, tmax = int(.02 * SR), 2048, int(SR / lo)
    out = []
    for i in range(0, max(1, len(mono) - w - tmax), hop):
        seg = mono[i:i + w + tmax].astype(np.float64)
        if len(seg) < w + tmax or np.abs(seg).max() < 1e-4:
            out.append(np.nan)
            continue
        cross = np.fft.irfft(np.fft.rfft(seg, 8192) * np.conj(np.fft.rfft(seg[:w], 8192)))[:tmax + 1]
        energy = np.concatenate([[0], np.cumsum(seg ** 2)])
        d = energy[w] + (energy[w:w + tmax + 1] - energy[:tmax + 1]) - 2 * cross
        dn = d[1:] * np.arange(1, len(d)) / np.maximum(np.cumsum(d[1:]), 1e-12)
        tmin = int(SR / hi)
        below = np.flatnonzero(dn[tmin:] < .2)
        k = tmin + (below[0] if len(below) else int(np.argmin(dn[tmin:])))
        while k + 1 < len(dn) and dn[k + 1] < dn[k]:
            k += 1
        if not (0 < k < len(dn) - 1) or dn[k] > .45:
            out.append(np.nan)
            continue
        a, b, c = dn[k - 1], dn[k], dn[k + 1]
        out.append(69 + 12 * math.log2(SR / (k + .5 * (a - c) / (a - 2 * b + c + 1e-12) + 1) / 440))
    return np.array(out)


def steady(x, rough):
    """A sung note held on its pitch: the scoop into it and any slow drift are taken out, vibrato stays.
    Returns (audio, midi)."""
    c = contour(x.mean(axis=1))
    mid = c[len(c) // 6: max(len(c) // 6 + 1, len(c) * 5 // 6)]
    mid = mid[np.isfinite(mid) & (np.abs(mid - rough) < 2.5)]
    if not len(mid):
        return x, rough
    ref = float(np.median(mid))
    ok = np.isfinite(c) & (np.abs(c - ref) < 4)
    at = np.arange(len(c))
    c = np.interp(at, at[ok], c[ok])
    # one vibrato cycle is about nine frames: average that away and correct only what is slower
    k = np.ones(9) / 9
    slow = np.convolve(np.pad(c, (4, 4), mode='edge'), k, mode='valid')
    fix = np.clip(ref - slow, -4, 4)
    per_sample = np.interp(np.arange(int(len(x) * 1.3)), at * int(.02 * SR) + 1024, fix)
    y = e.resample(x, 2 ** (per_sample / 12))
    return y.astype(np.float32), ref


@functools.lru_cache(None)
def sung(singer, vowel):
    """Every sung note of one singer on one vowel ('a', 'o', 'u', 'in' = breathing in)."""
    want = {'a': ('pp_a', 'forte_a'), 'o': ('pp_o', 'forte_o'),
            'u': ('pp_u', 'pp_o'), 'f': ('forte_a', 'forte_o'), 'in': ('inhaled_a',)}[vowel]
    out = []
    for kind in want:
        p = OWN / 'vocal' / ('%s_long_%s.wav' % (singer, kind))
        if not p.exists():
            continue
        x = e.load(p)
        mono = x.mean(axis=1)
        hop = 882
        env = np.sqrt((mono[:len(mono) // hop * hop].reshape(-1, hop) ** 2).mean(axis=1))
        on = env > max(np.percentile(env, 95) * .12, 1e-4)
        i = 0
        while i < len(on):
            if not on[i]:
                i += 1
                continue
            j = i
            while j < len(on) and on[j:j + 6].any():
                j += 1
            if j - i > 45:
                seg = e.trim(x[max(0, i * hop - 800):j * hop], -34)
                f = e.detect_f0(seg.mean(axis=1), 70, 1100)
                if f:
                    midi = 69 + 12 * math.log2(f / 440)
                    if vowel != 'in':
                        c = contour(seg.mean(axis=1))
                        c = c[len(c) // 8: len(c) * 7 // 8]
                        c = c[np.isfinite(c)]
                        # two notes in one take, or a vibrato wide enough to sound like two: leave it out
                        if len(c) < 10 or np.percentile(c, 90) - np.percentile(c, 10) > 1.7:
                            i = j
                            continue
                        seg, midi = steady(seg, midi)
                    out.append(e.Sample(seg, midi, .9 if 'forte' in kind else .4))
            i = j
    return out


# ---------------------------------------------------------------- instruments: (note, seconds, vel, rng) -> audio

def _p(bank, midi, dur, vel, rng, **kw):
    kw.setdefault('detune', float(rng.normal(0, 2.5)))
    return e.play(bank, midi, dur, vel, rng=rng, **kw)


def i_piano(midi, dur, vel, rng):
    """An upright that has stood in the damp: two strings per note that no longer agree, and each key off
    by its own fixed amount."""
    key = math.sin(midi * 12.9898) * 4.5
    a = _p(piano(), midi, dur, vel, rng, detune=key - 5, release=.5)
    b = _p(piano(), midi, dur, vel * .94, rng, detune=key + 7, release=.5)
    k = min(len(a), len(b))
    return (a[:k] + np.roll(b[:k], 90, axis=0) * .8) * .62


def i_voice(part, vowel='a', attack=.09):
    def f(midi, dur, vel, rng):
        names = SINGERS[part]
        banks = [(n, sung(n, vowel) or sung(n, 'a')) for n in names]
        banks = [(n, b) for n, b in banks if b]
        # the singer whose own note is nearest, so nobody is stretched far
        name, bank = min(banks, key=lambda nb: min(abs(s.midi - midi) for s in nb[1]) + rng.uniform(0, 1.5))
        x = e.play(bank, midi, dur, vel, attack=attack, release=.45, loop=True, detune=float(rng.normal(0, 6)),
                   offset=.07 if vowel == 'f' else 0., rng=rng)
        if vowel == 'f':    # a shout is over before its vibrato averages out, so pin what is actually heard
            c = contour(x.mean(axis=1)[:int(.6 * SR)])
            c = c[np.isfinite(c) & (np.abs(c - midi) < 1.5)]
            if len(c) > 4:
                off = float(np.median(c)) - midi
                x = e.resample(x, np.full(int(len(x) * 2 ** (off / 12)) + 8, 2 ** (-off / 12)))
        return e.filt(x, 'highpass', 110 if part in ('bass', 'ten', 'bari') else 190)
    return f


def i_choir(part, vowel='o', attack=.35):
    """Two people on one note."""
    one, two = i_voice(part, vowel, attack), i_voice(part, 'u' if vowel == 'o' else vowel, attack * 1.3)

    def f(midi, dur, vel, rng):
        a, b = one(midi, dur, vel, rng), two(midi, dur, vel, rng)
        out = np.zeros((max(len(a), len(b) + 1100), 2), np.float32)
        out[:len(a), 0] += a[:, 0]
        out[:len(a), 1] += a[:, 1] * .45
        out[1100:1100 + len(b), 1] += b[:, 1]
        out[1100:1100 + len(b), 0] += b[:, 0] * .45
        return out * .75
    return f


def held(bank, attack=.25, release=.6, swell=0., hp=0, lp=0, loop=True, vib=0.):
    def f(midi, dur, vel, rng):
        x = _p(bank(), midi, dur, vel, rng, attack=attack, release=release, loop=loop, swell=swell, vib=vib)
        if hp:
            x = e.filt(x, 'highpass', hp)
        if lp:
            x = e.filt(x, 'lowpass', lp)
        return x
    return f


def struck(bank, release=.6, lp=0, hp=0):
    def f(midi, dur, vel, rng):
        x = _p(bank(), midi, dur, vel, rng, attack=.002, release=release)
        if lp:
            x = e.filt(x, 'lowpass', lp)
        if hp:
            x = e.filt(x, 'highpass', hp)
        return x
    return f


def i_mbira(midi, dur, vel, rng):
    """Some tines click far louder than they ring; round the click off so the note is what you hear."""
    x = struck(mbira, .5, lp=5500, hp=260)(midi, dur, vel, rng)
    knee = 3. * np.sqrt((x[:int(.45 * SR)] ** 2).mean()) + 1e-9
    return (knee * np.tanh(x / knee)).astype(np.float32)


def i_sax(midi, dur, vel, rng):
    x = _p(sax(), midi, dur, vel, rng, attack=.05, release=.18, loop=True, swell=.22 if dur > .8 else 0,
           slide_from=midi - .8 if rng.uniform() < .45 else None)
    return e.filt(e.filt(x, 'highpass', 90), 'lowpass', 5200)


INST = {
    'piano': i_piano,
    'sop': i_voice('sop'), 'alto': i_voice('alto'), 'ten': i_voice('ten'), 'bari': i_voice('bari'),
    'basv': i_voice('bass'),
    'sop-u': i_voice('sop', 'u', .18), 'alto-u': i_voice('alto', 'u', .18),
    'ch-s': i_choir('sop'), 'ch-a': i_choir('alto'), 'ch-t': i_choir('ten'), 'ch-b': i_choir('bass'),
    'shout': i_voice('ten', 'f', .012), 'shout-b': i_voice('bari', 'f', .012), 'shout-a': i_voice('alto', 'f', .012),
    'cello': held(cello, .12, .45, .25, hp=70),
    'cello-s': held(cello, .03, .12, 0, hp=70),
    'trem': held(trem, .9, 1.2, .5, hp=90),
    'viola': held(viola, .35, .8, .3, hp=160),
    'cpizz': struck(cpizz, .3),
    'bass': held(bass, .2, .6, .2, lp=2500),
    'bpizz': struck(bpizz, .35, lp=3000),
    'horn': held(horn, .09, .4, .25, hp=100),
    'bone': held(bone, .05, .25, .1, hp=80),
    'psal': held(psaltery, .18, .7, .25, hp=200, lp=4200),
    'glass': held(glass, .5, 1.6, .2, hp=300),
    'sax': i_sax,
    'mbira': i_mbira,
    'chimes': struck(chimes, 1.4),
    'didge': held(didge, .8, 1.2, 0, lp=1400),
}

SUNG = {'sop', 'alto', 'ten', 'bari', 'basv', 'sop-u', 'alto-u'}

# ---------------------------------------------------------------- hands on skins, wood and metal

DRUM_GAIN = 2.3     # a stroke is all transient: peak-matched to the pitched notes it would vanish
DRUMS = {
    'heart': (V / DRUM / 'Bass Drum 2', 'bassdrum_hit_m*.wav'),
    'boom': (V / DRUM / 'Bass Drum 2', 'bassdrum_hit_f*.wav'),
    'kick': (OV / DRUM / 'Bass Drum 1', '*_v[57]_*.wav'),
    'frame': (OV / DRUM / 'Frame Drum', 'HDrumL_Hit_v[23]*.wav'),
    'framem': (OV / DRUM / 'Frame Drum', 'HDrumL_HitMuted*.wav'),
    'tak': (OV / DRUM / 'Frame Drum', 'HDrumS_Hit_v[23]*.wav'),
    'finger': (OV / DRUM / 'Frame Drum', 'HDrumS_HitMuted*.wav'),
    'cajon': (OV / IDIO / 'Cajon', 'Cajon_hit1_f_*.wav'),
    'slap': (OV / IDIO / 'Cajon', 'Cajon_hit2_[fm]*.wav'),
    'brush': (OV / IDIO / 'Cajon', 'Cajon_hit3_p*.wav'),
    'clap': (OV / IDIO / 'Claps', 'Clap_*.wav'),
    'dum': (OV / DRUM / 'Darbuka', 'Darbuka_1_*.wav'),
    'tek': (OV / DRUM / 'Darbuka', 'Darbuka_2_*.wav'),
    'ka': (OV / DRUM / 'Darbuka', 'Darbuka_3_*.wav'),
    'conga': (OV / DRUM / 'Conga', 'Conga_HitN_v[23]*.wav'),
    'tumba': (OV / DRUM / 'Conga', 'Tumba_HitN_v[34]*.wav'),
    'tom': (OV / DRUM / 'Tom 1/Mallet', 'TomH_HitM*.wav'),
    'tomlo': (OV / DRUM / 'Tom 2/Mallet', '*HitM*.wav'),
    'shake': (OV / IDIO / 'Shaker, Small', '*Double_Down*.wav'),
    'shake2': (OV / IDIO / 'Shaker, Small', '*Double_Up*.wav'),
    'slithi': (OV / IDIO / 'Slit Drum', 'LogDrumHi*.wav'),
    'slitlo': (OV / IDIO / 'Slit Drum', 'LogDrumLo*.wav'),
    'brake': (V / IDIO / 'Brake Drum', '*Hammer*_v[23]*.wav'),
    'scrape': (V / IDIO / 'Brake Drum', '*Bowed*.wav'),
    'anvil': (V / IDIO / 'Anvil', '*_v2_*.wav'),
    'gong': (OV / IDIO / 'Gong 1', 'gong_f.wav'),
    'gongs': (OV / IDIO / 'Gong 1', 'gong_p.wav'),
    'swell': (OV / IDIO / 'Suspended Cymbal 1', '*cresc_2s.wav'),
    'swell4': (OV / IDIO / 'Suspended Cymbal 1', '*cresc_4s.wav'),
    'crash': (OV / IDIO / 'Suspended Cymbal 1', '*hit_f1.wav'),
    'wood': (OV / IDIO / 'Woodblock', '*vl*.wav'),
    'sea': (OV / 'Membranophones/Other Membranophones/Ocean Drum', '*.wav'),
    'bell': (V / IDIO / 'Tubular Bells 1', '*.wav'),
}


@functools.lru_cache(None)
def takes(name):
    folder, pattern = DRUMS[name]
    paths = sorted(folder.glob(pattern))
    if not paths:
        raise ValueError('no takes for ' + name)
    out = []
    for p in paths:
        x = e.trim(e.load(p), -46)
        out.append(x / (np.abs(x).max() + 1e-9) * .5)
    return out


def drum(name, vel, rng, tune=0.):
    """One stroke. Softer strokes are also duller, as a real skin is."""
    t = takes(name)
    x = t[int(rng.integers(len(t)))]
    ratio = 2 ** ((tune + float(rng.normal(0, .12))) / 12)
    x = e.resample(x, np.full(int(len(x) / ratio) + 4, ratio))
    if name == 'heart':
        # a laptop plays nothing under 150 Hz: give the beat a skin and some grit it can be heard by
        skin = takes('framem')[int(rng.integers(len(takes('framem'))))]
        skin = e.resample(skin, np.full(int(len(skin) / .6) + 4, .6))
        x = e.filt(x, 'lowpass', 180 + 500 * vel)
        grit = e.filt(e.filt(np.tanh(x * 7).astype(np.float32), 'highpass', 110), 'lowpass', 700)
        out = x * .55 + grit * .16
        k = min(len(out), len(skin))
        out[:k] += e.filt(skin[:k], 'lowpass', 750) * .7
        x = out
    elif vel < .75 and name not in ('sea', 'swell', 'swell4', 'scrape'):
        x = e.filt(x, 'lowpass', 1500 + 12000 * vel)
    return x * vel ** 1.6


# ---------------------------------------------------------------- the score page

class Song:
    """A grid in 'units' (a quarter in 4/4 and 3/4, an eighth in 6/8 and 7/8), and one mix per layer."""

    def __init__(self, unit, per_bar, bars, layers=('all',), seed=1, swing=0., tail=8.):
        self.unit, self.per_bar, self.bars, self.swing = unit, per_bar, bars, swing
        self.length = unit * per_bar * bars
        self.mix = {l: e.Mix(self.length, tail) for l in layers}
        self.rng = np.random.default_rng(seed)
        self.lean = {}

    def at(self, bar, beat):
        t = ((bar - 1) * self.per_bar + beat) * self.unit
        if self.swing and abs(beat % 1 - .5) < .01:
            t += self.swing * self.unit
        return t

    def _lean(self, who):
        """Each player sits a little ahead of or behind the beat, and stays there."""
        if who not in self.lean:
            self.lean[who] = float(self.rng.uniform(-.008, .014))
        return self.lean[who]

    def n(self, layer, inst, note, bar, beat, dur, vel, gain=1., pan=0., rev=.28, legato=.96):
        midi = m(note) if isinstance(note, str) else note
        rng = np.random.default_rng(int(self.rng.integers(1 << 31)))
        v = float(np.clip(vel * (1 + self.rng.normal(0, .06)) * (1.07 if beat % self.per_bar == 0 else 1), .05, 1))
        x = INST[inst](midi, max(.06, dur * self.unit * legato), v, rng)
        early = .045 if inst in SUNG else 0     # a voice speaks late: give it its consonant's head start
        self.mix[layer].add(x, self.at(bar, beat) - early + self._lean(inst) + self.rng.normal(0, .006), gain, pan, rev=rev)

    def line(self, layer, inst, bar, text, vel, *, shift=0, stretch=1., beat=0., **kw):
        """'D4:1.5 A4:1.5 r:1 | ...' A bar line is checked, so a miscounted bar fails here and not by ear."""
        pos = beat
        for tok in text.split():
            if tok == '|':
                assert abs((pos / self.per_bar) - round(pos / self.per_bar)) < 1e-6, (inst, bar, text, pos)
                continue
            name, dur = tok.split(':')
            dur = float(dur) * stretch
            if name != 'r':
                for chordnote in name.split('+'):
                    self.n(layer, inst, m(chordnote) + shift, bar, pos, dur, vel, **kw)
            pos += dur
        return pos

    def chord(self, layer, parts, bar, beat, dur, vel, **kw):
        for inst, note, pan in parts:
            self.n(layer, inst, note, bar, beat, dur, vel, pan=pan, **kw)

    def d(self, layer, name, bar, beat, vel, gain=1., pan=0., rev=.18, tune=0., loose=.005):
        rng = np.random.default_rng(int(self.rng.integers(1 << 31)))
        v = float(np.clip(vel * (1 + self.rng.normal(0, .08)), .05, 1))
        t = self.at(bar, beat) + self._lean(name) + self.rng.normal(0, loose)
        self.mix[layer].add(drum(name, v, rng, tune), t, gain * DRUM_GAIN, pan, rev=rev)

    def claps(self, layer, bar, beat, vel, gain=1., people=3):
        for k in range(people):
            self.d(layer, 'clap', bar, beat, vel * (1 - .1 * k), gain, pan=(-.35, .4, .05, -.6, .65)[k], loose=.014,
                   rev=.25)

    def pattern(self, layer, name, bar, grid, vel, **kw):
        """'X..x.x..' one character per equal slice of the bar. X accent, x normal, o soft, . rest."""
        for i, c in enumerate(grid):
            if c != '.':
                self.d(layer, name, bar, i * self.per_bar / len(grid), vel * {'X': 1., 'x': .74, 'o': .45}[c], **kw)


def limit(x, thresh):
    """Hold peaks under thresh: 4 ms look-ahead, about 60 ms release."""
    env = np.abs(x).max(axis=1)
    env = maximum_filter1d(env, int(.008 * SR))
    env = np.maximum(env, uniform_filter1d(env, int(.12 * SR)))
    g = np.minimum(1, thresh / (env + 1e-9))
    g = uniform_filter1d(g, int(.004 * SR))
    return (x * g[:, None]).astype(np.float32)


def finish(game, song, names, lufs, *, loop=True, rt=2.6, dark=5200, seed=11, rate=None, pad=.5, shine=.55):
    """Render every layer through the same room, set one gain from their sum (so the layers keep their
    balance and never clip together), and write them. names maps layer -> file stem."""
    stems = {l: mx.render(rt=rt, loop=loop, dark=dark, seed=seed) for l, mx in song.mix.items()}
    stems = {l: x + shine * e.filt(x, 'highpass', 2800, 1) for l, x in stems.items()}
    n = max(len(x) for x in stems.values())
    stems = {l: np.pad(x, ((0, n - len(x)), (0, 0))) for l, x in stems.items()}
    total = sum(stems.values())
    level = np.sqrt(np.percentile((total[:n // SR * SR].reshape(-1, SR, 2) ** 2).mean(axis=(1, 2)), 90))
    # squeeze only the tallest hits (more than 13 dB over the loud passages), layer by layer
    stems = {l: limit(x, level * 4.5) for l, x in stems.items()}
    total = sum(stems.values())
    out = e.OUT / game
    out.mkdir(parents=True, exist_ok=True)
    peak = float(np.abs(total).max())
    probe = out / '_sum.wav'
    sf.write(probe, total / peak * .5, SR, subtype='FLOAT')
    i, tp = e.loudness(probe)
    gain = .5 / peak * 10 ** (min(lufs - i, -1.6 - tp) / 20)
    probe.unlink()
    for l, x in stems.items():
        e.export(game, names[l], x * gain, None, pad=pad, loop=loop, bitrate=(rate or {}).get(l, '96k'))
    return total * gain
