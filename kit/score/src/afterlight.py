"""Afterlight, second score: full pieces, one for each person, and the game's loops cut out of them.

    python afterlight.py night_round quince ...      (no names: everything)

piece          who      lead                 metre  tempo  key
night_round    Mara     solo cello           4/4    72     D minor
wheel_pit      Teo      marimba, plucked bass 7/8   132    E dorian
quince         Sil      clarinet, folk harp  6/8    56     G major
works          Ines     french horn, bassoon 5/4    80     B flat minor
the_joke       Oda      harmonica            2/4    112    C major
breakwater     storm    brass and timpani    4/4    92-138 C phrygian
ninety_seconds nobody   wine glass, breath   none   free   F sharp
first_light    all      solo violin          3/4    54     D major

The theme (Mara's, their mother's lullaby) is three knocks on one note, a leap, and a sigh down. It is
never allowed to finish happily until first_light. Grief endings have no music.
"""
import sys

import numpy as np

import engine as e
import players
from players import Song, bank

GAME, FULL = 'afterlight', 'afterlight-full'

# One walking bar of felt piano per chord: a low step, then three lighter ones.
WALK = {'Dm': 'D2 A2 F3 A2', 'Bb': 'A#1 F2 D3 A3', 'Gm': 'G2 D3 A#3 D3', 'C': 'C2 G2 E3 G3',
        'F': 'F2 C3 A3 C3', 'Eb': 'D#2 A#2 G3 D4', 'A7': 'A1 E3 G3 C#4', 'As': 'A1 E3 G3 A3',
        'Am': 'A1 E2 C3 E3', 'C/E': 'E2 C3 G3 C3', 'F/A': 'A2 C3 F3 C3', 'Dm/A': 'A1 F3 A3 F3'}


def walk(s, start_bar, chords, vel=.27, gain=1.):
    for i, name in enumerate(chords.split()):
        for beat, note in enumerate(WALK[name].split()):
            s.key(s.b(start_bar + i) + beat, note, 4 - beat - .15, vel + (.05 if beat == 0 else -.05), gain=gain)
        s.pedal(s.b(start_bar + i), .07)


def night_round():
    """Mara. A courier's walk: the piano is her feet on the quay, the cello is what she does not say."""
    s = Song(72, 4, 50, 11, tempo=[(30, 72), (33, 76), (38, 66), (41, 58), (48, 50)])
    s.pedal(0, .14)
    walk(s, 0, 'Dm Dm Bb Dm', .23)
    s.keys(3, 'A4:1 A4:1 A4:1 r:1', .28)  # three knocks
    # the theme, first half
    walk(s, 4, 'Dm Bb Gm Dm Dm Eb Gm A7')
    s.breath(s.t(s.b(4)) - .6, .5, .06)
    s.line('cello', 4, "A3:1' A3:1' A3:1 r:1 | F4~:2.5 E4:1.5 | D4:1 E4:1 C4:2 | A3:3 r:1 |"
                       "A3:1' A3:1' A3:1 r:1 | G4~!:2.5 F4:1.5 | E4:1 D4:1 F4:2 | E4:3 r:1", .42, to=.56)
    # second half: it reaches, and comes home in the minor
    walk(s, 12, 'F Bb F/A C Dm Bb As Dm', .3)
    s.breath(s.t(s.b(12)) - .55, .5, .06)
    s.line('cello', 12, 'F4:1 G4:1 A4:2 | C5~!:2.5 A#4:1.5 | A4:1.5 G4:.5 F4:2 | G4:2 E4:2', .56, to=.66)
    s.line('cello', 16, "A3:1' A3:1' A3:1 r:1 | F4:2.5 E4:1.5 | D4:2.5 C#4~:1.5 | D4:4", .46, to=.34)
    s.keys(19, 'r:1 D5:1 F5:1 A5:1', .2)
    # the turn: door to door. The piano asks in F, the cello answers from inside each house
    walk(s, 20, 'F Bb Dm C F C/E Am C', .25)
    s.keys(20, 'C5:1.5 A4:.5 F4:2 | D5:1.5 A#4:.5 F4:2', .4)
    s.line('cello', 22, "r:1 A3:.5' C4:.5 F4:2 | E4:1.5 D4:.5 C4:2", .5)
    s.keys(24, 'C5:1.5 A4:.5 F4:2 | E5:1.5 C5:.5 G4:2', .44)
    s.line('cello', 26, "r:1 C4:.5' E4:.5 A4:2 | G4:1.5 F4:.5 E4:2", .58)
    # the knocks climb, door after door, and nobody answers
    walk(s, 28, 'Bb Gm Dm/A A7', .34)
    s.line('cello', 28, "D4:1' D4:1' D4:1 r:1 | F4:1' F4:1' F4:1 r:1 | A4:1' A4:1' A4:1 r:1 | A#4:2 A4~:2",
           .5, to=.8)
    for i, note in enumerate(['D5', 'F5', 'A5']):
        s.keys(28 + i, "r:3 %s:1" % note, .3 + .06 * i)
    # climax: the leap an octave of hurt higher, the section under it
    walk(s, 32, 'Bb Gm Dm Bb Gm A7', .5, gain=1.1)
    for i, (low, mid) in enumerate([('A#1', 'F3'), ('G1', 'D3'), ('D2', 'A3'), ('A#1', 'F3'), ('G1', 'D3'),
                                    ('A1', 'E3')]):
        s.pad('basses', s.b(32 + i), low, 3.9, .42 + .04 * i, attack=.3, gain=.8, pan=-.2)
        s.pad('cellos', s.b(32 + i), mid, 3.9, .4 + .04 * i, attack=.4, gain=.65, pan=.3, swell=.5)
        for beat in (0, 2):
            s.key(s.b(32 + i) + beat, low[:-1] + str(int(low[-1]) + 1), 2, .55)
    s.breath(s.t(s.b(32)) - .5, .5, .09)
    s.line('cello', 32, 'D5~!:2.5 C5:1.5 | A#4:1 C5:1 A4:2 | A4:1! A4:1! A4:1! r:1 | F5~!:3 E5:1 |'
                        'D5:2 C5:1 A#4:1 | A4:4', .9, gain=1.6)
    # it breaks off. The cello alone
    s.breath(s.t(s.b(38)) - .5, .6, .08, inhale=False)
    s.line('cello', 38, 'A4:2 G4:1 F4:1 | E4:4', .44, to=.24, gain=1.5)
    s.pedal(s.b(40), .16)
    # coda: she tries the theme on the piano and stops after the leap
    s.keys(41, 'A3:1 A3:1 A3:1 r:1 | F4~:2.5 E4:1.5', .3)
    s.key(s.b(41), 'D2', 8, .22)
    s.keys(44, 'A3:1 A3:1 r:2', .24)
    s.keys(45, 'F4~:4', .26)
    s.line('cello', 46, 'D3:4 | D3:4', .3, to=.2, vib=10)
    s.pedal(s.b(48), .14)
    s.master(FULL, '1-night-round', -20, rt=2.8)
    s.master(GAME, 'title', -22, rt=2.8, between=(0, 12))
    s.master(GAME, 'rain', -24, rt=2.8, between=(20, 28))


