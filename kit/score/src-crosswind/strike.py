"""PULL THE POLES, the strike song. (Strikers pulled the trolley poles off the wires to stop the trams.)

4/4, swung, 108 pushing to 116. Verse in D minor, chorus in F, the last chorus lifted to G.
The hook is three notes, twice, a step higher the second time:  C C A-,  D D Bb-.
Form (bars): boots 4 | verse 16 (old trombone) | chorus 16 | verse 16 (accordion, clarinet against it) |
chorus 16 | break: funeral 8, drunk cornet 8, climb 4 | last chorus 16 | tag 4.
The endings (won, lost, matchwon, matchlost) are phrases of this song played other ways."""
import band
from band import Piece, above, below, chord, near, parse, voicing

# ------------------------------------------------------------------ the tune

VERSE = '''D4:1> D4:.5 E4:.5 F4:1 D4:1 | A4:1.5> G#4:.5 A4:1.5 F4:.5 | G4:1 G4:.5 F4:.5 E4:1 C#4:1 |
  D4:2.5~ r:1 A3:.5 | D4:1> D4:.5 E4:.5 F4:1 G4:1 | A#4:1.5> A4:.5 G4:1 D4:1 | A4:1 F4:.5 D4:.5 E4:1 C#4:1 |
  D4:2.5\\ r:.5 D4:.5 E4:.5 | F4:1> F4:1 F4:.5 G4:.5 A4:1 | C5:1.5~ A#4:.5 A4:2 | G4:1> G4:1 G4:.5 A4:.5 A#4:1 |
  C#5:1.5~ B4:.5 A4:1 E4:1 | D4:1> D4:.5 E4:.5 F4:1 D4:1 | A4:1 A#4:1 A4:1 F4:1 | E4:1> G4:1 C#4:1 E4:1 |
  D4:2 r:1 C4:.5 C4:.5 |'''
VERSE_CH = 'Dm Dm A7 Dm Dm Gm A7 Dm F F Gm A7 Dm Bb A7 Dm'.split()

CHORUS = '''A4:2> F4:1 D4:.5 D4:.5 | A#4:2> G4:1 r:.5 A4:.5 | C5:1> C5:.5 A#4:.5 A4:1 F4:1 | G4:2.5 r:.5 C4:.5 C4:.5 |
  A4:2> F4:1 D4:.5 D4:.5 | A#4:2> G4:1 A#4:1 | C5:1.5> D5:.5 C5:1 E4:.5 G4:.5 | F4:3~ r:1 |
  D5:1.5> C#5:.5 D5:1 A4:1 | D5:1 A#4:1 G4:2 | C5:1.5> B4:.5 C5:1 G4:1 | A4:2 r:1 C4:.5 C4:.5 |
  A4:2> F4:1 D4:.5 D4:.5 | A#4:2> G4:1 D5:1 | C5:1> C5:.5 D5:.5 C5:1 E4:.5 G4:.5 | F4:3 r:.5 C4:.25 C4:.25 |'''
CHORUS_CH = 'F Gm F C7 F Gm C7 F Dm Gm C7 F F Gm C7 F'.split()

CLARINET = '''r:1 F4:1 A4:1 F4:1 | D5:3 C5:1 | A#4:2 A4:2 | A4:.5 G#4:.5 A4:.5 C5:.5 D5:1 r:1 |
  r:1 A4:2 A#4:1 | D5:4 | D5:2 C#5:2 | D5:1 r:1 A4:.5 A#4:.5 C5:1 |
  C5:2 A4:2 | A4:1 C5:1 F5:2 | D5:4 | C#5:2 r:.5 E5:.5 G5:.5 E5:.5 |
  F5:2 D5:2 | D5:2 F5:2 | E5:2 C#5:2 | D5:2 r:2 |'''

COUNTER = '''C3:1 D3:.5 E3:.5 F3:2 | G3:1> A3:1 A#3:2 | A3:2 F3:2 | E3:.5 F3:.5 G3:.5 A3:.5 A#3:1 G3:1 |
  F3:4 | A#3:2 G3:2 | E3:2 G3:1 A#3:1 | A3:.5 C4:.5 A3:.5 F3:.5 C3:1 r:1 |
  F3:2 A3:2 | G3:2 D3:2 | E3:2 G3:2 | F3:1 A3:.5 C4:.5 D4:1 C4:1 |
  F3:4~ | G3:2 A#3:2 | G3:2 E3:2 | F3:2 C3:1 r:1 |'''

