"""Small sampler and mixer for the three scores. Runs on the render server (numpy, scipy, soundfile, ffmpeg).
Samples: see fetch.sh. Every note is pitched from the measured f0 of its recording, so tuning does not
depend on the libraries' file naming."""
import functools
import json
import math
import os
import re
import subprocess
from fractions import Fraction
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, oaconvolve, resample_poly, sosfilt

SR = 44100
ROOT = Path(os.environ.get('SCORE_ROOT') or Path(__file__).resolve().parent.parent)
SAMPLES = ROOT / 'samples'
OUT = ROOT / 'out'
NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def m(name):
    """'C#4' -> midi 61 (C4 = 60)."""
    g = re.fullmatch(r'([A-G])([#b]?)(-?\d)', name)
    return 12 * (int(g[3]) + 1) + NAMES[g[1]] + {'#': 1, 'b': -1, '': 0}[g[2]]


def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def detect_f0(x, lo=28, hi=2200):
    """YIN on the steadiest part of a mono signal. Returns Hz or None."""
    peak = np.argmax(np.abs(x))
    n, w = 8192, int(SR / lo) + 8192
    ests = []
    for start in (int(len(x) * .2), int(len(x) * .35), int(len(x) * .5), peak + 2000):
        seg = x[start:start + w]
        if len(seg) < w or np.abs(seg).max() < 1e-4:
            continue
        tmax = int(SR / lo)
        head = seg[:n]
        cross = oaconvolve(seg[:n + tmax], head[::-1], mode='valid')
        energy = np.concatenate([[0], np.cumsum(seg.astype(np.float64) ** 2)])
        d = energy[n] + (energy[n:n + tmax + 1] - energy[:tmax + 1]) - 2 * cross[:tmax + 1]
        d[0] = 1
        dn = d[1:] * np.arange(1, len(d)) / np.maximum(np.cumsum(d[1:]), 1e-12)
        tmin = int(SR / hi)
        below = np.flatnonzero(dn[tmin:] < .15)
        i = tmin + (below[0] if len(below) else np.argmin(dn[tmin:]))
        while i + 1 < len(dn) and dn[i + 1] < dn[i]:
            i += 1
        if 0 < i < len(dn) - 1 and dn[i] < .5:
            a, b, c = dn[i - 1], dn[i], dn[i + 1]
            i2 = i + .5 * (a - c) / (a - 2 * b + c + 1e-12)
            ests.append(SR / (i2 + 1))
    return float(np.median(ests)) if ests else None


def load(path):
    x, sr = sf.read(str(path), dtype='float32', always_2d=True)
    if x.shape[1] == 1:
        x = np.repeat(x, 2, axis=1)
    x = x[:, :2]
    if sr != SR:
        f = Fraction(SR, sr)
        x = resample_poly(x, f.numerator, f.denominator, axis=0).astype(np.float32)
    return x


def trim(x, db=-42):
    env = np.abs(x).max(axis=1)
    hot = np.flatnonzero(env > env.max() * 10 ** (db / 20))
    return x[max(0, hot[0] - 200):hot[-1] + 200]