def wheel_pit():
    """Teo. A pump in seven: it is always one eighth short, so it keeps lurching into the next bar."""
    s = Song(264, 7, 88, 12, tempo=[(72, 264), (80, 176), (87, 150)])
    cycle = {'E': 'E3 B3 E4 B3 G3 D4 A3', 'A': 'A3 E4 A4 E4 F#3 C#4 E4', 'C': 'C3 G3 C4 G3 D3 A3 F#4',
             'B': 'B2 F#3 B3 F#3 D3 A3 B3'}
    bass = {'E': 'E2 B2 D2', 'A': 'A1 E2 F#2', 'C': 'C2 G2 D2', 'B': 'B1 F#2 A1'}

    def pump(bar, chord, vel=.42, gain=.62, drop=()):
        for i, note in enumerate(cycle[chord].split()):
            if i not in drop:
                s.pluck('marimba', s.b(bar) + i, note, 1.2, vel + (.16 if i in (0, 2, 4) else 0), gain, -.3, cut=6000)

    def feet(bar, chord, vel=.55, gain=1.):
        for at, note in zip((0, 2, 4), bass[chord].split()):
            s.pluck('pizz', s.b(bar) + at, note, 2.4 if at == 4 else 1.7, vel + (.12 if at == 0 else 0), gain, .1)

    def taps(beat, gain=.35):
        for k in (0, 2, 4):
            s.hit('VCSL/Idiophones/Struck Idiophones/Brake Drum/BrakeDrum1_YarnM_v2_rr1_Mid.wav', beat + k, gain,
                  1.35, .45)

    def tune(bar, text, vel=.62, gain=1.05):
        from players import parse
        for beat, note, beats, flags in parse(text, s.b(bar), 7):
            s.pluck('marimba', beat, note, beats + 1, vel + .14 * ('!' in flags), gain, .22, rev=.34)
            if beats > 2:  # a long note is rolled, the only way a marimba can hold it
                for k in range(1, int(beats)):
                    s.pluck('marimba', beat + k, note, 1.5, vel - .2, gain * .7, .22)

    prog = 'E E A E C C B B'.split()
    for i in range(8):
        pump(i, 'E', .3 + .02 * i)
        if i >= 4:
            feet(i, 'E', .4)
    taps(s.b(3), .22)
    one = 'E5:2 G5:2 A5:3 | B5:2 A5:2 G5:3 | E5:2 F#5:2 G5:3 | F#5:4 r:3'
    two = 'E5:2 G5:2 A5:3 | B5:2 C#6:2 B5:3 | D6!:4 B5:3 | A5:2 F#5:2 E5:3'
    for i in range(8, 24):
        pump(i, prog[i % 8])
        feet(i, prog[i % 8])
    tune(8, one), tune(12, two), tune(16, one, .68), tune(20, two, .72)
    taps(s.b(15)), taps(s.b(23))
    # his mother's whistle gets into the works: her joke, limping in seven
    for i in range(24, 32):
        pump(i, 'C' if i % 2 else 'E', .26, .45)
        if i % 2 == 0:
            s.pluck('pizz', s.b(i), 'C2', 3, .4, .8)
    s.line('harmonica', 24, "G5:1' G5:1' E5:1' C5:1' D5:1.5 E5:.5 D5:1 | r:7 | F5:1' F5:1' D5:1' B4:1' C5:3 |"
                            "r:7 | G5:1' G5:1' A5:1' G5:1' C6!:3 | F#5:1 G5:2 r:4", .52, gain=1.2)
    s.pad('cellos', s.b(30), 'B2', 14, .3, attack=2, swell=.2, gain=.7)
    # reaching: the same three notes a step higher every bar
    steps = ['E3', 'F#3', 'G3', 'A3', 'B3', 'C#4', 'D4', 'E4']
    climb = ('B4:2 C#5:2 D5:3 | C#5:2 D5:2 E5:3 | D5:2 E5:2 F#5:3 | E5:2 F#5:2 G5:3 |'
             'F#5:2 G5:2 A5:3 | G5:2 A5:2 B5:3 | A5:2 B5:2 C#6:3 | B5:2 C#6:2 D6:3')
    tune(32, climb, .55), tune(40, climb, .72)
    for i in range(32, 48):
        j = i - 32
        pump(i, prog[i % 8], .45 + .015 * j, .7)
        feet(i, prog[i % 8], .6 + .015 * j)
        for at, note in ((0, steps[j % 8]), (4, steps[j % 8])):
            s.pad('cellos', s.b(i) + at, note, 1.3, .35 + .03 * j, attack=.02, release=.15, gain=.8, pan=.35,
                  swell=0)
        if j >= 8:
            s.timp(s.b(i), .25 + .04 * (j - 8), 2)
        if j >= 12:
            s.timp(s.b(i) + 4, .25 + .04 * (j - 8), 3)
    s.timp(s.b(47) + 5, .6, 3), s.timp(s.b(47) + 6, .7, 3)
    # the pit wide open: the tune in octaves over long bows
    long = {'E': ('E2', 'B3'), 'A': ('A1', 'C#4'), 'C': ('C2', 'G3'), 'B': ('B1', 'F#3')}
    for i in range(48, 72):
        chord = prog[i % 8]
        pump(i, chord, .62, .75)
        feet(i, chord, .82)
        s.timp(s.b(i), .55, 2 if chord in 'EC' else 3)
        if i % 2 == 0:
            low, mid = long[prog[i % 8]]
            s.pad('basses', s.b(i), low, 13.8, .55, attack=.2, gain=.9)
            s.pad('cellos', s.b(i), mid, 13.8, .55, attack=.5, gain=.8, pan=.3)
    for bar, text in ((48, one), (52, two), (56, one), (60, two)):
        tune(bar, text, .85, 1.2)
        tune(bar, text.replace('5:', '4:').replace('6:', '5:'), .7, .8)
    tune(64, 'B5:2 C#6:2 D6:3 | E6!:7 | D6:2 C#6:2 B5:3 | E6!:7 |'
             'E5:2 G5:2 A5:3 | B5:2 A5:2 G5:3 | E5:2 F#5:2 G5:3 | E5:7', .9, 1.2)
    s.drum(s.b(65), .8), s.drum(s.b(67), .9)
    # the pump loses its strokes one at a time and stops
    for i, drop in enumerate([(), (6,), (6, 3), (6, 3, 1), (6, 3, 1, 5), (6, 3, 1, 5, 4), (1, 2, 3, 4, 5, 6),
                              (1, 2, 3, 4, 5, 6)]):
        pump(72 + i, 'E', .5 - .04 * i, .6, drop)
        if i < 4:
            s.pluck('pizz', s.b(72 + i), 'E2', 3, .55 - .08 * i)
    for bar, gain in ((80, .8), (82, .62), (84, .48)):
        taps(s.b(bar), gain)
    s.pluck('marimba', s.b(86), 'E3', 6, .34, .9)
    s.master(FULL, '2-wheel-pit', -19, rt=1.7, dark=5000)
    s.master(GAME, 'machine', -23, rt=1.7, dark=5000, between=(4, 24))


