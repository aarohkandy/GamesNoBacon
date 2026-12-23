"""CARRY IT HOME, the main piece. D minor, 4/4, 84. A heartbeat you can tap (LUB-dub . boom CLAP) and a
tune that leaps a fifth like a lamp being lifted. It is heard only in scraps until the city is lit (bar 49).

    python3 main.py linear    the whole piece, 71 bars
    python3 main.py players   the same band as eight looping stems, one player per lit street
"""
import sys

import band
from band import Song, m

BPM = 84
UNIT = 60 / BPM

THEME = ['D4:1.5 A4:1.5 G4:.5 F4:.5',
         'G4:1 E4:.5 F4:.5 D4:2',
         'D4:1.5 A4:1.5 C5:.5 A4:.5',
         'A#4:1.5 A4:.5 G4:2',
         'F4:1.5 G4:.5 A4:1 D5:1',
         'C5:1.5 A#4:.5 A4:2',
         'A#4:.75 A4:.75 G4:.5 F4:1 E4:1',
         'D4:4']
UNDER = ['A3:1.5 F4:1.5 E4:.5 D4:.5',       # the second voice, mostly in thirds below
         'E4:1 C4:.5 D4:.5 A3:2',
         'A3:1.5 F4:1.5 A4:.5 F4:.5',
         'G4:1.5 F4:.5 D4:2',
         'D4:1.5 E4:.5 F4:1 A4:1',
         'A4:1.5 G4:.5 F4:2',
         'G4:.75 F4:.75 D4:.5 D4:1 C#4:1',
         'A3:4']
ABOVE = ['A5:4', 'G5:2 F5:2', 'F5:2 A5:2', 'G5:4', 'A5:4', 'A5:2 F5:2', 'G5:2 E5:2', 'F5:4']
COUNTER = ['F3:2 E3:2', 'E3:2 F3:2', 'A3:2 C4:2', 'D4:2 A#3:2', 'D4:3 F4:1', 'A3:2 C4:2', 'D4:2 C#4:2',
           'D4:1 A3:1 F3:1 A3:1']

# chords: name -> (bass, fifth, then tenor, alto, soprano tones)
CH = {'Dm': ('D2', 'A2', 'F3', 'A3', 'D4'), 'C': ('C2', 'G2', 'E3', 'G3', 'C4'),
      'F': ('F2', 'C3', 'F3', 'A3', 'C4'), 'Gm': ('G1', 'D2', 'G3', 'A#3', 'D4'),
      'Bb': ('A#1', 'F2', 'F3', 'A3', 'D4'), 'A': ('A1', 'E2', 'E3', 'A3', 'C#4'),
      'Am': ('A1', 'E2', 'E3', 'G3', 'C4'), 'Asus': ('A1', 'E2', 'E3', 'A3', 'D4'),
      'D': ('D2', 'A2', 'F#3', 'A3', 'D4')}
PROG = ['Dm', 'C Dm', 'Dm F', 'Gm', 'Bb', 'F', 'Gm A', 'Dm']


def chords(k):
    """(beat, length, chord) for theme bar k."""
    names = PROG[k % 8].split()
    return [(i * 4 / len(names), 4 / len(names), CH[n]) for i, n in enumerate(names)]


def up(note, octaves=1):
    return m(note) + 12 * octaves


# ------------------------------------------------------------ the players

def heart(s, L, bar, vel=.7, fast=False):
    for b in (0, 2) if fast else (0,):
        s.d(L, 'heart', bar, b, vel, 1.25, rev=.14)
        s.d(L, 'heart', bar, b + .48, vel * .62, 1.0, rev=.14, tune=2.5)


def hands(s, L, bar, vel=.75, ghosts=True, clap=0):
    s.d(L, 'frame', bar, 1.5, vel, 1.1, -.25)
    s.d(L, 'framem', bar, 2.75, vel * .5, .9, -.25)
    s.d(L, 'tak', bar, 3.5, vel * .65, .8, .3)
    if bar % 2 == 0:
        s.d(L, 'tak', bar, 3.75, vel * .45, .7, .3)
    if ghosts:
        for b in (.75, 1.25, 2.25, 3.25):
            s.d(L, 'finger', bar, b, vel * .42, .7, .35)
    if clap:
        s.claps(L, bar, 2, clap, .62)


