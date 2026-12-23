#!/usr/bin/env python3
"""Voice takes -> face curves. Runs on render-2 (rerun.sh ships it there).
usage: align.py manifest.json voices_dir out_dir [direction.json]
Aligner: pocketsphinx 5 (BSD-2, CMU; en-us model and CMUdict ship in the wheel)."""
import base64, json, math, os, re, subprocess, sys, tempfile
from multiprocessing import Pool
import numpy as np
import pocketsphinx
from pocketsphinx import Decoder

SR, FPS = 16000, 60
# words missing from CMUdict, or said differently in this game
SAY = {
    'astern': 'AH S T ER N', 'bellweather': 'B EH L W EH DH ER', "chart's": 'CH AA R T S',
    "crossing's": 'K R AO S IH NG Z', 'currant': 'K ER AH N T', "fitter's": 'F IH T ER Z', 'fitters': 'F IH T ER Z',
    'footbridge': 'F UH T B R IH JH', "lift's": 'L IH F T S', "mercy's": 'M ER S IY Z', "mud's": 'M AH D Z',
    'postwoman': 'P OW S T W UH M AH N', "rope's": 'R OW P S', "sump's": 'S AH M P S', 'thumbprint': 'TH AH M P R IH N T',
    "tide'll": 'T AY D AH L', 'unplayed': 'AH N P L EY D', "viaduct's": 'V AY AH D AH K T S',
    'waterline': 'W AO T ER L AY N', 'wheelhouse': 'W IY L HH AW S',
}
VOWELS = 'AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW'.split()
FUNCTION = set("a an the of to and or but in on at for is was are it its i you he she we they me my her his your our "
               "as be am do if so that than then with from by".split())

# viseme targets: jaw, funnel, pucker, stretch, smile, press, rollLower, rollUpper, upperUp, lowerDown, shrug, tongue
KEYS = 'jaw funnel pucker stretch smile press rollL rollU upUp loDn shrug tongue'.split()
def V(**kw): return np.array([kw.get(k, 0.0) for k in KEYS])
SHAPE = {
    'AA': V(jaw=.55, funnel=.06, loDn=.18, upUp=.08), 'AE': V(jaw=.46, stretch=.28, loDn=.28, upUp=.14),
    'AH': V(jaw=.32, loDn=.12, stretch=.05), 'AO': V(jaw=.44, funnel=.48, pucker=.16, loDn=.08),
    'EH': V(jaw=.34, stretch=.22, loDn=.2, upUp=.1), 'ER': V(jaw=.2, funnel=.34, pucker=.24),
    'IH': V(jaw=.21, stretch=.2, smile=.07, loDn=.12), 'IY': V(jaw=.12, stretch=.36, smile=.18, loDn=.14, upUp=.12),
    'UH': V(jaw=.2, funnel=.32, pucker=.4), 'UW': V(jaw=.13, funnel=.26, pucker=.72),
    'P': V(jaw=.06, press=.4, rollL=.12, rollU=.1), 'B': V(jaw=.07, press=.34, rollL=.1, rollU=.08),
    'M': V(jaw=.07, press=.28, rollL=.08, rollU=.06), 'F': V(jaw=.09, rollL=.62, upUp=.22, stretch=.06),
    'V': V(jaw=.1, rollL=.52, upUp=.18), 'TH': V(jaw=.16, tongue=.45, loDn=.12), 'DH': V(jaw=.15, tongue=.3, loDn=.08),
    'T': V(jaw=.11, stretch=.08, loDn=.1), 'D': V(jaw=.13, loDn=.08), 'N': V(jaw=.13, tongue=.08), 'L': V(jaw=.24, tongue=.2),
    'S': V(jaw=.06, stretch=.24, loDn=.2, upUp=.12), 'Z': V(jaw=.07, stretch=.2, loDn=.16, upUp=.1),
    'SH': V(jaw=.11, funnel=.56, pucker=.28, upUp=.15, loDn=.15), 'ZH': V(jaw=.11, funnel=.5, pucker=.25),
    'CH': V(jaw=.12, funnel=.52, pucker=.24, upUp=.14, loDn=.14), 'JH': V(jaw=.13, funnel=.45, pucker=.22),
    'K': V(jaw=.2), 'G': V(jaw=.2), 'NG': V(jaw=.16), 'HH': V(jaw=.24), 'R': V(jaw=.14, funnel=.26, pucker=.34),
    'W': V(jaw=.11, funnel=.3, pucker=.82), 'Y': V(jaw=.13, stretch=.24, smile=.08), 'SIL': V(),
}
SHAPE['OW'] = V(jaw=.36, funnel=.42, pucker=.28)
DIPHTHONG = {'AW': ('AA', 'UH'), 'AY': ('AA', 'IH'), 'EY': ('EH', 'IH'), 'OW': ('OW', 'UH'), 'OY': ('AO', 'IH')}

