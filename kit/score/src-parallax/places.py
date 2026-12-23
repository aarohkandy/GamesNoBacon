"""The three places. Each has its own metre, speed, key and lead, and three looping layers that share one
grid: walk (the whole piece), danger (laid over it) and fight (laid over both).

             metre  pulse            key            lead
    rain     6/8    dotted 60        E Dorian       tenor saxophone, brushes and rain
    aphelion 7/8    eighth 210       C# Phrygian    bowed psaltery and wine glass, slit drum
    port     3/4    quarter 132      B-flat minor   people singing call and answer, stomp and clap

    python3 places.py rain|aphelion|port
"""
import sys

import band
from band import Song, m

LAYERS = ('walk', 'danger', 'fight')


def up(note, octaves=1):
    return m(note) + 12 * octaves


def bars(s, L, inst, start, texts, vel, **kw):
    for i, t in enumerate(texts):
        s.line(L, inst, start + i, t, vel, **kw)


def loop_out(name, s, lufs, **kw):
    band.finish('px-' + name, s, {l: name + '-' + l for l in LAYERS}, lufs,
                rate={'walk': '80k', 'danger': '56k', 'fight': '64k'}, **kw)


# ================================================================ RAIN DISTRICT, "Orchid Row"

R = {'Em': ('E2', 'G3 B3 D4 F#4'), 'A': ('A1', 'G3 C#4 E4 A4'), 'Bm': ('B1', 'F#3 A3 D4 F#4'),
     'G': ('G1', 'G3 B3 D4 F#4'), 'D': ('D2', 'F#3 A3 D4 E4'), 'C#o': ('C#2', 'G3 B3 E4 G4'),
     'C': ('C2', 'G3 B3 E4 G4'), 'Am': ('A1', 'G3 C4 E4 A4'), 'B7': ('B1', 'F#3 A3 D#4 F#4'),
     'F': ('F1', 'A3 C4 E4 A4'), 'Bsus': ('B1', 'F#3 A3 E4 F#4')}

R_A1 = ['B3:2 E4:1 G4:2 F#4:1', 'E4:3 r:1 B3:1 D4:1', 'E4:2 G4:1 A4:2 C#5:1', 'B4:4 r:2',
        'D5:2 C#5:1 B4:2 G4:1', 'A4:2 G4:1 F#4:3', 'G4:1 F#4:1 E4:1 D4:2 B3:1', 'E4:4 r:2']
R_A2 = ['B3:1 D4:1 E4:1 G4:2 A4:1', 'B4:3 r:1 A4:1 B4:1', 'C#5:2 B4:1 A4:2 E5:1', 'D5:2 B4:2 r:2',
        'E5:3 D5:2 B4:1', 'A4:2 B4:1 A4:2 F#4:1', 'G4:2 A4:1 F#4:2 D4:1', 'E4:6']
R_B1 = ['E5:4 D5:2', 'B4:4 G4:2', 'C5:3 E5:3', 'B4:6', 'G5:3 E5:3', 'F#5:3 D5:2 A4:1', 'D#5:4 B4:2',
        'F#5:2 D#5:2 B4:2']
R_B2 = ['E5:3 G5:2 F#5:1', 'D5:4 B4:2', 'C5:2 B4:1 A4:2 E5:1', 'G4:4 r:2', 'A5:3 G5:2 F5:1', 'E5:4 C5:2',
        'E5:3 F#5:3', 'D#5:6']
R_A1c = 'Em Em A Bm G D A Em'.split()
R_A2c = 'Em G A Bm C#o D A Em'.split()
R_B1c = 'C G Am Em C D B7 B7'.split()
R_B2c = 'C G Am Em F C Bsus B7'.split()
R_FORM = (['Em', 'Em', 'A', 'Em'] + R_A1c + R_A2c + R_B1c + R_B2c +
          ['Em', 'C', 'Em', 'C', 'Am', 'Em', 'Bsus', 'B7'] + R_A1c + R_A2c + ['Em', 'A', 'Em', 'B7'])
assert len(R_FORM) == 64


