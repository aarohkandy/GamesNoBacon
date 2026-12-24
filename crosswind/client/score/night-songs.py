#!/usr/bin/env python3
"""Makes the three nights' own songs and the thinned ridge-quiet stem, from our finished recordings only.
No new notes. Run from anywhere: python3 night-songs.py <repo parent, holding demos/> <old ridge-quiet.m4a>
Needs ffmpeg and numpy; a few seconds of work."""
import json, subprocess, sys
from pathlib import Path
import numpy as np

SR = 44100
game = Path(__file__).resolve().parents[2]
score = game / 'public/score'
root, old_ridge = Path(sys.argv[1]), Path(sys.argv[2])


def read(path, channels, filters='anull'):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-af', filters, '-ac', str(channels), '-ar', str(SR),
                          '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, channels).astype(np.float64)


def write(name, x, bitrate):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-',
                    '-c:a', 'aac', '-b:a', bitrate, '-movie_timescale', str(SR), str(score / name)],
                   input=x.astype(np.float32).tobytes(), check=True)


def lufs(x):
    text = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-',
                           '-af', 'ebur128', '-f', 'null', '-'], input=x.astype(np.float32).tobytes(),
                          capture_output=True, check=True).stderr.decode()
    return float(text.rsplit('I:', 1)[1].split()[0])


# Footsteps are clicks between 1.5 and 8 kHz: everything here stops at 1.6 kHz (24 dB an octave).
CLEAR = 'highpass=f=60,lowpass=f=1600,lowpass=f=1600'
# name: (source, first second, seconds, crossfade into itself)
SONGS = {
    # Tuesday: "Works" (french horn and bassoon in five), bars 4-24
    'night_tuesday': (root / 'demos/music-new/4-works.m4a', 15.0, 75.0, 1.0),
    # Wednesday: "The Quince" (clarinet and folk harp, a slow rocking six), bars 4-44
    'night_wednesday': (root / 'demos/music-new/3-quince.m4a', 60 / 7, 600 / 7, 1.0),
    # Sunday: the strings alone (violas, cellos, bass) of Parallax's theme, already a loop
    'night_sunday': (root / 'GamesNoBacon/parallax/public/audio/score/parallax/main-strings.m4a', .5, 45.71429, 0),
}
manifest = json.loads((score / 'manifest.json').read_text())
for name, (source, at, seconds, fade) in SONGS.items():
    x = read(source, 1, CLEAR)
    a, n, f = round(at * SR), round(seconds * SR), round(fade * SR)
    loop = x[a:a + n].copy()
    if f:  # what follows the last sample fades out under the first: no seam
        up = np.sin(np.linspace(0, np.pi / 2, f))[:, None]
        loop[:f] = loop[:f] * up + x[a + n:a + n + f] * up[::-1]
    # one channel plays into both speakers, 3 LU up: -21 here sounds as loud as the contact stems (-18)
    loop *= 10 ** ((-21 - lufs(loop)) / 20)
    pad = SR // 2
    write(name + '.m4a', np.concatenate([loop[-pad:], loop, loop[:pad]]), '64k')
    manifest['stems'][name] = {'file': name + '.m4a', 'loop': True, 'length': round(n / SR, 5), 'start': .5}
    print(name, round(n / SR, 1), 's, peak', round(20 * np.log10(np.abs(loop).max()), 1), 'dBFS')
(score / 'manifest.json').write_text(json.dumps(manifest, indent=1))

# ridge-quiet was one unbroken band (the harmonium under the march): four of its ten eight-bar phrases
# now drop 26 dB, so there is air round the other six. Same length, same bar grid as contact and last.
x = read(old_ridge, 2)
length = manifest['stems']['ridge-quiet']['length']
tempo = [(0, 236), (42, 252), (56, 272), (280, 240), (322, 260), (336, 272), (504, 284), (560, 0)]  # ridge.py


def seconds_at(beat):
    return sum((min(beat, b) - a) * 60 / bpm for (a, bpm), (b, _) in zip(tempo, tempo[1:]) if beat > a)


t = (np.arange(len(x)) / SR - .5) % length
gain = np.ones(len(x))
for phrase in (2, 4, 6, 9):
    a, b = seconds_at(phrase * 56), seconds_at((phrase + 1) * 56)
    dip = np.clip(np.minimum(t - (a - .6), (b + .6) - t) / 1.8, 0, 1)  # 1.8 s in and out
    gain = np.minimum(gain, 1 - .95 * dip)
write('ridge-quiet.m4a', x * gain[:, None], '64k')
print('ridge-quiet: phrases at', [round(seconds_at(p * 56), 1) for p in (2, 4, 6, 9)], 's dropped')
