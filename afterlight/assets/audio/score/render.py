"""Render Afterlight's nine original instrumental cues. Offline tools only.
Requires numpy, scipy and ffmpeg. Run without arguments to rebuild every score.
Each letter below is a six-beat harmonic phrase. Scores wrap into their own tails.
"""
from pathlib import Path
import math
import re
import subprocess
import sys

import numpy as np
from scipy.signal import butter, oaconvolve, sosfilt

SR = 44100
TAU = 2 * np.pi
ROOT = Path(__file__).parent
# Bass, inner voices, and a suspended upper voice, spelled bottom to top.
CHORDS = {
    'd': 'D2 A2 F3 A3 C4 E4',   'b': 'Bb1 F2 D3 A3 C4 F4',
    'g': 'G1 D2 G3 Bb3 D4 E4',  'a': 'A1 E2 G3 A3 D4 E4',
    'f': 'F2 C3 F3 A3 C4 G4',   'c': 'C2 G2 E3 G3 D4 E4',
    'e': 'E2 B2 G3 C4 D4 E4',   's': 'A1 E2 G3 A3 C#4 E4',
    'h': 'D2 A2 G3 A3 Bb3 E4',  'i': 'D2 A2 F3 A3 C#4 E4',
    'm': 'D2 A2 E3 A3 D4 E4',   'n': 'Bb1 F2 Bb2 E3 A3 D4',
    'p': 'G1 D2 A2 D3 E3 A3',   'r': 'D2 A2 F#3 A3 D4 E4',
    't': 'D2 A2 Eb3 A3 C4 E4',  'u': 'Eb2 Bb2 G3 A3 Bb3 D4',
    'x': 'A1 F2 C3 F3 G3 C4',   'y': 'C2 G2 F3 A3 C4 D4',
}
# Explicit melodies. Numerals following @ are beat positions, ! adds weight,
# and ~ lets a tuning-fork tone emerge from the felt keys.
# The falling fourth and answering rise of the opening are the lantern motif.
SCORES = {
    'title': (62, 'dgbabxcefdba', [
        'E5@0.28! A4@1.5 D5@2.5 C5@4.45', 'Bb4@0.2 D4@3.05 E4@4.52',
        'F4@0.02 A4@1.53 C5@3.47 D5@4.5~', 'E5@1.5 D5@2.5 A4@3.52',
        'A4@0.2! D4@2.54 F4@3.5 E4@4.98', 'C4@0.45 G4@3.47 A4@4.03',
        'G4@0.5 D5@1.57 E5@2.51~', 'C5@1 B4@2 G4@3.5 E4@4.55',
        'G4@0! C5@1.52 F5@2.54 E5@4.53', 'A4@0.24 D5@2.02 C5@3.51 A4@5',
        'F4@0 D4@1.5 A4@3.54~', 'E4@1 D4@2.53 A3@4.55',
    ]),
    'rain': (67, 'mpdbgcnhdmga', [
        'A4@0.52~ E4@2.55', 'D4@1.54 G4@4.43', 'F4@0.46 E4@1.52 C4@3.5',
        'A3@1.59 D4@3.5~', 'Bb3@0.56 D4@3.47 E4@4.55', 'G4@1.55 D4@4.47',
        'E4@0.4 A3@2.49 D4@4.53', '', 'C5@2.55~ A4@3.47 E4@4.5',
        'D4@1.54 A3@3', 'Bb3@2.05 E4@4.54', 'D4@0.54 E4@1.56 A3@3.52',
    ]),
    'warm': (70, 'fcbxgbfcdgbc', [
        'C5@0.2! A4@1.03 G4@1.55 F4@3.5', 'G4@0.04 E4@1.03 C4@2.45 D4@4.48',
        'F4@0.18 A4@1.56 D5@3~ C5@5.05', 'A4@0.4 G4@3.05 F4@4.51',
        'Bb4@0.04! A4@1.51 G4@2.46 E4@4.49', 'D4@0.03 A3@1.51 F4@3.03 A4@4.47',
        'C5@0.13 D5@1.53 G5@2.48~ E5@4.55', 'D5@0.12 C5@1.54 G4@4.52',
        'A4@0.08 F4@1 E4@1.51 D4@3.55', 'Bb3@0.05 D4@2.44 E4@3.51 G4@4.5',
        'F4@0.04 D4@1.53 A3@3.51', 'C4@1.5 D4@2.46 E4@4.5',
    ]),
    'machine': (80, 'mmphtmupptha', [
        'A3@1.5 E4@3.51~', 'D4@1.51', 'E4@1.5 A3@3.52', 'Bb3@0 E4@4.5',
        'Eb4@1.54~ A3@4.51', 'D4@1.47 A3@3.52', 'Bb3@1.52 G3@4.46',
        'D4@0.02 E4@3.51', '', 'Eb4@3.46 E4@4~', 'Bb3@0.04 E4@1.52', 'D4@3.5',
    ]),
    'tension': (85, 'dihatuhiusms', [
        'E4@0.1! A3@1.54 D4@2.51 C4@4.47', 'C#4@0.54 E4@2.02 A4@3.51~',
        'Bb4@1 A4@2.5 E4@4.51', 'D4@0.01 G3@3.53', 'Eb4@1.54 E4@2~ A3@4.53',
        'Bb3@1.5 A3@3.5 G3@4.51', 'A3@0.03 D4@2.54 E4@3.51',
        'C#4@1.05 E4@1.54 A4@3.54', 'Bb4@0.5~ A4@1.51 G4@2.54 Eb4@4.55',
        'E4@1.54 C#4@2.55 G3@4.5', 'A3@3.5 D4@4.51', 'C#4@0.02 E4@3.51',
    ]),
    'storm': (94, 'dhgnutbsduga', [
        'E5@0.09! A4@1.53 D5@2.54 C5@4.48', 'Bb4@0.51 A4@1.52 E4@3.54',
        'G4@0.03 D5@1.53 E5@3.49~', 'D5@0.03 A4@2.52 E4@4.5',
        'Eb4@0.14 Bb4@1.53 A4@2.53 G4@3.54', 'Eb4@0.53 A3@2.5 E4@4.52',
        'F4@1.51 D5@3.56~', 'C#5@0.02 E5@1.53 A4@3.5 G4@4.53',
        'F4@0.06! A4@1.52 E5@2.48 D5@4.53', 'Eb5@0.3~ D5@1.5 Bb4@3.49 A4@4.5',
        'G4@1.59 E4@2.54 D4@4.5', 'A3@0.53 D4@2.46 E4@4.53',
    ]),
    'hush': (53, 'mpmbmdpnbmag', [
        'E5@1.01~ A4@3.56', '', 'D5@2.04~ E4@4.56', 'A4@2.53',
        'A3@3.49', 'F4@0.54 E4@2.55 C4@4.52', '', 'D4@1.52 A3@3.49',
        'A4@2.56~', 'E4@2.04 D4@4.52', '', 'G3@1.52 A3@4.52',
    ]),
    'dawn': (64, 'dbgcfybcgmcr', [
        'E5@0.28! A4@1.5 D5@2.52 C5@4.54', 'D5@0.1 F5@1.53 A5@3.5~',
        'G5@0.04 D5@1.52 E5@3.5', 'G4@0.07 E4@2.46 C5@4.47',
        'A4@0.23! C5@1.03 F5@1.54 E5@3.53 C5@4.51', 'D5@0.04 A4@2.54 G4@4.55',
        'A4@0.04 F4@1.54 D4@3.53', 'E4@0.21 G4@1.51 C5@2.48 D5@4.54',
        'E5@0.02! G5@1.54 A5@3.5~', 'E5@0.03 D5@1.57 A4@3.55',
        'G4@0.04 E4@1.52 C4@3.5', 'D4@0.01 F#4@1.53 A4@3.5 E5@4.5~',
    ]),
    'grief': (54, 'dbgasdbxgnsa', [
        'E4@0.46 A3@1.53 D4@2.54 C4@4.5', 'A3@0.2 F3@3.56',
        'G3@0.4 Bb3@1.51 D4@3.49', 'E4@0.54 D4@2.52 A3@4.54',
        'C#4@0.59 G3@3.49', 'A3@0.22 C4@1.53 E4@3.52 F4@5.03',
        'D4@0.47~ A3@3.5', 'C4@1.52 G3@3.52 F3@4.5',
        'Bb3@0.19 D4@1.54 E4@3.55', 'F4@0.55 E4@1.51 D4@3.54',
        'C#4@0.52 E4@2.54 A3@4.52', 'D4@1.52~ A3@3.53',
    ]),
}


