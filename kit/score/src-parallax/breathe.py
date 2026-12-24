"""Rain, aphelion and port written again so that they breathe. places.py wrote the first versions; its chords,
tunes and grids are used here, so loop lengths, bar lines and the players' hand notes are unchanged.

    walk    stops: a third of the bars or more have nothing but a drop or a knock. In rain and aphelion the
            phrases and rests are all different lengths, so there is nothing to count; port is still even
    danger  low (under about 500 Hz), uneven, never on every beat
    fight   an octave or two higher, driven, on the grid
    no note is written longer than 4 s, and nothing hums underneath

    python3 breathe.py rain|aphelion|port      one piece (out/px-<name>)
"""
import sys

import three  # registers the extra players and gives finish(), which leaves 1-4 kHz to the voices
import places as P
from band import Song, m

W, D, F = three.LAYERS
up = P.up
ORDER = ((0, 1, 2, 3), (2, 0, 3, 1), (1, 3, 0, 2), (3, 2, 1, 0))


def held_longest(song):
    """Longest written note of each layer in seconds (drums ring for under 3 s after trimming)."""
    song.long = {layer: 0. for layer in three.LAYERS}
    write = song.n

    def n(layer, inst, note, bar, beat, dur, vel, gain=1., pan=0., rev=.28, legato=.96):
        song.long[layer] = max(song.long[layer], dur * song.unit * legato)
        write(layer, inst, note, bar, beat, dur, vel, gain, pan, rev, legato)
    song.n = n
    return song


def check(song, name):
    print(name, 'longest written note:', ' '.join('%s %.1f s' % kv for kv in song.long.items()))
    assert max(song.long.values()) <= 8., song.long


# ================================================================ RAIN, "Orchid Row"
# One tenor saxophone low in its range, brushes, single drops of piano. It plays, and listens, never for the same number of bars.

LOW = ['G3:2 B3:1 E4:2 D4:1', 'B3:3 r:1 G3:1 B3:1', 'C#4:2 E4:1 E4:2 A4:1', 'F#4:4 r:2',
       'B4:2 A4:1 G4:2 D4:1', 'F#4:2 E4:1 D4:3', 'E4:1 D4:1 C#4:1 A3:2 G3:1', 'B3:4 r:2']

# (who plays, [(line, chord) a bar], bars of rest after it). No two turns are the same shape, so there is nothing
# to count: 5 on 4 off, 3 on 5 off, 6 on 4 off, 2 on 3 off, 4 on 6 off, 6 on 3 off, 3 on 4 off, 4 on 2 off.
def turns():
    a1, b1, a2 = (list(zip(lines, chords)) for lines, chords in
                  ((P.R_A1, P.R_A1c), (P.R_B1, P.R_B1c), (P.R_A2, P.R_A2c)))
    two = list(zip(zip(P.R_A1, LOW), P.R_A1c))
    return (('sax', a1[0:4] + [a1[3]], 4), ('sax', a1[5:8], 5), ('women', b1[0:6], 4), ('women', b1[6:8], 3),
            ('piano', a2[0:4], 6), ('piano', a2[4:8] + a1[6:8], 3), ('two', two[0:3], 4), ('two', two[4:8], 2))


def rain_form():
    form = []
    for who, bars, rest in turns():
        form += [chord for line, chord in bars] + ['Em', 'C', 'Am', 'B7', 'Em', 'B7'][:rest]
    assert len(form) == 64, len(form)
    return form


