"""The ending: the city comes back, place by place, into Carry It Home. 63 bars of 4/4 at 84 (3 minutes).
Each place's own tune is brought into D: Rain's 6/8 bar rides one 4/4 bar in triplets, Aphelion's 7/8 bar is
squeezed into four beats while its log drum keeps counting in sevens, the port's 3/4 call is stretched."""
import band
import main as M
import places as P
from band import Song, m

M.CH.update({'G': ('G1', 'D2', 'G3', 'B3', 'D4'), 'Eb': ('D#2', 'A#2', 'G3', 'A#3', 'D#4'),
             'Cm': ('C2', 'G2', 'D#3', 'G3', 'C4')})

L = 'all'


def bed(s, bar, name, vel=.42):
    """Chord under a quotation: bass and two violas."""
    ch = M.CH[name]
    s.n(L, 'bass', ch[0], bar, 0, 4, vel, .75, legato=1.02)
    s.n(L, 'viola', ch[3], bar, 0, 4, vel * .8, .45, -.4, rev=.45, legato=1.03)
    s.n(L, 'viola', ch[4], bar, 0, 4, vel * .7, .4, .4, rev=.45, legato=1.03)


def ending():
    s = Song(M.UNIT, 4, 63, seed=61, swing=.02)
    # 1-6: one heart, one voice
    for bar in range(1, 7):
        M.heart(s, L, bar, .5 + .03 * bar)
    s.line(L, 'piano', 2, 'D4:1.5 A4:2.5', .44, gain=1.3, rev=.55, legato=1.5)
    M.breathe(s, L, 3, 2.6, .6)
    for bar, text in ((4, M.THEME[0]), (5, M.THEME[1])):
        s.line(L, 'alto-u', bar, text, .6, gain=1.15, rev=.55, legato=1.02)
    s.line(L, 'piano', 6, 'D3+A3+F4:4', .34, gain=1.0, rev=.55, legato=1.2)
    # 7-14: the Rain District answers
    for i, (name, text) in enumerate(zip('Dm Dm G Am F C G Dm'.split(), P.R_A1)):
        bar = 7 + i
        s.line(L, 'sax', bar, text, .72, shift=-2, stretch=2 / 3, gain=1.15, pan=.15, rev=.4, legato=1.02)
        M.heart(s, L, bar, .58)
        bed(s, bar, name)
        for k in range(6):
            s.d(L, 'shake' if k % 3 else 'shake2', bar, k * 2 / 3, .4 if k % 3 == 0 else .24, .42,
                .5 if k % 2 else -.5, rev=.4, loose=.012)
        s.d(L, 'cajon', bar, 0, .55, .9, -.2)
        s.d(L, 'slap', bar, 2, .5, .8, .2)
        ch = M.CH[name]
        s.n(L, 'bpizz', ch[0], bar, 0, 2, .55, 1.1, -.1)
        s.n(L, 'bpizz', ch[1], bar, 2, 2, .4, 1.0, -.1)
    # 15-22: Aphelion
    for i, (name, text) in enumerate(zip('Dm Dm Bb F Dm Eb Cm Dm'.split(), P.A_A1)):
        bar = 15 + i
        s.line(L, 'psal', bar, text, .72, shift=1, stretch=4 / 7, gain=1.15, pan=-.15, rev=.55, legato=1.04)
        s.line(L, 'glass', bar, text, .4, shift=13, stretch=4 / 7, gain=.18, pan=.45, rev=.7, legato=1.04)
        M.heart(s, L, bar, .62)
        bed(s, bar, name, .36)
        s.claps(L, bar, 2, .42, .5, 2)
    # its log drum, still in sevens, against the four
    for i in range(0, 8 * 16):
        step = i % 7
        if step in (0, 2, 4, 5, 6):
            s.d(L, 'slitlo' if step in (0, 4) else 'slithi', 15, i * .25, {0: .7, 2: .5, 4: .62, 5: .36, 6: .46}[step],
                .75, -.3 if step % 2 == 0 else .3, rev=.3, tune=-2 if step not in (0, 4) else 0)
    for bar in (15, 19):
        s.n(L, 'didge', 'D2', bar, 0, 15.5, .4, .55, rev=.3)
    # 23-30: the port, hauling
    for i, (name, text) in enumerate(zip('Dm F Gm Dm Bb F A Dm'.split(), P.CALL1 + P.ANS1)):
        bar = 23 + i
        many = i >= 4
        s.line(L, 'shout' if not many else 'ten', bar, text, .74, shift=4, stretch=4 / 3, gain=.9, rev=.45, legato=.98)
        s.line(L, 'bari', bar, text, .62, shift=4 - 12, stretch=4 / 3, gain=.6, pan=.35, rev=.45, legato=1.0)
        if many:
            s.line(L, 'alto', bar, text, .6, shift=4, stretch=4 / 3, gain=.55, pan=-.5, rev=.5, legato=1.02)
            s.line(L, 'sop', bar, text, .55, shift=16, stretch=4 / 3, gain=.45, pan=.5, rev=.55, legato=1.02)
        s.d(L, 'kick', bar, 0, .8, 1.0, rev=.25)
        s.d(L, 'boom', bar, 0, .5 + .05 * i, .7)
        s.claps(L, bar, 2, .6 + .03 * i, .6, 3 + (2 if many else 0))
        s.d(L, 'framem', bar, 1, .5, .9, -.4)
        s.d(L, 'tumba', bar, 3.5, .5, .75, .4)
        M.heart(s, L, bar, .55)
        bed(s, bar, name, .46)
        ch = M.CH[name]
        s.n(L, 'ch-b', M.up(ch[0]), bar, 0, 4, .46, .5, rev=.5, legato=1.04)
        s.n(L, 'bone', ch[2], bar, 0, 4, .3 + .03 * i, .45, .3, rev=.45, legato=1.02)
    # 31-38: every street, rising
    sop = 'D5:3 C5:1 | E5:3 D5:1 | C5:2 E5:2 | F5:3 E5:.5 D5:.5 | D5:3 F5:1 | G5:2.5 E5:1.5 | E5:2 D5:2 | C#5:4'
    s.line(L, 'sop', 31, sop, .66, gain=.75, pan=-.2, rev=.45, legato=1.03)
    s.line(L, 'sax', 31, sop, .62, shift=-12, gain=.55, pan=.45, rev=.4, legato=1.03)
    s.line(L, 'alto', 31, 'A#4:4 | C5:2 G4:2 | A4:4 | A4:4 | A#4:4 | C5:4 | A4:4 | A4:4', .55, gain=.55, pan=.35,
           rev=.45, legato=1.03)
    s.line(L, 'ten', 31, 'F4:4 | G4:4 | E4:4 | F4:4 | F4:4 | G4:4 | D4:4 | C#4:4', .55, gain=.55, pan=-.4, rev=.45,
           legato=1.03)
    s.line(L, 'basv', 31, 'A#2:4 | C3:4 | A2:4 | D3:4 | A#2:4 | C3:4 | A2:4 | A2:4', .6, gain=.6, rev=.4, legato=1.03)
    for i, name in enumerate(('Bb', 'C', 'Am', 'Dm', 'Bb', 'C', 'Asus', 'A')):
        bar, ch = 31 + i, M.CH[name]
        bed(s, bar, name, .5)
        s.n(L, 'cello', ch[1], bar, 0, 4, .52, .6, .3, legato=1.02)
        for j, b in enumerate((0, .75, 1.5, 2, 2.75, 3.5)):
            s.n(L, 'mbira', M.up(ch[2 + j % 3]), bar, b, .7, .45 + .03 * i, .6, -.4 + .16 * j, rev=.35, legato=1.3)
        M.heart(s, L, bar, .68)
        s.d(L, 'frame', bar, 0, .6 + .05 * i, 1.0, -.3)
        s.d(L, 'tomlo', bar, 2, .45 + .06 * i, 1.0, .3)
        M.hands(s, L, bar, .55 + .05 * i, ghosts=i >= 4, clap=.4 + .06 * i)
        if i >= 4:
            for k in range(8):
                s.d(L, 'dum' if k % 3 == 0 else 'ka', bar, k * .5, .35 + .06 * (i - 4) + .03 * k, .8,
                    -.4 if k % 2 else .4)
    s.d(L, 'swell4', 37, 0, .85, 1.0, rev=.3)
    for i in range(16):
        s.d(L, 'tom' if i % 2 else 'tomlo', 38, i * .25, .3 + .045 * i, .9, -.5 + i / 15)
    # 39-54: everyone
    s.d(L, 'crash', 39, 0, .85, .8, rev=.4)
    s.d(L, 'gong', 39, 0, .5, .5, rev=.5)
    for bar in range(39, 55):
        k = bar - 39
        second = k >= 8
        M.heart(s, L, bar, .76)
        M.kit_full(s, L, bar, .82 if not second else .92, fill=k % 8 == 7)
        M.hands(s, L, bar, .82, ghosts=False, clap=.78 if not second else .88)
        M.bass_pizz(s, L, bar, k, .7, cellos=False)
        M.strings(s, L, bar, k, .62)
        M.choir(s, L, bar, k, .56 if not second else .68, 1.2)
        M.mbira_figure(s, L, bar, k, .5)
        M.piano_left(s, L, bar, k, .42)
        M.tune(s, L, bar, k, .74 if not second else .84, sax=True, under=second, above=second)
        s.line(L, 'horn', bar, M.COUNTER[k % 8], .56 if not second else .66, gain=.55, pan=-.35, legato=1.02)
        if second:
            # the other places are in the room: rain's shaker, iron from Aphelion, men from the port
            s.line(L, 'psal', bar, M.ABOVE[k % 8], .5, gain=.45, pan=-.55, rev=.6, legato=1.03)
            for j in range(6):
                s.d(L, 'shake' if j % 3 else 'shake2', bar, j * 2 / 3, .45 if j % 3 == 0 else .28, .42,
                    .6 if j % 2 else -.6, rev=.4)
            s.d(L, 'slitlo', bar, .5, .55, .7, -.4)
            s.d(L, 'slithi', bar, 2.5, .5, .7, .4, tune=-2)
            s.d(L, 'tumba', bar, 3, .65, .75, -.5)
            if k % 2 == 1:
                for inst, note, pan in (('shout', 'A3', -.5), ('shout-b', 'D4', .5)):
                    s.n(L, inst, note, bar, 3, 1, .7, .38, pan, rev=.5)
            if k % 2 == 0:
                s.n(L, 'chimes', 'D5', bar, 0, 4, .6, .45, .4, rev=.55)
    # 55-58: home, in the major
    s.d(L, 'boom', 55, 0, .95, 1.3, rev=.45)
    s.d(L, 'crash', 55, 0, .7, .6, rev=.45)
    s.d(L, 'gong', 55, 0, .6, .6, rev=.5)
    for bar, name, mel in ((55, 'G', 'B4:.75 A4:.75 G4:.5 F#4:1 E4:1'), (56, 'D', 'D4:1.5 A4:1.5 F#4:1')):
        s.line(L, 'sop', bar, mel, .8, shift=12, gain=.6, pan=-.15, rev=.5, legato=1.03)
        s.line(L, 'ten', bar, mel, .78, gain=.65, pan=.2, rev=.45, legato=1.03)
        ch = M.CH[name]
        for inst, note, pan in (('ch-b', M.up(ch[0]), 0), ('ch-t', m(ch[2]), .5), ('ch-a', M.up(ch[3]), -.5),
                                ('ch-s', M.up(ch[4]), .2)):
            s.n(L, inst, note, bar, 0, 4, .66, .55, pan, rev=.5, legato=1.04)
        bed(s, bar, name, .6)
        M.heart(s, L, bar, .7)
    for inst, note, pan in (('ch-b', 'D3', 0), ('ch-t', 'A3', .5), ('ch-a', 'F#4', -.5), ('ch-s', 'D5', .2),
                            ('sop-u', 'F#5', .5), ('horn', 'A3', -.4), ('cello', 'D3', .3), ('viola', 'F#4', -.3)):
        s.n(L, inst, note, 57, 0, 7.6, .62, .55, pan, rev=.55, legato=1.02)
    s.n(L, 'bass', 'D2', 57, 0, 8, .6, .9, legato=1.02)
    s.line(L, 'piano', 57, 'D4:1.5 A4:1.5 F#5:5', .6, gain=1.3, rev=.55, legato=1.6)
    for i in range(12):
        s.d(L, 'boom', 57, i / 3, .55 - .035 * i, .5, rev=.4)
    # 59-63: the heart goes on
    for bar in range(59, 63):
        M.heart(s, L, bar, .66 - .08 * (bar - 59))
    M.breathe(s, L, 60, 2.4, .5)
    s.line(L, 'sop-u', 59, 'r:2 A4:2 | D5:6', .36, gain=.8, rev=.65)
    s.line(L, 'piano', 61, 'D4:1.5 A4:6.5', .3, gain=1.4, rev=.65, legato=2)
    M.heart(s, L, 63, .34)
    band.finish('px-ending', s, {'all': 'ending'}, -17.5, loop=False, rt=3.2, rate={'all': '80k'}, pad=0)


if __name__ == '__main__':
    ending()