FUNERAL = '''A3:1.5 A3:.5 F4:2 | D4:3 r:1 | A#3:1.5 A#3:.5 G4:2 | E4:3 r:1 |
  A4:2 G4:1 F4:1 | D4:2 E4:1 F4:1 | E4:2 C#4:2 | D4:4 |'''
FUNERAL_CH = 'Dm Bb Gm A7 Dm Bb A7 Dm'.split()

DRUNK = '''r:.5 A4:.5 A4:.5 F5:.5~ E5:.5 D5:.5 A4:1 | r:.5 A#4:.5 A#4:.5 G5:.5~ F5:.5 E5:.5 D5:1\\ |
  C#5:.5 D5:.5 E5:.5 F5:.5 G5:1.5> E5:.5 | F5:2* D5:1 r:1 | A4:.5 A4:.5 F5:1> A4:.5 A4:.5 F5:1> |
  A#4:.5 A#4:.5 G5:1> A#4:.5 A#4:.5 G5:1> | A5:2~ G5:.5 F5:.5 E5:.5 D5:.5 | C#5:4\\ |'''
DRUNK_CH = 'Dm Gm A7 Dm Dm Gm A7 A7'.split()

CLIMB = '''D4:.5> D4:.5> A4:1> r:2 | E4:.5> E4:.5> B4:1> r:2 | F#4:.5> F#4:.5> C5:1> r:2 | r:3 D4:.5> D4:.5> |'''
CLIMB_CH = 'D7 D7 D7 D7'.split()

TAG = '''r:1 D4:.5> D4:.5> B4:2> | r:1 E4:.5> E4:.5> C5:2> | r:1 D5:.5> D5:.5> D5:1 F#5:1> | G5:1.5> r:2.5 |'''
TAG_CH = 'G C D7 G'.split()


