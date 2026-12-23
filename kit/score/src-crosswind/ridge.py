"""LAST TRAIN DOWN. Frostline, a mountain station at blue dusk: it starts as a funeral march on the horns and
breaks into a dance in 7/8 (2+2+3), B minor. The lead is one fiddle; the rails keep the time.
Bars: march 8 | A | A | B | A | march 8 | B | A | B | A  (80, every letter 8)."""
from band import Piece, above, below, chord, near, parse, voicing, note
from fight import pieces, spans

BAR = 7  # quavers
TEMPO = 272
A = '''B4:2> C#5:2 D5:3 | F#5:2 E5:1 D5:1 C#5:3 | E5:2> D5:2 C#5:1 B4:1 A#4:1 | F#4:4 r:3 |
  B4:2> C#5:2 D5:3 | G5:2> F#5:1 E5:1 D5:3 | C#5:2 E5:2 A#4:3 | B4:4 F#4:1 G#4:1 A#4:1 |'''
A_CH = 'Bm Bm Em F#7 Bm G F#7 Bm'.split()
B_ = '''D5:2> D5:2 F#5:3 | A5:4~ F#5:3 | G5:2 F#5:2 E5:3 | F#5:4 C#5:3 | D5:2> E5:2 F#5:3 | G5:2 B5:2 G5:3 |
  F#5:2 E5:2 C#5:3 | B4:7\\ |'''
B_CH = 'D D Em F#m Bm G F#7 Bm'.split()
MARCH = '''B3:7 | D4:4 C#4:3 | E4:7 | C#4:4 A#3:3 | D4:7 | G4:4 D4:3 | E4:4 C#4:3 | D4:7 |'''
MARCH_CH = 'Bm A Em F#7 Bm G F#7 Bm'.split()
COUNTER_A = '''F#4:7 | B4:4 A4:3 | G4:4 B4:3 | A#4:4 C#5:1 B4:1 A#4:1 | B4:7 | B4:4 A4:1 G4:2 | F#4:4 E4:3 |
  D4:2 F#4:2 B4:1 r:2 |'''
BURBLE = '''r:4 F#3:1 B3:1 D4:1 | r:4 F#3:1 A#3:1 C#4:1 | r:7 | C#3:1 E3:1 F#3:1 A#3:1 C#4:1 E4:1 F#4:1 |
  r:4 F#3:1 B3:1 D4:1 | r:4 B3:1 D4:1 G4:1 | r:7 | B2:1 D3:1 F#3:1 B3:1 r:3 |'''
FORM = ['M', 'A', 'A', 'B', 'A', 'M', 'B', 'A', 'B', 'A']
TUNE = {'M': (MARCH, MARCH_CH), 'A': (A, A_CH), 'B': (B_, B_CH)}
CHORDS = [c for part in FORM for c in TUNE[part][1]]


def build(layer):
    p = Piece(80 * BAR, [(0, 236), (6 * BAR, 252), (8 * BAR, TEMPO), (40 * BAR, 240), (46 * BAR, 260),
                         (48 * BAR, TEMPO), (72 * BAR, 284)], {'quiet': 31, 'contact': 32, 'last': 33}[layer])
    {'quiet': quiet, 'contact': contact, 'last': last}[layer](p, p.who)
    return p