def rain():
    s = Song(1 / 3, 6, 64, LAYERS, seed=21)
    W, D, F = LAYERS
    # ---- walk
    for bar, name in enumerate(R_FORM, 1):
        bass, tones = R[name][0], R[name][1].split()
        intro, brk = bar <= 4, 37 <= bar <= 44
        # rain on tin: a shaker never quite even, and piano drips from the top of the chord
        for i in range(6):
            s.d(W, 'shake' if i % 3 else 'shake2', bar, i, (.34 if i % 3 == 0 else .2) + .05 * s.rng.uniform(),
                .42, float(s.rng.uniform(-.7, .7)), rev=.4, loose=.012)
        for beat in s.rng.choice(6, 3 if brk else 2, replace=False):
            note = up(tones[int(s.rng.integers(1, 4))], 1)
            s.n(W, 'piano', note, bar, float(beat), 2, float(s.rng.uniform(.18, .34)), .75,
                float(s.rng.uniform(-.6, .6)), rev=.55, legato=1.5)
        # bass walks: root on one, a fifth on four, a step into the next
        s.n(W, 'bpizz', bass, bar, 0, 3, .6, 1.15, -.1, rev=.14)
        if not intro and not brk:
            nxt = R[R_FORM[bar % 64]][0]
            s.n(W, 'bpizz', m(bass) + 7, bar, 3, 2, .45, 1.0, -.1, rev=.14)
            s.n(W, 'bpizz', m(nxt) + (1 if s.rng.uniform() < .5 else -2), bar, 5, 1, .4, .9, -.1, rev=.14)
        if not intro:
            s.d(W, 'cajon', bar, 0, .5, .95, -.2)
            if not brk:
                s.d(W, 'slap', bar, 3, .5, .8, .2)
                s.d(W, 'brush', bar, 2, .55, .9, .35, rev=.3)
                s.d(W, 'brush', bar, 5, .45, .9, .35, rev=.3)
                if bar % 2 == 0:
                    s.d(W, 'finger', bar, 4, .4, .7, -.4)
                # the piano's damp left hand
                for k, note in enumerate(tones[:3]):
                    s.n(W, 'piano', note, bar, 1 + k * .04, 2, .24, .75, -.35, rev=.3, legato=1.2)
                    s.n(W, 'piano', note, bar, 4 + k * .04, 2, .2, .65, -.35, rev=.3, legato=1.2)
    for bar in (1, 3, 37, 41, 63):
        s.d(W, 'sea', bar, 0, .55, .28, .3 if bar % 4 == 1 else -.3, rev=.3, loose=0)
    sax = dict(gain=1.12, pan=.08, rev=.38, legato=1.02)
    bars(s, W, 'sax', 5, R_A1, .62, **sax)
    bars(s, W, 'sax', 13, R_A2, .68, **sax)
    bars(s, W, 'sax', 21, R_B1, .72, **sax)
    bars(s, W, 'sax', 29, R_B2, .76, **sax)
    # women's voices rise behind the B section
    for bar in range(21, 37):
        tones = R[R_FORM[bar - 1]][1].split()
        for inst, note, pan in (('ch-a', tones[1], -.55), ('ch-s', tones[2], .55)):
            s.n(W, inst, note, bar, 0, 6, .34 + .012 * (bar - 21), .42, pan, rev=.55, legato=1.04)
    # break: the piano alone remembers the tune, over a heartbeat
    for i, t in enumerate(['B3:2 E4:4', 'r:6', 'B3:2 E4:1 G4:3', 'r:6', 'E4:2 G4:1 A4:3', 'G4:3 E4:3']):
        s.line(W, 'piano', 37 + i, t, .46, gain=1.3, rev=.55, legato=1.6)
    for bar in range(37, 45):
        s.d(W, 'heart', bar, 0, .6, .9)
        s.d(W, 'heart', bar, 1, .4, .8, tune=2)
    s.line(W, 'sax', 43, 'r:3 B3:3 | D#4:2 F#4:2 A4:2', .55, **sax)
    # the return: two saxophones, the second a third below, and the voices stay
    bars(s, W, 'sax', 45, R_A1, .76, **sax)
    bars(s, W, 'sax', 53, R_A2, .82, **sax)
    low = ['G3:2 B3:1 E4:2 D4:1', 'B3:3 r:1 G3:1 B3:1', 'C#4:2 E4:1 E4:2 A4:1', 'F#4:4 r:2',
           'B4:2 A4:1 G4:2 D4:1', 'F#4:2 E4:1 D4:3', 'E4:1 D4:1 C#4:1 A3:2 G3:1', 'B3:4 r:2']
    bars(s, W, 'sax', 45, low, .5, gain=.6, pan=-.5, rev=.45, legato=1.02)
    bars(s, W, 'sax', 53, low, .55, gain=.6, pan=-.5, rev=.45, legato=1.02)
    for bar in range(45, 61):
        tones = R[R_FORM[bar - 1]][1].split()
        s.n(W, 'viola', tones[1], bar, 0, 6, .36, .55, .5, rev=.45, legato=1.03)
        s.n(W, 'cello', tones[0], bar, 0, 6, .4, .65, -.45, rev=.4, legato=1.03)
    s.line(W, 'sax', 61, 'E4:6 | r:6 | B3:2 D4:4', .45, **sax)
    # ---- danger: something is in the street. Low tremolo, a quicker heart, a dry drum
    for bar, name in enumerate(R_FORM, 1):
        bass, tones = R[name][0], R[name][1].split()
        s.n(D, 'trem', up(bass), bar, 0, 6, .5, .95, -.3, rev=.3, legato=1.05)
        s.n(D, 'trem', tones[0], bar, 0, 6, .36 + .12 * (bar % 4 == 0), .7, .3, rev=.35, legato=1.05)
        for b in (0, 3):
            s.d(D, 'heart', bar, b, .72, 1.1)
            s.d(D, 'heart', bar, b + 1, .45, .9, tune=2)
        s.pattern(D, 'ka', bar, '..o..x' if bar % 2 else '..ox.o', .5, gain=.8, pan=.5)
        if bar % 4 == 3:
            s.n(D, 'psal', 'F#5' if bar % 8 == 3 else 'E5', bar, 0, 12, .34, .45, .6, rev=.7)
        if bar % 8 == 0:
            s.d(D, 'gongs', bar, 3, .5, .6, -.4, rev=.5)
    # ---- fight: three against two, hands on everything
    for bar, name in enumerate(R_FORM, 1):
        bass, tones = R[name][0], R[name][1].split()
        s.d(F, 'boom', bar, 0, .82, .95)
        s.d(F, 'frame', bar, 3, .85, 1.0, -.25)
        s.d(F, 'framem', bar, 2, .5, .9, -.25)
        for b in (2, 4):
            s.claps(F, bar, b, .55 if b == 2 else .72, .5, 2)
        s.pattern(F, 'dum', bar, 'x.....x.....', .8, gain=.8, pan=-.45)
        s.pattern(F, 'tek', bar, '...x.o..xo.o', .72, gain=.6, pan=.45)
        root = up(bass)
        for i, off in enumerate((0, 0, 7, 0, 12, 7)):
            s.n(F, 'cello-s', root + off, bar, i, .8, .78 if i % 3 == 0 else .55, .85, .25, rev=.2)
        if bar % 2 == 0:
            for inst, note, pan in (('shout-a', tones[2], -.5), ('shout', tones[0], .5)):
                s.n(F, inst, note, bar, 3, 1.2, .75, .42, pan, rev=.45)
        if bar % 4 == 0:
            for i in range(6):
                s.d(F, 'tom' if i < 3 else 'tomlo', bar, 3 + i * .5, .45 + .09 * i, .9, -.5 + .2 * i)
    loop_out('rain', s, -18, rt=2.0, dark=6000, seed=31)