def quince():
    """Sil. A barge rocking: clarinet, folk harp, pear blossom. She starts a sentence, stops, starts again."""
    s = Song(168, 6, 60, 13, tempo=[(52, 168), (56, 140), (59, 100)])
    harp = {'G': 'G2 D3 G3 B3 G3 D3', 'C': 'C3 G3 C4 E4 C4 G3', 'D': 'D3 A3 D4 F#4 D4 A3',
            'Em': 'E2 B2 E3 G3 E3 B2', 'Am': 'A2 E3 A3 C4 A3 E3', 'D7': 'D3 A3 C4 F#4 C4 A3',
            'Bm': 'B2 F#3 B3 D4 B3 F#3'}

    def rock(start, chords, vel=.4, gain=.9):
        for i, name in enumerate(chords.split()):
            for k, note in enumerate(harp[name].split()):
                s.pluck('harp', s.b(start + i) + k, note, 6 - k, vel + (.12 if k in (0, 3) else -.04),
                        gain * .72, -.3 + .1 * k, rev=.3, release=1.2)

    def boat(start, chords, vel=.45, gain=.9):
        for i, name in enumerate(chords.split()):
            notes = harp[name].split()
            s.pluck('pizz', s.b(start + i), notes[0], 3, vel + .1, gain)
            s.pluck('pizz', s.b(start + i) + 3, notes[1], 2.5, vel - .08, gain * .8)

    def pears(beat, notes='D6 B5 G6'):
        for k, note in enumerate(notes.split()):
            s.pluck('glock', beat + k * 1.0, note, 6, .3, .32, .4, rev=.5, release=2)

    a = 'G G G D7 Em C Am G'
    tune = ('D4:1 G4:2 B4:1 A4:2 | G4:1 B4:2, r:3 | D4:1, G4:2 B4:1 D5:2 | C5:3 A4:3 |'
            'B4:1 D5:2 E5:1 D5:2 | B4:1\' G4:1\' r:1 G4~:3 | A4:2 B4:1 C5:2 A4:1 | G4:6')
    rock(0, 'G C G D7', .34)
    pears(s.b(1) + 2), pears(s.b(3) + 1, 'A5 F#6 D6')
    rock(4, a), s.line('clarinet', 4, tune, .48)
    rock(12, a, .44), boat(12, a), s.line('clarinet', 12, tune, .6)
    pears(s.b(13) + 3), pears(s.b(17) + 3, 'G6 E6 B5'), pears(s.b(19) + 2)
    # night on the water: minor, and Mara answers from the other bank
    b = 'Em C G D Em C Am D7'
    rock(20, b, .32), boat(20, b, .32)
    s.line('clarinet', 20, 'E5:3 D5:3 | C5:2 B4:1 G4:3 | r:6 | r:6 | E5:3 G5:3 | E5:2 D5:1 C5:3 | r:6 | r:6', .42)
    s.breath(s.t(s.b(22)) - .5, .5, .06)
    s.line('cello', 22, "D3:1' D3:1' D3:1 r:3 | B3:4~ A3:2", .46, gain=2.9)
    s.line('cello', 26, "E3:1' E3:1' E3:1 C4~:3 | B3:2 A3:1 F#3:3", .52, gain=2.9)
    # she says it: the whole crew in
    rock(28, b, .5), boat(28, b, .6)
    for i, (low, mid) in enumerate([('E3', 'B3'), ('C3', 'G3'), ('G2', 'D4'), ('D3', 'A3'), ('E3', 'B3'),
                                    ('C3', 'E4'), ('A2', 'C4'), ('D3', 'C4')]):
        s.pad('cellos', s.b(28 + i), low, 5.9, .38 + .025 * i, gain=.6, pan=.25)
        s.pad('cellos', s.b(28 + i), mid, 5.9, .34 + .025 * i, gain=.45, pan=-.1)
    s.line('clarinet', 28, 'G5:3 F#5:2 E5:1 | E5:2 D5:1 C5:3 | B4:1 D5:2 G5:3 | F#5:4 r:2 |'
                           'G5:3 A5:2 G5:1 | E5:2 D5:1 E5:3 | C5:1 E5:2 A5:3 | F#5:3, D5:1 E5:1 F#5:1', .66, to=.8)
    # both of them at once, with a skiff rocking faster
    rock(36, a, .5), boat(36, a, .62)
    s.line('clarinet', 36, tune, .72)
    s.line('cello', 36, 'B3:3 D4:3 | D4:3 r:3 | B3:3 G3:3 | A3:3 F#3:3 | G3:3 B3:3 | E3:3 r:1 C4:2 |'
                        'C4:3 E4:3 | B3:6', .5, gain=2.1)
    for i in range(36, 44):
        s.hit('VCSL/Membranophones/Struck Membranophones/Bass Drum 2/bassdrum_hit_mp1.wav', s.b(i), .14, cut=500)
    pears(s.b(37) + 3), pears(s.b(41) + 3, 'E6 D6 B5'), pears(s.b(43) + 1, 'D6 G6 B6')
    rock(44, b, .34), boat(44, b, .36)
    s.line('clarinet', 44, 'B4:3 r:3 | C5:3 r:3 | D5:2, B4:1 G4:3 | A4:6 | G4:3 B4:3 | E5:3 r:3 |'
                           'C5:2 B4:1 A4:3 | r:6', .4)
    rock(52, 'G C G D7', .3)
    s.line('clarinet', 52, "D4:1 G4:2 B4:1 A4:2 | G4:1 B4:2, r:3 | r:6 | D4:1, G4:2 r:3", .4)
    for k, note in enumerate('G2 D3 B3 G4 B4 D5 G5'.split()):
        s.pluck('harp', s.b(57) + k * .7, note, 14, .42, .9, -.3 + .1 * k, rev=.45, release=3)
    pears(s.b(58), 'B5 D6 G6')
    s.master(FULL, '3-quince', -19, rt=2., dark=5500)
    s.master(GAME, 'warm', -22, rt=2., dark=5500, between=(4, 20))