def kit_full(s, L, bar, vel=.8, fill=False):
    s.d(L, 'boom', bar, 0, vel * .85, 1.0)
    s.d(L, 'boom', bar, 1.5, vel * .6, .7)
    s.pattern(L, 'dum', bar, 'x.....o...x.....', vel * .8, gain=.8, pan=-.4)
    s.pattern(L, 'tek', bar, '...o.x.......o.x', vel * .75, gain=.55, pan=.45)
    for i in range(8):
        s.d(L, 'shake' if i % 2 else 'shake2', bar, i * .5, vel * (.55 if i % 2 else .38), .38, .6)
    if fill:
        for i in range(8):
            s.d(L, 'tom' if i < 4 else 'tomlo', bar, 2 + i * .25, .4 + .075 * i, .85, -.4 + .11 * i)


def bass_pizz(s, L, bar, k, vel=.6, cellos=True):
    for beat, length, ch in chords(k):
        if length == 4:
            for b, dur, note in ((0, 1.5, m(ch[0])), (1.5, 1.5, m(ch[1])), (3, 1, m(ch[0]) + 12)):
                s.n(L, 'bpizz', note, bar, b, dur, vel, 1.15, -.1, rev=.12)
                if cellos:
                    s.n(L, 'cpizz', note + 12, bar, b, dur, vel * .7, .5, .25)
        else:
            s.n(L, 'bpizz', ch[0], bar, beat, 1.5, vel, 1.15, -.1, rev=.12)
            s.n(L, 'bpizz', ch[1], bar, beat + 1.5, .5, vel * .7, 1.0, -.1, rev=.12)


def mbira_figure(s, L, bar, k, vel=.55):
    for beat, b, note in _mb(k):
        s.n(L, 'mbira', note, bar, beat, b, vel, .72, .45 if int(beat * 2) % 2 else -.45, rev=.34, legato=1.4)


def _mb(k):
    out = []
    for i, beat in enumerate((0, .75, 1.5, 2, 2.75, 3.5)):
        ch = next(c for b, length, c in chords(k) if b <= beat < b + length)
        root, fifth, a, b_, top = (m(x) for x in ch)
        note = (top, b_ + 12, a + 12, b_ + 12, top + 12, a + 12)[i]
        out.append((beat, .75 if beat in (0, .75, 2, 2.75) else .5, note))
    return out


def strings(s, L, bar, k, vel=.45, counter=True, pads=True):
    if pads:
        for beat, length, ch in chords(k):
            s.n(L, 'viola', ch[3], bar, beat, length, vel * .8, .55, -.45, rev=.4, legato=1.02)
            s.n(L, 'viola', ch[4], bar, beat, length, vel * .7, .45, -.3, rev=.4, legato=1.02)
            s.n(L, 'bass', ch[0], bar, beat, length, vel, .7, 0, rev=.2, legato=1.0)
    if counter:
        s.line(L, 'cello', bar, COUNTER[k % 8], vel * 1.2, gain=1.1, pan=.35, rev=.32, legato=1.03)


def choir(s, L, bar, k, vel=.45, vowel_gain=1.):
    for beat, length, ch in chords(k):
        for inst, note, pan in (('ch-b', up(ch[0]), 0), ('ch-t', m(ch[2]), .5), ('ch-a', up(ch[3]), -.5),
                                ('ch-s', up(ch[4]), .2)):
            s.n(L, inst, note, bar, beat, length, vel, .55 * vowel_gain, pan, rev=.45, legato=1.04)


def piano_left(s, L, bar, k, vel=.35):
    for beat, length, ch in chords(k):
        if length == 4:
            for b, note in ((0, up(ch[0])), (1.5, up(ch[1])), (3, m(ch[4]))):
                s.n(L, 'piano', note, bar, b, 1.4, vel, 1.0, -.3, rev=.3)
        else:
            s.n(L, 'piano', up(ch[0]), bar, beat, 2, vel, .7, -.3, rev=.3)
            s.n(L, 'piano', ch[2], bar, beat + 1.5, .5, vel * .8, .55, -.3, rev=.3)