# ================================================================ APHELION, "Dead Turbine"

A = {'C#m': ('C#2', 'G#3 C#4 E4'), 'A': ('A1', 'A3 C#4 E4'), 'E': ('E2', 'G#3 B3 E4'), 'D': ('D2', 'A3 D4 F#4'),
     'Bm': ('B1', 'F#3 B3 D4'), 'F#m': ('F#2', 'A3 C#4 F#4')}
A_A1 = ['C#5:4 D5:3', 'C#5:2 B4:2 G#4:3', 'A4:4 B4:3', 'G#4:7', 'C#5:4 E5:3', 'D5:2 C#5:2 B4:3', 'D5:4 C#5:3',
        'C#5:7']
A_A2 = ['E5:4 D5:3', 'C#5:4 G#4:3', 'A4:2 B4:2 C#5:3', 'B4:7', 'F#5:4 E5:3', 'D5:4 A4:3', 'B4:2 D5:2 C#5:3',
        'C#5:7']
A_B1 = ['F#5:4 E5:3', 'D5:4 A4:3', 'B4:2 D5:2 F#5:3', 'E5:7', 'A5:4 G#5:3', 'F#5:4 D5:3', 'E5:2 D5:2 B4:3',
        'C#5:7']
A_A1c = 'C#m C#m A E C#m D Bm C#m'.split()
A_A2c = 'C#m C#m F#m E F#m D Bm C#m'.split()
A_Bc = 'F#m D Bm C#m A D Bm C#m'.split()
A_FORM = ['C#m'] * 6 + ['D', 'C#m'] + A_A1c + A_A2c + A_Bc + A_Bc + ['C#m', 'D'] * 4 + A_A1c + A_A2c
assert len(A_FORM) == 64