def works():
    """Ines. A ground in five that she counts and will not alter, and the thing underneath it that does."""
    s = Song(80, 5, 36, 14, tempo=[(28, 80), (30, 66), (34, 56)])
    ground = ['A#1 F2 F#2 C#2 D#2', 'A#1 C2 C#2 C2 F2']

    def count(bar, vel=.4, beats=5):
        for k, note in enumerate(ground[bar % 2].split()[:beats]):
            s.pluck('pizz', s.b(bar) + k, note, .9, vel + (.14 if k == 0 else 0), 1., .05, release=.3)
            s.key(s.b(bar) + k, note, .5, vel * .8, felt=False, gain=.55, spread=.003, release=.2)

    def tick(bar, vel=.2, beats=5):
        for k in range(beats):
            s.hit('VCSL/Idiophones/Struck Idiophones/Brake Drum/BrakeDrum1_Susp_v1_rr1_Mid.wav', s.b(bar) + k,
                  vel * (1 if k == 0 else .55), 2.1, .5, rev=.2)

    for i in range(28):
        if i >= 2:
            count(i, .34 + .008 * i)
        tick(i, .24)
    s.line('bassoon', 4, 'F3:1 F3:1 F3:1 F#3:1 F3:1 | D#3:2 C#3:1 C3:2 | F3:1 F3:1 G#3:1 F#3:1 F3:1 | D#3:3 F3:2 |'
                         "A#3:1 G#3:1 F#3:1 F3:2 | F#3:2 D#3:1 C3:2 | C#3:1' D#3:1' F3:1' F#3:1' D#3:1' | F3:5", .5)
    # what she remembers: the horn has room to breathe and the bassoon keeps reciting under it
    s.line('horn', 12, 'A#3:3 C#4:2 | C4:5 | C#4:3 F4:2 | D#4:5 | F#4!:3 F4:2 | C#4:2 C4~:3 | A#3:4 A3:1 | A#3:5', .46,
           to=.66)
    s.line('bassoon', 14, "F3:1 F3:1 F3:1 r:2 | r:5 | F3:1 F3:1 F3:1 r:2 | r:5", .36)
    for i, note in enumerate(['A#2', 'G#2', 'F#2', 'F2', 'F#2', 'B2', 'C3', 'B2']):
        s.pad('trem', s.b(20 + i), note, 4.95, .24 + .06 * i, attack=1.4, gain=.75, pan=.3)
    # the order: the lullaby, on the horn, in her key
    s.line('horn', 20, "F3:1' F3:1' F3:1 r:2 | C#4~:3 C4:2 | A#3:2 C4:1 G#3:2 | F3:4 r:1 |"
                       "F3:1' F3:1' F3:1 r:2 | D#4~!:3 C#4:2 | C4:1 A#3:1 C#4:3 | C4:5", .7, to=.92, gain=1.25)
    s.line('bassoon', 24, 'A#2:5 | B2:5 | A2:5 | F2:5', .66, gain=1.2)
    for i in range(24, 28):
        s.timp(s.b(i), .3 + .12 * (i - 24), 1, 3)
        if i >= 26:
            for k in (2, 3, 4):
                s.timp(s.b(i) + k, .25 + .08 * k, 1, 3)
    # the count stops in the middle of a bar
    count(28, .7, 3), tick(28, .3, 3)
    s.timp(s.b(28) + 3, .9, 1, 3), s.drum(s.b(28) + 3, .7)
    tick(30, .2)
    tick(31, .14, 3)
    s.line('bassoon', 30, "r:2 F3:1 F3:1 r:1 | F3:1 r:2 F#3:2 | F3:5", .34)
    for note, g, pan in (('A#1', .9, 0), ('F3', .5, .3), ('D4', .4, -.2)):
        s.pad('basses' if note == 'A#1' else 'cellos', s.b(33), note, 14, .34, attack=3, release=3, gain=g, pan=pan)
    s.line('horn', 33, 'A#3:5 | D4~:5 | D4:5', .38, to=.26)
    s.master(FULL, '4-works', -20, rt=2.4, dark=3800)
    s.master(GAME, 'tension', -23, rt=2.4, dark=3800, between=(12, 24))


