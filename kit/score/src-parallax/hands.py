"""The hands as an instrument: the one-shot sounds the player (score.js) puts together on the beat.

Per context (main, rain, aphelion, port), in that piece's key and on its own lead:
  <ctx>-n<midi>  one note of the piece's tune          <ctx>-swell  light gathering (7 s, rising)
  <ctx>-miss     a dull thud on the home note          <ctx>-give   the soft way to let go
  <ctx>-lift     how the music comes back after the big burst
Shared skins: hit-spark, hit-lance, hit-full, big.
"""
import json

import numpy as np

import band
import engine as e
import main as M
import places as P
from band import Song, m

GAME = 'px-hands'


def names(texts):
    return [tok.split(':')[0] for t in texts for tok in t.split() if tok != '|' and not tok.startswith('r:')]


# the tune each context spells out, one note per burst, and the ladder its ornaments climb
TUNES = {
    'main': names(M.THEME),
    'rain': names(P.R_A1),
    'aphelion': names(P.A_A1),
    'port': names(P.CALL1 + P.ANS1 + P.CALL2 + P.ANS2),
}
EXTRA = {'main': ['F5', 'A5'], 'rain': ['F#4', 'E5', 'G5', 'B5'], 'aphelion': ['F#5', 'G#5'], 'port': ['C5', 'F5']}
HOME = {'main': ('D2', ['D3', 'A3', 'F4', 'D5']), 'rain': ('E2', ['E3', 'B3', 'G4', 'E5']),
        'aphelion': ('C#2', ['C#3', 'G#3', 'E4', 'C#5']), 'port': ('A#1', ['A#2', 'F3', 'C#4', 'A#4'])}
BEATS = {'main': (60 / 84, 4), 'rain': (1.0, 2), 'aphelion': (2 / 7 * 3.5, 2), 'port': (60 / 132, 3)}


def one(name, secs, build, *, peak=None, rms=None, rt=1.6, dark=6000, floor=-52):
    s = Song(1.0, secs, 1, seed=sum(map(ord, name)), tail=4.)
    build(s)
    x = s.mix['all'].render(rt=rt, loop=False, dark=dark, seed=5)
    x = e.trim(x, floor)
    x[-int(.08 * e.SR):] *= np.linspace(1, 0, int(.08 * e.SR), dtype=np.float32)[:, None]
    if rms:
        head = x[:int(.45 * e.SR)]
        x = x * (10 ** (rms / 20) / (np.sqrt(np.mean(head ** 2)) + 1e-9))
    if peak:
        x = x * (10 ** (peak / 20) / np.abs(x).max())
    x = x * min(1, .6 / np.abs(x).max())    # AAC overshoots sharp attacks by a few dB
    e.export(GAME, name, x, None, loop=False, bitrate='56k')


def note_voices(ctx, s, midi):
    T = .02
    if ctx == 'main':
        s.n('all', 'piano', midi, 1, T, 1.1, .82, 1.3, rev=.3)
        s.n('all', 'glass', midi + 12, 1, T, .7, .5, .12, .3, rev=.5)
    elif ctx == 'rain':
        s.n('all', 'mbira', midi, 1, T, 1.1, .85, 1.0, rev=.34)
        s.n('all', 'piano', midi, 1, T, .9, .55, .9, -.2, rev=.34)
    elif ctx == 'aphelion':
        s.n('all', 'chimes', midi, 1, T, 1.0, .75, 1.0, rev=.45)
        s.n('all', 'glass', midi, 1, T, .8, .5, .3, -.3, rev=.5)
        s.d('all', 'slithi', 1, T, .5, .45, .2, tune=-2)
    else:
        s.n('all', 'shout' if midi < m('A#4') else 'shout-a', midi, 1, T, .5, .85, .95, rev=.45)
        s.n('all', 'piano', midi - 12, 1, T, .9, .7, .85, -.2, rev=.35)
        if midi < m('C4'):    # the men's shout is weakest down here: the piano doubles it in unison
            s.n('all', 'piano', midi, 1, T, .9, .7, .9, .2, rev=.35)