def aphelion():
    s = Song(60 / 210, 7, 64, LAYERS, seed=33)
    W, D, F = LAYERS
    for bar, name in enumerate(A_FORM, 1):
        bass, tones = A[name][0], A[name][1].split()
        quiet = bar <= 8 or 41 <= bar <= 48
        # the dead turbine: a didgeridoo's breath and a bowed contrabass, never stopping
        if bar % 4 == 1:
            s.n(W, 'didge', 'C#2', bar, 0, 28, .34 if not quiet else .48, .6, -.2, rev=.3, legato=1.03)
            s.n(W, 'bass', 'C#2', bar, 0, 28, .3, .7, .2, legato=1.03)
        # steel drips
        for _ in range(2 if quiet else 1):
            s.n(W, 'chimes', up(tones[int(s.rng.integers(3))], 1), bar, float(s.rng.integers(7)), 1,
                float(s.rng.uniform(.2, .34)), .22, float(s.rng.uniform(-.85, .85)), rev=.7)
        # the limping wheel: log drum in 2+2+3
        if bar > 4:
            v = .4 if quiet else .66
            for drum, beat, k, tune in (('slitlo', 0, 1., 0), ('slithi', 2, .72, -2), ('slitlo', 4, .85, 0),
                                        ('slithi', 5, .5, -2), ('slithi', 6, .62, -2)):
                s.d(W, drum, bar, beat, v * k, .8, -.3 if beat % 2 == 0 else .3, rev=.3, tune=tune)
            s.d(W, 'finger', bar, 3, v * .6, .65, .55)
        if not quiet:
            s.d(W, 'tomlo', bar, 0, .42, .75)
            s.n(W, 'bpizz', bass, bar, 0, 4, .56, 1.05, rev=.2)
            s.n(W, 'bpizz', m(bass) + 7, bar, 4, 3, .4, .9, rev=.2)
            for k, note in enumerate(tones):
                s.n(W, 'viola', note, bar, 0, 7, .26, .5, (-.6, 0, .6)[k], rev=.6, legato=1.03)
    # the sleepers: very soft voices
    for first in (1, 41):
        for bar in range(first, first + 8, 2):
            tones = A[A_FORM[bar - 1]][1].split()
            for inst, note, pan in (('alto-u', tones[1], -.6), ('sop-u', tones[2], .6)):
                s.n(W, inst, note, bar, 0, 14, .28, .55, pan, rev=.75, legato=1.02)

    # lead: bowed steel, the glass an octave over it
    def lead(start, texts, vel, glass=True):
        bars(s, W, 'psal', start, texts, vel, gain=1.15, pan=-.12, rev=.52, legato=1.04)
        if glass:
            bars(s, W, 'glass', start, texts, vel * .55, shift=12, gain=.17, pan=.45, rev=.65, legato=1.04)
    lead(9, A_A1, .66, False)
    lead(17, A_A2, .7)
    lead(25, A_B1, .74)
    # second time the sleepers wake and sing it, low
    bars(s, W, 'alto', 33, A_B1, .55, shift=-12, gain=.75, pan=-.3, rev=.55, legato=1.03)
    bars(s, W, 'ten', 33, A_B1, .5, shift=-12, gain=.55, pan=.3, rev=.55, legato=1.03)
    bars(s, W, 'glass', 33, A_B1, .42, gain=.55, pan=.4, rev=.7)
    for bar in range(33, 41):
        s.n(W, 'ch-b', up(A[A_FORM[bar - 1]][0]), bar, 0, 7, .4, .5, 0, rev=.55, legato=1.03)
    s.line(W, 'glass', 45, 'C#5:4 D5:10 | C#5:14', .4, gain=.9, rev=.7)
    lead(49, A_A1, .76)
    lead(57, A_A2, .8)
    bars(s, W, 'horn', 57, A_A2, .42, shift=-12, gain=.55, pan=.35, rev=.55, legato=1.03)
    # ---- danger: the flat second grinds against the drone
    for bar, name in enumerate(A_FORM, 1):
        s.n(D, 'trem', 'D3' if bar % 2 else 'C#3', bar, 0, 7, .42 + .03 * (bar % 4), .9, -.35, rev=.4, legato=1.05)
        s.n(D, 'trem', 'G#2', bar, 0, 7, .36, .75, .35, rev=.4, legato=1.05)
        for b in (0, 4):
            s.d(D, 'heart', bar, b, .74, 1.1)
            s.d(D, 'heart', bar, b + 1, .46, .9, tune=2)
        if bar % 2 == 0:
            s.d(D, 'brake', bar, 6, .4, .45, .65, rev=.55, tune=1)
        if bar % 8 == 7:
            s.d(D, 'scrape', bar, 0, .6, .5, -.6, rev=.7, tune=1)
    # ---- fight: iron
    for bar, name in enumerate(A_FORM, 1):
        bass, tones = A[name][0], A[name][1].split()
        s.d(F, 'boom', bar, 0, .9, 1.0)
        s.d(F, 'kick', bar, 4, .75, .85)
        s.d(F, 'tom', bar, 2, .7, .85, -.4)
        s.d(F, 'brake', bar, 4, .62, .42, .4, tune=1)
        s.claps(F, bar, 4, .62, .5, 2)
        for i in range(14):
            s.d(F, 'ka' if i % 4 else 'tek', bar, i * .5, (.66 if i in (0, 4, 8, 10, 12) else .36), .6,
                .5 if i % 2 else -.5)
        root = up(bass)
        for i, off in enumerate((0, 12, 1, 0, 7, 0, 1)):
            s.n(F, 'cello-s', root + off, bar, i, .7, .8 if i in (0, 2, 4) else .55, .85, .1, rev=.22)
        if bar % 2 == 1:
            for b, note in ((0, 'C#4'), (4, 'G#3')):
                s.n(F, 'shout', note, bar, b, 1.4, .7, .42, -.3, rev=.5)
                s.n(F, 'shout-b', note, bar, b, 1.2, .6, .3, .3, rev=.5)
        if bar % 8 == 0:
            for i in range(7):
                s.d(F, 'tom' if i % 2 else 'tomlo', bar, i, .45 + .08 * i, .95, -.6 + .2 * i)
    loop_out('aphelion', s, -18, rt=5.0, dark=7500, seed=41)