def tune(s, L, bar, k, vel=.7, *, voices=True, piano=True, sax=False, under=False, above=False):
    """The whole melody."""
    text = THEME[k % 8]
    if voices:
        s.line(L, 'sop', bar, text, vel, shift=12, gain=.6, pan=-.15, rev=.38, legato=1.02)
        s.line(L, 'ten', bar, text, vel, gain=.6, pan=.2, rev=.34, legato=1.02)
    if piano:
        s.line(L, 'piano', bar, text, vel, gain=.85, pan=.05, rev=.3)
        s.line(L, 'piano', bar, text, vel * .8, shift=12, gain=.55, pan=.15, rev=.34)
    if sax:
        s.line(L, 'sax', bar, text, vel * .9, gain=.6, pan=.45, rev=.3)
    if under:
        s.line(L, 'alto', bar, UNDER[k % 8], vel * .8, gain=.6, pan=-.45, rev=.4, legato=1.02)
    if above:
        s.line(L, 'sop-u', bar, ABOVE[k % 8], vel * .6, gain=.45, pan=.5, rev=.55, legato=1.02)


def breathe(s, L, bar, beat, vel=.55, who='alto'):
    x = band.i_voice(who, 'in', .02)(m('C4') if who != 'bari' else m('D3'), 1.3, vel, s.rng)
    s.mix[L].add(x, s.at(bar, beat), 1.1, .1, rev=.5)


# ------------------------------------------------------------ the piece