def freq(note):
    midi = 12 * (int(note[-1]) + 1) + 'C D EF G A B'.index(note[0])
    if 'b' in note:
        midi -= 1
    if '#' in note:
        midi += 1
    return 440 * 2 ** ((midi - 69) / 12)


def noise_band(rng, n, low, high):
    sos = butter(2, [low, high], btype='bandpass', fs=SR, output='sos')
    x = sosfilt(sos, rng.standard_normal(n, dtype=np.float32)).astype(np.float32)
    return x / x.std()


def note_voice(rng, kind, f, seconds):
    t = np.arange(round(seconds * SR), dtype=np.float32) / SR
    phase = TAU * f * t
    out = np.zeros_like(t)
    if kind in ('keys', 'glass'):
        # Inharmonic upper strings and a lightly detuned second piano string.
        if kind == 'keys':
            partials = [(1, .7), (2, .32), (3, .155), (4, .082), (5, .044), (7, .021), (9, .011)]
            stiffness = .000085 + .000044 * abs(math.log2(f / 220))
            fade = 1.46 * (300 / f) ** .32
            for h, level in partials:
                p = phase * h * (1 + h*h*stiffness) ** .5
                strike = rng.uniform(-.3, .3)
                wave = .64*np.sin(p + strike) + .36*np.sin(p*1.00095 - strike)
                out += level * wave * np.exp(-t * h**.52 / fade)
            out *= (1-np.exp(-t*135)) * np.minimum(1., (seconds-t)*4.)
            # The felt and key bed have a small, pitch-independent body resonance.
            n = min(len(t), round(.24*SR))
            s = t[:n]
            knock = .063*noise_band(rng, n, 90, 880) + .012*noise_band(rng, n, 950, 3000)
            out[:n] += knock * (1-np.exp(-s*680)) * np.exp(-s*34)
            out *= (300 / f) ** .14
        else:
            for ratio, level, decay in [(1, .64, 2.45), (2.008, .24, 1.33), (2.72, .1, .76), (4.109, .035, .44)]:
                out += level * np.sin(phase * ratio + .003*np.sin(32*t)) * np.exp(-t/decay)
            out *= (1-np.exp(-t*45)) * np.minimum(1., (seconds-t)*2.)
        return out
    if kind in ('tick', 'knell'):
        if kind == 'tick':
            fm = .52 * np.exp(-t*7) * np.sin(phase*1.999)
            out = np.sin(phase + fm) * np.exp(-t*5.3) * (1 - np.exp(-t*65))
        else:
            out = np.sin(phase - 2.2*np.exp(-t*13)) + .31*np.sin(phase*2.002)
            out *= np.exp(-t*2.25) * (1 - np.exp(-t*47))
        return out * np.minimum(1., (seconds-t)*5.)
    # Slow drift is measured in fractions of a cycle, never an LFO on master gain.
    phi = rng.uniform(-np.pi, np.pi, 6)
    breeze = .08*np.sin(1.77*t+phi[0]) + .026*np.sin(3.527*t+phi[1])
    if kind == 'bass':
        out = .76*np.sin(phase + breeze) + .33*np.sin(phase*2 + .15*breeze)
        out += .119 * np.sin(phase*3 + .08*np.sin(2*t)) + .048*np.sin(phase*4.0002)
        attack, release = .9, 1.5
    elif kind == 'bow':
        p = phase + breeze + .093*np.sin(t*TAU*4.7 + .24*np.sin(t*3.7)) * (1-np.exp(-t*2.4))
        for h, level in enumerate((.44, .33, .215, .165, .091, .076, .065, .041, .026, .02), 1):
            out += level * np.sin(p*h + phi[h % 6]) * (.92+.08*np.sin(2.3*t+phi[(h+1) % 6]))
        out += .015 * noise_band(rng, len(t), 260, 1600)
        attack, release = .64, .91
    else:
        # Several independently drifting reeds in the same register.
        for k, detune in enumerate((.9983, 1., 1.0015)):
            p = phase*detune + breeze + .13*np.sin((.9+k*.37)*t + phi[k]) + phi[k+2]
            out += .27*np.sin(p) + .071*np.sin(2*p) + .029*np.sin(3*p)
        attack, release = 1.9, 2.55
    out *= np.sin(.5*np.pi*np.minimum(1, t/attack))**2
    out *= np.sin(.5*np.pi*np.minimum(1, (seconds-t)/release))**2
    out *= .89 + .11*np.sin(t*1.35 + phi[0])
    return out