def the_joke():
    """Oda. A mouth organ tune with a wrong note in it that she thought was very funny."""
    s = Song(112, 2, 82, 15, tempo=[(51.9, 112), (52, 54), (72, 54), (80, 40)])
    chords = {'C': ('C2 G1', 'E3 G3 C4'), 'G7': ('G1 D2', 'F3 G3 B3'), 'D7': ('D2 A1', 'F#3 A3 C4'),
              'F': ('F2 C2', 'F3 A3 C4'), 'Dm': ('D2 A1', 'F3 A3 D4'), 'Am': ('A1 E2', 'E3 A3 C4')}

    def oompah(start, names, vel=.46):
        for i, name in enumerate(names.split()):
            bass, top = chords[name]
            for half in (0, 1):
                s.key(s.b(start + i) + half, bass.split()[half], .45, vel + .08, felt=False, gain=.8, release=.18)
                for note in top.split():
                    s.key(s.b(start + i) + half + .5, note, .3, vel - .1, felt=False, gain=.55, release=.12)

    a = 'C G7 G7 C C D7 G7 C'
    joke = ("G4:.5' G4:.5' E4:.5' C4:.5' | D4:.75 E4:.25 D4:.5 r:.5 | F4:.5' F4:.5' D4:.5' B3:.5' |"
            "C4:.75 D4:.25 E4:.5, r:.5 | G4:.5' G4:.5' A4:.5' G4:.5' | C5!:1 F#4~:.5 G4:.5 |"
            "A4:.25 G4:.25 F4:.5' D4:.5' B3:.5' | C4:.5' r:.5 G3:.5' C4:.5'")
    wink = ("G4:.25' A4:.25' G4:.5' E4:.5' C4:.5' | D4:.75 E4:.25 D4:.25 F4:.25 A4:.5 |"
            "F4:.25' G4:.25' F4:.5' D4:.5' B3:.5' | C4:.75 D4:.25 E4:.25 G4:.25 C5:.5 |"
            "G4:.5' G4:.5' A4:.5' B4:.5' | D5!:1 F#4~:.25 F#4:.25' G4:.5 |"
            "A4:.25 G4:.25 F4:.25 E4:.25 D4:.5' B3:.5' | C4:.5' r:.5 G3:.5' C4!:.5'")
    b = 'F C G7 C F C D7 G7'
    middle = ("A4:.5' A4:.5' C5:1 | G4:.5' E4:.5' C4:1 | D4:.5' E4:.5' F4:.5' G4:.5' | E4:1.5 r:.5 |"
              "A4:.5' C5:.5' A4:.5' F4:.5' | G4:.5' C5:.5' E5:1! | D5:.5' C5:.5' A4:.5' F#4:.5' | G4:1 r:1")
    for start, names, text, vel in ((4, a, joke, .55), (12, a, wink, .62), (20, b, middle, .6),
                                    (28, a, joke, .66), (36, b, middle, .68), (44, a, wink, .76)):
        oompah(start, names, .32 + vel * .2)
        s.line('harmonica', start, text, vel, gain=1.35)
    oompah(0, 'C C C G7', .4)
    s.breath(s.t(s.b(3)) + .2, .7, .12)
    for i in (11, 19, 35, 51):
        s.hit('VSCO-2-CE/Percussion/Timpani/Timpani4_Hit_v1_rr1_Sum.wav', s.b(i) + 1, .25)
    # and then she is not there. Same notes, a fifth of the speed
    s.pedal(s.b(52), .2)
    s.breath(s.t(s.b(53)), 1.1, .1, inhale=False)
    s.line('harmonica', 54, "r:2 | G4:.5 G4:.5 E4:1 | r:2", .28)

    def slow(start, vel):
        for i, name in enumerate('Am F Dm Am C D7 Dm C'.split()):
            bass, top = chords[name]
            top = 'A3 C4 D3' if name == 'D7' else top
            s.key(s.b(start + i), bass.split()[0], 1.9, vel, gain=.9)
            for k, note in enumerate(top.split()):
                s.key(s.b(start + i) + .5 + k * .5, note, 1.5 - k * .5, vel - .08)
            s.pedal(s.b(start + i), .09)

    plain = joke.replace("'", '').replace('~', '').replace('!', '')
    s.breath(s.t(s.b(57)) - .6, .6, .08)
    slow(57, .28)
    s.line('cello', 57, plain, .46, to=.54, gain=1.6)
    slow(65, .34)
    s.line('cello', 65, plain.replace('G3:.5 C4:.5', 'r:1'), .6, gain=1.5)
    s.line('harmonica', 65, "r:2 | r:2 | r:2 | r:1 E5:1 | r:2 | E5:1 D5:1 | C5:2 | r:2", .3, gain=.7)
    for i, (low, mid) in enumerate(zip('A2 F2 D2 A2 C3 D3 D3 C3'.split(), 'E3 C3 A2 E3 G3 A3 F3 G3'.split())):
        s.pad('cellos', s.b(65 + i), low, 1.95, .28, attack=.5, gain=.55, pan=.3)
        s.pad('cellos', s.b(65 + i), mid, 1.95, .24, attack=.6, gain=.4, pan=-.2)
    # she never gets to the last note
    s.line('harmonica', 74, "G4:.5 G4:.5 A4:.5 G4:.5 | C5:2 | F#4~:1 G4:1 | r:2 | A4:.5 G4:.5 F4:.5 D4:.5 |"
                            "B3:2", .3, to=.18)
    s.key(s.b(74), 'C2', 6, .2)
    s.pedal(s.b(80), .18)
    s.master(FULL, '5-the-joke', -19, rt=1.5, dark=5000)
    s.master(GAME, 'oda', -23, rt=2.2, between=(57, 73))