def linear():
    s = Song(UNIT, 4, 71, seed=5, swing=.02)
    L = 'all'
    # I. one heartbeat in the dark (1-8)
    for bar in range(1, 9):
        heart(s, L, bar, .42 + .025 * bar)
    breathe(s, L, 2, 2.2, .6)
    s.line(L, 'piano', 3, 'D4:1.5 A4:2.5', .42, gain=1.1, rev=.5, legato=1.4)
    s.line(L, 'piano', 5, THEME[0], .48, gain=1.1, rev=.45)
    s.line(L, 'piano', 7, 'D4:1.5 A4:1.5 C5:1', .5, gain=1.1, rev=.45, legato=1.3)
    s.n(L, 'bass', 'D2', 5, 0, 15.5, .3, .9, rev=.3)
    breathe(s, L, 8, 2.4, .5, 'bari')
    # II. the first window (9-16): a hand on a skin
    for bar in range(9, 17):
        heart(s, L, bar, .66)
        hands(s, L, bar, .55 + .02 * (bar - 9), ghosts=bar > 12)
    s.line(L, 'piano', 9, THEME[0], .55, gain=1.1)
    s.line(L, 'piano', 10, THEME[1], .5, gain=1.1)
    s.line(L, 'piano', 11, 'D2+A2+F3:4', .34, gain=.8, legato=1.1)
    s.line(L, 'piano', 13, THEME[4], .56, gain=1.1)
    s.line(L, 'piano', 14, THEME[5], .52, gain=1.1)
    s.line(L, 'piano', 15, 'G2+D3+A#3:2 A2+E3+C#4:2', .36, gain=.8, legato=1.1)
    for i in range(6):
        s.d(L, 'tak', 16, 2.5 + i * .25, .35 + .09 * i, .9, .2)
    # III. second street (17-24): a bass walks in, people clap
    for bar in range(17, 25):
        k = bar - 17
        heart(s, L, bar, .68)
        hands(s, L, bar, .68, clap=.5)
        bass_pizz(s, L, bar, k, .58, cellos=bar > 20)
        if k < 4:
            s.line(L, 'piano', bar, THEME[k], .62, gain=1.05)
        else:
            piano_left(s, L, bar, k, .4)
            mbira_figure(s, L, bar, k, .5)
    # IV. third street (25-32): one woman sings it, and cannot finish
    for bar in range(25, 33):
        k = bar - 25
        heart(s, L, bar, .66)
        hands(s, L, bar, .62, clap=.45)
        bass_pizz(s, L, bar, k, .55)
        mbira_figure(s, L, bar, k, .48)
        strings(s, L, bar, k, .42, counter=k >= 2, pads=k >= 4)
        piano_left(s, L, bar, k, .3)
    for k, bar in ((0, 25), (1, 26), (2, 27), (3, 28), (4, 29)):
        s.line(L, 'alto-u', bar, THEME[k], .62, gain=1.05, pan=-.1, rev=.45, legato=1.02)
    s.line(L, 'alto-u', 30, 'C5:1.5 A#4:2.5', .55, gain=1.0, pan=-.1, rev=.5)
    for b in (0, 1, 2, 3):
        s.d(L, 'tomlo', 32, b, .4 + .12 * b, .9, -.2)
    # V. the dark bites back (33-40)
    s.n(L, 'didge', 'D2', 33, 0, 14, .46, .55, rev=.3)
    s.n(L, 'didge', 'D2', 37, 0, 11, .6, .65, rev=.3)
    for bar in range(33, 40):
        k = bar - 33
        heart(s, L, bar, .5 + .03 * k, fast=True)
        top = 'D#3' if bar % 2 == 0 else 'D3'
        s.n(L, 'trem', top, bar, 0, 4, .36 + .05 * k, .62, .35, legato=1.05)
        s.n(L, 'trem', 'A2', bar, 0, 4, .36 + .04 * k, .5, -.35, legato=1.05)
        s.n(L, 'basv', 'D3' if bar % 2 else 'D#3', bar, 0, 3.6, .4 + .06 * k, .5, -.2, rev=.45)
        if bar >= 35:
            s.n(L, 'bari', 'A3' if bar % 2 else 'A#3', bar, 0, 3.6, .35 + .06 * k, .42, .3, rev=.45)
        if bar >= 37:
            s.d(L, 'boom', bar, 0, .5 + .1 * (bar - 37), .65)
            for i in range(16):
                accent = 1. if i % 3 == 0 else .55
                s.d(L, 'dum' if i % 3 == 0 else 'ka', bar, i * .25, (.3 + .13 * (bar - 37)) * accent, .65,
                    -.4 if i % 2 else .4)
    for bar in (34, 36, 38):
        s.d(L, 'scrape', bar, 1, .55, .5, .5, rev=.6, tune=-5)
    for i in range(16):
        s.d(L, 'tom' if i % 2 else 'tomlo', 39, i * .25, .35 + .042 * i, 1.0, -.5 + i / 15)
    s.d(L, 'swell', 39, 1.2, .8, 1.0, rev=.3)
    s.d(L, 'boom', 40, 0, .9, 1.1, rev=.5)
    s.d(L, 'gongs', 40, 0, .7, .7, rev=.5, tune=-3)
    breathe(s, L, 40, 2.3, .85, 'alto')
    # VI. every street (41-48)
    sop = 'D5:3 C5:1 | E5:3 D5:1 | C5:2 E5:2 | F5:3 E5:.5 D5:.5 | D5:3 F5:1 | G5:2.5 E5:1.5 | E5:2 D5:2 | C#5:4'
    s.line(L, 'sop', 41, sop, .66, gain=.85, pan=-.2, rev=.45, legato=1.03)
    s.line(L, 'alto', 41, 'A#4:4 | C5:2 G4:2 | A4:4 | A4:4 | A#4:4 | C5:4 | A4:4 | A4:4', .55, gain=.55, pan=.35, rev=.45, legato=1.03)
    s.line(L, 'ten', 41, 'F4:4 | G4:4 | E4:4 | F4:4 | F4:4 | G4:4 | D4:4 | C#4:4', .55, gain=.55, pan=-.4, rev=.45, legato=1.03)
    s.line(L, 'basv', 41, 'A#2:4 | C3:4 | A2:4 | D3:4 | A#2:4 | C3:4 | A2:4 | A2:4', .6, gain=.6, pan=.1, rev=.4, legato=1.03)
    for i, name in enumerate(('Bb', 'C', 'Am', 'Dm', 'Bb', 'C', 'Asus', 'A')):
        bar, ch = 41 + i, CH[name]
        s.n(L, 'bass', ch[0], bar, 0, 4, .55, .85, legato=1.02)
        s.n(L, 'cello', ch[1], bar, 0, 4, .5, .6, .3, legato=1.02)
        for j, b in enumerate((0, .75, 1.5, 2, 2.75, 3.5)):
            s.n(L, 'piano', (up(ch[2]), up(ch[3]), up(ch[4]), up(ch[2]), up(ch[3]), up(ch[4]))[j], bar, b, .7,
                .32 + .03 * i, .55, -.3 + .12 * j, rev=.35, legato=1.3)
        s.d(L, 'frame', bar, 0, .55 + .05 * i, 1.0, -.3)
        s.d(L, 'tomlo', bar, 2, .45 + .06 * i, 1.0, .3)
        if i >= 4:
            s.d(L, 'tom', bar, 2.75, .4 + .06 * i, .8, -.3)
            s.d(L, 'tom', bar, 3.5, .45 + .06 * i, .8, .3)
            heart(s, L, bar, .6)
    s.d(L, 'swell4', 47, 0, .8, 1.0, rev=.3)
    for i in range(8):
        s.d(L, 'dum', 48, 2 + i * .25, .4 + .08 * i, 1.0, -.3 + .08 * i)
    # VII. the city lit (49-64): the tune, whole, by everybody
    s.d(L, 'crash', 49, 0, .8, .8, rev=.4)
    for bar in range(49, 65):
        k = bar - 49
        second = k >= 8
        heart(s, L, bar, .75)
        kit_full(s, L, bar, .78 if not second else .9, fill=k % 8 == 7)
        hands(s, L, bar, .8, ghosts=False, clap=.75 if not second else .85)
        if second:
            s.claps(L, bar, 0 + 3, .5, .45, 2)
            s.d(L, 'tumba', bar, 3, .6, .7, -.5)
        bass_pizz(s, L, bar, k, .7, cellos=False)
        strings(s, L, bar, k, .62, pads=True)
        choir(s, L, bar, k, .56 if not second else .68, 1.25)
        mbira_figure(s, L, bar, k, .5)
        piano_left(s, L, bar, k, .42)
        tune(s, L, bar, k, .72 if not second else .82, sax=second, under=second, above=second)
        if second:
            if k % 2 == 0:
                s.n(L, 'chimes', up(chords(k)[0][2][4], 1), bar, 0, 4, .7, .5, .4, rev=.5)
            s.line(L, 'horn', bar, COUNTER[k % 8], .6, gain=.55, pan=-.35, legato=1.02)
    # VIII. home (65-71)
    s.d(L, 'boom', 65, 0, .9, 1.3, rev=.45)
    s.d(L, 'gongs', 65, 0, .5, .55, rev=.5)
    for inst, note, pan in (('ch-b', 'D3', 0), ('ch-t', 'A3', .5), ('ch-a', 'F4', -.5), ('ch-s', 'D5', .2)):
        s.n(L, inst, note, 65, 0, 3.8, .55, .45, pan, rev=.55)
    s.line(L, 'piano', 65, 'r:4 | ' + THEME[6] + ' | D4:4', .46, gain=1.15, rev=.5, legato=1.25)
    for bar in (66, 67, 68):
        heart(s, L, bar, .55)
    for inst, note, pan in (('ch-b', 'D3', 0), ('ch-t', 'A3', .5), ('ch-a', 'F#4', -.5), ('ch-s', 'D5', .2)):
        s.n(L, inst, note, 68, 0, 9, .34, .5, pan, rev=.6)
    s.line(L, 'sop-u', 68, 'r:2 A4:2 | D5:6', .4, gain=.7, rev=.6)
    s.line(L, 'piano', 68, 'D2+A2:4 | F#4:1.5 A4:1.5 D5:1', .34, gain=1., rev=.55, legato=2)
    s.n(L, 'bass', 'D2', 68, 0, 10, .34, .9)
    heart(s, L, 70, .5)
    heart(s, L, 71, .42)
    band.finish('px-main', s, {'all': 'main'}, -18, loop=False, rt=2.8, rate={'all': '96k'}, pad=0)