def hall(rng):
    """Early stone reflections and a dark, diffuse, progressively damped tail."""
    n = int(4.4*SR)
    t = np.arange(n, dtype=np.float32) / SR
    ir = np.zeros(n, dtype=np.float32)
    for lo, hi, density, decay in [(105, 770, .76, 1.2), (740, 2500, .43, .84), (2500, 6800, .12, .56)]:
        ir += density * noise_band(rng, n, lo, hi) * np.exp(-t/decay*1.85)
    ir *= np.minimum(1, np.maximum(0, t-.032)*16)
    ir *= .26/np.linalg.norm(ir)
    for msec, level in [(31,.21), (43,-.16), (68,.14), (104,-.087), (161,.074)]:
        ir[round((msec+rng.uniform(-4,4))*.001*SR)] += level
    return ir


def render(name):
    bpm, harmony, melody = SCORES[name]
    assert len(harmony) == len(melody) == 12
    rng = np.random.default_rng(173 + list(SCORES).index(name))
    size = round(72*60/bpm * SR / 1024) * 1024
    beat = size / (72*SR)
    dry = np.zeros((2, size), dtype=np.float32)
    send = np.zeros(size, dtype=np.float32)
    print(f'{name}  {size/SR:.2f}s', flush=True)

    def add(buffer, start, sound):
        start = round(start * SR) % size
        first = min(len(sound), size-start)
        buffer[start:start+first] += sound[:first]
        if first < len(sound):
            buffer[:len(sound)-first] += sound[first:]

    def play(kind, position, note, level, pan=0., length=0., octave=0):
        duration = length*beat if length else {'keys': 6.8, 'glass':8.8, 'tick':1.35, 'knell':2.7}[kind]
        f = freq(note) * (2 ** octave)
        tone = note_voice(rng, kind, f, duration)
        tone *= level * rng.uniform(.94, 1.05)
        wet = {'keys':.53, 'glass':.88, 'bow':.45, 'bass':.095, 'pad':.59, 'tick':.42, 'knell':.21}[kind]
        when = position*beat + rng.uniform(-.011, .011)
        angle = (pan+1)*np.pi/4
        add(dry[0], when, tone*np.cos(angle, dtype=np.float32))
        add(dry[1], when, tone*np.sin(angle, dtype=np.float32))
        add(send, when, wet*tone)

    urgent = name in ('tension', 'storm', 'machine')
    fragile = name in ('hush', 'grief')
    for index, (chord, line) in enumerate(zip(harmony, melody)):
        notes = CHORDS[chord].split()
        bar = index * 6
        lift = [.83,.72,.81,.66,.8,.86,.7,.84,.99,1,.85,.66][index]
        if name == 'dawn':
            lift *= .68 + index*.055
        if name == 'hush':
            lift *= .76
        low = .215 if urgent else .145
        play('bass', bar-.55, notes[0], low*lift, length=7.47)
        for n, pan in [(2,-.51),(3,.4),(4,-.19),(5,.56)]:
            if name in ('hush','machine') and n == 4:
                continue
            play('pad', bar+(.39*n)-2., notes[n], (.104 if fragile else .125)*lift, pan, 8.4)
        if name == 'grief' or name == 'dawn' and index > 3 or name == 'storm' or name == 'title' and 4 <= index < 10:
            play('bow', bar-.11, notes[2], (.174 if name == 'grief' else .117)*lift, -.24, 6.44)
            if index % 4 in (1,2):
                play('bow', bar+2.04, notes[4], .068*lift, .245, 4.68)
        if not urgent:
            if not fragile or index % 3 != 1:
                play('keys', bar+.03, notes[1], .264*lift, -.18)
            if not fragile and index % 4 != 3:
                play('keys', bar+1.49, notes[2], .2*lift, -.1)
                play('keys', bar+3.04, notes[3], .164*lift, .21)
            if name in ('warm', 'dawn'):
                play('keys', bar+.75, notes[3], .142*lift, .15)
                play('keys', bar+3.78, notes[4], .128*lift, -.21)
                play('keys', bar+4.51, notes[2], .143*lift, -.34)
            if name in ('hush','rain','title') and index % 4 == 2:
                play('glass', bar+4.52, notes[3], .062, .46, octave=1)
        else:
            pattern = {
                'machine': [(0,2),(.75,1),(1.5,4),(2.5,3),(3,2),(4.5,1),(5.25,3)],
                'tension': [(0,2),(1.5,3),(2.52,2),(3.51,1),(4.5,3)],
                'storm': [(0,2),(.5,1),(1,3),(1.5,2),(2.5,4),(3,2),(3.5,1),(4,3),(4.5,4),(5.5,3)],
            }[name]
            for tick, n in pattern:
                if index % 4 == 3 and tick > 3:
                    continue
                play('tick', bar+tick, notes[n], (.204 if n == 2 else .135)*lift, rng.uniform(-.45,.45))
            play('knell', bar, notes[0], .29*lift)
            play('knell', bar+3.51, notes[0], .173*lift)
            if name == 'storm':
                play('knell', bar+1.52, notes[1], .154*lift)
                play('knell', bar+4.51, notes[1], .133*lift)
        for term in line.split():
            pitch, timing = term.split('@')
            delay = float(timing.rstrip('!~'))
            kind = 'glass' if '~' in timing else 'keys'
            level = .259 if kind == 'glass' else (.45 if '!' in timing else .361)
            pan = np.clip(np.log2(freq(pitch)/350)*.21,-.37,.37)
            play(kind, bar+delay, pitch, level*lift, pan)
    for channel in dry:
        tail = oaconvolve(send, hall(rng))
        channel += tail[:size]
        channel[:len(tail)-size] += tail[size:]
    # Match loudness before encoding. Leave headroom for cues and foley.
    args = ['ffmpeg','-hide_banner','-nostats','-f','f32le','-ar',str(SR),'-ac','2','-i','-']
    def measure(data):
        meter = subprocess.run(args+['-af','ebur128=peak=true','-f','null','-'],
                               input=data, check=True, capture_output=True)
        summary = meter.stderr.decode().split('Summary:')[-1]
        return [float(re.search(pattern, summary).group(1)) for pattern in
                (r'I:\s+([-\d.]+) LUFS', r'Peak:\s+([-\d.]+) dBFS')]
    target = {'hush':-24, 'storm':-19.8, 'rain':-22, 'grief':-22, 'machine':-21.8}.get(name,-21)
    dry *= .114/np.sqrt(np.mean(dry**2))
    dry = .87 * np.tanh(dry/.87)
    data = dry.T.copy().tobytes()
    lufs, peak = measure(data)
    shift = min(-2.5-peak, target-lufs)
    print(f'  mix {lufs+shift:.1f} LUFS, {peak+shift:.1f} dBTP', flush=True)
    subprocess.run(args+['-v','error','-af',f'volume={shift}dB','-c:a','aac','-b:a','160k',
                         '-movflags','+faststart','-y',str(ROOT / (name+'.m4a'))],
                   input=data, check=True)


if __name__ == '__main__':
    for requested in sys.argv[1:] or SCORES:
        render(requested)
