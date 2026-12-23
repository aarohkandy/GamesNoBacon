"""BONDED RUM. Cape Solis, a harbour in fog at first light: a sea-port tango, 2/4, F sharp minor, crotchet 62.
The lead is the bandoneon; a clarinet keeps it company, the bass drags into the downbeats.
Bars: intro 4 | A 16 | B 16 (A major) | break 8 | A 16 | B 16  (76)."""
from band import Piece, above, below, chord, near, parse, voicing, note
from fight import pieces, spans

BAR = 8  # semiquavers
TEMPO = 248
A = '''C#5:3> B4:1 A4:2 G#4:1 A4:1 | F#4:6 r:2 | B4:3> A4:1 G#4:2 F4:1 G#4:1 | C#4:6 r:1 C#4:1 |
  F4:1 G#4:1 B4:1 D5:3> C#5:1 B4:1 | C#5:3 B4:1 G#4:4 | A4:1 C#5:1 F#5:4> F5:1 F#5:1 | C#5:6\\ r:2 |
  D5:3> D5:1 D5:2 C#5:1 B4:1 | F#5:4> D5:2 B4:2 | C#5:3> C#5:1 C#5:2 B4:1 A4:1 | F#4:4 A4:2 C#5:2 |
  C5:3> D#5:1 C5:2 G#4:2 | C#5:3> D#5:1 F5:2 G#5:2 | F#5:2> C#5:1 A4:1 F#4:3 r:1 |
  r:2 C#4:1 F4:1 G#4:1 B4:1 C#5:1 D5:1 |'''
A_CH = 'F#m F#m C#7 C#7 C#7 C#7 F#m F#m Bm Bm F#m F#m G#7 C#7 F#m C#7'.split()
B_ = '''E5:6~ C#5:2 | A4:6 r:2 | D5:4 B4:2 G#4:2 | E4:6 r:2 | B4:2 C#5:1 D5:1 E5:2 F#5:2 | D5:4 B4:4 |
  C#5:2 A4:2 E5:2 C#5:2 | F5:4> C#5:2 r:2 | F#5:6~ D5:2 | A4:2 D5:2 F#5:4 | E5:6 C#5:2 | A#4:2 C#5:2 F#5:4> |
  D5:3 C#5:1 B4:2 F#4:2 | F4:2 G#4:2 B4:2 C#5:2 | A4:4> F#4:4 | F#4:2> r:6 |'''
B_CH = 'A A E7 E7 E7 E7 A C#7 D D A F#7 Bm C#7 F#m F#m'.split()
CHORDS = ['F#m', 'F#m', 'C#7', 'C#7'] + A_CH + B_CH + ['F#m', 'Bm', 'F#m', 'C#7', 'F#m', 'Bm', 'G#7', 'C#7'] + A_CH + B_CH
INTRO, A1, B1, BREAK, A2, B2 = 0, 4, 20, 36, 44, 60


def build(layer):
    # the band leans back at the joins
    marks = [(0, 240), (A1 * BAR, TEMPO), (B1 * BAR - 4, 226), (B1 * BAR, 244), (BREAK * BAR, 232),
             (A2 * BAR - 4, 214), (A2 * BAR, 252), (B2 * BAR, 254), (76 * BAR - 12, 222)]
    p = Piece(76 * BAR, marks, {'quiet': 21, 'contact': 22, 'last': 23}[layer])
    {'quiet': quiet, 'contact': contact, 'last': last}[layer](p, p.who)
    return p


def octave_down(line):
    for n in ('C#4', 'D#4', 'F#4', 'G#4', 'A4', 'B4', 'D5', 'F4'):
        line = line.replace(n + ':', n[:-1] + str(int(n[-1]) - 1) + ':')
    return line