def breakwater():
    """The storm. It starts a long way off, knocks, and comes in."""
    s = Song(92, 4, 66, 16, tempo=[(12, 92), (28, 120), (44, 136), (52, 138), (52.01, 66), (66, 56)])
    s.sea(0, s.b(12), .35, 1, 2500)
    s.pad('basses', 0, 'C2', 46, .34, attack=6, swell=.2, gain=1.1)
    s.pad('trem', s.b(4), 'C#3', 30, .26, attack=6, gain=.6, pan=.35)
    for bar, speed in ((2, .5), (6, .47)):
        s.hit('VCSL/Membranophones/Struck Membranophones/Bass Drum 2/bassdrum_rub7.wav', s.b(bar), .5, .8, cut=900)
        s.hit('VCSL/Idiophones/Struck Idiophones/Brake Drum/BrakeDrum1_Bowed_rr2_Mid.wav', s.b(bar) + 2, .12, speed,
              -.5, rev=.7, cut=2500)
    s.line('horn', 5, 'C3:4 | C#3:4 | r:4', .24, gain=.7)
    # three knocks, and again, nearer
    for bar, gain in ((8, .35), (10, .75)):
        for k in range(3):
            s.timp(s.b(bar) + k, gain, 2, 4, rev=.55)
    s.key(s.b(9), 'C1', 4, .5, felt=False), s.key(s.b(11), 'C1', 4, .75, felt=False)
    s.key(s.b(11), 'C#1', 4, .7, felt=False)

    def churn(bar, vel, notes='C3 C3 C#3 C3 C3 D#3 C#3 C3'):
        for k, note in enumerate(notes.split()):
            hard = vel + (.15 if k in (0, 3, 6) else -.05)
            s.pad('cellos', s.b(bar) + k * .5, note, .42, hard, attack=.012, release=.09, swell=0, gain=1., pan=.25,
                  cut=5000, rev=.2)
            s.pad('basses', s.b(bar) + k * .5, note[:-1] + str(int(note[-1]) - 1), .4, hard, attack=.012,
                  release=.08, swell=0, gain=.9, pan=-.2, rev=.2)

    def stab(beat, vel, notes=('C2', 'G2', 'C#3', 'F#3'), beats=.6):
        for who, note, pan in zip(('tuba', 'trombone', 'trombone', 'horn'), notes, (0, .25, -.25, .4)):
            s.pad(who, beat, note, beats, vel, attack=.02, release=.25, swell=0, gain=.75, pan=pan, cut=5000)

    for i in range(12, 28):
        j = i - 12
        churn(i, .3 + .025 * j, 'C3 C3 C#3 C3 C3 D#3 C#3 C3' if j % 4 < 2 else 'C3 C3 C#3 C3 F#3 F3 C#3 C3')
        s.timp(s.b(i), .2 + .025 * j, 2)
        if j >= 4 and j % 2:
            stab(s.b(i) + 2.5, .35 + .03 * j)
        if j >= 8:
            s.timp(s.b(i) + 2.5, .3 + .03 * j, 3)
    s.sea(s.b(16), 48, .4, 2)
    s.sea(s.b(28), 64, .5, 3)
    # the lullaby knocks on brass, and its leap goes a semitone too far
    for start, vel, octave in ((28, .72, 4), (36, .88, 5)):
        text = ("C4:1' C4:1' C4:1 r:1 | G#4~!:2.5 G4:1.5 | F4:1 G4:1 D#4:2 | C4:3 r:1 |"
                "C4:1' C4:1' C4:1 r:1 | C#5~!:2.5 C5:1.5 | A#4:1 G#4:1 F#4:2 | G4:4")
        s.line('horn', start, text, vel, gain=1.15, pan=.35)
        from players import parse
        for beat, note, beats, flags in parse(text, s.b(start), 4):
            s.note(e.bank(players.FOLDERS['trumpet'], vel_re=r'_(v\d)(?:_|$)'), note, s.t(beat) + s.jitter(.012),
                   s.dur(beat, beats) * .93, vel, attack=.02, release=.15, gain=.6 if octave == 4 else .85, pan=-.3,
                   cut=6500, vib=8, rev=.4)
    for i in range(28, 52):
        j = i - 28
        churn(i, min(1, .6 + .02 * j), 'C3 C3 C#3 C3 C3 D#3 C#3 C3' if j % 2 == 0 else 'F#3 F3 C#3 C3 F#3 F3 E3 C#3')
        for beat in ((0, 2.5) if j < 8 else (0, 1.5, 2.5) if j < 16 else (0, 1, 2, 3, 3.5)):
            s.timp(s.b(i) + beat, min(1.1, .55 + .025 * j) * (1 if beat == 0 else .65), 2 if beat < 2 else 3)
        if j >= 8 and j % 4 == 0:
            s.drum(s.b(i), .8)
            stab(s.b(i), .8, beats=1.5)
    for i, note in enumerate(['C4', 'C#4', 'D4', 'D#4', 'E4', 'F4', 'F#4', 'G4']):
        s.pad('trem', s.b(44 + i), note, 3.95, .5 + .06 * i, attack=.2, release=.1, gain=1.1, pan=.3, cut=6000)
        s.pad('trem', s.b(44 + i), note[:-1] + '3', 3.95, .5 + .06 * i, attack=.2, release=.1, gain=.9, pan=-.3)
        stab(s.b(44 + i) + 2, .6 + .05 * i, ('C2', 'C#3', 'G3', 'C4'), 1.8)
    s.hit('VCSL/Membranophones/Struck Membranophones/Bass Drum 2/bassdrum_roll_ff.wav', s.b(50), .7)
    # nothing. One glass
    s.pad('glass', s.b(52) + .3, 'G#5', 8, .5, attack=1.5, release=1.5, gain=.35, rev=.6)
    s.breath(s.t(s.b(53)), 1.4, .14)
    # the wall goes
    at = s.b(54)
    s.drum(at, 1.6, 'ff'), s.timp(at, 1.4, 1, 3), s.timp(at, 1.2, 3)
    for note in ('C1', 'C#1', 'G1', 'C2', 'C#2'):
        s.key(at, note, 10, .95, felt=False, gain=1.2, release=4)
    stab(at, 1., beats=3)
    s.sea(at, 44, .75, 1, 6000)
    s.pad('basses', s.b(56), 'C2', 38, .3, attack=4, release=4, swell=.3)
    s.line('cello', 58, 'C3:4 | C#3~:4 | C3:4 | C3:4', .3, to=.2)
    s.line('harmonica', 63, 'r:2 G4:1 G4:1 | E4:4', .2, gain=.55)
    s.master(FULL, '6-breakwater', -17, rt=3.2, dark=4500)
    s.master(GAME, 'storm', -21, rt=3.2, dark=4500, between=(12, 28))