def harmony_line(text, chords, k, transpose=0, shift=0):
    """A second or third part: chord tones under the tune, moving with it."""
    notes, _ = parse(text, 4)
    out = []
    for beat, midi, beats, flags in notes:
        sym = chords[int(beat // 4)]
        out.append((beat, below(midi, sym, k) + transpose + shift, beats, flags))
    return out


def part(player, at, notes, vel, gain=1.):
    for beat, midi, beats, flags in notes:
        player.note(at + beat, midi, beats, vel, flags, gain)


def shift_chord(sym, n):
    r, _ = chord(sym)
    return band.NAMES[(r + n) % 12] + sym[len(sym.rstrip('m7dim')):]


# ------------------------------------------------------------------ the rhythm section

def oompah(tuba, bass, at, chords, vel=.6, walk=True, pizz=True):
    """Tuba on one and three, plucked bass under it and walking into the next chord."""
    for i, sym in enumerate(chords):
        r, pcs = chord(sym)
        root = near(r, 38)
        fifth = near(pcs[2], root - 4)
        b = at + 4 * i
        nxt = near(chord(chords[(i + 1) % len(chords)])[0], 38)
        tuba.note(b, root, .9, vel, '>.')
        tuba.note(b + 2, fifth, .9, vel - .06, '.')
        step = min((near(pc, nxt) for pc in pcs), key=lambda n: (n == nxt, abs(n - nxt)))
        if walk and i % 4 == 3:
            tuba.note(b + 3, step, .5, vel - .08, '.')
        if pizz:
            bass.note(b, root, 1, vel + .05)
            bass.note(b + 1, near(pcs[1], root + 3), 1, vel - .14)
            bass.note(b + 2, fifth, 1, vel - .02)
            bass.note(b + 3, step, 1, vel - .08)


def stride(piano, at, chords, vel=.45, gain=1.):
    last = 62
    for i, sym in enumerate(chords):
        r, _ = chord(sym)
        b = at + 4 * i
        for beat in (0, 2):
            low = near(r, 40) - (5 if beat else 0)
            piano.note(b + beat, low, .8, vel, '>' if not beat else '', gain)
            piano.note(b + beat, low + 12, .8, vel - .1, '', gain * .7)
        for beat in (1, 3):
            for n in voicing(sym, last):
                piano.note(b + beat, n, .45, vel - .1, '.', gain * .55)


def chucks(acc, at, chords, vel=.5, gain=1.):
    """Accordion on the off-beats, with the bellows turning over every two bars."""
    for i, sym in enumerate(chords):
        b = at + 4 * i
        v = voicing(sym, 62)
        for beat, dur, dv in ((.5, .35, -.06), (1.5, .35, -.02), (2.5, .35, -.06), (3.5, .4, .04)):
            for n in v:
                acc.note(b + beat, n, dur, vel + dv + (.08 if i % 2 and beat == 3.5 else 0), '.', gain * .52)


def pads(players, at, chords, vel=.45, centre=57, gain=1.):
    """Held chords, one player a note, each bar breathing."""
    for i, sym in enumerate(chords):
        for p, n in zip(players, voicing(sym, centre, len(players))):
            p.note(at + 4 * i, n, 3.8 if i % 2 == 0 else 3.4, vel + .03 * (i % 4), '', gain)


def drums(p, at, bars, level, snare=True, claps=True, boots=True, fills=True):
    """level 0 sparse, 1 marching, 2 full. The snare never sits down: ghost strokes between every beat."""
    for i in range(bars):
        b = at + 4 * i
        last = fills and i % 4 == 3
        if boots:
            p.stomp(b, .75 + .05 * level, 1)
            p.stomp(b + 2, .65, .85)
            if level >= 2:
                p.stomp(b + 1.5, .5, .6)
        if level >= 2:
            p.hit('bassdrum', b, .75)
            p.hit('bassdrum', b + 2, .55, .8)
        if claps:
            p.claps(b + 1, .6, 1)
            p.claps(b + 3, .68, 1.05)
            if level >= 2 and i % 2:
                p.claps(b + 3.5, .45, .7)
        if snare:
            for k, v in ((0, .35), (.5, .18), (1, .55), (1.5, .2), (1.75, .2), (2, .3), (2.5, .22), (3, .6), (3.5, .28)):
                if last and k >= 2:
                    continue
                p.hit('snare', b + k, v + .08 * level, .8 if level < 2 else 1)
            if last:
                for k in range(8):
                    p.hit('snare', b + 2 + k / 4, .3 + .07 * k, .9, loose=.006 if k != 5 else .022)


class Band:
    def __init__(self, p):
        w = p.who
        self.cornet, self.trumpet = w('cornet'), w('trumpet')
        self.growl = w('growl', rasp=.55)
        self.bone, self.bone2 = w('oldbone'), w('bone')
        self.horn, self.horn2 = w('horn'), w('horn', pan=-.6, gain=.8)
        self.tuba, self.bass = w('tuba'), w('pizz')
        self.piano = w('piano')
        self.acc, self.lead = w('accordion'), w('tango', gain=1.1)
        self.reed = w('reed')
        self.clar = w('clarinet')


def chorus(p, b, at, lift=0, full=False, second=False):
    chords = [shift_chord(c, lift) for c in CHORUS_CH]
    tune = CHORUS.replace('D5:1.5> C#5', 'D5:1.5>* C#5') if second else CHORUS  # one split note, second time round
    b.cornet.line(at, tune, .72 if not full else .84, transpose=lift, gain=1.05 if not full else 1.15)
    part(b.trumpet, at, harmony_line(CHORUS, CHORUS_CH, 1, lift), .5 if not full else .62, .72)
    if full:
        b.clar.line(at, CHORUS, .68, transpose=lift + 12, gain=.7)
        b.growl.line(at, COUNTER, .72, transpose=lift, gain=.62)
        part(b.bone2, at, harmony_line(CHORUS, CHORUS_CH, 2, lift, -12), .62)
    else:
        part(b.bone, at, harmony_line(CHORUS, CHORUS_CH, 1, lift, -12), .62)
        part(b.bone2, at, harmony_line(CHORUS, CHORUS_CH, 2, lift, -12), .52)
    if second:
        part(b.clar, at, [(t, above(m_, CHORUS_CH[int(t // 4)], 1), d, f)
                          for t, m_, d, f in parse(CHORUS, 4)[0]], .5, .75)
    pads([b.horn, b.horn2], at, chords, .5 if not full else .6, 58)
    oompah(b.tuba, b.bass, at, chords, .72 if full else .66)
    stride(b.piano, at, chords, .5 + .08 * full)
    chucks(b.acc, at, chords, .55 + .08 * full)
    drums(p, at, 16, 2 if full else 1)
    for bar in (0, 4, 8, 12):
        p.hit('crash', at + bar * 4, .7 if bar in (0, 8) else .45, 1 if full else .75)
    for bar in range(16):
        if full:
            p.hit('anvil', at + bar * 4 + 1, .55, .9)
            p.hit('anvil', at + bar * 4 + 3, .75, 1)
            p.hit('tamb', at + bar * 4 + 1, .5)
            p.hit('tamb', at + bar * 4 + 3, .6)
        elif bar % 4 == 3:
            p.hit('anvil', at + bar * 4 + 3, .7)


def menu():
    marks = [(0, 108), (20 * 4, 111), (36 * 4, 109), (52 * 4, 112), (68 * 4, 104), (76 * 4, 112),
             (84 * 4, 114), (88 * 4, 117), (105 * 4, 112)]
    p = Piece(108 * 4, marks, 1947, swing=.62)
    b = Band(p)

    # boots in the yard
    for i in range(4):
        at = i * 4
        p.stomp(at, .8)
        p.stomp(at + 1.5, .6, .8)
        p.claps(at + 2, .7, 1.1)
        p.stomp(at + 3, .65, .8)
        if i % 2:
            p.claps(at + 3.5, .55, .8)
            p.hit('anvil', at + 3.5, .6)
    p.hit('rail', 0, .7, 1.2)
    oompah(b.tuba, b.bass, 8, ['Dm', 'A7'], .55, pizz=False)
    b.growl.note(15, band.note('A3'), 1, .7, '/~')
    p.roll(14, 2, .15, .6, 4)

    # verse 1: one old trombone tells it
    at = 4 * 4
    b.growl.line(at, VERSE, .7, transpose=-12, gain=.82)
    oompah(b.tuba, b.bass, at, VERSE_CH, .55)
    stride(b.piano, at, VERSE_CH, .36, .85)
    pads([b.reed], at, VERSE_CH[:8], .4, 57)
    chucks(b.acc, at + 32, VERSE_CH[8:], .44, .8)
    for i in range(16):
        t = at + 4 * i
        p.stomp(t, .55, .8)
        p.hit('rim', t + 1, .4)
        p.hit('rim', t + 3, .55)
        if i >= 8:
            drums(p, t, 1, 0, snare=True, claps=False, boots=False, fills=i in (11, 15))
            p.claps(t + 3, .45, .7)
        if i % 4 == 3:
            p.hit('anvil', t + 3.5, .45, .8)
    # the others answer his long notes
    for t, sym in ((3 * 4 + 1, 'Dm'), (7 * 4 + 1, 'Dm')):
        for who, n in zip((b.horn, b.bone), voicing(sym, 55, 2)):
            who.note(at + t, n, .5, .6, '>.')
            who.note(at + t + 1, n, 1.5, .5, '')

    # chorus 1
    at = 20 * 4
    chorus(p, b, at)

    # verse 2: the accordion takes it, the clarinet argues
    at = 36 * 4
    b.lead.line(at, VERSE, .72, gain=1.05)
    b.clar.line(at, CLARINET, .58, gain=.95)
    b.cornet.line(at + 48, '\n'.join([VERSE.replace('\n', ' ').split('|')[i] + '|' for i in range(12, 16)]), .5,
                  gain=.6)
    oompah(b.tuba, b.bass, at, VERSE_CH, .62)
    stride(b.piano, at, VERSE_CH, .42)
    pads([b.horn, b.bone], at + 32, VERSE_CH[8:], .42, 55, .8)
    drums(p, at, 16, 1, claps=False)
    for i in range(16):
        p.claps(at + 4 * i + 3, .5, .8)
        p.hit('wood', at + 4 * i + 2.5, .5)

    # chorus 2; the tuba cannot wait and comes in early
    at = 52 * 4
    b.tuba.note(at - .5, band.note('F2'), .4, .6, '.')
    chorus(p, b, at, second=True)

    # break: the funeral goes by (half the drum, a bell for each of them)
    at = 68 * 4
    part(b.horn, at, [(t, n + 0, d, f) for t, n, d, f in parse(FUNERAL, 4)[0]], .5, 1.2)
    part(b.bone, at, harmony_line(FUNERAL, FUNERAL_CH, 1, -12), .5, 1.1)
    part(b.bone2, at, harmony_line(FUNERAL, FUNERAL_CH, 2, -12), .45, 1.1)
    b.trumpet.line(at, FUNERAL, .34, gain=.55)
    pads([b.reed, b.reed, b.reed], at, FUNERAL_CH, .4, 55, .85)
    for i, sym in enumerate(FUNERAL_CH):
        root = near(chord(sym)[0], 36)
        b.tuba.note(at + 4 * i, root, 3.6, .5)
        p.hit('bassdrum', at + 4 * i, .5, .9, cut=500)
        p.hit('rim', at + 4 * i + 3, .25, .6)
        p.hit('rim', at + 4 * i + 3.5, .3, .6)
        if i % 2 == 0:
            p.bell(at + 4 * i, 'D3' if i % 4 == 0 else 'A3', .55, 1.1)

    # and breaks into a dance: boots double, the cornet has had too much
    at = 76 * 4
    b.cornet.line(at, DRUNK, .8, gain=1.1)
    oompah(b.tuba, b.bass, at, DRUNK_CH, .66)
    chucks(b.acc, at, DRUNK_CH, .55)
    stride(b.piano, at + 16, DRUNK_CH[4:], .45)
    for i in range(8):
        t = at + 4 * i
        for k in range(4):
            p.stomp(t + k, .7 if k % 2 == 0 else .5, .9 if k % 2 == 0 else .6)
            if i >= 2:
                p.claps(t + k + .5, .55, .85)
        if i >= 4:
            drums(p, t, 1, 1, claps=False, boots=False, fills=i == 7)
            p.hit('anvil', t + 2, .6)
        if i % 2:
            for n in voicing(DRUNK_CH[i], 52, 1):
                b.growl.note(t + 3, n, 1, .7, '>\\')
    p.hit('swell', at + 24, .7)

    # the climb: stop time, then the pickup
    at = 84 * 4
    b.cornet.line(at, CLIMB, .82)
    part(b.trumpet, at, harmony_line(CLIMB, CLIMB_CH, 1), .7, .8)
    part(b.bone, at, harmony_line(CLIMB, CLIMB_CH, 2, 0, -12), .72)
    part(b.bone2, at, harmony_line(CLIMB, CLIMB_CH, 3, 0, -12), .65)
    for i in range(3):
        t = at + 4 * i
        for k in (0, .5, 1):
            p.stomp(t + k, .8)
            p.claps(t + k, .7)
        b.tuba.note(t + 1, band.note('D2') + i, 1, .75, '>')
        p.hit('anvil', t + 1, .8, 1.1)
        p.roll(t + 2, 2, .15, .4 + .15 * i, 4, .8)
    p.roll(at + 12, 4, .2, .95, 6)
    p.hit('swell', at + 12, .9, 1.2)

    # last chorus, up a tone, everyone
    at = 88 * 4
    chorus(p, b, at, lift=2, full=True)

    # tag
    at = 104 * 4
    b.cornet.line(at, TAG, .86, gain=1.1)
    part(b.trumpet, at, harmony_line(TAG, TAG_CH, 1), .72, .8)
    part(b.bone, at, harmony_line(TAG, TAG_CH, 2, 0, -12), .72)
    part(b.bone2, at, harmony_line(TAG, TAG_CH, 3, 0, -12), .66)
    part(b.horn, at, harmony_line(TAG, TAG_CH, 2), .66)
    for i, sym in enumerate(TAG_CH):
        t = at + 4 * i
        root = near(chord(sym)[0], 38)
        if i < 3:
            for k in (0, 2):
                b.tuba.note(t + k, root, .8, .75, '>.')
                b.bass.note(t + k, root, 1, .7)
                p.stomp(t + k, .85)
                p.claps(t + 1 + k, .7)
            p.roll(t + 2, 2, .25, .7, 4, .9)
        else:
            b.tuba.note(t, root, 2, .85, '>')
            b.bass.note(t, root, 2, .8)
            for n in voicing(sym, 60, 4):
                b.acc.note(t, n, 1.5, .7, '>', .6)
                b.piano.note(t, n - 12, 1.5, .7, '>', .6)
            p.stomp(t, 1, 1.3)
            p.hit('crash', t, .9, 1.3)
            p.hit('anvil', t, .9, 1.2)
            p.hit('bassdrum', t, .95, 1.2)
            p.stomp(t + 3, .6, .8)
    p.done('menu', -15.5, bitrate='128k', rt=1.6)


# ------------------------------------------------------------------ endings: the same song, other ways

def won():
    """The last four bars of the chorus, quick and loud: the hook comes home."""
    p = Piece(19, 126, 7, swing=.62)
    b = Band(p)
    bars = [s.strip() for s in CHORUS.replace('\n', ' ').split('|') if s.strip()]
    text = ' | '.join(bars[12:15]) + ' | F4:1> r:.5 F5:.5> F5:2> |'
    p.hit('crash', 2, .8)
    for k in (0, .5, 1, 1.5):
        p.hit('snare', k, .4 + .2 * k)
    at = 2
    b.cornet.line(at, text, .85)
    ch = ['F', 'Gm', 'C7', 'F']
    notes, _ = parse(text, 4)
    for who, k, sh, v in ((b.trumpet, 1, 0, .7), (b.bone, 1, -12, .72), (b.bone2, 2, -12, .62), (b.horn, 2, 0, .6)):
        part(who, at, [(t, below(n, ch[int(t // 4)], k) + sh, d, f) for t, n, d, f in notes], v)
    oompah(b.tuba, b.bass, at, ch[:3], .75)
    chucks(b.acc, at, ch[:3], .6)
    stride(b.piano, at, ch[:3], .55)
    drums(p, at, 3, 2)
    for k in (0, 1.5, 2):
        p.stomp(at + 12 + k, .9)
        p.hit('anvil', at + 12 + k, .8)
    b.tuba.note(at + 14, band.note('F1'), 2, .9, '>')
    b.bass.note(at + 14, band.note('F2'), 2, .8)
    for n in voicing('F', 60, 4):
        b.acc.note(at + 14, n, 1.8, .7, '>', .6)
    p.hit('crash', at + 14, .9, 1.2)
    p.stomp(at + 14, 1, 1.2)
    p.done('won', -15, loop=False, rt=1.6)


def lost():
    """The first line of the chorus, turned minor, one cornet with a shaking lip over the harmonium."""
    p = Piece(19, 84, 8, swing=.6)
    b = Band(p)
    b.cornet.vib = 30
    text = 'r:3 C4:.5 C4:.5 | G#4:2 F4:1 D4:.5 D4:.5 | A#4:2* G4:1 r:1 | G#4:1 G4:.5 F4:.5 E4:1 C4:1 | F4:4\\ |'
    b.cornet.line(0, text, .55, gain=1.1)
    ch = ['C7', 'Fm', 'Gm', 'C7', 'Fm']
    pads([b.reed, b.reed, b.reed], 4, ch[1:4], .45, 55)
    for n in voicing('Fm', 53, 3):
        b.reed.note(16, n, 3, .4)
    for i, sym in enumerate(ch[1:], 1):
        b.tuba.note(4 * i, near(chord(sym)[0], 38), 3.6 if i < 4 else 3, .5)
    b.growl.note(12, band.note('C3'), 3.5, .55, '\\')
    b.growl.note(16, band.note('F2'), 2.8, .5, '~')
    for t in (4, 8, 12):
        p.hit('bassdrum', t, .35, .9, cut=500)
    p.bell(16, 'F3', .5, 1.2)
    p.done('lost', -18, loop=False, rt=2.2)


def matchwon():
    """The chorus's first half as the funeral it nearly was, at a walk; then the second half breaks into a dance."""
    marks = [(0, 72), (15.5, 80), (16, 132), (48, 126)]
    p = Piece(52, marks, 9, swing=.6)
    b = Band(p)
    bars = [s.strip() for s in CHORUS.replace('\n', ' ').split('|') if s.strip()]
    slow = 'r:3 C4:.5 C4:.5 | ' + ' | '.join(bars[0:3]) + ' |'
    b.horn.line(0, slow, .58, gain=1.25)
    b.cornet.line(0, slow, .36, gain=.6)
    ch = ['C7', 'F', 'Gm', 'F']
    notes, _ = parse(slow, 4)
    part(b.bone, 0, [(t, below(n, ch[int(t // 4)], 1) - 12, d, f) for t, n, d, f in notes], .5, 1.1)
    for i in range(1, 4):
        b.tuba.note(4 * i, near(chord(ch[i])[0], 38), 3.7, .55)
        p.hit('bassdrum', 4 * i, .55, .9, cut=600)
        p.bell(4 * i, ('F3', 'D3', 'C3')[i - 1], .5)
    p.roll(14, 2, .15, .9, 8)
    p.hit('swell', 13, .8)
    at = 16
    dance = ' | '.join(bars[4:8]) + ' |'
    again = ' | '.join(bars[12:15]) + ' | F4:1> r:.5 F4:.5 F5:2> |'
    for k, (text, chs) in enumerate(((dance, CHORUS_CH[4:8]), (again, CHORUS_CH[12:16]))):
        t0 = at + 16 * k
        b.cornet.line(t0, text, .86)
        notes, _ = parse(text, 4)
        for who, kk, sh, v in ((b.trumpet, 1, 0, .68), (b.bone, 1, -12, .72), (b.bone2, 2, -12, .6), (b.horn, 2, 0, .6)):
            part(who, t0, [(t, below(n, chs[int(t // 4)], kk) + sh, d, f) for t, n, d, f in notes], v)
        b.clar.line(t0, text, .6, transpose=12, gain=.6 if k else .9)
        oompah(b.tuba, b.bass, t0, chs, .74)
        chucks(b.acc, t0, chs, .62)
        stride(b.piano, t0, chs, .55)
        drums(p, t0, 4 if not k else 3, 2)
        p.hit('crash', t0, .85)
        for i in range(4):
            p.hit('anvil', t0 + 4 * i + 3, .7)
    end = at + 28
    for dt in (0, 1.5, 2):
        p.stomp(end + dt, .9)
        p.claps(end + dt, .8)
    p.hit('crash', end + 2, .95, 1.3)
    p.hit('anvil', end + 2, .9)
    b.tuba.note(end + 2, band.note('F1'), 3, .9, '>')
    for n in voicing('F', 60, 4):
        b.acc.note(end + 2, n, 2.5, .7, '>', .6)
    p.done('matchwon', -15, loop=False, rt=1.7)


def matchlost():
    """The chorus's middle eight ('D, C sharp, D, A') sunk onto the low brass, a muffled drum, one bell."""
    p = Piece(38, 66, 10)
    b = Band(p)
    bars = [s.strip() for s in CHORUS.replace('\n', ' ').split('|') if s.strip()]
    text = ' | '.join(bars[8:11]) + ' | A4:2 r:2 | A4:2 F4:1 D4:.5 D4:.5 | A#4:2 G4:2 | A4:1 G4:1 E4:2 | F4:2 D4:2 |'
    chs = ['Dm', 'Gm', 'C7', 'F', 'Dm', 'Gm', 'A7', 'Dm']
    b.bone.line(0, text, .5, transpose=-12, gain=1.35)
    notes, _ = parse(text, 4)
    part(b.horn, 0, [(t, below(n, chs[int(t // 4)], 1) - 12, d, f) for t, n, d, f in notes], .42)
    pads([b.reed, b.reed, b.reed], 0, chs, .42, 55, 1.1)
    for i, sym in enumerate(chs):
        root = near(chord(sym)[0], 38)
        b.tuba.note(4 * i, root, 3.5, .48)
        b.bass.note(4 * i, root, 2, .4)
        p.hit('bassdrum', 4 * i, .4, .9, cut=450)
        p.hit('rim', 4 * i + 2.5, .15, .5)
        p.hit('rim', 4 * i + 3, .22, .6)
    for n in voicing('Dm', 50, 3):
        b.reed.note(32, n, 4.5, .4)
    b.growl.note(32, band.note('D2'), 4.5, .45)
    for t in (16, 32):
        p.bell(t, 'D3', .55, 1.2)
    p.done('matchlost', -18, loop=False, rt=2.6)


PIECES = {'menu': menu, 'won': won, 'lost': lost, 'matchwon': matchwon, 'matchlost': matchlost}
