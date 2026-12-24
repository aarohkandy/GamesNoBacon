"""The three pieces that came after the first three. Same shape as places.py: a walk layer, a danger layer laid
over it and a fight layer over both, on one grid. Each quotes the head of Carry It Home (up a fifth, then down
by step) and changes it.

             metre  pulse         key                 who sings it
    works    5/4    quarter 96    G, open fourths     bassoon; horn and a far muted horn; marimba loom
    ward     4/4    quarter 60    C minor, lament     clarinet and one cello; a clock
    sleep    3/4    quarter 54    F, raised fourth    folk harp, a woman humming, flute

    python3 three.py works|ward|sleep      one piece (out/px-<name>)
"""
import sys

import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfiltfilt

import band
import engine as e
from band import Song, m

LAYERS = ('walk', 'danger', 'fight')
V, S, IDIO = band.V, band.S, band.IDIO


# ---------------------------------------------------------------- players the first three pieces did not need

def bank(folder, pattern='*.wav', **kw):
    return lambda: e.bank(str(folder), pattern, **kw)


band.INST.update({
    'marimba': band.struck(bank(V / IDIO / 'Marimba', '*_[BCFG][1-4]_*.wav', vel_re=r'_(soft|med|loud)(?:_|$)'), .3, lp=5000),
    'harp': band.struck(bank(V / 'Chordophones/Composite Chordophones/Folk Harp'), 2.2, lp=6000),
    'bassoon': band.held(bank(S / 'Woodwinds/Bassoon/vib'), .05, .28, .2, lp=4200),
    'clar': band.held(bank(S / 'Woodwinds/Clarinet/susLong'), .09, .4, .28, lp=5000),
    'clar-s': band.struck(bank(S / 'Woodwinds/Clarinet/stac'), .3, lp=3000),
    'hmute': band.held(bank(S / 'Brass/F Horn/mute'), .16, .7, .3, lp=2200),
    'tuba': band.held(bank(S / 'Brass/Tuba/sus'), .25, .8, .35, lp=900),
    'solo': band.held(e.iowa_cello, .16, .55, .3, vib=16, lp=4500, hp=60),
    'flute': band.held(bank(S / 'Woodwinds/Flute/susNV'), .18, .6, .3, lp=3200),
    'vibes': band.struck(bank(V / IDIO / 'Vibraphone/Soft Mallets'), 2.4, lp=2200),
})


def i_hum(midi, dur, vel, rng):
    """A woman humming: the closed vowels of two singers, whichever sang nearest the note."""
    notes = [x for who in ('f5', 'f2') for x in band.sung(who, 'u')]
    y = e.play(notes, midi, dur, vel, rng=rng, attack=.22, release=.6, loop=True, detune=float(rng.normal(0, 4)))
    return e.filt(e.filt(pinned(y, midi), 'highpass', 190), 'lowpass', 2400)


def pinned(y, midi):
    """A stretched sung note can sit 20 cents off: measure what is heard and move it onto the note."""
    c = band.contour(y.mean(axis=1)[:int(1.2 * e.SR)])
    c = c[np.isfinite(c) & (np.abs(c - midi) < .8)]
    if len(c) <= 4:
        return y
    off = float(np.median(c)) - midi
    return e.resample(y, np.full(int(len(y) * 2 ** (off / 12)) + 8, 2 ** (-off / 12)))


band.INST['hum'] = i_hum
band.SUNG.add('hum')


def room(x, k):
    """Take some of 1-4 kHz out (k .6 is about -8 dB): that is where the throw and the voices live."""
    sos = butter(2, [1100, 3800], 'bandpass', fs=e.SR, output='sos')
    air = butter(1, 5000, 'highpass', fs=e.SR, output='sos')
    return (x - k * sosfiltfilt(sos, x, axis=0) + .8 * sosfiltfilt(air, x, axis=0)).astype(np.float32)


def thin(x, k):
    """A gentle dip at 150-400 Hz, where a slow piece of low voices turns thick."""
    sos = butter(1, [150, 400], 'bandpass', fs=e.SR, output='sos')
    return (x - k * sosfiltfilt(sos, x, axis=0)).astype(np.float32)


