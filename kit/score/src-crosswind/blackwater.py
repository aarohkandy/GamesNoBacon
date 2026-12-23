"""PARAFFIN. Blackwater at night: rain, the chandlery burning, boots. 12/8 stomp in C minor, dotted crotchet 88.
The lead is a trombone that growls; the cornet only joins to shout.
Bars: riff 4 | A 8 | A 8 | B shout 8 | break 4 | A 8 | B 8  (48)."""
from band import Piece, above, below, chord, near, parse, voicing, note
from fight import pieces, spans

BAR = 12  # quavers
A = '''C3:3> D#3:2 F3:1 F#3:2 G3:1 D#3:3 | G3:5\\ r:1 F3:2 D#3:1 C3:3 | F3:3> G#3:2 A#3:1 B3:2 C4:1 G#3:3 |
  G3:3 D#3:2 D3:1 C3:6 | D#3:2> D#3:1 F#3:3~ G#3:2 C4:1 D#4:3 | D4:3> B3:2 G3:1 F3:3 D3:3 |
  C3:2 D#3:1 G3:2 A#3:1 C4:6~ | r:3 G2:2 A#2:1 B2:3> r:3 |'''
A_CH = 'Cm Cm Fm Cm Ab7 G7 Cm G7'.split()
B_ = '''D#4:2> D#4:1 G4:3 A#4:2 G4:1 D#4:3 | F4:5~ D4:1 G#4:6 | G4:2> G4:1 D#4:3 C4:2 D#4:1 G4:3 | C4:9\\ r:3 |
  G#4:2> G#4:1 F4:3 C5:3 G#4:3 | G4:6~ D#4:3 C4:3 | D#4:2 F#4:1 G#4:3 C5:2 G#4:1 F#4:3 | G4:6> B3:2 D4:1 G4:3 |'''
B_CH = 'Eb Bb7 Cm Cm Fm Cm Ab7 G7'.split()
# the cornet leaning over the trombone's third time through
ANSWER = '''r:9 G4:2 A#4:1 | C5:5~ r:1 A#4:2 G4:1 D#4:3 | r:9 G#4:2 C5:1 | D#5:3 C5:3 G4:6\\ |
  r:6 G#4:2 C5:1 F#4:3 | r:6 B4:3 D5:3 | C5:2> C5:1 A#4:3 G4:6 | B4:9> r:3 |'''
CHORDS = ['Cm', 'Cm', 'Cm', 'G7'] + A_CH + A_CH + B_CH + ['Cm', 'Cm', 'Ab7', 'G7'] + A_CH + B_CH
# bar numbers
INTRO, A1, A2, B1, BREAK, A3, B2 = 0, 4, 12, 20, 28, 32, 40
TEMPO = 264  # quavers a minute


def riff(tuba, bass, at, sym, vel):
    r, pcs = chord(sym)
    root = near(r, 36)
    third = (pcs[1] - r) % 12
    for beat, step, dur in ((0, 0, 2), (2, 0, 1), (3, third, 2), (5, 5, 1), (6, 7, 2), (8, 7, 1), (9, 10, 2), (11, 7, 1)):
        v = vel + (.1 if beat in (0, 6) else -.04)
        if tuba:
            tuba.note(at + beat, root + step, dur * .85, v, '.' if dur == 1 else '')
        if bass:
            bass.note(at + beat, root + step, dur, v)


def build(layer):
    p = Piece(48 * BAR, TEMPO, {'quiet': 11, 'contact': 12, 'last': 13}[layer])
    {'quiet': quiet, 'contact': contact, 'last': last}[layer](p, p.who)
    return p