def ninety_seconds():
    """Almost nothing: what is left in a lantern. Glass, a few piano notes, somebody breathing, then not."""
    s = Song(60, 1, 122, 17)
    s.pad('glass', 1, 'F#5', 22, .3, attack=7, release=5, gain=.3, rev=.7)
    s.pad('glass', 52, 'C#5', 18, .26, attack=7, release=5, gain=.24, rev=.7, pan=-.3)
    s.pad('glass', 86, 'F#5', 20, .2, attack=8, release=8, gain=.2, rev=.7, pan=.2)
    at, gap = 4., 4.6
    while at < 98:  # her breathing, slower every time
        s.breath(at, min(2.2, gap * .3), .075, pan=-.05, low=300, high=2600)
        s.breath(at + gap * .42, min(2.8, gap * .4), .05, inhale=False, low=250, high=1800)
        at += gap
        gap *= 1.11
    for beat, note, vel in [(9, 'C#5', .2), (24, 'A#4', .17), (38, 'F#4', .18), (43, 'F4', .12),
                            (61, 'C#4', .15), (108, 'F#3', .14)]:
        s.key(beat, note, 9, vel, release=4)
    for beat, note in [(68, 'C#5'), (70.4, 'C#5'), (73.6, 'A#4')]:  # three notes of the joke
        s.note(bank('harmonica'), note, beat, 1.3, .16, attack=.4, release=1.6, gain=.3, rev=.6)
    s.pedal(36, .12), s.pedal(107, .14)
    s.note(bank('cellos'), 'F#2', 76, 16, .2, attack=6, release=8, gain=.35, rev=.5)
    s.master(FULL, '7-ninety-seconds', -30, rt=4.5, dark=3200)
    s.master(GAME, 'hush', -30, rt=4.5, dark=3200, between=(0, 64))