def players():
    """16 bars, looping: the theme twice. Each stem is one more player; only the last completes the tune."""
    layers = ('heart', 'piano', 'hands', 'bass', 'mbira', 'strings', 'voices', 'tune')
    s = Song(UNIT, 4, 16, layers, seed=9, swing=.02)
    for bar in range(1, 17):
        k = bar - 1
        heart(s, 'heart', bar, .7)
        if k % 2 == 0:
            s.n('heart', 'bass', chords(k)[0][2][0], bar, 0, 7.6, .26, .8)
        hands(s, 'hands', bar, .9, clap=.62)
        bass_pizz(s, 'bass', bar, k, .62)
        mbira_figure(s, 'mbira', bar, k, .55)
        strings(s, 'strings', bar, k, .46)
        choir(s, 'voices', bar, k, .5, 1.3)
        tune(s, 'tune', bar, k, .72, above=k >= 8, under=k >= 8)
        kit_full(s, 'tune', bar, .6, fill=k % 8 == 7)
        piano_left(s, 'piano', bar, k, .3)
    # the piano remembers only how it starts
    for bar, text in ((1, 'D4:1.5 A4:2.5'), (5, 'F4:1.5 G4:2.5'), (9, 'D4:1.5 A4:1.5 G4:1'), (13, 'F4:1.5 G4:.5 A4:2')):
        s.line('piano', 'piano', bar, text, .56, gain=1.5, rev=.45, legato=1.3)
    band.finish('px-players', s, {l: 'main-' + l for l in layers}, -17, rt=2.6,
                rate={l: '56k' for l in layers})


if __name__ == '__main__':
    {'linear': linear, 'players': players}[sys.argv[1]]()