def finish(name, song, lufs, *, rt, dark, seed, cut=(.12, .35, .15), mud=0.):
    """Render the three layers through one room and set each to the loudness the older pieces' layer has."""
    out = e.OUT / ('px-' + name)
    out.mkdir(parents=True, exist_ok=True)
    probe = out / '_probe.wav'

    def measure(x):
        sf.write(probe, x, e.SR, subtype='FLOAT')
        return e.loudness(probe)

    stems = {}
    for layer, k, target in zip(LAYERS, cut, lufs):
        x = thin(room(song.mix[layer].render(rt=rt, loop=True, dark=dark, seed=seed), k), mud)
        x = x / np.abs(x).max() * .5
        loud = np.sqrt(np.percentile((x[:len(x) // e.SR * e.SR].reshape(-1, e.SR, 2) ** 2).mean(axis=(1, 2)), 90))
        x = band.limit(x, loud * 4.5)        # only the tallest hits
        i, tp = measure(x)
        stems[layer] = x * 10 ** (min(target - i, -3 - tp) / 20)
    # hits of the three layers can land on top of each other: hold only those, by the same gain in every layer,
    # so the layers keep their loudness
    total = sum(stems.values())
    top = np.abs(total).max(axis=1)
    g = np.abs(band.limit(total, 10 ** (-2.4 / 20))).max(axis=1) / np.maximum(top, 1e-9)
    g[top < 1e-4] = 1.
    stems = {layer: (x * g[:, None]).astype(np.float32) for layer, x in stems.items()}
    i, tp = measure(sum(stems.values()))
    trim = min(0., -1.8 - tp)
    print('%s: all three together %.1f LUFS, peak %.1f, trimmed %.1f dB' % (name, i + trim, tp + trim, -trim))
    probe.unlink()
    for layer, x in stems.items():
        e.export('px-' + name, name + '-' + layer, x * 10 ** (trim / 20), None, pad=.5,
                 bitrate={'walk': '80k', 'danger': '56k', 'fight': '64k'}[layer])


def bars(s, L, inst, start, texts, vel, **kw):
    for i, t in enumerate(texts):
        end = s.line(L, inst, start + i, t, vel, **kw)
        assert abs(end - s.per_bar) < 1e-6, (inst, start + i, t, end)     # a miscounted bar fails here


def chords(table, form):
    for bar, name in enumerate(form.split(), 1):
        bass, tones = table[name]
        yield bar, bass, tones.split()


# ================================================================ THE WORKS, "The Stopped Loom"
# Needle Lane to the Foundry, the Bathhouse to North Quay. A loom that runs three bars and jams, a foundry
# gone cold, a bell buoy, and somebody out on the water answering a horn.

W_CH = {'G': ('G2', 'D3 G3 C4'), 'Eb': ('D#2', 'D3 G3 A#3'), 'C': ('C2', 'D#3 G3 D4'), 'D': ('D2', 'A2 D3 G3'),
        'F': ('F2', 'C3 F3 A#3'), 'Bbm': ('A#1', 'C#3 F3 A#3')}
W_FORM = ('G G Eb Eb G G C D ' 'G G Eb Eb C F D G ' 'Bbm Bbm G G Eb Eb D D '
          'Eb F G G Eb F D D ' 'G G Eb Eb C F D G')
W_TUNE = ['G3:2 D4:3', 'C4:1 A#3:2 r:2', 'G3:2 D4:2 F4:1', 'D4:3 r:2',
          'D#4:2 D4:1 C4:2', 'A#3:1 C4:1 D4:3', 'C4:1.5 A#3:1.5 A3:2', 'G3:4 r:1']
W_ANSWER = ['A#3:2 F4:3', 'E4:1 D4:2 r:2', 'D4:2 G4:2 F4:1', 'D4:4 r:1',
            'C4:2 D#4:1 G4:2', 'F4:2 D4:2 r:1', 'C4:1 D4:1 A#3:1 A3:2', 'G3:4 r:1']


def loom(s, bar, tones, bass, vel, jam=False):
    """One bar of the loom: the shuttle (marimba) in three and two, the wooden clack, the beat-up."""
    notes = [(0, m(bass) + 12), (1, m(tones[0]) + 12), (1.5, m(tones[1]) + 12), (2.5, m(tones[2]) + 12),
             (3, m(bass) + 19), (3.5, m(tones[1]) + 12), (4.5, m(tones[0]) + 12)]
    if jam:
        notes = notes[:3]
    for k, (beat, note) in enumerate(notes):
        s.n('walk', 'marimba', note, bar, beat, .5, vel * (1. if beat in (0, 3) else .72), .9,
            -.3 if k % 2 else .1, rev=.22)
    s.d('walk', 'framem', bar, 0, vel * .9, .75, -.15, tune=-3)
    if jam:     # the shuttle sticks: two dead knocks, then nothing
        s.d('walk', 'wood', bar, 2, vel * .95, .4, .35, tune=-9)
        s.d('walk', 'wood', bar, 2.3, vel * .5, .3, .35, tune=-9)
    else:
        s.d('walk', 'wood', bar, 3, vel * .8, .34, .35, tune=-7)
        if bar % 2 == 0:
            s.d('walk', 'wood', bar, 4, vel * .45, .24, .4, tune=-4)


def buoy(s, bar, beat, vel, pan=.6):
    s.n('walk', 'chimes', 'D4', bar, beat, 3, vel, .55, pan, rev=.8)
    s.n('walk', 'chimes', 'A#3', bar, beat + .85, 3, vel * .7, .55, pan, rev=.8)


# the bars in which nothing happens on the walk: the shuttle has stuck, the foundry holds its breath, nobody calls
W_REST = {5, 6, 8, 13, 14, 18, 19, 20, 23, 24, 28, 29, 32, 33, 37, 38}


def works():
    s = Song(60 / 96, 5, 40, LAYERS, seed=61)
    W, D, F = LAYERS
    for bar, bass, tones in chords(W_CH, W_FORM):
        if bar in W_REST:
            continue
        if bar <= 16 or 33 <= bar:
            jam = bar in (4, 8, 36, 40)
            loom(s, bar, tones, bass, .5 if bar <= 4 else .58, jam)
            if 9 <= bar <= 16 or 33 <= bar <= 39:
                s.n(W, 'bpizz', bass, bar, 0, 3, .55, 1.0, -.1, rev=.14)
                if not jam:
                    s.n(W, 'bpizz', m(bass) + 7, bar, 3, 2, .42, .9, -.1, rev=.14)
        elif 29 <= bar <= 32:       # it starts again, half speed, far back
            for beat, note in ((0, m(bass) + 12), (2, tones[1]), (3, tones[2])):
                s.n(W, 'marimba', note, bar, beat, 1, .36, .7, -.3, rev=.45)
            s.n(W, 'bpizz', bass, bar, 0, 3, .4, .9, -.1, rev=.2)
    buoy(s, 4, .8, .5)
    reed = dict(gain=1.25, pan=.06, rev=.3, legato=1.02)
    bars(s, W, 'bassoon', 7, ['G3:2 D4:2 F4:.5 r:.5'], .6, **reed)      # a scrap, broken off when the loom sticks
    bars(s, W, 'bassoon', 9, W_TUNE[:4], .68, **reed)
    bars(s, W, 'bassoon', 15, W_TUNE[6:], .68, **reed)
    for bar in (11, 15):
        tones = W_CH[W_FORM.split()[bar - 1]][1].split()
        s.n(W, 'viola', tones[1], bar, 0, 9, .3, .5, .5, rev=.45)
    # ---- the foundry, cold: the loom is gone. Low brass breathes in and stops; a hammer someone remembers
    for bar, beat, dur, notes in ((17, 0, 4, 'A#1+F2'), (21, 0, 4, 'G1+D2')):
        low, high = notes.split('+')
        s.n(W, 'tuba', low, bar, beat, dur, .52, .85, -.15, rev=.5, legato=1.)
        s.n(W, 'bone', high, bar, beat + .5, dur - .5, .4, .42, .25, rev=.55, legato=1.)
    for bar, beat, v in ((22, 1, .52), (22, 3, .36), (22, 4, .28)):
        s.d(W, 'anvil', bar, beat, v, .15, -.5, rev=.8, tune=-10)
    s.d(W, 'scrape', 17, 2, .5, .22, .55, rev=.75, tune=-6)
    bars(s, W, 'bassoon', 21, ['r:2 G2:1 D3:2', 'C3:1 A#2:3 r:1'], .5, gain=1.2,
         pan=-.2, rev=.55, legato=1.02)
    # ---- the bell buoy: a horn calls, and from far out something answers it, muted, a bar late
    buoy(s, 25, 0, .55, .7)
    buoy(s, 27, 0, .42, .7)
    buoy(s, 34, 1.5, .4, .7)
    horn = dict(gain=1.05, pan=-.3, rev=.45, legato=1.02)
    far = dict(gain=.62, pan=.55, rev=.8, legato=.85)
    s.line(W, 'horn', 25, W_ANSWER[0], .62, **horn)
    s.line(W, 'horn', 26, 'E4:1 D4:2 r:2', .56, **horn)
    s.line(W, 'hmute', 27, 'r:1 A#3:1.5 F4:2.5', .46, **far)
    s.line(W, 'horn', 30, W_ANSWER[2], .66, **horn)
    s.line(W, 'hmute', 31, 'r:1 D4:1.5 G4:1.5 F4:.5 r:.5', .46, **far)
    # ---- the loom again, the tune answered, the horn holding under it
    bars(s, W, 'bassoon', 34, W_ANSWER[1:3] + ['D4:3 r:2'], .72, **reed)
    bars(s, W, 'bassoon', 39, [W_ANSWER[6], 'G3:1 r:4'], .72, **reed)
    for bar, note in ((35, 'G3'), (39, 'D3')):
        s.n(W, 'horn', note, bar, 0, 4, .42, .5, -.4, rev=.55, legato=1.02)
    # ---- danger: the works are not empty. The heart in three and two, pizzicato under it, iron shifting
    for bar, bass, tones in chords(W_CH, W_FORM):
        for beat in (1, 4):
            s.d(D, 'heart', bar, beat, .72, 1.1)
            s.d(D, 'heart', bar, beat + .5, .46, .9, tune=2)
        if (bar - 1) % 8 < 6:
            walk = [(1, 0), (2.5, 0), (3.5, 7), (4.5, 10 if bar % 2 else 5)]
            for beat, off in walk[:2 if bar % 4 == 3 else 4]:
                s.n(D, 'bpizz', m(bass) + off, bar, beat, 1, .62 if beat == 0 else .46, 1.0, -.2, rev=.2)
        if bar % 4 == 3:
            s.n(D, 'trem', m(bass) + 12, bar, 0, 9, .46, .8, .3, rev=.35, legato=1.0)
            s.n(D, 'trem', tones[0], bar, 1, 8, .34, .55, -.3, rev=.35, legato=1.0)
        if bar % 8 in (2, 5):
            s.d(D, 'brake', bar, 3, .45, .3, .55, rev=.5, tune=-7)
        if bar % 8 == 7:
            s.d(D, 'scrape', bar, 0, .55, .22, -.6, rev=.7, tune=-4)
        if 17 <= bar <= 32 and bar % 2 == 0:
            for k in range(4):
                s.d(D, 'finger', bar, 1 + k * .5, .34 + .08 * k, .55, .5)
    # ---- fight: two hammers on one anvil, three and two
    for bar, bass, tones in chords(W_CH, W_FORM):
        s.d(F, 'boom', bar, 0, .66, .8)
        s.d(F, 'brake', bar, 3, .5, .4, -.3, rev=.3, tune=-2)
        s.d(F, 'anvil', bar, 0, .6, .24, .2, rev=.25, tune=-5)
        s.d(F, 'anvil', bar, 1.5, .62, .3, -.45, rev=.3, tune=-7)
        s.d(F, 'brake', bar, 2, .6, .34, .45, rev=.3, tune=-5)
        s.d(F, 'anvil', bar, 4.5, .5, .2, -.45, rev=.3, tune=-7)
        s.d(F, 'frame', bar, 3.5 if bar % 2 else 4, .8, .9, .25)
        root = m(bass) + (24 if m(bass) < m('E2') else 12)
        for i, off in enumerate((0, 0, 0, 7, 0, 0, 12, 0, 10, 7)):
            s.n(F, 'cello-s', root + off, bar, i * .5, .42, .8 if i in (0, 3, 6, 8) else .46, .8, .15, rev=.18)
        if bar % 2 == 0:
            for beat in (0, 3):
                for note, pan in ((tones[0], -.4), (tones[1], .4)):
                    s.n(F, 'bone', note, bar, beat, .5, .74, .46, pan, rev=.35)
        if bar % 4 == 0:
            for i in range(6):
                s.d(F, 'tom' if i < 3 else 'tomlo', bar, 3.5 + i * .25, .45 + .09 * i, .85, -.5 + .2 * i)
        if bar % 8 == 1:
            s.n(F, 'tuba', root - 12, bar, 0, 5, .7, .7, rev=.4)
    finish('works', s, (-21., -25., -22.5), rt=1.3, dark=5200, seed=61, mud=.2, cut=(.7, .35, .9))


# ================================================================ THE WARD, "Names Under the Clock"
# The Monument and the Concourse, the Night Market to the Relay Club. A clock that counts seconds, names read
# one at a time, sixty children with a fever, and a man who took nine lamps for them.

H_CH = {'Cm': ('C2', 'G3 C4 D#4'), 'G/B': ('B1', 'G3 B3 D4'), 'Eb': ('A#1', 'G3 A#3 D#4'),
        'F/A': ('A1', 'F3 A3 C4'), 'Ab': ('G#1', 'G3 C4 D#4'), 'Cm/G': ('G1', 'G3 C4 D#4'),
        'Fm': ('F2', 'F3 G#3 C4'), 'G': ('G1', 'F3 B3 D4'), 'Db': ('C#2', 'F3 G#3 C4'),
        'Gs': ('G1', 'F3 C4 D4')}
GROUND = 'Cm G/B Eb F/A Ab Cm/G Fm G '       # the bass goes down a step at a time and cannot stop
H_FORM = GROUND + GROUND + 'Ab Ab Db Db Fm Fm Gs G ' + GROUND
H_NAMES = ['r:1 C4:1 G4:1.5 F4:.5', 'D4:2 r:2', 'r:1 C4:1 G#4:1.5 G4:.5', 'F4:2.5 r:1.5',
           'r:1 D#4:1 G4:1 C5:1', 'A#4:1.5 G#4:.5 G4:1 r:1', 'r:1 C4:1 G#4:1 F4:1', 'D4:2.5 r:1.5']
H_OSEI = ['C3:3 G3:1', 'F3:2 D3:2', 'D#3:3 A#2:1', 'C3:3 r:1', 'C3:2 D#3:2', 'G3:3 D#3:1', 'F3:2 G#2:2',
          'G2:3 r:1']
H_AGAIN = ['r:1 C4:1 G4:1 C5:1', 'B4:2 G4:1 r:1', 'r:1 D#4:1 A#4:1.5 G#4:.5', 'A4:2 F4:1 r:1',
           'r:1 G4:1 G#4:1 C5:1', 'D#5:1.5 C5:.5 G4:2', 'r:1 C4:1 G#4:1 G4:.5 F4:.5', 'D4:2 B3:1 r:1']


def clock(s, L, bar, vel, beats=(0, 1, 2, 3), gain=.46):
    for b in beats:
        odd = int(b * (2 if len(beats) > 4 else 1)) % 2
        s.d(L, 'wood', bar, b, vel * (.72 if odd else 1.), gain, -.25 if odd else -.15,
            rev=.3, tune=-7 if odd else -3, loose=0)


# a name, and then the room waits: the clock stops with it
H_REST = {3, 4, 8, 11, 12, 13, 16, 19, 20, 27, 28, 31, 32}


def ward():
    s = Song(1.0, 4, 32, LAYERS, seed=67)
    W, D, F = LAYERS
    def spoken(layer, inst, start, texts, vel, **kw):
        for i, text in enumerate(texts):
            if start + i not in H_REST:
                bars(s, layer, inst, start + i, [text], vel, **kw)

    for bar, bass, tones in chords(H_CH, H_FORM):
        if bar in H_REST:
            continue
        if bar <= 15 or bar >= 25:
            clock(s, W, bar, .52, (0, 1, 2) if bar in (8, 15) else (0, 1, 2, 3))
            if bar != 32:
                s.n(W, 'bpizz', bass, bar, 0, 3, .55, 1.0, -.1, rev=.3)
            if bar >= 25 and bar % 2 == 1:
                s.n(W, 'cpizz', m(bass) + 12, bar, 2, 2, .36, .7, .3, rev=.35)
    clock(s, W, 24, .46, (2, 3))         # time starts again
    names = dict(gain=1.2, pan=.08, rev=.36, legato=1.02)
    osei = dict(gain=1.3, pan=-.25, rev=.34, legato=1.03)
    spoken(W, 'clar', 1, H_NAMES, .58, **names)
    for start, texts in ((1, H_NAMES), (25, H_AGAIN)):
        for i in range(0, 8, 2):
            beat, note = 1, texts[i].split()[1].split(':')[0]
            if start + i not in H_REST:
                s.n(W, 'vibes', m(note) + 12, start + i, beat, 2, .3, .5, .45, rev=.6)
    # ---- Osei: one cello, and the violas hardly there
    spoken(W, 'solo', 9, H_OSEI, .66, **dict(osei, legato=.9))
    for bar in (14, 15):
        tones = H_CH[H_FORM.split()[bar - 1]][1].split()
        s.n(W, 'viola', tones[1], bar, 0, 4, .3, .5, .45, rev=.45, legato=1.0)
        s.n(W, 'viola', tones[2], bar, 1, 3, .26, .4, .6, rev=.45, legato=1.0)
    # ---- the fourth floor: the clock is gone. Soft mallets, a nurse humming, one glass that will not settle
    for bar, beat, notes, v in ((17, 0, 'G#3+C4+G4', .44), (18, 1.5, 'D#4', .3), (21, 0, 'G#3+C4+F4', .4), (22, 3, 'G4', .28),
                                (23, 0, 'F4+C5+D4', .38), (23, 2.5, 'G4', .28)):
        for k, note in enumerate(notes.split('+')):
            s.n(W, 'vibes', note, bar, beat + k * .18, 2, v * 1.3, 1.2, -.5 + .5 * k, rev=.55)
    bars(s, W, 'hum', 17, ['r:1 C4:1.5 D#4:1.5', 'C#4:3 r:1'], .55, gain=1.0, pan=.35, rev=.75, legato=1.04)
    bars(s, W, 'hum', 21, ['r:1 C4:1.5 F4:1.5', 'D#4:2 C4:1 r:1'], .55, gain=1.0, pan=.35, rev=.75,
         legato=1.04)
    s.n(W, 'glass', 'G4', 21, 1, 3, .44, .5, -.6, rev=.7)
    s.n(W, 'glass', 'G#4', 22, 1, 1.6, .34, .3, -.6, rev=.7)
    s.line(W, 'clar', 22, 'r:2 C4:2', .34, **names)
    s.line(W, 'clar', 24, 'r:1 D4:1 G4:2', .46, **names)
    # ---- very far up, small ones
    for bar, beat, note in ((2, 2, 'G5'), (6, 3, 'D#5'), (12, 2.5, 'C6'), (18, 3, 'D6'), (21, 3, 'C6'),
                            (22, 1.5, 'G5'), (26, 3, 'A#5'), (30, 2, 'G5')):
        if bar not in H_REST:
            s.n(W, 'vibes', note, bar, beat, 2, .26, .55, .6 if bar % 4 else -.6, rev=.75)
    # ---- the names again, higher, with him under them
    spoken(W, 'clar', 25, H_AGAIN, .66, **names)
    spoken(W, 'solo', 25, ['D#3:4', 'D3:3 r:1', 'A#2:4', 'C3:3 r:1', 'D#3:2 C3:2', 'C3:2 D#3:2',
                            'C3:2 G#2:2', 'G2:2 r:2'], .5, gain=1.0, pan=-.3, rev=.4, legato=1.03)
    for bar in (29, 30):
        tones = H_CH[H_FORM.split()[bar - 1]][1].split()
        s.n(W, 'viola', tones[1], bar, 0, 3, .32, .55, .45, rev=.45, legato=1.0)
    # ---- danger, in four eights: the clock doubles; then only beats and a fever in the low strings; then the
    # clock is gone and the heart races; then it is back with the bass walking the ground
    eighths = tuple(i * .5 for i in range(5))      # it runs for half the bar and catches
    for bar, bass, tones in chords(H_CH, H_FORM):
        part = (bar - 1) // 8
        if part in (0, 3):
            clock(s, D, bar, .5, eighths, .36)
        elif part == 1:
            clock(s, D, bar, .56, (0, 1, 2.6), .4)
        for b in ((0, .9, 2.1, 3.3) if part == 2 else (.35, 2.65)):
            s.d(D, 'heart', bar, b, .74 if b == 0 else .56, 1.1)
            s.d(D, 'heart', bar, b + (.3 if part == 2 else .42), .42, .9, tune=2)
        root = m(bass) + 12
        if part == 1 and bar % 2 == 1:
            s.n(D, 'trem', root, bar, 0, 3.5, .5, .75, -.35, rev=.4, legato=1.0)
            s.n(D, 'trem', root + (1 if bar % 4 == 3 else 7), bar, 1.5, 2.5, .38, .55, .35, rev=.4, legato=1.0)
        if part == 2:
            s.n(D, 'trem', root + (bar % 2), bar, 0, 1.7, .32 + .05 * (bar - 17), .6, .3, rev=.3, legato=1.0)
        if part == 3:
            for beat, off in ((0, 0), (1.5, 12), (2.5, 7), (3, 0)):
                s.n(D, 'bpizz', m(bass) + off, bar, beat, 1, .6 if beat == 0 else .44, 1.0, .1, rev=.25)
        if part in (0, 3) and bar % 4 == 0:
            s.n(D, 'viola', tones[2], bar, 1, 3, .42, .6, -.4, rev=.45, legato=1.0)
        if bar % 8 == 0:
            s.d(D, 'tomlo', bar, 2, .45, .7, -.4, rev=.5, tune=-7)     # (a gong here rang for sixteen seconds)
    # ---- fight: they are frightened too. Skin drums and the same falling bass, bowed short
    for bar, bass, tones in chords(H_CH, H_FORM):
        part = (bar - 1) // 8
        s.d(F, 'boom', bar, 0, .6, .65)
        if part != 2:
            s.d(F, 'frame', bar, 1.5, .7, .9, -.3)
        s.d(F, 'frame', bar, 3, .82, 1.0, -.3)
        s.pattern(F, 'framem', bar, ('..o...o.x.....o.', 'x..o..x...o..o..', 'x.oox.o.x.oox.xo',
                                     '..o.x.o...o.x.oo')[part], .62, gain=.85, pan=.35)
        root = m(bass) + (24 if m(bass) < m('E2') else 12)
        figure = (((0, 0), (.5, 12), (1, 7), (1.5, 12), (2, 0), (2.5, 12), (3, 7), (3.5, 8)),
                  ((0, 0), (1.5, 0), (2, 7), (3, 8), (3.5, 7)),
                  (),
                  ((0, 0), (.5, 0), (1, 12), (1.5, 0), (2, 7), (2.25, 7), (2.5, 12), (3, 8), (3.5, 7)))[part]
        for beat, off in figure:
            v = .78 if beat % 2 == 0 else .48
            s.n(F, 'cello-s', root + off, bar, beat, .42, v, .85, .2, rev=.2)
            s.n(F, 'cello-s', root + off + 12, bar, beat, .32, v * .85, .8, -.2, rev=.2)      # and an octave up
        if part == 1:
            s.n(F, 'bone', tones[1], bar, 0, 1, .66, .45, -.3, rev=.4)
            s.n(F, 'bone', tones[0], bar, 2.5, 1, .6, .42, .3, rev=.4)
        if part == 2:       # only skins, and a low brass holding the fall
            s.n(F, 'tuba', root - 12, bar, 0, 1.8, .66, .85, -.1, rev=.45, legato=1.0)
            for beat in (1, 2.5):
                s.d(F, 'tomlo', bar, beat, .6, .8, .3)
        if part == 3 and bar % 2 == 1:
            for note, pan in ((tones[0], -.4), (tones[1], .4)):
                s.n(F, 'bone', note, bar, 0, 2.5, .6, .4, pan, rev=.45)
        if bar % 4 == 0:
            for i in range(8):
                s.d(F, 'tom' if i < 4 else 'tomlo', bar, 2 + i * .25, .38 + .07 * i, .85, -.5 + .14 * i)
    finish('ward', s, (-21.5, -25., -22.5), cut=(.75, .35, .6), rt=1.3, dark=5200, seed=67, mud=.3)


# ================================================================ THE SLEEPERS, "Leave Each One a Little"
# The flight deck. Nearly nothing: a harp rocking, the tune in the major, and silences it is allowed to have.

L_CH = {'F': ('F2', 'C3 A3 E4'), 'Bb': ('A#2', 'F3 A3 D4'), 'Dm': ('D2', 'A2 F3 C4'), 'Gm': ('G2', 'D3 A#3 F4'),
        'C': ('C2', 'G2 A#3 D4'), 'G/F': ('F2', 'D3 G3 B3'), 'F/A': ('A2', 'C3 F3 C4')}
L_FORM = ('F F Bb F Dm Bb C C C F ' 'F F/A Bb F Dm G/F C F/A ' 'F F F ' 'Dm G/F F/A Bb Gm C F F '
          'F Bb Bb F/A Bb F F')
L_HEAD = ['F4:2 C5:1', 'A#4:.5 A4:2.5', 'A#4:2 G4:.5 A4:.5', 'F4:3']
L_STOP = ['F4:2 C5:1', 'D5:1 C5:1 A4:1', 'A#4:1 A4:1 r:1', 'r:3', 'r:2 G4:1', 'F4:3']
L_SECOND = ['A4:2 D5:1', 'C5:.5 B4:2.5', 'C5:2 G4:.5 A4:.5', 'A4:3 ']
L_FLUTE = ['A4:2 D5:1', 'C5:.5 B4:2.5', 'C5:2 E5:1', 'D5:2 r:1', 'A#4:2 A4:1', 'G4:2 C5:1', 'A4:3', 'r:3']


def rock(s, bar, vel, *, full=False, bass_only=False):
    """The cradle: low harp, one string and then another. Most bars it only half happens."""
    bass, tones = L_CH[L_FORM.split()[bar - 1]]
    tones = tones.split()
    s.n('walk', 'harp', bass, bar, 0, 2, vel, 1.0, -.3, rev=.4)
    if not bass_only:
        s.n('walk', 'harp', tones[0], bar, 1, 1.4, vel * .7, .85, -.1, rev=.4)
    if full:
        s.n('walk', 'harp', tones[1], bar, 2, 1, vel * .62, .8, .1, rev=.4)


def sleep():
    """She sleeps more than she sings: twelve of the thirty-six bars have nothing on the walk."""
    s = Song(60 / 54, 3, 36, LAYERS, seed=73)
    W, D, F = LAYERS
    tune = dict(gain=1.15, pan=.1, rev=.45, legato=1.0)
    hum = dict(gain=1.0, pan=-.08, rev=.55, legato=1.04)
    # the harp has the tune, and stops before the end of it; the last two notes come late
    bars(s, W, 'harp', 1, L_HEAD + L_STOP, .52, **tune)
    for bar, how in ((1, 'b'), (3, 't'), (4, 'b'), (5, 't'), (6, 't'), (10, 'b')):
        rock(s, bar, .42, bass_only=how == 'b')
    # a woman hums it
    bars(s, W, 'hum', 11, L_HEAD, .55, **hum)
    bars(s, W, 'hum', 17, [L_SECOND[0], 'C5:.5 B4:1.5 r:1'], .48, **hum)           # she comes back to it, and stops
    for bar in (11, 12, 13, 14, 17):
        rock(s, bar, .4, full=bar == 13, bass_only=bar == 14)
    s.n(W, 'glass', 'B4', 17, 0, 3, .34, .34, .55, rev=.8)
    # nothing at all for three bars
    # further off, a flute
    bars(s, W, 'flute', 22, [L_FLUTE[0], 'C5:.5 B4:1.5 r:1'], .5, gain=.8, pan=.3, rev=.6, legato=1.0)
    bars(s, W, 'flute', 26, L_FLUTE[4:6] + ['A4:2 r:1'], .5, gain=.8, pan=.3, rev=.6, legato=1.0)
    for bar in (22, 23, 26, 27, 28):
        rock(s, bar, .4, full=bar == 27, bass_only=bar in (23, 28))
    # she starts it once more and falls asleep over it; the harp puts down the notes she left
    s.line(W, 'hum', 30, 'F4:2 C5:1', .42, **hum)
    s.line(W, 'hum', 31, 'A#4:1.5 r:1.5', .34, **hum)
    rock(s, 30, .36, bass_only=True)
    s.line(W, 'harp', 32, 'r:1 A4:1 r:1', .42, **tune)
    s.line(W, 'harp', 34, 'F4:3', .4, **tune)
    s.n(W, 'harp', 'F2', 34, 0, 3, .34, .9, -.3, rev=.6)
    s.n(W, 'glass', 'F5', 34, .2, 4, .24, .22, .5, rev=.85)
    # ---- danger: someone on the deck is not asleep. Held low, so it does not wake the rest
    for bar, bass, tones in chords(L_CH, L_FORM):
        part = (bar - 1) // 12
        s.d(D, 'heart', bar, 1.3, .6, 1.0)
        s.d(D, 'heart', bar, 1.75, .38, .8, tune=2)
        if part and bar % 2 == 0:
            s.d(D, 'heart', bar, 2.4, .46, .9)
        if part != 1:
            s.n(D, 'bpizz', m(bass) + (1 if bar % 4 == 0 else 0), bar, .6 if bar % 2 else 2.2, .8, .46, .9, -.2,
                rev=.3)
        elif bar % 2:           # the middle: one bowed string leaning on its neighbour
            s.n(D, 'cello', m(bass) + 12, bar, 0, 2.5, .4, .6, -.3, rev=.3, legato=1.0)
            s.n(D, 'cello', m(bass) + 13, bar, 1.5, 1.5, .28, .45, .3, rev=.3, legato=1.0)
        if bar % 4 == 3 and part != 1:
            s.n(D, 'trem', 'E3' if part == 0 else 'A3', bar, 0, 3, .36, .55, -.4, rev=.45, legato=1.04)
            s.n(D, 'trem', 'F3' if part == 0 else 'A#3', bar, 1, 2, .3, .45, .4, rev=.3, legato=1.0)
        if bar % 8 == 6:
            s.n(D, 'vibes', 'B3', bar, 2, 3, .42, .7, .5, rev=.6)
            s.n(D, 'vibes', 'C4', bar, 2.2, 3, .36, .6, -.5, rev=.6)
    # ---- fight: two of them, not an army. Fingers and one skin, a short bow
    for bar, bass, tones in chords(L_CH, L_FORM):
        part = (bar - 1) // 12
        s.d(F, 'frame', bar, 0, .72, .9, -.2)
        s.pattern(F, 'finger', bar, ('..o.o.x.o.o.', 'x..o..x..oo.', '..x.oox.o.xo')[part], .6, gain=.8, pan=.35)
        if part != 1:
            s.d(F, 'framem', bar, 2, .56, .9, .2)
        if bar % 2 == 0:
            s.d(F, 'tomlo', bar, 1, .6, .8, .3)
        root = m(bass) + 12 if m(bass) < m('E2') else m(bass)
        figure = (((0, 0), (.5, 0), (1, 7), (1.5, 0), (2, 12), (2.5, 7)), ((0, 0), (1.5, 7), (2, 0)),
                  ((0, 0), (.5, 12), (1, 7), (2, 0), (2.25, 0), (2.5, 8)))[part]
        for beat, off in figure:
            s.n(F, 'cello-s', root + off, bar, beat, .4, .66 if beat == 0 else .42, .8, .15, rev=.25)
        if bar % 4 == 1:
            s.n(F, 'viola', tones[1], bar, 0, 3, .5, .6, -.35, rev=.4, legato=1.0)
        if bar % 8 == 0:
            for i in range(6):
                s.d(F, 'tom' if i % 2 else 'tomlo', bar, 1.5 + i * .25, .36 + .07 * i, .8, -.5 + .2 * i)
    finish('sleep', s, (-22., -25., -22.5), cut=(.75, .35, .6), rt=1.5, dark=6500, seed=73, mud=.15)


if __name__ == '__main__':
    {'works': works, 'ward': ward, 'sleep': sleep}[sys.argv[1]]()
    e.tuning_report()