def first_light():
    """Everyone. Her lullaby as it was, in three, in D major, on a violin; then each of them comes in."""
    s = Song(54, 3, 66, 18, tempo=[(4, 54), (36, 58), (50, 60), (52, 46), (60, 44), (65, 32)])
    tri = {'D': 'D2 A2 F#3 A3', 'G': 'G1 D2 B2 G3', 'A': 'A1 E2 C#3 A3', 'Bm': 'B1 F#2 D3 B3',
           'Em': 'E2 B2 G3 B3', 'F#m': 'F#2 C#3 A3 C#4', 'A7': 'A1 E2 C#3 G3', 'D/F#': 'F#2 A2 D3 A3',
           'As': 'A1 E2 D3 A3'}
    whole = 'D G Em D D G A A7 D/F# A D/F# A7 D G A7 D'
    theme = ("A4:1' A4:1' A4:1 | F#5~:2 E5:1 | D5:1 E5:1 C#5:1 | A4:3 | A4:1' A4:1' A4:1 | G5~!:2 F#5:1 |"
             'E5:1 D5:1 F#5:1 | E5:3 | F#5:1 G5:1 A5:1 | C#6~!:2 B5:1 | A5:1.5 G5:.5 F#5:1 | G5:2 E5:1 |'
             "A4:1' A4:1' A4:1 | F#5:2 E5:1 | D5:2 C#5~:1 | D5:3")

    def harp(start, chords, vel=.36, gain=.75):
        for i, name in enumerate(chords.split()):
            for k, note in enumerate(tri[name].split()):
                s.pluck('harp', s.b(start + i) + k * .5, note, 3 - k * .5, vel, gain, -.25 + .12 * k, release=1.5)

    def piano(start, chords, vel=.28):
        for i, name in enumerate(chords.split()):
            notes = tri[name].split()
            s.key(s.b(start + i), notes[0], 2.9, vel + .05)
            for k, note in enumerate(notes[1:]):
                s.key(s.b(start + i) + 1 + .5 * k, note, 1.9 - .5 * k, vel - .08)
            s.pedal(s.b(start + i), .06)

    def floor(start, chords, vel=.36, gain=.8):
        for i, name in enumerate(chords.split()):
            notes = tri[name].split()
            s.pad('basses', s.b(start + i), notes[0], 2.95, vel, attack=.5, gain=gain, pan=-.2)
            s.pad('cellos', s.b(start + i), notes[2], 2.95, vel, attack=.7, gain=gain * .75, pan=.3)

    piano(0, 'D D G A7', .24)
    s.keys(3, "A4:1' A4:1' A4:1", .26)
    s.breath(s.t(s.b(4)) - .6, .55, .07)
    piano(4, whole, .28)
    s.line('violin', 4, theme, .42, to=.6)
    # Sil's tune from the other bank, in this key; Teo's pump, gentle now
    piano(20, 'D G D A7 D G A D', .24)
    s.line('clarinet', 20, 'A4:1 D5:2 | F#5:1 E5:1, r:1 | A4:1, D5:1.5 F#5:.5 | G5:2 E5:1 | F#5:1 A5:2 |'
                           "B5:1 A5:1' r:1 | E5:1.5 F#5:.5 G5:1 | F#5:3", .52, gain=1.2)
    for i, name in zip(range(24, 36), 'D G A D Bm G Em A Bm G Em As'.split()):
        notes = tri[name].split()
        for k, j in enumerate((1, 2, 3, 2, 1, 2)):
            note = notes[j][:-1] + str(int(notes[j][-1]) + 1)
            s.pluck('marimba', s.b(i) + k * .5, note, .8, .26 + .1 * (k == 0) + .01 * (i - 24), .4, -.35)
        s.pluck('pizz', s.b(i), notes[0], 2, .4, .7)
    # Ines's ground, in the major, with her horn saying what she could not
    floor(28, 'Bm G Em A Bm G Em As', .34)
    s.line('horn', 28, 'D4:3 | D4:2 E4:1 | G4:3 | E4:3 | F#4~:3 | B4:2 A4:1 | G4:2 F#4:1 | E4:3', .5, to=.7, gain=1.8)
    s.line('violin', 32, 'r:3 | r:3 | E5:1 F#5:1 G5:1 | A5:3', .55, to=.75)
    s.timp(s.b(35), .3, 2), s.timp(s.b(35) + 1, .4, 2), s.timp(s.b(35) + 2, .55, 2)
    # all of them, the whole song
    floor(36, whole, .56, 1.)
    harp(36, whole, .5, .75)
    s.line('violin', 36, theme, .82, to=.92, gain=1.6)
    s.line('cello', 36, theme.replace('5:', '4:').replace('6:', '5:').replace('A4:1\'', 'A3:1\'').replace(
        "A4:1 |", "A3:1 |"), .72, gain=1.1)
    s.line('horn', 44, 'A4:3 | A4:3 | A4:3 | B4:2 G4:1 | F#4:3 | A4:3 | G4:3 | F#4:3', .62, gain=.8)
    for i in range(36, 52):
        s.timp(s.b(i), .22 + (.3 if i in (41, 45) else 0), 2 if i % 2 else 3)
    s.drum(s.b(45), .35, 'mf1')
    # everyone stops, and it is their mother's joke, slowly, to close
    plain = ("G4:.5 G4:.5 E4:.5 C4:.5 D4:1 | F4:.5 F4:.5 D4:.5 B3:.5 C4:1 | G4:.5 G4:.5 A4:.5 G4:.5 C5:1 |"
             "F#4~:1.5 G4:1.5 | A4:.5 G4:.5 F4:.5 D4:.5 B3:1 | C4:3")
    moved = []
    for tok in plain.replace('|', ' | ').split():
        if tok == '|' or tok.startswith('r'):
            moved.append(tok)
            continue
        name = tok.split(':')[0].rstrip('~')
        midi = e.m(name) + 2
        names = 'C C# D D# E F F# G G# A A# B'.split()
        moved.append(tok.replace(name, names[midi % 12] + str(midi // 12 - 1), 1))
    s.breath(s.t(s.b(53)) - .7, .7, .09)
    s.line('harmonica', 53, ' '.join(moved), .38, gain=.8)
    for i, name in enumerate('D G D Bm Em D'.split()):
        notes = tri[name].split()
        for k, note in enumerate(notes):
            s.key(s.b(53 + i) + .5 * k, note, 3 - .5 * k, .2)
    s.pedal(s.b(59), .14)
    s.keys(60, "A4:1' A4:1' A4:1 | r:3", .24)
    for k, note in enumerate('D2 A2 F#3 D4 F#4 A4 D5'.split()):
        s.key(s.b(62) + .22 * k, note, 12, .24, release=5)
    s.line('violin', 62, 'F#5:3 | F#5:3 | F#5:3', .34, to=.2)
    s.master(FULL, '8-first-light', -18, rt=2.8, dark=4800)
    s.master(GAME, 'dawn', -21, rt=2.8, dark=4800, between=(36, 52))


def grief():
    """Grief endings have no music. The game wants a file for every mood, so this is very nearly silence."""
    x = np.random.default_rng(0).normal(0, 1e-4, (4 * e.SR, 2)).astype(np.float32)
    e.export(GAME, 'grief', x, None, bitrate='96k')


PIECES = {f.__name__: f for f in (night_round, wheel_pit, quince, works, the_joke, breakwater, ninety_seconds,
                                   first_light, grief)}

if __name__ == '__main__':
    for name in sys.argv[1:] or PIECES:
        PIECES[name]()
    e.manifest(GAME, bpm=72, sync=False, fade=2.2)
    e.tuning_report()