# ================================================================ PORT MERIDIAN, "Haul the Lamp"

P = {'Bbm': ('A#1', 'F3 A#3 C#4'), 'Db': ('C#2', 'F3 G#3 C#4'), 'Ebm': ('D#2', 'F#3 A#3 D#4'),
     'Gb': ('F#1', 'F#3 A#3 C#4'), 'F': ('F2', 'F3 A3 C4'), 'Ab': ('G#1', 'D#3 G#3 C4')}
CALL1 = ['F4:2 F4:1', 'G#4:2 F4:1', 'D#4:1 F4:1 C#4:1', 'A#3:3']
ANS1 = ['C#4:2 D#4:1', 'F4:2 F#4:1', 'F4:1 D#4:1 C4:1', 'A#3:3']
CALL2 = ['F4:2 A#4:1', 'G#4:2 F#4:1', 'F4:1 F#4:1 G#4:1', 'F4:3']
ANS2 = ['C#5:2 C5:1', 'A#4:2 G#4:1', 'F#4:1 F4:1 C4:1', 'A#3:3']
VERSE = 'Bbm Db Ebm Bbm Gb Db F Bbm Bbm Ab Db F Gb Ebm F Bbm'.split()
P_FORM = ['Bbm'] * 8 + VERSE + VERSE + VERSE + ['Bbm', 'Bbm', 'Gb', 'Gb', 'Ebm', 'Ebm', 'F', 'F'] + VERSE + VERSE
assert len(P_FORM) == 96


