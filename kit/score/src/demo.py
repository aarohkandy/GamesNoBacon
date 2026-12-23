"""Two audition-only mixes of the finished stems, the way a game would play them (not for the games).
crosswind-round: quiet, contact, last one standing, won. parallax-played: eight bursts, so the tune."""
import json

import numpy as np
import soundfile as sf

import engine as e


def stem(game, name):
    meta = json.loads((e.OUT / game / 'manifest.json').read_text())['stems'][name]
    x, _ = sf.read(e.OUT / game / (name + '.wav'), dtype='float32')
    a = int(meta['start'] * e.SR)
    return x[a:a + int(meta['length'] * e.SR)] if meta['loop'] else x


def lay(out, x, at, secs=None, fade=1.6, gain=1.):
    """Add x at a time; secs loops or cuts it to that long, fading both ends."""
    if secs:
        n = int((secs + fade) * e.SR)
        x = np.tile(x, (n // len(x) + 1, 1))[:n].copy()
        k = int(fade * e.SR)
        x[:k] *= np.linspace(0, 1, k)[:, None]
        x[-k:] *= np.linspace(1, 0, k)[:, None]
    i = int(at * e.SR)
    j = min(len(out), i + len(x))
    out[i:j] += x[:j - i] * gain


def crosswind_round():
    out = np.zeros((int(58 * e.SR), 2), np.float32)
    lay(out, stem('crosswind', 'quiet'), 0, 12.6)
    lay(out, stem('crosswind', 'contact'), 12.6, 15.8)
    lay(out, stem('crosswind', 'last'), 28.4, 12.6)
    lay(out, stem('crosswind', 'won'), 41.5)
    e.export('demo', 'crosswind-round', out, -21, loop=False)


def parallax_played():
    out = np.zeros((int(66 * e.SR), 2), np.float32)
    lay(out, stem('parallax', 'explore'), 0, 62, fade=2)
    at = 2.
    holds = [1.6, .5, 1.2, 2.2, .6, 1.2, 2.0, 3.5]
    tiers = ['lance', 'spark', 'lance', 'full', 'spark', 'lance', 'full', 'full']
    for i, (held, tier) in enumerate(zip(holds, tiers)):
        rise = stem('parallax', f'charge{i}')
        lay(out, rise[:int(min(held, len(rise) / e.SR) * e.SR)], at)
        if held > 1.85:
            lay(out, stem('parallax', f'hold{i}'), at + 1.6, held - 1.6, fade=.25)
        at += held
        lay(out, stem('parallax', f'burst{i}-{tier}'), at)
        at += 4.2
    e.export('demo', 'parallax-played', out[:int((at + 4) * e.SR)], -19, loop=False)


if __name__ == '__main__':
    crosswind_round()
    parallax_played()