def contact(p, w):
    lead = w('growl', rasp=.75, gain=1.2, pan=-.05)
    mate = w('oldbone', rasp=.3, pan=.35)
    cornet, trumpet = w('cornet'), w('trumpet')
    horn, horn2, bone = w('horn'), w('horn', pan=-.62, gain=.85), w('bone')
    tuba, bass, piano, acc = w('tuba'), w('pizz'), w('piano'), w('accordion')
    for i, sym in enumerate(CHORDS):
        at = i * BAR
        brk = BREAK <= i < A3
        intro = i < A1
        riff(tuba, bass, at, sym, .7 if not intro else .6)
        # boots on one and three, claps on two and four
        p.stomp(at, .85)
        p.stomp(at + 6, .75, .9)
        p.hit('bassdrum', at, .7)
        p.hit('bassdrum', at + 5, .35, .6)
        p.hit('bassdrum', at + 6, .55, .8)
        if not intro:
            p.claps(at + 3, .65)
            p.claps(at + 9, .72, 1.05)
        for k, v in ((0, .3), (2, .2), (3, .6), (5, .22), (6, .3), (8, .2), (9, .65), (11, .3)):
            p.hit('snare', at + k, v, .9 if i >= A1 else .5, loose=.008)
        if i % 2:
            p.hit('anvil', at + 9, .65)
        if brk:
            for k in (1.5, 4.5, 7.5, 10.5):
                p.hit('rim', at + k, .45)
            p.hit('anvil', at + 3, .8, 1.1)
            p.hit('anvil', at + 7, .5, .9)
            p.claps(at + 11, .6, .9)
        if not intro and not brk:
            # piano shuffles on the last quaver of every beat
            v = voicing(sym, 60)
            for k in (2, 5, 8, 11):
                for n in v:
                    piano.note(at + k, n, .8, .5, '.', .55)
                piano.note(at + k - 2, near(chord(sym)[0], 40), 1, .5, '', .9)
        if i >= A2 and not brk:
            stab = voicing(sym, 56)
            for who, n in zip((horn, horn2, bone), stab):
                who.note(at + 5, n, .7, .66, '>.')
                who.note(at + 11, n, .7, .58, '.')
        if B1 <= i < BREAK or i >= B2:
            for n in voicing(sym, 64):
                acc.note(at, n, 5.5, .55, '', .6)
                acc.note(at + 6, n, 5.5, .62, '', .6)
    lead.line(A1 * BAR, A, .76, bar=BAR)
    lead.line(A2 * BAR, A, .84, bar=BAR)
    lead.line(A3 * BAR, A, .84, bar=BAR)
    for start in (A2, A3):  # the second trombone doubles the ends of phrases, a third under
        notes, _ = parse(A, BAR)
        for beat, n, dur, flags in notes:
            bar_i = int(beat // BAR)
            if bar_i in (3, 6, 7):
                mate.note(start * BAR + beat, below(n, A_CH[bar_i]), dur, .66, flags)
    cornet.line(A3 * BAR, ANSWER, .7, bar=BAR, gain=.85)
    for start in (B1, B2):
        at = start * BAR
        cornet.line(at, B_, .82, bar=BAR)
        lead.line(at, B_, .82, bar=BAR, transpose=-12, gain=.85)
        notes, _ = parse(B_, BAR)
        for beat, n, dur, flags in notes:
            sym = B_CH[int(beat // BAR)]
            trumpet.note(at + beat, below(n, sym), dur, .66, flags, .8)
            mate.note(at + beat, below(n, sym, 2) - 12, dur, .66, flags)
            if start == B2:
                horn.note(at + beat, below(n, sym), dur, .6, flags, .8)
        p.hit('crash', at, .85, 1.1)
        p.hit('crash', at + 4 * BAR, .6)
    for i in (A1, A2, A3):
        p.hit('rail', i * BAR, .7, 1)
    for i in (B1 - 1, B2 - 1, BREAK + 3):
        p.roll(i * BAR + 6, 6, .2, .85, 2)
    p.hit('crash', A3 * BAR, .8)
    # the break: somebody is beating the fire alarm, and the trombone slides off his chair
    for k in range(18):
        p.hit('anvil', (BREAK + 2) * BAR + k * (2 if k < 6 else 1) + (0 if k < 6 else 6), .45 + .03 * k, .8)
    for bar, a in ((0, 'G3'), (1, 'G#3'), (2, 'B3'), (3, 'D4')):
        lead.note((BREAK + bar) * BAR + 6, note(a), 5, .8, '~\\')


def quiet(p, w):
    bass = w('pizz', gain=1.15)
    lead = w('growl', rasp=.35, gain=.62, pan=.15)
    mate = w('bassoon', gain=.55, pan=-.35)
    for i, sym in enumerate(CHORDS):
        at = i * BAR
        r, pcs = chord(sym)
        root = near(r, 36)
        third = (pcs[1] - r) % 12
        # the riff on tiptoe: one note to a beat, the pickup into the next bar
        for beat, step, v in ((0, 0, .46), (3, third, .3), (6, 7, .38), (9, 10, .28), (11, 7, .26)):
            if i % 4 == 3 and beat > 6:
                continue
            bass.note(at + beat, root + step, 2.5 if beat != 11 else 1, v)
        if i % 8 == 7:
            mate.note(at + 6, root + 12, 2, .3, '.')
            mate.note(at + 9, root + 13, 3, .34, '\\')
        if i % 8 == 6:
            p.hit('bowed', at, .6, .8)
        if i in (A2 - 2, B2 - 2):
            p.whistle(at, 'Fall', .45, .55, pan=.5, cut=1300)
    notes, _ = parse(A, BAR)
    for start, bars in ((A1, (0, 1)), (A2 + 4, (4, 5)), (A3 + 2, (2, 3))):
        for beat, n, dur, flags in notes:
            if int(beat // BAR) in bars:
                lead.note(start * BAR + beat - bars[0] * BAR, n, dur, .4, flags.replace('>', ''))


def last(p, w):
    arco, horn = w('arco'), w('horn', pan=.1, gain=1.35)
    low = [w('cellos', gain=.8), w('cellos', gain=.7, pan=-.3)]
    for i, sym in enumerate(CHORDS):
        at = i * BAR
        root = near(chord(sym)[0], 36)
        # a heart, not a drum kit: two thuds a bar
        p.hit('bassdrum', at, .45, .9, cut=350)
        p.hit('bassdrum', at + 2, .25, .7, cut=300)
        arco.note(at, root, 11.6, .36)
    for i, n_bars, sym in spans(CHORDS):
        if i % 4 >= 2:
            for who, n in zip(low, voicing(sym, 49, 2)):
                who.note(i * BAR, n, n_bars * BAR - 1, .28)
    # the strike song's hook, in the minor, very far off
    hook = 'r:6 G3:3 G3:3 | D#4:9 C4:3 | r:6 G#3:3 G#3:3 | F4:3 D#4:9\\ |'
    for start in (A1, A2, A3):
        horn.line(start * BAR, hook, .42, bar=BAR)


PIECES = pieces('', build)