def contact(p, w):
    lead = w('tango', gain=1.25)
    low = w('accordion', gain=.9, pan=.3)
    clar, fiddle = w('clarinet'), w('fiddle', gain=.55, pan=.45)
    bass, arco, piano = w('pizz', gain=1.1), w('arco'), w('piano', gain=1.05)
    bone, bone2, cellos = w('bone_s'), w('oldbone', pan=.5), w('cellos')
    for i, sym in enumerate(CHORDS):
        at = i * BAR
        r, pcs = chord(sym)
        root, fifth = near(r, 38), near(pcs[2], 40)
        in_b = B1 <= i < BREAK or i >= B2
        brk = BREAK <= i < A2
        # marcato in four; every fourth bar the syncopa; the sweet tune walks three-three-two
        if i % 4 == 3 and not brk:
            figure = ((0, .5), (1, .85), (4, .65), (6, .55))
        elif in_b:
            figure = ((0, .85), (3, .65), (4, .45), (6, .7))
        else:
            figure = ((0, .85), (2, .55), (4, .72), (6, .55))
        for k, (beat, v) in enumerate(figure):
            n = root if k % 2 == 0 else fifth
            bass.note(at + beat, n, 1.6, v)
            arco.note(at + beat, n, 1.1, v * .8, '')
            if not brk:
                for tone in voicing(sym, 58):
                    piano.note(at + beat, tone, .8, v - .14, '.', .55)
                piano.note(at + beat, n, 1.1, v - .1, '')
                for tone in voicing(sym, 54):
                    low.note(at + beat, tone, 1.2, v - .1, '.', .6)
        # the drag into the downbeat
        if i % 4 == 0 and i >= A1:
            bass.note(at - 1, root - 2, .9, .5)
            arco.note(at - 1.2, root - 1, 1.1, .55, '~')
        p.hit('bassdrum', at, .5, .7)
        p.hit('rim', at + 4, .35, .8)
        p.hit('rim', at + 6, .25, .7)
        p.hit('rim', at + 7, .4, .8)
        if i >= A1:
            p.hit('wood', at + 2, .35)
            p.hit('wood', at + 6, .5)
        if (in_b or i >= A2) and not brk:
            p.stomp(at, .6, .75)
            p.stomp(at + 4, .45, .55)
        if i % 4 == 3:
            p.hit('anvil', at + 6, .55)
        if i % 8 == 4 and brk:
            p.hit('rail', at, .7)
    # intro: the bass alone would be thin, so the trombones call across the water
    bone2.note(0, note('F#3'), 6, .62, '~')
    bone2.note(8, note('C#3'), 6, .55, '\\')
    bone2.note(16, note('F3'), 6, .66, '~')
    bone2.note(24, note('C#3'), 7, .6)
    for start in (A1, A2):
        lead.line(start * BAR, A, .74 if start == A1 else .84, bar=BAR)
    for start in (B1, B2):
        lead.line(start * BAR, B_, .76 if start == B1 else .86, bar=BAR)
    # clarinet: thirds under the sweet tune, long lines against the hard one
    for start in (B1, B2):
        notes, _ = parse(B_, BAR)
        for beat, n, dur, flags in notes:
            sym = B_CH[int(beat // BAR)]
            clar.note(start * BAR + beat, below(n, sym), dur, .55, flags.replace('~', ''))
            if start == B2:
                fiddle.note(start * BAR + beat, above(n, sym), dur, .55, '')
    against = '''r:4 F#4:4 | A4:8 | G#4:6 r:2 | F4:8 | r:8 | F4:8 | F#4:8~ | A4:4 r:4 |
      B4:8 | D5:8 | A4:8 | C#4:4 F#4:4 | D#4:8 | F4:8 | F#4:8 | r:8 |'''
    clar.line(A2 * BAR, against, .6, bar=BAR)
    cellos.line(A1 * BAR, octave_down(against), .45, bar=BAR)
    cellos.line(A2 * BAR, octave_down(against), .55, bar=BAR)
    # trombone punches on the hard tune the second time
    for i in range(A2, B2):
        sym = CHORDS[i]
        for who, n in zip((bone, bone2), voicing(sym, 52, 2)):
            who.note(i * BAR, n, .9, .68, '>.')
            if i % 2:
                who.note(i * BAR + 3, n, .9, .55, '.')
    # break: rails and the bass walking, the trombone slides about in the fog
    walk = ['F#2', 'A2', 'C#3', 'A2', 'B2', 'D3', 'F#3', 'D3', 'F#2', 'A2', 'C#3', 'F#3', 'F3', 'D3', 'C#3', 'B2',
            'F#2', 'A2', 'C#3', 'A2', 'B2', 'D3', 'F#3', 'D3', 'G#2', 'C3', 'D#3', 'F#3', 'C#3', 'F3', 'G#3', 'B3']
    for k, n in enumerate(walk):
        bass.note(BREAK * BAR + 2 * k, note(n), 1.8, .72 if k % 2 == 0 else .55)
    bone2.line(BREAK * BAR, '''C#3:8~ | D3:6 F3:2/ | F#3:8/ | F3:4 C#3:4\\ | A3:8~ | B3:6 A3:2/ | G#3:8/ |
      r:2 F3:2 G#3:2 B3:2 |''', .66, bar=BAR)
    p.roll((A2 - 1) * BAR + 4, 4, .15, .7, 2)
    for i in (0, BREAK, BREAK + 4):
        p.whistle(i * BAR, 'Sus', .34, 1.0, pan=-.55, cut=1500)  # foghorn
    # the dancers' heels: a slap on the last semiquaver before each new line
    for i in range(A1, B2 + 16, 4):
        p.hit('floor', i * BAR - 1, .9, 1.2)
        p.hit('wood', i * BAR - 1, .8, 1.3)
    p.hit('crash', A2 * BAR, .75)
    p.hit('crash', B2 * BAR, .65)
    for i in (A1, B1, BREAK, BREAK + 4, B2):
        p.bell(i * BAR, 'C#3', .5, .9)
    # chan, chan
    end = 76 * BAR - 8
    for dt, v in ((4, .85), (6, .7)):
        p.stomp(end + dt, v)
        p.hit('anvil', end + dt, v)


def quiet(p, w):
    bass = w('pizz')
    far = w('tango', gain=.55, pan=.3)
    breath = [w('reed', gain=.7), w('reed', gain=.6, pan=-.3)]
    for i, sym in enumerate(CHORDS):
        at = i * BAR
        r, pcs = chord(sym)
        root, fifth = near(r, 38), near(pcs[2], 40)
        # the tango step, barely there
        bass.note(at, root, 2.6, .4)
        bass.note(at + 3, fifth, 1, .2)
        bass.note(at + 4, root + 12, 1.8, .24)
        bass.note(at + 6, fifth, 1.8, .3)
        # the bellows opening and closing every other bar
        if i % 2 == 0:
            for who, n in zip(breath, voicing(sym, 56, 2, rootless=True)):
                who.note(at, n, 6, .26)
        if i % 8 == 0:
            p.bell(at, 'C#3' if i % 16 == 0 else 'F#3', .35, .9, cut=1200)
        if i % 24 == 12:
            p.whistle(at, 'Sus', .34, 1.1, pan=-.55, cut=1100)  # the foghorn
    # somebody across the basin, playing the sweet tune an octave down, then stopping to listen
    notes, _ = parse(B_, BAR)
    for start in (B1, B2):
        for beat, n, dur, flags in notes:
            if (beat // BAR) % 8 < 6:
                far.note(start * BAR + beat, n - 12, dur, .34, '')
    notes, _ = parse(A, BAR)
    for start, bars in ((A1 + 6, (6, 7)), (A1 + 10, (10, 11)), (A2 + 14, (14,))):
        for beat, n, dur, flags in notes:
            if int(beat // BAR) in bars:
                far.note(start * BAR + beat - bars[0] * BAR, n - 12, dur, .32, '')


def last(p, w):
    arco, clar = w('arco', gain=.8), w('clarinet', gain=1.3, pan=.05)
    bass = w('pizz')
    for i, sym in enumerate(CHORDS):
        at = i * BAR
        r, pcs = chord(sym)
        root = near(r, 38)
        bass.note(at, root, 2.6, .52)
        bass.note(at + 3, root, 1, .3)
        if i % 16 == 0:
            p.bell(at, 'F#3', .45, 1, cut=1200)
        if i % 8 == 6:
            p.hit('bowed', at, .6, .7)
        if i % 24 == 12:
            p.whistle(at, 'Sus', .34, .8, pan=-.55, cut=900)
    for i, n_bars, sym in spans(CHORDS):
        if i % 8 >= 4:
            arco.note(i * BAR, near(chord(sym)[0], 38), n_bars * BAR - .5, .26)
    # one clarinet, low, with half the tune
    notes, _ = parse(A, BAR)
    for start in (A1, A2):
        for beat, n, dur, flags in notes:
            if (beat // BAR) % 4 < 2:
                clar.note(start * BAR + beat, n - 12, dur, .42, flags.replace('>', '').replace('\\', ''))


PIECES = pieces('cape-', build)