def rain():
    s = held_longest(Song(1 / 3, 6, 64, three.LAYERS, seed=121))
    form = rain_form()
    sax = dict(gain=1.15, pan=.08, rev=.34, legato=1.0)

    def backing(bar, brushes=True):
        bass, tones = P.R[form[bar - 1]][0], P.R[form[bar - 1]][1].split()
        s.n(W, 'bpizz', bass, bar, 0, 3, .55, 1.1, -.1, rev=.14)
        s.n(W, 'bpizz', m(bass) + 7, bar, 3, 2, .4, .95, -.1, rev=.14)
        if brushes:
            s.d(W, 'brush', bar, 2, .42, .8, .3, rev=.25)
            s.d(W, 'brush', bar, 5, .34, .8, .3, rev=.25)
            s.d(W, 'cajon', bar, 0, .4, .8, -.2)
        note = up(tones[int(s.rng.integers(1, 4))], 1)
        s.n(W, 'piano', note, bar, float(s.rng.choice((1, 2, 4))), 1.5, float(s.rng.uniform(.16, .28)), .65,
            float(s.rng.uniform(-.6, .6)), rev=.4)

    start = 1
    for turn, (who, bars, rest) in enumerate(turns()):
        for i, (line, chord) in enumerate(bars):
            bar = start + i
            if who == 'sax':            # the saxophone alone under an awning
                backing(bar)
                if turn == 0 and i == 4:        # the piano says the last of it back
                    three.bars(s, W, 'piano', bar, [line], .34, gain=1.1, rev=.45, legato=1.1)
                else:
                    three.bars(s, W, 'sax', bar, [line], .6, shift=-12, **sax)
            elif who == 'women':        # it lifts, and two women hold one soft note behind it
                three.bars(s, W, 'sax', bar, [line], .66, shift=-12, **sax)
                backing(bar, brushes=i % 2 == 0)
                if i % 2 == 0:
                    tones = P.R[chord][1].split()
                    s.n(W, 'ch-a', tones[1], bar, 0, 9 if i + 1 < len(bars) else 5, .28, .4, -.5, rev=.45,
                        legato=1.0)
            elif who == 'piano':        # the piano remembers the tune over a heart; the last two bars the sax
                if i < 4:
                    three.bars(s, W, 'piano', bar, [line], .42, gain=1.25, rev=.45, legato=1.1)
                else:
                    three.bars(s, W, 'sax', bar, [line], .55, shift=-12, **sax)
                s.d(W, 'heart', bar, 0, .46, .9)
                s.d(W, 'heart', bar, 1, .3, .8, tune=2)
            else:                       # two saxophones, the second a third below
                high, under = line
                three.bars(s, W, 'sax', bar, [high], .7, shift=-12, **sax)
                three.bars(s, W, 'sax', bar, [under], .46, shift=-12, gain=.65, pan=-.45, rev=.4)
                backing(bar)
                s.n(W, 'cello', P.R[chord][1].split()[0], bar, 0, 5, .3, .55, -.45, rev=.35, legato=1.0)
        start += len(bars)
        # in the rest: one drop of water off the awning
        tones = P.R[form[start]][1].split()
        s.n(W, 'piano', up(tones[2], 1), start + 1, 4, 1, .13, .5, .5 if turn % 2 else -.5, rev=.4)
        start += rest
    # ---- danger: something is in the street. Under 500 Hz, uneven, with holes in it
    for bar, name in enumerate(form, 1):
        bass = P.R[name][0]
        turn16 = (bar - 1) // 16
        cell = ORDER[turn16][(bar - 1) % 4]
        bass = m(bass) + (7 if turn16 % 2 else 0)
        if cell == 0:       # a low bowed swell that dies before the third bar
            s.n(D, 'trem', bass + 12, bar, 0, 9, .5, 1.0, -.3, rev=.25, legato=1.0)
        if cell == 2:
            s.n(D, 'trem', bass + 13, bar, 3, 5, .34, .8, .3, rev=.25, legato=1.0)
        for beat, v in (((0, .62), (4.5, .4)), ((2.5, .5),), ((0, .55), (1, .38), (5, .45)), ())[cell]:
            s.n(D, 'bpizz', bass, bar, beat, 1, v, 1.15, -.15, rev=.2)
        if cell in (1, 3):
            s.d(D, 'heart', bar, 0, .72, 1.1)
            s.d(D, 'heart', bar, .8, .46, .9, tune=2)
        if cell in (2, 3):
            s.d(D, 'framem', bar, 3.5 if cell == 2 else 1.5, .4, .6, .45, rev=.3, tune=-6)
    # ---- fight: three against two, on the grid, an octave and more above the danger
    for bar, name in enumerate(form, 1):
        bass, tones = P.R[name][0], P.R[name][1].split()
        turn = bar % 4 == 0
        s.d(F, 'kick', bar, 0, .85, .9)
        s.d(F, 'kick', bar, 3, .7, .9)
        s.pattern(F, 'cajon', bar, 'xoxxox', .62, gain=.75, pan=-.3)
        s.pattern(F, 'dum', bar, 'x..x.o' if not turn else 'x.xx.x', .75, gain=.8, pan=-.45)
        s.pattern(F, 'tek', bar, '..x.o...x.oo' if bar % 2 else '.o..x..o..x.', .6, gain=.5, pan=.45)
        root = up(bass, 2)
        climb = ((0, 0, 7, 7, 12, 10), (0, 12, 7, 0, 10, 7), (12, 10, 7, 7, 3, 0), (0, 0, 3, 7, 10, 12))
        for i, off in enumerate(climb[(bar - 1) // 8 % 4]):                  # pairs: three in the bar
            s.n(F, 'cello-s', root + off, bar, i, .7, .8 if i % 2 == 0 else .52, .8, .25, rev=.15)
        if bar % 2 == 0:
            s.line(F, 'sax', bar, 'r:2 %s:1 r:1 %s:1.5 r:.5' % (tones[0], tones[2]), .7, gain=.75, pan=-.1,
                   rev=.25, legato=.8)
        if bar % 2:
            s.n(F, 'shout-b', tones[0], bar, 4, 1, .7, .4, .4, rev=.3)
        if turn:
            for i in range(6):
                s.d(F, 'tom' if i < 3 else 'tomlo', bar, 3 + i * .5, .45 + .09 * i, .8, -.5 + .2 * i)
    check(s, 'rain')
    three.finish('rain', s, (-21, -25, -22.5), rt=1.5, dark=5600, seed=31, cut=(.75, .3, .5), mud=.1)


# ================================================================ APHELION, "Dead Turbine"
# A wheel in 2+2+3 that starts, stalls and starts again; bowed steel sings, then the room is empty.

def aphelion():
    s = held_longest(Song(60 / 210, 7, 64, three.LAYERS, seed=133))
    # who sings, which bars of which tune, and the rest after: 4+4, 5+5, 3+4, 5+3, 2+4, 6+5, 3+3, 3+5
    turns = (('psal', P.A_A1, P.A_A1c, 0, 4, 4), ('psal', P.A_A1, P.A_A1c, 4, 9, 5),
             ('sleepers', P.A_B1, P.A_Bc, 0, 3, 4), ('sleepers', P.A_B1, P.A_Bc, 3, 8, 3),
             ('psal', P.A_A2, P.A_A2c, 0, 2, 4), ('psal', P.A_A2, P.A_A2c, 2, 8, 5),
             ('horn', P.A_A1, P.A_A1c, 0, 3, 3), ('horn', P.A_A1, P.A_A1c, 5, 8, 5))
    form = []
    for who, tune, chords, a, b, rest in turns:
        # the ninth bar of the second turn is the wheel alone
        form += chords[a:min(b, 8)] + ['C#m'] * max(0, b - 8) + ['C#m', 'D', 'C#m', 'D', 'C#m'][:rest]
    assert len(form) == 64, len(form)
    WHEEL = (('slitlo', 0, 1., 0), ('slithi', 2, .7, -2), ('slitlo', 4, .85, 0), ('slithi', 5, .46, -2),
             ('slithi', 6, .6, -2))

    def wheel(bar, v, hits=WHEEL):
        for drum, beat, k, tune in hits:
            s.d(W, drum, bar, beat, v * k, .85, -.3 if beat % 2 == 0 else .3, rev=.25, tune=tune)

    lead = dict(gain=1.2, pan=-.12, rev=.4, legato=1.0)
    start = 1
    for turn, (who, tune, chords, a, b, rest) in enumerate(turns):
        # the turbine draws one breath and tries to turn
        s.n(W, 'didge', 'C#2', start, 0, 7, .4, .5, -.2, rev=.25, legato=1.0)
        for i in range(b - a):
            bar = start + i
            wheel(bar, .42 if who == 'sleepers' else .62)
            bass = P.A[form[bar - 1]][0]
            s.n(W, 'bpizz', bass, bar, 0, 3, .5, 1.05, rev=.18)
            if i % 2:
                s.n(W, 'bpizz', m(bass) + 7, bar, 4, 2, .36, .9, rev=.18)
        line = tune[a:min(b, 8)]
        if who == 'psal':
            three.bars(s, W, 'psal', start, line, .62 if turn < 2 else .68, shift=-12, **lead)
        elif who == 'sleepers':     # the sleepers wake enough to sing it, low
            three.bars(s, W, 'alto', start, line, .5, shift=-12, gain=.8, pan=-.3, rev=.45)
            three.bars(s, W, 'ten', start, line, .46, shift=-12, gain=.55, pan=.3, rev=.45)
        else:
            three.bars(s, W, 'horn', start, line, .46, shift=-12, gain=.7, pan=.3, rev=.45)
            three.bars(s, W, 'psal', start, line, .6, shift=-12, **lead)
        start += b - a
        # it stops: a drip of steel, and now and then one dry knock as the wheel settles
        tones = P.A[form[start]][1].split()
        s.n(W, 'chimes', tones[2], start + 1, float(s.rng.integers(7)), 1, .13, .16,
            float(s.rng.uniform(-.8, .8)), rev=.45)
        if rest >= 4:
            s.d(W, 'slitlo', start + rest - 1, 4, .18, .5, -.2, rev=.3, tune=-2)
        start += rest
    # ---- danger, two passages that take turns every sixteen bars. First: two even steps against the seven, the
    # flat second, iron far off. Second: no steps and no heart, only something heavy dragged in threes and a
    # contrabass that leans a half step. Both low, with holes
    for bar, name in enumerate(form, 1):
        half = (bar - 1) // 4 % 2               # inside a passage the second four bars answer the first
        if (bar - 1) // 16 % 2:
            cell = (bar - 1) % 4
            if cell in (0, 2):
                note = (('G#1', 'A1'), ('D2', 'C#2'))[half][cell // 2]
                s.n(D, 'bass', note, bar, 0 if cell == 0 else 2, 5, .6, 1.25, -.1, rev=.3, legato=1.0)
            if cell in (1, 3):
                beats = ((0, 1.5, 3), (3, 4.5, 6)) if not half else ((2, 3, 4), (0, 3.5, 5.5))
                for k, beat in enumerate(beats[cell // 2]):
                    s.d(D, 'tom', bar, beat, .5 + .09 * k, .9, -.3 + .3 * k, rev=.4, tune=-9 if not half else -5)
            if cell == 3 and not half:
                s.d(D, 'brake', bar, 0, .42, .45, -.5, rev=.45, tune=-10)
            if cell == 0 and half:
                s.d(D, 'scrape', bar, 2, .5, .16, .55, rev=.45, tune=-6)
            continue
        turn16 = (bar - 1) // 16
        cell = ORDER[turn16][(bar - 1) % 4]
        low, rub, under = (('C#2', 'D2', 'G#1'), ('G#1', 'A1', 'C#2'), ('C#2', 'C2', 'A1'), ('E2', 'D2', 'B1'))[turn16]
        if cell != 3:
            s.n(D, 'bpizz', low if bar % 2 else rub, bar, 0, 2, .55, 1.15, -.2, rev=.2)
            s.n(D, 'bpizz', under if cell == 2 or half else low, bar, 5.25 if half else 3.5, 1.5, .4, 1.0, .2, rev=.2)
        if cell < 2 and not half:
            s.d(D, 'heart', bar, 0, .7, 1.1)
            s.d(D, 'heart', bar, 1, .44, .9, tune=2)
        if cell == (0 if half else 2):      # a bowed semitone that leans and lets go
            s.n(D, 'cello', 'D3', bar, 0, 4, .42, .75, -.35, rev=.3, legato=1.0)
            s.n(D, 'cello', 'C#3', bar, 4, 3, .34, .65, .35, rev=.3, legato=1.0)
        if bar % 8 == 4:
            s.d(D, 'brake', bar, 0, .46, .5, .5, rev=.45, tune=-7)
        if bar % 8 == 0:
            s.d(D, 'tomlo', bar, 3.5, .4, .8, -.4, rev=.4, tune=-5)
    # ---- fight: iron, running, the wheel doubled
    for bar, name in enumerate(form, 1):
        bass = P.A[name][0]
        s.d(F, 'kick', bar, 0, .9, .95)
        s.d(F, 'kick', bar, 4, .75, .85)
        s.d(F, 'tom', bar, 2, .72, .85, -.4)
        s.d(F, 'brake', bar, 6, .46, .36, .4, tune=-2)
        for i in range(14):
            s.d(F, 'ka' if i % 4 else 'tek', bar, i * .5, (.6 if i in (0, 4, 8, 10, 12) else .34), .55,
                .5 if i % 2 else -.5)
        root = up(bass, 2)
        run = ((0, 12, 1, 0, 7, 0, 1), (7, 0, 12, 7, 1, 0, 3), (0, 3, 7, 12, 7, 3, 1), (12, 0, 7, 0, 8, 7, 1))
        for i, off in enumerate(run[(bar - 1) // 8 % 4]):
            s.n(F, 'cello-s', root + off, bar, i, .7, .8 if i in (0, 2, 4) else .52, .8, .1, rev=.18)
        if bar % 2 == 1:
            for b, note in ((0, 'C#4'), (4, 'G#3')):
                s.n(F, 'shout', note, bar, b, 1.4, .7, .42, -.3, rev=.35)
        if bar % 4 == 0:
            for i in range(7):
                s.d(F, 'tom' if i % 2 else 'tomlo', bar, i, .42 + .08 * i, .85, -.6 + .2 * i)
    check(s, 'aphelion')
    three.finish('aphelion', s, (-22, -25, -22.5), rt=2.2, dark=6500, seed=41, cut=(.95, .35, .5), mud=.15)


# ================================================================ PORT, "Haul the Lamp"
# People, no lead instrument. One calls, the quay answers, then everyone draws breath.

def port():
    s = held_longest(Song(60 / 132, 3, 96, three.LAYERS, seed=147))
    A8, B8 = P.VERSE[:8], P.VERSE[8:]
    units = (('bari', -12, 0), ('ten', 0, 1), ('bari', -12, 0), ('sop', 0, 1), ('basv', -12, 0), ('ten', 0, 0))
    form = []
    for caller, shift, second in units:
        form += (B8 + A8) if second else (A8 + B8)
    voice = dict(rev=.34, legato=.86)
    for u, (caller, shift, second) in enumerate(units):
        first = u * 16 + 1
        call, answer = (P.CALL2, P.ANS2) if second else (P.CALL1, P.ANS1)
        call = call[:3] + [call[3].split(':')[0] + ':1 r:2']
        answer = answer[:3] + [answer[3].split(':')[0] + ':1.5 r:1.5']
        three.bars(s, W, caller, first, call, .66, shift=shift, gain=1.0, pan=.05, **voice)
        three.bars(s, W, 'ten', first + 4, answer, .66, gain=.7, pan=-.3, **voice)
        three.bars(s, W, 'bari', first + 4, answer, .66, shift=-12, gain=.66, pan=.3, **voice)
        if u in (3, 5):
            three.bars(s, W, 'alto', first + 4, answer, .5, gain=.5, pan=-.55, **voice)
        for i in range(8):
            bar = first + i
            bass, tones = P.P[form[bar - 1]][0], P.P[form[bar - 1]][1].split()
            s.d(W, 'kick', bar, 0, .6 if u else .5, .95, rev=.2)
            if u != 4:
                s.d(W, 'framem', bar, 2, .34, .8, -.4)
                s.n(W, 'bass', bass, bar, 0, 1.6, .34, .8, 0, legato=1.0)
            if i >= 4:
                s.n(W, 'ch-b', up(bass), bar, 0, 2.0, .46, .55, 0, rev=.34, legato=1.0)
        # everyone stops. A boot settles, the buoy once, and they breathe in together for the next haul
        s.d(W, 'framem', first + 8, 0, .2, .5, .3, rev=.35, tune=-4)
        if u % 2:
            s.n(W, 'chimes', 'F4', first + 11, 0, 1, .16, .2, .65, rev=.45)
        for who, note, pan in (('bari', 'A#3', -.4), ('ten', 'F3', .4)):
            x = three.band.i_voice(who, 'in', .03)(m(note), .8, .45, s.rng)
            s.mix[W].add(x, s.at(first + 15, 1), .55, pan, rev=.45)
    # ---- danger: the sea getting up. A roll that builds over two bars, breaks, and leaves a hole
    for bar, name in enumerate(form, 1):
        bass = P.P[name][0]
        cell = (bar - 1) % 6
        if cell == 0:
            s.n(D, 'ch-b', up(bass), bar, 0, 5.5, .34, .75, -.2, rev=.4, legato=1.0)
            s.n(D, 'ch-b', up(bass) + 1, bar, 2, 3.5, .24, .5, .3, rev=.4, legato=1.0)
        if cell in (1, 2):
            for i in range(9):
                v = .18 + .03 * i + (.27 if cell == 2 else 0)
                s.d(D, 'boom', bar, i / 3, v * .8, .55, rev=.25)
        if cell == 3:
            s.d(D, 'boom', bar, 0, .85, 1.0, rev=.35)
            s.n(D, 'bpizz', bass, bar, 0, 2, .6, 1.2, rev=.25)
            s.n(D, 'bpizz', m(bass) + 1, bar, 1.66, 1, .44, 1.0, rev=.25)
        if cell == 4:
            s.d(D, 'heart', bar, .33, .66, 1.1)
            s.d(D, 'heart', bar, 1, .42, .9, tune=2)
    # ---- fight: the whole quay, every beat
    for bar, name in enumerate(form, 1):
        bass, tones = P.P[name][0], P.P[name][1].split()
        s.d(F, 'kick', bar, 0, .9, .95)
        s.d(F, 'frame', bar, 2, .85, .95, .25)
        s.pattern(F, 'conga', bar, '.x.x.o', .75, gain=.8, pan=-.5)
        s.pattern(F, 'dum', bar, 'x..o.x', .8, gain=.7, pan=.5)
        s.pattern(F, 'tek', bar, '.oxo.o', .55, gain=.45, pan=.3)
        for i in range(6):
            s.n(F, 'cello-s', up(bass, 2) + (7 if i in (3, 5) else 0), bar, i * .5, .45,
                .76 if i % 2 == 0 else .5, .75, -.2, rev=.18)
        if bar % 2 == 1:
            for k, note in enumerate(tones):
                s.n(F, 'bone', note, bar, 0, .6, .72, .45, (-.4, 0, .4)[k], rev=.3)
        if bar % 4 == 0:
            for inst, note, pan in (('shout', 'F4', -.5), ('shout-b', 'A#3', .5)):
                s.n(F, inst, note, bar, 2, 1, .82, .5, pan, rev=.35)
            for i in range(6):
                s.d(F, 'tom' if i < 3 else 'tomlo', bar, 1.5 + i * .25, .45 + .09 * i, .8, -.5 + .2 * i)
    check(s, 'port')
    three.finish('port', s, (-21.5, -25, -22.5), rt=1.5, dark=4200, seed=53, cut=(1.25, .35, .5), mud=.15)


if __name__ == '__main__':
    {'rain': rain, 'aphelion': aphelion, 'port': port}[sys.argv[1]]()