def port():
    s = Song(60 / 132, 3, 96, LAYERS, seed=47)
    W, D, F = LAYERS
    for bar, name in enumerate(P_FORM, 1):
        bass, tones = P[name][0], P[name][1].split()
        brk = 57 <= bar <= 64
        # stomp, the rope creaks, clap
        s.d(W, 'kick', bar, 0, .72 if bar > 4 else .5, 1.0, rev=.24)
        if bar > 4:
            s.claps(W, bar, 2, .56 if bar < 25 else .68, .55, 3 if bar < 41 else 5)
        if bar > 8:
            s.d(W, 'framem', bar, 1, .42, .9, -.4)
            if bar % 2 == 0:
                s.d(W, 'tumba', bar, 2.5, .5, .75, .4)
        # the sea, and a buoy bell
        if bar % 8 == 1:
            s.d(W, 'sea', bar, 0, .45, .14, -.5, rev=.3, loose=0)
            if bar < 90:
                s.d(W, 'sea', bar + 3, 1.5, .4, .12, .5, rev=.3, loose=0)
            s.n(W, 'chimes', 'F4', bar, 0, 3, .5, .6, .65, rev=.8)
            s.n(W, 'chimes', 'A#3', bar, 1.02, 3, .4, .6, .65, rev=.8)
        if not brk:
            s.n(W, 'bass', bass, bar, 0, 3, .36, .8, 0, legato=1.02)
            if bar > 8:
                s.n(W, 'piano', bass, bar, 0, 2, .42, .8, -.25, rev=.35, legato=1.3)
                s.n(W, 'piano', up(bass), bar, 0, 2, .4, .8, -.25, rev=.35, legato=1.3)
                s.n(W, 'cello', tones[0], bar, 0, 3, .3, .6, .45, rev=.45, legato=1.04)
                s.n(W, 'viola', tones[2], bar, 0, 3, .24, .45, -.45, rev=.45, legato=1.04)
    # intro: people breathing in together on the haul
    for bar in (3, 5, 7):
        for who, note, pan in (('bari', 'A#3', -.4), ('ten', 'F3', .4)):
            x = band.i_voice(who, 'in', .03)(m(note), 1.0, .6, s.rng)
            s.mix[W].add(x, s.at(bar, 2), .8, pan, rev=.55)
    for bar in range(5, 9):
        s.n(W, 'ch-b', 'A#2', bar, 0, 3, .3 + .05 * (bar - 5), .7, 0, rev=.55, legato=1.04)

    def verse(start, *, caller, many, horn=False):
        v = .7
        for phrase, call, answer in ((0, CALL1, ANS1), (8, CALL2, ANS2)):
            b = start + phrase
            bars(s, W, caller, b, call, v, gain=.95, pan=.05, rev=.5, legato=.98)
            bars(s, W, 'piano', b, call, .34, gain=.7, pan=.2, rev=.4)
            # the answer: everyone, in harmony
            bars(s, W, 'ten', b + 4, answer, v, gain=.7, pan=-.25, rev=.45, legato=1.02)
            bars(s, W, 'bari', b + 4, answer, v, shift=-12 if phrase == 0 else 0, gain=.62, pan=.3, rev=.45,
                 legato=1.02)
            if many:
                bars(s, W, 'alto', b + 4, answer, .55, gain=.55, pan=-.55, rev=.5, legato=1.02)
                bars(s, W, 'sop', b + 4, answer, .5, shift=12, gain=.45, pan=.55, rev=.55, legato=1.02)
            for bar in range(b + 4, b + 8):
                bass, tones = P[P_FORM[bar - 1]][0], P[P_FORM[bar - 1]][1].split()
                s.n(W, 'ch-b', up(bass), bar, 0, 3, .5, .55, 0, rev=.5, legato=1.04)
                s.n(W, 'ch-t', tones[1], bar, 0, 3, .4, .34, .6, rev=.55, legato=1.04)
                if many:
                    s.n(W, 'ch-a', tones[2], bar, 0, 3, .4, .34, -.6, rev=.55, legato=1.04)
                    s.n(W, 'bone', tones[0], bar, 0, 3, .34, .4, .2, rev=.45, legato=1.02)
        if horn:
            for bar in range(start, start + 16):
                tones = P[P_FORM[bar - 1]][1].split()
                s.n(W, 'horn', tones[1 + (bar % 4 == 3)], bar, 0, 3, .46, .6, .4, rev=.55, legato=1.03)

    verse(9, caller='ten', many=False)
    verse(25, caller='shout', many=True)
    verse(41, caller='sop', many=True, horn=True)
    # break: stomps, breath, and one low voice
    s.line(W, 'basv', 57, 'A#2:6 | F#2:6 | D#3:6 | F2:6', .6, gain=1.1, rev=.6, legato=1.02)
    for bar in (58, 60, 62, 63, 64):
        for who, note, pan in (('bari', 'A#3', -.4), ('alto', 'F4', .4)):
            x = band.i_voice(who, 'in', .03)(m(note), .8, .7, s.rng)
            s.mix[W].add(x, s.at(bar, 2), 1.0, pan, rev=.55)
    s.d(W, 'swell', 62, 0, .7, .9, rev=.4)
    verse(65, caller='shout', many=True, horn=True)
    verse(81, caller='ten', many=True)
    bars(s, W, 'sop', 81, CALL1, .55, shift=12, gain=.5, pan=.4, rev=.6)
    bars(s, W, 'sop', 89, CALL2, .55, gain=.6, pan=.4, rev=.6)
    # ---- danger: the swell underneath, the drums rolling in from the sea
    for bar, name in enumerate(P_FORM, 1):
        bass = P[name][0]
        s.n(D, 'trem', up(bass), bar, 0, 3, .46, .9, -.3, rev=.35, legato=1.05)
        for b in range(3):
            s.n(D, 'bpizz', m(bass) + (12 if b == 2 else 0), bar, b, 1, .6 if b == 0 else .42, 1.0, rev=.2)
        s.d(D, 'heart', bar, 0, .76, 1.1)
        s.d(D, 'heart', bar, .66, .48, .9, tune=2)
        if bar % 4 == 0:
            for i in range(9):
                s.d(D, 'boom', bar, i / 3, .25 + .05 * i, .5, rev=.35)
        if bar % 8 == 1:
            s.d(D, 'gong', bar, 0, .55, .55, .3, rev=.5, tune=-3)
    # ---- fight: the whole quay
    for bar, name in enumerate(P_FORM, 1):
        bass, tones = P[name][0], P[name][1].split()
        s.d(F, 'boom', bar, 0, .9, 1.0)
        s.d(F, 'frame', bar, 2, .85, 1.0, .25)
        s.pattern(F, 'conga', bar, '.x.x.o', .75, gain=.85, pan=-.5)
        s.pattern(F, 'dum', bar, 'x..o.x', .8, gain=.75, pan=.5)
        s.pattern(F, 'tek', bar, '.oxo.o', .62, gain=.55, pan=.3)
        s.claps(F, bar, 1, .45, .5, 2)
        for i in range(6):
            s.n(F, 'cello-s', up(bass) + (7 if i in (3, 5) else 0), bar, i * .5, .45, .76 if i % 2 == 0 else .5,
                .8, -.2, rev=.2)
        if bar % 2 == 1:
            for k, note in enumerate(tones):
                s.n(F, 'bone', note, bar, 0, .6, .72, .42, (-.4, 0, .4)[k], rev=.4)
        if bar % 4 == 0:
            for inst, note, pan in (('shout', 'F4', -.5), ('shout-b', 'A#3', .5)):
                s.n(F, inst, note, bar, 2, 1, .82, .5, pan, rev=.5)
            for i in range(6):
                s.d(F, 'tom' if i < 3 else 'tomlo', bar, 1.5 + i * .25, .45 + .09 * i, .85, -.5 + .2 * i)
    loop_out('port', s, -18, rt=3.6, dark=4600, seed=53)


if __name__ == '__main__':
    {'rain': rain, 'aphelion': aphelion, 'port': port}[sys.argv[1]]()