GROUP = {'jaw': 'jaw', 'funnel': 'round', 'pucker': 'round', 'stretch': 'spread', 'smile': 'spread'}
# (dominance, seconds it reaches back before the sound, seconds it lingers) per channel group
def dominance(ph, group):
    vowel = ph in VOWELS or ph in DIPHTHONG
    if ph == 'SIL': return (.9, .035, .05)
    if group == 'jaw':
        if ph in ('P', 'B', 'M'): return (2.5, .045, .035)
        if vowel: return (1.0, .065, .06)
        return (.45 if ph not in ('F', 'V', 'S', 'Z') else .9, .045, .04)
    if group == 'round':
        if ph in ('W', 'UW', 'OW', 'AO', 'UH', 'SH', 'CH', 'ZH', 'JH', 'R', 'OY'): return (1.0, .095, .07)
        if vowel: return (.55, .06, .05)
        if ph in ('P', 'B', 'M', 'F', 'V'): return (.5, .035, .03)
        return (.08, .04, .04)          # k, t, n... take the lips of their neighbours
    if group == 'spread':
        return (.8 if vowel or ph in ('S', 'Z', 'Y') else .12, .06, .05)
    if ph in ('P', 'B', 'M', 'F', 'V', 'TH', 'DH'): return (1.6, .035, .03)
    return (.5 if vowel else .2, .045, .04)