def contact(p, w):
    fiddle = w('fiddle', gain=1.25, pan=-.1)
    second = w('fiddle', gain=.6, pan=.45, seed=901)
    clar, bassoon = w('clarinet'), w('bassoon', gain=1.1)
    horn, horn2, bone, bone2 = w('horn'), w('horn', pan=-.62, gain=.85), w('oldbone'), w('bone')
    tuba, bass, acc = w('tuba'), w('pizz'), w('accordion')
    arco = w('arco')
    for s, part in enumerate(FORM):
        text, chs = TUNE[part]
        at = s * 8 * BAR
        for i, sym in enumerate(chs):
            t = at + i * BAR
            r, pcs = chord(sym)
            root, fifth = near(r, 38), near(pcs[2], 40)
            if part == 'M':
                tuba.note(t, root, 3.6, .66, '>')
                tuba.note(t + 4, fifth, 2.6, .5)
                arco.note(t, root, 6.8, .5)
                p.hit('bassdrum', t, .7, 1, cut=600)
                p.hit('bassdrum', t + 4, .4, .7, cut=600)
                p.hit('rim', t + 3, .25, .7)
                p.hit('rim', t + 6, .35, .8)
                p.hit('rim', t + 6.5, .4, .8)
                if i % 2 == 0:
                    p.bell(t, 'B2' if i % 4 == 0 else 'F#3', .6, 1.1)
                continue
            # short short long
            tuba.note(t, root, 1.4, .74, '.')
            tuba.note(t + 2, fifth, 1.2, .55, '.')
            tuba.note(t + 4, root, 2, .68, '.')
            bass.note(t, root, 2, .75)
            bass.note(t + 2, fifth, 2, .55)
            bass.note(t + 4, root + 12, 1, .65)
            bass.note(t + 6, fifth, 1, .5)
            for k, v in ((1, .5), (3, .55), (5, .62), (6, .45)):
                for n in voicing(sym, 61):
                    acc.note(t + k, n, .7, v, '.', .62)
            # the wheels: low hand, high hand, low hand, two high
            p.hit('frame', t, .75)
            p.hit('frame_hi', t + 2, .5)
            p.hit('frame', t + 4, .6, .9)
            p.hit('frame_hi', t + 5, .35)
            p.hit('frame_hi', t + 6, .5)
            for k in range(14):
                p.hit('rim', t + k / 2, .42 if k in (0, 4, 8) else .14, .65, loose=.004)
            p.hit('wood', t + 4, .65)
            p.hit('wood', t + 5, .4)
            p.stomp(t, .65, .85)
            if s >= 3:
                p.stomp(t + 4, .55, .75)
                p.claps(t + 4, .6, .9)
            if s >= 6:
                p.claps(t + 2, .45, .75)
                p.hit('tamb', t + 2, .5)
                p.hit('tamb', t + 6, .4)
            if i % 4 == 3:
                p.hit('anvil', t + 4, .65)
        if part != 'M':
            p.hit('rail', at, .75, 1.1)
            p.roll(at + 7 * BAR + 4, 3, .2, .8, 2)
    for s, part in enumerate(FORM):  # the engine calls before the march and as the dance leaves
        if part == 'M':
            p.whistle(s * 8 * BAR + 3, 'Double', .8, .9, pan=.5)
            p.whistle((s + 1) * 8 * BAR - 5, 'Short', .95, 1.0, pan=.4)
    # the march, on the horns and trombones
    for s, part in enumerate(FORM):
        if part != 'M':
            continue
        at = s * 8 * BAR
        notes, _ = parse(MARCH, BAR)
        for beat, n, dur, flags in notes:
            sym = MARCH_CH[int(beat // BAR)]
            horn.note(at + beat, n, dur, .58, '', 1.3)
            horn2.note(at + beat, below(n, sym), dur, .5, '', 1.2)
            bone.note(at + beat, below(n, sym, 2) - 12, dur, .52, '')
            bone2.note(at + beat, near(chord(sym)[0], 40), dur, .46, '')
        p.roll(at + 6 * BAR, 2 * BAR, .08, .75, 2, .8)
    # the fiddle waits above the second march, then slides up into the dance
    fiddle.note(5 * 8 * BAR + 4 * BAR, note('D5'), 14, .5, '/')
    fiddle.note(5 * 8 * BAR + 6 * BAR, note('A#4'), 7, .55, '~')
    a_count = b_count = 0
    for s, part in enumerate(FORM):
        at = s * 8 * BAR
        if part == 'A':
            a_count += 1
            fiddle.line(at, A, .7 + .04 * a_count, bar=BAR)
            if a_count >= 2:
                clar.line(at, COUNTER_A, .58, bar=BAR)
            if a_count >= 3:
                notes, _ = parse(A, BAR)
                for beat, n, dur, flags in notes:
                    second.note(at + beat, below(n, A_CH[int(beat // BAR)]), dur, .55, flags)
            if a_count in (1, 4):
                bassoon.line(at, BURBLE, .6, bar=BAR)
        elif part == 'B':
            b_count += 1
            fiddle.line(at, B_, .78 + .03 * b_count, bar=BAR)
            notes, _ = parse(B_, BAR)
            for beat, n, dur, flags in notes:
                sym = B_CH[int(beat // BAR)]
                clar.note(at + beat, below(n, sym), dur, .56, flags.replace('~', ''))
                if b_count >= 2:
                    horn.note(at + beat, n - 12, dur, .55, flags.replace('~', ''), .8)
                    bone.note(at + beat, below(n, sym, 2) - 12, dur, .55, flags.replace('~', ''))
            for i, sym in enumerate(B_CH):
                for who, n in zip((bone2, horn2), voicing(sym, 52, 2)):
                    who.note(at + i * BAR + 4, n, 1.6, .55, '.')
        if part != 'M':
            p.hit('crash', at, .55 if part == 'A' else .8)
    end = 80 * BAR - 7
    p.hit('crash', end + 4, .9, 1.2)
    p.hit('anvil', end + 4, .9)


def quiet(p, w):
    horn, horn2 = w('horn', gain=.9, pan=.35), w('horn', gain=.7, pan=-.4)
    reeds = [w('reed'), w('reed', pan=-.3), w('reed', pan=.35)]
    arco = w('arco')
    for i, n_bars, sym in spans(CHORDS):
        arco.note(i * BAR, near(chord(sym)[0], 38), n_bars * BAR - .4, .24)
        for who, n in zip(reeds, voicing(sym, 58)):
            who.note(i * BAR, n, n_bars * BAR - .4, .26)
        if i % 16 == 0:
            p.bell(i * BAR, 'B2', .4, .9, cut=1100)
        if i % 16 == 8:
            p.hit('bowed', i * BAR, .7, 1)
        if i % 32 == 20:
            p.whistle(i * BAR, 'Double', .62, .5, pan=.6, cut=1200)
    notes, _ = parse(MARCH, BAR)
    for s, part in enumerate(FORM):
        if part != 'M' and s not in (3, 8):
            continue
        base = s * 8 * BAR
        for beat, n, dur, flags in notes:
            sym = CHORDS[s * 8 + int(beat // BAR)]
            top = n if part == 'M' else near(chord(sym)[1][1], n)
            horn.note(base + beat, top, dur, .36, '')
            horn2.note(base + beat, below(top, sym), dur, .28, '')


def last(p, w):
    fiddle = w('fiddle', gain=1.1, pan=0)
    trems = [w('trem', gain=.8), w('trem', gain=.7, pan=-.3)]
    for i, sym in enumerate(CHORDS):
        t = i * BAR
        # the wheels, far down the line: 2+2+3
        p.hit('frame', t, .45, .8, cut=450)
        p.hit('frame', t + 2, .22, .6, cut=400)
        p.hit('frame', t + 4, .32, .7, cut=420)
    for i, n_bars, sym in spans(CHORDS):
        for who, n in zip(trems, voicing(sym, 59, 2)):
            who.note(i * BAR, n, n_bars * BAR - .4, .2 + .1 * (i % 16 >= 8))
    # the fiddle alone, remembering two bars of the dance at a time
    for s, part in enumerate(FORM):
        if part == 'M' or s % 2 == 0:
            continue
        notes, _ = parse(TUNE[part][0], BAR)
        for beat, n, dur, flags in notes:
            if int(beat // BAR) in (0, 1, 4, 5):
                fiddle.note(s * 8 * BAR + beat, n - 12, dur, .36, '')


PIECES = pieces('ridge-', build)