class Sample:
    def __init__(self, audio, midi, vel):
        self.audio, self.midi, self.vel = audio, midi, vel
        # loudness of the body of the note, not of however slowly it happens to start
        win = SR // 10
        head = audio[:min(len(audio), 3 * SR) // win * win].mean(axis=1)
        power = (head.reshape(-1, win) ** 2).mean(axis=1)
        self.rms = float(np.sqrt(np.percentile(power, 90)) + 1e-9)


def pitched(path, audio, pc=None):
    """Measured midi pitch; pc (0-11, from the file name) settles octave-detector slips of a semitone or less."""
    f = detect_f0(audio.mean(axis=1))
    if f is None:
        raise ValueError('no pitch in %s' % path)
    midi = 69 + 12 * math.log2(f / 440)
    if pc is not None:
        err = (midi - pc + 6) % 12 - 6
        if abs(err) > .6:
            print('  skip (pitch %.2f disagrees with name by %.1f st): %s' % (midi, err, Path(path).name))
            return None
    return midi


def name_pc(stem):
    g = re.search(r'(?:^|_)([A-G])(#?)(-?\d)(?:_|$)', stem)
    return None if not g else (NAMES[g[1]] + (1 if g[2] else 0)) % 12


@functools.lru_cache(None)
def bank(folder, pattern='*.wav', vel_re=r'_(v\d|pp|p|mp|mf|f|ff|vl\d|dyn\d)(?:_|$)'):
    """Load a folder of one-note-per-file samples. Velocity layers are ranked 0..1."""
    rank = {'pp': 1, 'p': 2, 'mp': 3, 'mf': 4, 'f': 5, 'ff': 6, 'v1': 1, 'v2': 2, 'v3': 3, 'v4': 4, 'v5': 5,
            'vl1': 1, 'vl2': 2, 'vl3': 3, 'dyn1': 1, 'dyn2': 2, 'dyn3': 3, 'soft': 1, 'med': 3, 'loud': 5}
    items = []
    for p in sorted((SAMPLES / folder).glob(pattern)):
        x = trim(load(p))
        try:
            midi = pitched(p, x, name_pc(p.stem))
        except ValueError as err:
            print('  skip', err)
            midi = None
        if midi is None:
            continue
        v = re.search(vel_re, p.stem)
        g = re.search(r'(?:^|_)([A-G]#?-?\d)(?:_|$)', p.stem)
        items.append((x, midi, rank.get(v[1], 1) if v else 1, round((midi - m(g[1])) / 12) if g else 0))
    # the libraries number octaves their own way, but consistently: an odd one out is a detector slip
    octave = sorted(i[3] for i in items)[len(items) // 2]
    items = [i[:3] for i in items if i[3] == octave]
    layers = sorted({i[2] for i in items})
    return [Sample(x, midi, layers.index(v) / max(1, len(layers) - 1)) for x, midi, v in items]


@functools.lru_cache(None)
def iowa_cello():
    """The Iowa files are chromatic runs on one string, one note after another with silence between."""
    out = []
    for p in sorted((SAMPLES / 'iowa').glob('*.aif')):
        _, _, dyn, sul, span, _, _ = p.name.split('.')
        lo, hi = (m(s) for s in re.findall(r'[A-G]b?#?\d', span)[:2])
        x = load(p)
        hop = 882
        env = np.sqrt((x.mean(axis=1)[:len(x) // hop * hop].reshape(-1, hop) ** 2).mean(axis=1))
        on = env > max(np.percentile(env, 95) * .07, 2e-4)
        segs, i = [], 0
        while i < len(on):
            if on[i]:
                j = i
                while j < len(on) and on[j:j + 8].any():
                    j += 1
                if j - i > 40:
                    segs.append((i * hop, j * hop))
                i = j
            else:
                i += 1
        n = 0
        for a, b in segs:
            s = x[max(0, a - 1500):b]
            f = detect_f0(s.mean(axis=1), 55, 1100)
            if f is None:
                continue
            midi = 69 + 12 * math.log2(f / 440)
            later = detect_f0(s.mean(axis=1)[len(s) // 2:], f / 1.5, f * 1.5)
            if later and abs(1200 * math.log2(later / f)) > 60:
                continue  # two notes of the run caught as one
            if lo - 1 <= midi <= hi + 1 and abs(midi - round(midi)) < .45:
                out.append(Sample(trim(s, -36), midi, 0. if dyn == 'pp' else 1.))
                n += 1
        print('  %s: %d of %d notes' % (p.name, n, hi - lo + 1))
    return out


def sustain(x, need):
    """Extend a held recording past its end by crossfading later copies of its steady middle."""
    if len(x) >= need:
        return x[:need]
    la, lb = int(len(x) * .28), int(len(x) * .82)
    xf = min(int(.35 * SR), (lb - la) // 3)
    ramp = np.sin(np.linspace(0, np.pi / 2, xf, dtype=np.float32))[:, None]
    out = x[:lb].copy()
    rng = np.random.default_rng(len(x))
    while len(out) < need:
        tail = out[-xf:].mean(axis=1)
        a = la + int(rng.integers(0, max(1, (lb - la) // 4)))
        search = x[a:a + xf + 2000].mean(axis=1)
        a += int(np.argmax(oaconvolve(search, tail[::-1], mode='valid')))  # phase-align the splice
        seg = x[a:lb].copy()
        out[-xf:] = out[-xf:] * ramp[::-1] + seg[:xf] * ramp
        out = np.concatenate([out, seg[xf:]])
    return out[:need]


def resample(x, ratio):
    """Catmull-Rom read of x at a per-output-sample speed."""
    pos = np.concatenate([[0], np.cumsum(ratio[:-1], dtype=np.float64)])
    pos = pos[pos < len(x) - 3] + 1
    i = pos.astype(np.int64)
    t = (pos - i).astype(np.float32)[:, None]
    p0, p1, p2, p3 = x[i - 1], x[i], x[i + 1], x[i + 2]
    return p1 + .5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)))


def play(samples, midi, dur, vel=.5, *, attack=.004, release=.25, loop=False, vib=0., vib_hz=5.1,
         slide_from=None, swell=0., offset=0., detune=0., level=True, rng=None):
    """One note as a stereo array, dur seconds plus its release."""
    rng = rng or np.random.default_rng(int(midi * 100) + int(dur * 1000))
    if level:
        USED.setdefault((id(samples), midi), (samples, midi, vel))
    near = min(abs(s.midi - midi) for s in samples)
    pool = [s for s in samples if abs(s.midi - midi) <= near + 1.2]
    s = min(pool, key=lambda s: abs(s.vel - vel) * 3 + abs(s.midi - midi) * .6)
    n = int((dur + release) * SR)
    t = np.arange(n) / SR
    cents = np.full(n, (midi - s.midi) * 100 + detune)
    if vib:
        onset = np.clip((t - .28) / .7, 0, 1)
        rate = vib_hz * (1 + .05 * np.sin(2 * np.pi * .37 * t + rng.uniform(0, 6)))
        cents += vib * onset * np.sin(2 * np.pi * np.cumsum(rate) / SR)
    if slide_from is not None:
        cents += (slide_from - midi) * 100 * np.clip(1 - t / .11, 0, 1) ** 2
    ratio = 2 ** (cents / 1200)
    src = s.audio[int(offset * SR):]
    if loop:
        src = sustain(src, int(ratio.sum()) + 8)
    y = resample(src, ratio)
    n = len(y)
    env = np.ones(n, dtype=np.float32)
    a = max(1, int(attack * SR))
    env[:a] *= np.sin(np.linspace(0, np.pi / 2, min(a, n), dtype=np.float32))[:a] if a <= n else 1
    end = int(dur * SR)
    if end < n:
        env[end:] *= np.cos(np.linspace(0, np.pi / 2, n - end, dtype=np.float32)) ** 2
    if swell:
        u = np.clip(np.arange(n) / max(1, end), 0, 1)
        env *= (1 - swell + swell * np.sin(np.pi * (u * .82 + .06))).astype(np.float32)
    gain = .1 / s.rms if level else 1.
    return y * env[:, None] * gain * (.25 + .9 * vel) ** 1.5


USED = {}


def tuning_report():
    """Play every pitched note that was used, once, without vibrato, and measure it."""
    errors = []
    for samples, midi, vel in list(USED.values()):
        y = play(samples, midi, 1.6, max(vel, .5), loop=True).mean(axis=1)
        f = detect_f0(y, hz(midi) / 1.2, hz(midi) * 1.2)
        if f:
            errors.append((abs(1200 * math.log2(f / hz(midi))), midi, len(samples), max(vel, .5)))
    errors.sort()
    if not errors:
        return
    print('  worst (cents, midi, bank size):', [(round(c, 1), mm, n) for c, mm, n, _ in errors[-5:]])
    print('tuning: %d notes, median %.1f cents, worst %.1f cents (midi %s); over 8 cents: %s' % (
        len(errors), errors[len(errors) // 2][0], errors[-1][0], errors[-1][1],
        [(mm, round(c, 1)) for c, mm, *_ in errors if c > 8]))


def filt(x, kind, freq, order=2):
    return sosfilt(butter(order, freq, btype=kind, fs=SR, output='sos'), x, axis=0).astype(np.float32)


class Mix:
    """A stereo timeline with one shared reverb send."""

    def __init__(self, length, tail=7.):
        self.length = length
        self.n = int(round(length * SR))
        self.dry = np.zeros((self.n + int(tail * SR), 2), np.float32)
        self.send = np.zeros_like(self.dry)
        self.events = []  # what was added, so a loop can be cut out of a finished piece

    def add(self, sound, at, gain=1., pan=0., rev=.25):
        self.events.append((sound, at, gain, pan, rev))
        i = int(round(at * SR))
        if i < 0:
            i += self.n  # a note that leans ahead of the downbeat belongs at the end of the loop
        j = min(len(self.dry), i + len(sound))
        if j <= i:
            return
        g = gain * np.array([math.cos((pan + 1) * math.pi / 4), math.sin((pan + 1) * math.pi / 4)],
                            np.float32) * math.sqrt(2)
        part = sound[:j - i] * g
        self.dry[i:j] += part
        self.send[i:j] += part * rev

    def section(self, start, end):
        """A new loop made of everything that begins between start and end (seconds)."""
        cut = Mix(end - start)
        for sound, at, gain, pan, rev in self.events:
            if start - .12 <= at < end - .12:
                cut.add(sound, at - start, gain, pan, rev)
        return cut

    def render(self, rt=2.6, loop=True, dark=4200, seed=7):
        ir = hall(rt, dark, seed)
        wet = np.stack([oaconvolve(self.send[:, c], ir[:, c]) for c in (0, 1)], axis=1).astype(np.float32)
        full = np.zeros((max(len(wet), len(self.dry)), 2), np.float32)
        full[:len(self.dry)] += self.dry
        full[:len(wet)] += wet
        full = filt(full, 'highpass', 30)
        if not loop:
            full = trim(full, -55)
            full[-4000:] *= np.linspace(1, 0, 4000, dtype=np.float32)[:, None]
            return full
        out = full[:self.n].copy()
        rest = full[self.n:]
        while len(rest):
            k = min(len(rest), self.n)
            out[:k] += rest[:k]  # tails wrap round, so the loop has no seam
            rest = rest[k:]
        return out


@functools.lru_cache(None)
def hall(rt, dark, seed):
    """A synthetic room: a few early reflections, then decorrelated noise whose top dies first."""
    rng = np.random.default_rng(seed)
    n = int(rt * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal((n, 2)).astype(np.float32)
    low = filt(noise, 'lowpass', dark * .35)
    high = filt(noise, 'lowpass', dark) - low
    ir = low * np.exp(-6.9 * t / rt)[:, None] + high * np.exp(-6.9 * t / (rt * .45))[:, None]
    ir[:int(.022 * SR)] = 0
    ir *= np.clip((t - .022) / .03, 0, 1)[:, None]
    for k, (d, g) in enumerate([(.011, .5), (.017, .42), (.029, .36), (.041, .27), (.053, .2)]):
        ir[int(d * SR), k % 2] += g * 9
    return (ir / np.sqrt((ir ** 2).sum(axis=0))).astype(np.float32) * .9


def loudness(path):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-af', 'ebur128=peak=true',
                        '-f', 'null', '-'], capture_output=True, text=True).stderr
    summary = r[r.rindex('Summary:'):]
    i = float(re.search(r'I:\s+(-?[\d.]+) LUFS', summary)[1])
    peak = float(re.search(r'Peak:\s+(-?[\d.]+|-inf) dBFS', summary)[1])
    return i, peak


def export(game, name, x, lufs=-22., *, pad=0., bitrate='112k', loop=True):
    """Set loudness, keep the true peak under -1.5 dBFS, write AAC. pad adds wrap-around audio at both
    ends so the player can loop [pad, pad+length] whatever delay the decoder adds."""
    d = OUT / game
    d.mkdir(parents=True, exist_ok=True)
    wav = d / (name + '.wav')
    peak = float(np.abs(x).max())
    length = len(x) / SR
    if lufs is not None and peak > 1e-5:
        sf.write(wav, x / peak * .5, SR, subtype='FLOAT')
        i, tp = loudness(wav)
        gain = min(lufs - i, -1.5 - tp)
        x = x / peak * .5 * 10 ** (gain / 20)
    if pad and loop:
        k = int(pad * SR)
        x = np.concatenate([x[-k:], x, x[:k]])
    sf.write(wav, x, SR, subtype='FLOAT')
    m4a = d / (name + '.m4a')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(wav), '-c:a', 'aac', '-b:a', bitrate,
                    '-movflags', '+faststart', '-movie_timescale', str(SR), str(m4a)], check=True)
    meta = {'file': name + '.m4a', 'loop': loop, 'length': round(length, 5), 'start': pad if loop else 0}
    man = d / 'manifest.json'
    data = json.loads(man.read_text()) if man.exists() else {'stems': {}}
    data['stems'][name] = meta
    man.write_text(json.dumps(data, indent=1))
    print('%s/%s %.1fs %d KB' % (game, name, length, m4a.stat().st_size // 1024))


def manifest(game, **kw):
    """Add what score.js needs beside the stem list: tempo, whether stems share a beat grid, fade time."""
    man = OUT / game / 'manifest.json'
    data = json.loads(man.read_text())
    data.update(kw)
    man.write_text(json.dumps(data, indent=1))