def smooth(a, sigma):
    r = int(3 * sigma) + 1
    k = np.exp(-.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    return np.convolve(np.pad(a, r, mode='edge'), k / k.sum(), mode='valid')


def analyse(pcm):
    """100 per second: rms (dB), f0 (Hz, 0 = unvoiced), spectral effort (dB, high band over low band)."""
    x = pcm.astype(np.float64) / 32768
    hop, win = 160, 640
    pad = np.pad(x, (win // 2, win))
    n = len(x) // hop + 1
    frames = np.stack([pad[i * hop:i * hop + win] for i in range(n)])
    db = 20 * np.log10(np.sqrt((frames[:, 200:440] ** 2).mean(1)) + 1e-6)
    spec = np.fft.rfft((frames - frames.mean(1, keepdims=True)) * np.hanning(win), 2048)
    power = np.abs(spec) ** 2
    f = np.fft.rfftfreq(2048, 1 / SR)
    effort = 10 * np.log10(power[:, (f > 1000) & (f < 5000)].sum(1) + 1e-9) - 10 * np.log10(power[:, (f > 80) & (f < 1000)].sum(1) + 1e-9)
    ac = np.fft.irfft(power)[:, :win]
    ac /= ac[:, :1] + 1e-9
    lo, hi = SR // 420, SR // 70
    lag = ac[:, lo:hi].argmax(1) + lo
    f0 = np.where((ac[np.arange(n), lag] > .34) & (db > db.max() - 32), SR / lag, 0)
    return db, f0, effort


def clean(text):
    return re.findall(r"[a-z']+", text.lower().replace('’', "'").replace('‘', "'"))


decoder = None
def sounding(db):
    """First and last hundredth of a second with sound in it."""
    thresh = max(np.percentile(db, 95) - 34, -55)
    on = np.where((db[:-2] > thresh) & (db[1:-1] > thresh) & (db[2:] > thresh))[0]
    return (on[0], on[-1] + 2) if on.size else (0, len(db) - 1)


def decoder_reset():
    global decoder
    decoder = None


def align(words, pcm):
    """-> [(phone, start, end, word)] in seconds, silences included."""
    global decoder
    if decoder is None:
        # our own words are appended to a copy of CMUdict (adding them after start-up loses the alignment)
        base = os.path.join(os.path.dirname(pocketsphinx.__file__), 'model', 'en-us', 'cmudict-en-us.dict')
        have = open(base).read()
        known = {l.split(None, 1)[0] for l in have.splitlines() if l}
        with tempfile.NamedTemporaryFile('w', suffix='.dict', delete=False) as f:
            f.write(have + ''.join(f'{w} {p}\n' for w, p in SAY.items() if w not in known))
        decoder = Decoder(samprate=SR, bestpath=False, loglevel='FATAL', beam=1e-100, wbeam=1e-80, pbeam=1e-100, lm=None, dict=f.name)
        os.unlink(f.name)
    words = [w if decoder.lookup_word(w) else w.strip("'") for w in words]
    # the aligner gives leading and trailing silence to the outer sounds, so cut it off first
    first, last = sounding(analyse(pcm)[0])
    skip = max(0, int(first) - 2)
    pcm = pcm[skip * SR // 100:(int(last) + 7) * SR // 100]
    decoder.set_align_text(' '.join(words))
    for second in (False, True):
        if second:
            decoder.set_alignment()
        decoder.start_utt()
        decoder.process_raw(pcm.tobytes(), full_utt=True)
        decoder.end_utt()
    out = []
    for w in decoder.get_alignment():
        name = re.sub(r'\(\d+\)$', '', w.name)
        for p in w:
            ph = p.name if p.name in SHAPE or p.name in DIPHTHONG else 'SIL'
            out.append((ph, (p.start + skip) / 100, (p.start + p.duration + skip) / 100, name))
    if not any(p[0] != 'SIL' for p in out):
        raise RuntimeError('empty alignment')
    return out


def bump(t, at, rise, hold, fall):
    """Smooth 0..1 pulse that is 1 from `at` for `hold` seconds."""
    up = np.clip((t - (at - rise)) / rise, 0, 1)
    down = np.clip(1 - (t - at - hold) / fall, 0, 1)
    a = np.minimum(up, down)
    return a * a * (3 - 2 * a)


def only_words(pcm, spans):
    """Silence everything that is not inside a word, so sighs and breaths are not taken for speech."""
    keep = np.zeros(len(pcm), bool)
    for _, s, e in spans:
        keep[int(max(0, s - .1) * SR):int((e + .1) * SR)] = True
    return np.where(keep, pcm, 0).astype(np.int16), keep


# the one feeling under the words, from the voice direction for the line
FEELING = [('angry', r'angr|anger|furious|snap|bitter|accus|sharp|cold|contempt|hard '),
           ('scared', r'scare|afraid|fear|panic|urgent|alarm|frighten|desperat|shout|warning|danger'),
           ('sad', r'grief|griev|hurt|sad|break|broke|crack|mourn|tear|loss|guilt|ashamed|pain'),
           ('tired', r'tired|weary|flat|heavy|exhaust|resign|numb|hollow|worn|drained'),
           ('warm', r'warm|gentl|tender|smil|wry|fond|kind|relief|laugh|teas|soft|glad|proud')]
UNDER = {   # held for the whole line; brows also pulse on top of it
    'angry': {'browDown': .42, 'eyeSquint': .22, 'noseSneer': .14, 'mouthPress': .12, 'mouthFrown': .14},
    'scared': {'browInnerUp': .55, 'browOuterUp': .28, 'eyeWide': .34, 'mouthStretch': .1},
    'sad': {'browInnerUp': .6, 'mouthFrown': .32, 'lids': .12, 'mouthShrugLower': .14},
    'tired': {'browInnerUp': .18, 'mouthFrown': .12},
    'warm': {'mouthSmile': .3, 'cheekSquint': .16, 'browInnerUp': .08},
    'neutral': {'browInnerUp': .05},
}


def feeling(direction):
    scores = [(len(re.findall(pattern, (direction or '').lower())), -i, name) for i, (name, pattern) in enumerate(FEELING)]
    count, _, name = max(scores)
    return name if count else 'neutral'


def curves(line, pcm, phones, level, ref, rest=None, direction=''):
    """rest: the sounds in the take that are no word (sighs, breaths, gasps), on the same clock."""
    db, f0, effort = analyse(pcm)
    dur = len(pcm) / SR
    n = int(math.ceil(dur * FPS)) + 1
    t = np.arange(n) / FPS
    at = lambda s: min(len(db) - 1, max(0, int(round(s * 100))))
    speech = [p for p in phones if p[0] != 'SIL']
    voiced_db = np.concatenate([db[at(s):at(e) + 1] for _, s, e, _ in speech])
    loud_db = float(np.percentile(voiced_db, 75))
    tilt = float(np.median(np.concatenate([effort[at(s):at(e) + 1] for p, s, e, _ in speech if p in VOWELS or p in DIPHTHONG] or [effort])))
    gain = {'q': .74, 'b': .9, 'n': 1.0, 'u': 1.08, 's': 1.26}.get(level, 1.0)
    gain *= float(np.clip(1 + (loud_db - ref[0]) / 40 + (tilt - ref[1]) / 70, .82, 1.18))

    # stress from the sound: louder, longer, higher vowels than the rest of the line
    vowels = [i for i, p in enumerate(phones) if p[0] in VOWELS or p[0] in DIPHTHONG]
    feat = np.array([[db[at(phones[i][1]):at(phones[i][2]) + 1].mean(), math.log(phones[i][2] - phones[i][1]),
                      (lambda v: math.log(v.max()) if v.size else 0)((lambda a: a[a > 0])(f0[at(phones[i][1]):at(phones[i][2]) + 1]))]
                     for i in vowels])
    stress = {}
    if vowels:
        pitched = feat[:, 2] > 0
        feat[~pitched, 2] = feat[pitched, 2].mean() if pitched.any() else 0
        z = (feat - feat.mean(0)) / (feat.std(0) + 1e-6)
        for i, row in zip(vowels, z):
            s = 1 / (1 + math.exp(-(1.0 * row[0] + .7 * row[1] + .7 * row[2])))
            stress[i] = s * (.45 if phones[i][3] in FUNCTION else 1)

    # segments to blend; diphthongs become two
    segs = []
    for i, (ph, s, e, _) in enumerate(phones):
        if ph == 'SIL':
            shape, scale = SHAPE['SIL'], 1
        else:
            scale = gain
            if i in stress:
                scale *= .56 + .66 * stress[i]
        if ph in DIPHTHONG:
            a, b = DIPHTHONG[ph]
            m = s + (e - s) * .62
            segs += [(a, s, m, SHAPE[a] * scale), (b, m, e, SHAPE[b] * scale)]
        else:
            v = SHAPE[ph] * (scale if ph not in ('P', 'B', 'M', 'F', 'V') else 1)
            # a breath between words is not a closed mouth: short gaps keep the neighbours
            segs.append((ph, s, e, v))

    T = {}
    for gi, key in enumerate(KEYS):
        group = GROUP.get(key, 'lips')
        num, den = np.zeros(n), np.full(n, .04)
        for ph, s, e, v in segs:
            a, back, after = dominance(ph, group)
            if ph == 'SIL' and e - s < .16 and s > .05 and e < dur - .05:
                a = .08
            d = a * np.exp(-((np.maximum(0, s - t) / back) ** 1.5) - (np.maximum(0, t - e) / after) ** 1.5)
            num += d * v[gi]
            den += d
        T[key] = smooth(num / den, .8)
    # nothing moves before the first sound's own reach, nothing lingers after the last
    first, last = speech[0][1], speech[-1][2]
    env = np.clip((t - (max(first, sounding(db)[0] / 100 - .02) - .032)) / .075, 0, 1) * np.clip(1 - (t - (last + .04)) / .22, 0, 1)
    for k in T:
        T[k] *= env

    jaw = T['jaw'] = T['jaw'] * 1.05
    T['loDn'] *= .75
    T['upUp'] *= .6   # the upper lip keeps part of the teeth covered, so what shows changes with the shape
    close = np.zeros(n)
    marks = []
    for ph, s, e, word in phones:
        if ph in ('P', 'B', 'M'):
            # at least two frames fully shut, however short the sound
            hold = max(e - .015 - s, 2.2 / FPS)
            w = bump(t, s - .005, .06 if s > first else .042, hold, .05)
            jaw += (np.minimum(jaw, SHAPE[ph][0]) - jaw) * w
            close = np.maximum(close, w)
            for k in ('press', 'rollL', 'rollU'):
                T[k] = np.maximum(T[k], SHAPE[ph][KEYS.index(k)] * w)
            for k in ('funnel', 'loDn', 'upUp', 'stretch', 'tongue'):
                T[k] *= 1 - w
            marks.append([round(s, 3), round(s - .005 + hold, 3), ph, word])
        elif ph in ('F', 'V'):
            w = bump(t, s, .055, max(e - .01 - s, 2 / FPS), .05)
            jaw += (np.minimum(jaw, SHAPE[ph][0]) - jaw) * w
            T['rollL'] = np.maximum(T['rollL'], SHAPE[ph][KEYS.index('rollL')] * w)
            T['loDn'] *= 1 - w

    # breaths: before the first word and in long pauses the jaw drops a little and the chest fills
    breath = np.zeros(n)
    pauses = [(s, e) for ph, s, e, _ in phones if ph == 'SIL']
    inhales = []
    for s, e in pauses:
        if e >= dur - .06 or e - s < (.14 if s < .05 else .3):
            continue
        length = min(.34, (e - s) * .8)
        start = e - .04 - length
        rise = np.clip((t - start) / (length * .7), 0, 1) * np.clip((e - .0 - t) / (length * .3), 0, 1)
        breath = np.maximum(breath, rise)
        inhales.append([round(start, 3), round(e, 3)])
    jaw += .055 * breath * (1 - jaw)
    sighs = []
    if rest is not None and np.abs(rest).max() > 300:
        other = analyse(rest)[0]
        level_at = np.clip((np.interp(t, np.arange(len(other)) / 100, other) - max(loud_db - 34, -52)) / 24, 0, 1)
        air = smooth(level_at, 3)
        air[air < .08] = 0
        # no words to shape these: the mouth just opens with the air, a little
        jaw += .17 * air * (1 - jaw) * (1 - close)
        breath = np.maximum(breath, air)
        on = np.where((air[1:] > .2) & (air[:-1] <= .2))[0]
        sighs = [round(float(t[i]), 3) for i in on]

    # talking never opens the jaw far; only a shout gets the rest of the range
    most = .75 if level == 's' else .4
    knee = most * .6
    jaw = np.where(jaw > knee, knee + (most - knee) * np.tanh((jaw - knee) / (most - knee)), jaw)

    pulses = lambda: np.zeros(n)
    blink, inner, outer = pulses(), pulses(), pulses()
    # brows: the few syllables the voice leans on
    z_f = {}
    pitched = f0[f0 > 0]
    mean_f, std_f = (float(pitched.mean()), float(pitched.std()) + 1) if pitched.size else (200, 20)
    for i in vowels:
        v = f0[at(phones[i][1]):at(phones[i][2]) + 1]
        z_f[i] = (float(v.max()) - mean_f) / std_f if v.size and v.max() > 0 else 0
    accents, used = [], []
    for score, i in sorted(((stress[i] + .25 * z_f[i], i) for i in vowels), reverse=True):
        s = phones[i][1]
        if score < .8 or len(accents) > dur / 1.6 or any(abs(s - u) < 1.2 for u in used):
            continue
        used.append(s)
        amp = float(np.clip(.26 + .35 * (score - .8), .26, .5)) * min(gain, 1.15)
        inner = np.maximum(inner, amp * bump(t, s + .03, .16, .1, .42))
        outer = np.maximum(outer, amp * .7 * bump(t, s + .05, .16, .08, .4))
        accents.append([round(s, 3), phones[i][3]])
    if line['text'].rstrip('”"’\' ').endswith('?'):
        q = bump(t, last - .2, .3, .35, .5)
        inner, outer = np.maximum(inner, .18 * q), np.maximum(outer, .22 * q)

    # blinks: where a phrase ends, and on a hard sound when the eyes have been open a while
    rng = np.random.default_rng(int(line['id'][:8], 16))
    cand = [(s + .03, 2) for s, e in pauses if e - s > .14 and .25 < s < dur - .1]
    cand += [(s, 1) for ph, s, e, w in phones if ph in ('B', 'P', 'T', 'K', 'D', 'G') and any(abs(s - a[0]) < .25 for a in accents)]
    cand += [(s, 0) for ph, s, e, w in phones if ph in ('B', 'P', 'M', 'T', 'K')]
    cand += [(s + .15, 2) for s in sighs]
    blinks, prev = [], -rng.uniform(.3, 1.6)
    while True:
        gap = rng.uniform(2.2, 3.8)
        window = [c for c in cand if prev + 1.1 <= c[0] <= prev + gap + 1.0]
        if window:
            when = max(window, key=lambda c: (c[1], -abs(c[0] - prev - gap)))[0]
        else:
            later = [c for c in cand if c[0] > prev + gap + 1.0]
            if not later:
                break
            when = prev + gap if prev + gap < dur else dur
        if when >= dur - .08:
            break
        blink = np.maximum(blink, bump(t, when, .065, .035, .11))
        blinks.append(round(float(when), 3))
        prev = when

    feel = feeling(direction)
    tighten = np.zeros(n)
    if feel == 'angry':   # stresses tighten the brow instead of lifting it
        tighten, inner, outer = inner * .8, inner * .2, outer * .4

    # gaze: away while finding the words, back on the word that matters
    gx, gy = np.zeros(n), np.zeros(n)
    key = max(vowels, key=lambda i: stress[i] + .25 * z_f[i]) if vowels else None
    key_at = phones[key][1] if key is not None else first
    side = 1 if rng.random() < .5 else -1
    def look_away(start, end, far=1.0):
        nonlocal side
        if end - start < .18:
            return
        side = -side if rng.random() < .6 else side
        down = {'sad': -.17, 'tired': -.15, 'angry': -.03, 'scared': -.04}.get(feel, -.08)
        hold = (t >= start) & (t < end)
        gx[hold] = side * rng.uniform(.14, .26) * far
        gy[hold] = down * far
    if first > .3:
        look_away(max(0, first - .9), first - .06, .8 if feel == 'angry' else 1)
    for s, e in pauses:
        if e - s >= .34 and s > first and e < last - .1:
            look_away(s + .08, e - .09)
    # tiny jumps while holding the other face
    k = 0
    while k < n:
        step = max(8, int(rng.uniform(.3, 1.1 if feel != 'scared' else .6) * FPS))
        gx[k:k + step] += rng.uniform(-.028, .028)
        gy[k:k + step] += rng.uniform(-.018, .018)
        k += step
    gx, gy = smooth(gx, .7), smooth(gy, .7)
    gy -= .055   # on the listener's mouth and eyes, not over their head: with the chin down the eyes read rolled up
    # a big gaze jump is where people blink
    for i in np.where(np.abs(np.diff(np.hypot(gx, gy))) > .06)[0]:
        when = float(t[i])
        if all(abs(when - b) > 1.0 for b in blinks) and .1 < when < dur - .15:
            blink = np.maximum(blink, bump(t, when, .065, .035, .11))
            blinks.append(round(when, 3))

    # head: a lift with the breath, a dip on each stress, and never quite still between
    force = min(gain, 1.25) * {'angry': 1.3, 'scared': 1.1, 'sad': .7, 'tired': .65}.get(feel, 1)
    pitch = np.full(n, {'sad': .035, 'tired': .025, 'angry': .02, 'scared': -.02}.get(feel, 0.0))
    yaw, roll = np.zeros(n), np.zeros(n)
    for buf, amp in ((pitch, .016), (yaw, .03), (roll, .02)):
        for hz in (.17, .43):
            buf += amp * (.7 if hz > .3 else 1) * np.sin(2 * math.pi * hz * t + rng.uniform(0, 6.3))
    nods = np.zeros(n)
    for i in vowels:
        score = stress[i] + .25 * z_f[i]
        if score > .62:
            beat = bump(t, phones[i][1] + .08, .16, .03, .34) * min(1.2, (score - .5) * 2.2) * force
            nods = np.maximum(nods, beat)
            roll += beat * .014 * (1 if rng.random() < .5 else -1)
    pitch += .055 * nods - .045 * smooth(breath, 3)

    # nobody's mouth is a mirror image
    side = 1 + .09 * np.sin(t * 1.9 + rng.uniform(0, 6))
    L, R = np.clip(side, 0, 1.12), np.clip(2 - side, 0, 1.12) * .94
    wide = np.clip((T['stretch'] + T['smile']) * 1.4, 0, 1)
    big = np.clip((jaw - .14) * 3.2, 0, 1)          # an open vowel drags the cheeks and the folds by the nose
    puff = np.zeros(n)
    for s, e, ph, w in marks:
        if ph != 'M':
            puff = np.maximum(puff, .16 * gain * bump(t, s + .02, .05, max(0, e - s - .03), .05))
    ch = {
        'jawOpen': jaw, 'mouthClose': close * jaw, 'mouthFunnel': T['funnel'], 'mouthPucker': T['pucker'],
        'mouthStretchLeft': T['stretch'] * L, 'mouthStretchRight': T['stretch'] * R,
        'mouthSmileLeft': T['smile'] * L, 'mouthSmileRight': T['smile'] * R,
        'mouthPressLeft': T['press'] * L, 'mouthPressRight': T['press'] * R,
        'mouthRollLower': T['rollL'], 'mouthRollUpper': T['rollU'],
        'mouthUpperUpLeft': T['upUp'] * L, 'mouthUpperUpRight': T['upUp'] * R,
        'mouthLowerDownLeft': T['loDn'] * L, 'mouthLowerDownRight': T['loDn'] * R,
        'tongueOut': T['tongue'], 'cheekPuff': puff,
        'cheekSquintLeft': (.2 * wide + .16 * big) * gain * L, 'cheekSquintRight': (.2 * wide + .16 * big) * gain * R,
        'noseSneerLeft': (.17 * big + .08 * wide) * L, 'noseSneerRight': (.17 * big + .08 * wide) * R,
        'eyeBlinkLeft': blink, 'eyeBlinkRight': blink * .97,
        'browInnerUp': inner, 'browOuterUpLeft': outer, 'browOuterUpRight': outer * .75, 'breath': breath,
        'browDownLeft': tighten, 'browDownRight': tighten * .85,
        'eyeLookDownLeft': np.clip(-(gy + .055) * 1.8, 0, 1), 'eyeLookDownRight': np.clip(-(gy + .055) * 1.8, 0, 1),
        'eyeLookUpLeft': np.clip(gy * 3.5, 0, 1), 'eyeLookUpRight': np.clip(gy * 3.5, 0, 1),
    }
    held = np.clip((t - .05) / .35, 0, 1) * np.clip((dur - t) / .3 + .55, 0, 1)
    for part, amount in UNDER[feel].items():
        if part == 'lids':
            for eye in ('eyeBlinkLeft', 'eyeBlinkRight'):
                ch[eye] = np.maximum(ch[eye], amount * held)
            continue
        names = [part] if part in ('browInnerUp', 'mouthShrugLower') else [part + 'Left', part + 'Right']
        for j, name in enumerate(names):
            value = amount * held * (1 - .12 * j)
            if part.startswith('mouth'):
                value = value * (1 - close)
            ch[name] = np.maximum(ch.get(name, np.zeros(n)), value)

    # numbers to check by: when the sound starts and when the lips start
    loudish = db > max(loud_db - 34, -55)
    on = [k for k in range(max(0, at(first - .15)), len(db) - 2) if loudish[k:k + 3].all()]
    onset = on[0] / 100 if on else first
    joined = rest is not None and first > .2 and analyse(rest)[0][at(first - .2):at(first - .06) + 1].max() > max(loud_db - 34, -55)
    moving = jaw + T['funnel'] + T['pucker'] + T['press'] + T['rollL'] + T['stretch'] - .09 * (breath > 0)
    lip = np.where((moving > .05) & (t >= first - .15))[0]
    lip = float(t[lip[0]]) if lip.size else first
    shut = all(float(np.max((jaw - ch['mouthClose'])[(t >= s - .005) & (t <= e + 1e-6)])) < .02 for s, e, _, _ in marks
               if ((t >= s - .005) & (t <= e + 1e-6)).any())
    words = []
    for ph, s, e, w in phones:
        if ph != 'SIL' and (not words or words[-1][1] != w or s - words[-1][2] > .001):
            words.append([round(s, 3), w, e])
        elif ph != 'SIL':
            words[-1][2] = e
    # independent of the aligner: where the voice itself comes back after a pause, and dips for p and b
    quiet = db < max(loud_db - 26, -52)
    resumes = []
    for i, (ph, s, e, _) in enumerate(phones[:-1]):
        if ph == 'SIL' and e - s >= .15 and e < dur - .2:
            back_at = next((k for k in range(at(s) + 3, at(e) + 20) if k + 2 < len(db) and quiet[k - 1] and not quiet[k:k + 3].any()), None)
            if back_at is not None:
                resumes.append(round((e - back_at / 100) * 1000))
    dips = [bool(db[at(s - .04):at(e + .02) + 1].min() < loud_db - 14) for s, e, ph, _ in marks if ph != 'M']
    data = {
        'fps': FPS, 'dur': round(dur, 3), 'gain': round(gain, 2), 'onset': round(onset, 3),
        'words': [w[:2] for w in words], 'mbp': marks, 'blinks': blinks, 'accents': accents, 'inhales': inhales, 'sighs': sighs,
        'ch': {k: base64.b64encode(np.clip(v * 255 + .5, 0, 255).astype(np.uint8).tobytes()).decode()
               for k, v in ch.items() if v.max() > .004},
        # signed, radians: byte 128 = 0, full scale .4
        'mo': {k: base64.b64encode(np.clip(v / .4 * 127 + 128.5, 0, 255).astype(np.uint8).tobytes()).decode()
               for k, v in (('pitch', pitch), ('yaw', yaw), ('roll', roll), ('gazeX', gx), ('gazeY', gy))},
        'feel': feel,
    }
    stats = {'id': line['id'], 'dur': dur, 'gain': gain, 'sound': onset, 'lips': lip, 'lead_ms': round((onset - lip) * 1000),
             'align_ms': round((first - onset) * 1000), 'mbp': len(marks), 'shut': shut,
             'jaw': float(np.percentile(jaw[(t >= first) & (t <= last)], 95)), 'open': float(jaw.max()), 'shout': level == 's', 'resumes': resumes, 'dips': dips, 'joined': bool(joined), 'feel': feel, 'blinks': len(blinks)}
    return data, stats


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16)


def one(job):
    line, path, level, ref, out, spans, direction = job
    try:
        pcm = load(path)
        heard, script = pcm, set(clean(line['text']))
        if spans:
            spans = [w for w in spans if not (re.fullmatch(r'(u+h+|u+m+|m+h*m*|h+m+|a+h+|o+h+)', re.sub(r'[^a-z]', '', w[0].lower()))
                                              and re.sub(r'[^a-z]', '', w[0].lower()) not in script)]
        if spans:
            said, keep = only_words(pcm, spans)
            power = pcm.astype(np.float64) ** 2
            if power[~keep].sum() < .35 * power.sum():   # otherwise the word times are wrong; ignore them
                pcm = said
        for n, audio in enumerate((pcm, heard, np.pad(heard, SR // 4), (heard * .5).astype(np.int16))):
            try:   # a take the aligner cannot set up usually goes through when given to it a little differently
                phones = align(clean(line['text']), audio)
                if n == 2:
                    phones = [(p, max(0, s - .25), max(0, e - .25), w) for p, s, e, w in phones]
                pcm = heard if n else pcm
                break
            except RuntimeError:
                decoder_reset()
                if n == 3:
                    raise
        # whatever can be heard that the aligner gave to no word moves the mouth by its loudness alone
        rest = heard.copy()
        for ph, s, e, _ in phones:
            if ph != 'SIL':
                rest[int(max(0, s - .04) * SR):int((e + .08) * SR)] = 0
        data, stats = curves(line, pcm, phones, level, ref, rest, direction)
        if spans:
            # their word times are a second opinion on ours: start of each stretch of speech
            ours = [s for s, _ in data['words']]
            stats['second'] = [round(min(abs(s - o) for o in ours) * 1000) for i, (_, s, e) in enumerate(spans)
                               if i and s - spans[i - 1][2] > .15]
        with open(os.path.join(out, line['id'] + '.json'), 'w') as f:
            json.dump(data, f, separators=(',', ':'))
        return stats
    except Exception as error:
        return {'id': line['id'], 'error': f'{type(error).__name__}: {error}', 'text': line['text']}


def measure(path):
    db, f0, effort = analyse(load(path))
    voiced = f0 > 0
    return (float(np.percentile(db[voiced], 75)), float(np.median(effort[voiced]))) if voiced.any() else (-20.0, -10.0)


if __name__ == '__main__':
    manifest, voices, out = sys.argv[1:4]
    levels, directions = {}, {}
    if len(sys.argv) > 4 and os.path.exists(sys.argv[4]):
        rows = json.load(open(sys.argv[4]))
        levels = {r['id']: r.get('level') for r in rows}
        directions = {r['id']: f"{r.get('direction', '')} {r.get('manner', '')}" for r in rows}
    os.makedirs(out, exist_ok=True)
    timed = os.path.join(voices, 'words.json')
    spans = json.load(open(timed)) if os.path.exists(timed) else {}
    lines = [l for l in json.load(open(manifest)) if os.path.exists(os.path.join(voices, l['id'] + '.m4a'))]
    with Pool(min(16, len(os.sched_getaffinity(0)))) as pool:
        # what counts as loud is relative to the whole cast, so measure them all first
        ref = np.median(np.array(pool.map(measure, [os.path.join(voices, l['id'] + '.m4a') for l in lines])), axis=0).tolist()
        stats = pool.map(one, [(l, os.path.join(voices, l['id'] + '.m4a'), levels.get(l['id']), ref, out, spans.get(l['id']), directions.get(l['id'], '')) for l in lines])
    good = [s for s in stats if 'error' not in s]
    json.dump(sorted(s['id'] for s in good), open(os.path.join(out, 'index.json'), 'w'), separators=(',', ':'))
    json.dump({'ref': ref, 'lines': stats}, open(os.path.join(out, '..', 'report.json'), 'w'))
    lead = np.array([s['lead_ms'] for s in good if not s['joined']])
    err = np.array([s['align_ms'] for s in good])
    print(f"lines {len(good)}/{len(lines)}  failed {len(stats) - len(good)}")
    for s in stats:
        if 'error' in s:
            print('  FAIL', s['id'], s['error'], s['text'][:60])
    print(f"lips lead sound by: median {np.median(lead):.0f} ms, p5 {np.percentile(lead, 5):.0f}, p95 {np.percentile(lead, 95):.0f}; "
          f"(on {lead.size} takes that start from silence) within 0..60 ms of lead: {np.mean((lead >= 0) & (lead <= 60)) * 100:.1f}%, within +-60: {np.mean(np.abs(lead) <= 60) * 100:.1f}%")
    print(f"first phone vs sound onset: median {np.median(err):.0f} ms, within +-60: {np.mean(np.abs(err) <= 60) * 100:.1f}%")
    back = np.abs([v for s in good for v in s['resumes']])
    dips = [v for s in good for v in s['dips']]
    print(f"inside the line: {back.size} word starts after a pause, median {np.median(back):.0f} ms from where the voice returns, "
          f"{np.mean(back <= 60) * 100:.1f}% within 60; {np.mean(dips) * 100:.0f}% of {len(dips)} p/b fall on a real dip in the sound")
    second = [v for s in good for v in s.get('second', [])]
    if second:
        print(f"against the voice director's word times ({sum('second' in s for s in good)} takes): median {np.median(second):.0f} ms, "
              f"{np.mean(np.array(second) <= 80) * 100:.1f}% within 80")
    feels = [s['feel'] for s in good]
    print('feeling under the line:', ', '.join(f'{f} {feels.count(f)}' for f in sorted(set(feels))))
    print(f"m/b/p: {sum(s['mbp'] for s in good)} closures, lines with all shut: {sum(s['shut'] for s in good)}/{len(good)}")