def hits():
    def spark(s):
        s.d('all', 'tak', 1, .02, .8, 1.0, .1)
        s.d('all', 'finger', 1, .02, .7, .9, -.2)

    def lance(s):
        s.d('all', 'frame', 1, .02, .92, 1.0, -.15)
        s.d('all', 'slap', 1, .02, .7, .8, .2)
        s.claps('all', 1, .025, .6, .5, 2)
        s.d('all', 'heart', 1, .02, .7, 1.0)

    def full(s):
        s.d('all', 'boom', 1, .02, .9, 1.1)
        s.d('all', 'frame', 1, .02, 1., 1.0, -.25)
        s.d('all', 'tomlo', 1, .02, .9, .9, .3)
        s.claps('all', 1, .025, .85, .62, 5)
        s.d('all', 'heart', 1, .02, .9, 1.1)

    def big(s):
        s.d('all', 'boom', 1, .02, 1., 1.4, rev=.4)
        s.d('all', 'kick', 1, .02, 1., 1.0, rev=.4)
        s.d('all', 'heart', 1, .02, 1., 1.3)
        s.d('all', 'tomlo', 1, .02, 1., 1.0, -.3, rev=.4)
        s.d('all', 'gong', 1, .02, .8, .8, rev=.45)
        s.d('all', 'crash', 1, .02, .9, .7, .25, rev=.45)
        s.claps('all', 1, .025, 1., .6, 5)
        for k, note in enumerate(('A2', 'D3', 'A3')):
            s.n('all', 'ch-b' if k < 2 else 'ch-t', note, 1, .03, .7, .7, .35, (-.4, 0, .4)[k], rev=.6)

    one('hit-spark', 1, spark, peak=-9)
    one('hit-lance', 2, lance, peak=-6)
    one('hit-full', 3, full, peak=-4, rt=2.4)
    one('big', 5, big, peak=-3, rt=3.6, floor=-48)


def context(ctx):
    notes = sorted({m(n) for n in TUNES[ctx] + EXTRA[ctx]})
    for midi in notes:
        one('%s-n%d' % (ctx, midi), 2.2, lambda s: note_voices(ctx, s, midi), rms=-17, floor=-44, rt=1.3)
    low, chord = HOME[ctx]

    def miss(s):
        s.d('all', 'framem', 1, .02, .75, 1.0, tune=-5)
        s.d('all', 'heart', 1, .02, .8, 1.0, tune=-2)
        x = band.i_piano(m(low) + 12, .22, .6, s.rng)
        s.mix['all'].add(e.filt(x, 'lowpass', 420), .03, 1.6, 0, rev=.1)

    def give(s):
        for inst, note, pan, at in (('alto-u', chord[2], -.35, .02), ('sop-u', chord[3], .35, .25)):
            s.n('all', inst, note, 1, at, 2.1, .55, .7, pan, rev=.55)
        s.n('all', 'glass', m(chord[3]) + 0, 1, .1, 1.8, .45, .4, rev=.6)
        s.n('all', 'cello', chord[0], 1, .1, 2.0, .4, .6, rev=.45)

    def lift(s):
        s.d('all', 'boom', 1, .02, .85, 1.0, rev=.4)
        s.d('all', 'crash', 1, .02, .65, .55, rev=.45)
        s.claps('all', 1, .025, .8, .55, 5)
        parts = (('ch-b', chord[0], 0), ('ch-t', chord[1], .5), ('ch-a', chord[2], -.5), ('ch-s', chord[3], .2))
        for inst, note, pan in parts:
            s.n('all', inst.replace('ch-b', 'bari').replace('ch-t', 'shout').replace('ch-a', 'shout-a')
                .replace('ch-s', 'sop'), note, 1, .02, 1.6, .85, .5, pan, rev=.55)
        s.n('all', 'piano', low, 1, .02, 1.6, .85, 1.2, rev=.4)

    def swell(s):
        # everything leans in for three seconds, then holds its breath
        x = band.i_voice('alto', 'in', .02)(m('C4'), 1.2, .7, s.rng)
        s.mix['all'].add(x, .02, 1.0, 0, rev=.4)
        for inst, note, pan, vel in (('trem', chord[0], -.3, .6), ('trem', chord[1], .3, .6), ('viola', chord[2], -.5, .5),
                                     ('ch-a', chord[2], .5, .55), ('ch-s', chord[3], -.2, .5),
                                     ('ch-b', chord[0], 0, .55)):
            x = band.INST[inst](m(note), 7., vel, np.random.default_rng(m(note)))
            ramp = np.clip(np.arange(len(x)) / (3.2 * e.SR), .03, 1) ** 1.6
            s.mix['all'].add(x * ramp[:, None].astype(np.float32), .05, .55, pan, rev=.45)

    one('%s-miss' % ctx, 1, miss, peak=-8, rt=.6, dark=2200, floor=-36)
    one('%s-give' % ctx, 3.2, give, peak=-9, rt=2.2, floor=-40)
    one('%s-lift' % ctx, 2.6, lift, peak=-5, rt=2.2, floor=-40)
    one('%s-swell' % ctx, 8, swell, peak=-9, rt=2.4)


if __name__ == '__main__':
    hits()
    for c in TUNES:
        context(c)
    ladders = {}
    for c, tune in TUNES.items():
        notes = sorted({m(n) for n in tune + EXTRA[c]})
        ladders[c] = {'notes': notes, 'tune': [notes.index(m(n)) for n in tune]}
    (e.OUT / GAME / 'ladders.json').write_text(json.dumps(ladders))
