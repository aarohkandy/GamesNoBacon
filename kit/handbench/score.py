"""score.py --videos DIR --traces DIR [--out DIR]: judge what the page did against what the hands really did.
Prints one row per clip and a summary; writes score.json and, for the three worst failures, a strip of
frames showing what the tracker saw (green = tracker points, red ring = true palm)."""
import glob, json, os, sys
import numpy as np

arg = lambda k, d=None: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
VIDEOS, TRACES = arg('--videos'), arg('--traces')
OUT = arg('--out', TRACES)
FPS = 30
PALM = (0, 5, 9, 13, 17)
SIDES = ('left', 'right')


class Clip:
    def __init__(self, path):
        self.name = os.path.basename(path)[:-len('.trace.json')]
        T = self.T = json.load(open(path))
        M = self.M = json.load(open(f'{VIDEOS}/{self.name}.json'))
        self.lead = M['lead']
        n = self.n = len(M['frames'])
        self.total = self.lead + n
        self.W, self.H = M['size']
        aspect = self.H / self.W
        # truth, in the mirrored picture, x and y both in percent of picture WIDTH
        self.true = {s: np.array([[(1 - f[s]['palm'][0]) * 100, f[s]['palm'][1] * 100 * aspect] for f in M['frames']]) for s in SIDES}
        self.visible = {s: np.array([f[s]['inside'] >= 18 for f in M['frames']]) for s in SIDES}
        self.scale = np.array([100, 100 * aspect])
        frm = T['from']
        # what is drawn is judged on the screen: its height in units of its width
        screen = T.get('screen', [16, 9])
        self.drawn_scale = np.array([100, 100 * screen[1] / screen[0]]) if T.get('own') else self.scale
        pts = [(c['t'], c['f']) for c in T['captures'] if c['t'] >= frm] + [(d['t'], d['f']) for d in T['draws'] if d['t'] >= frm and d['f'] is not None]
        pts.sort()
        end = float('inf')
        top = -1
        for i, (t, f) in enumerate(pts):
            if f < top - 30 and i + 2 < len(pts) and pts[i + 1][1] < top - 30 and pts[i + 2][1] < top - 30:
                end = t
                break
            top = max(top, f)
        pts = [p for i, p in enumerate(pts) if i == 0 or p[1] >= pts[i - 1][1] - 30]   # a misread number
        self.span = (frm, end)
        lags = [t - f * 1000 / FPS for t, f in pts if t < end]
        self.zero = float(np.percentile(lags, 10))          # page time at which video frame 0 arrived
        self.vt = lambda t: (t - self.zero) / 1000          # page ms -> video seconds (lead included)

    def at(self, side, seconds):
        i = (seconds * FPS - self.lead)
        i = min(max(i, 0), self.n - 1)
        a = int(i)
        b = min(a + 1, self.n - 1)
        u = i - a
        return self.true[side][a] * (1 - u) + self.true[side][b] * u

    def shown(self, side, seconds):
        """Where the drawing should be: the true palm, in the same units as what is drawn."""
        return self.at(side, seconds) / self.scale * self.drawn_scale

    def speed(self, side, seconds, half=.1):
        return float(np.linalg.norm(self.at(side, seconds + half) - self.at(side, seconds - half))) / (2 * half)

    def is_still(self, side, seconds):
        return all(self.speed(side, seconds - d) < 2.0 for d in (0, .15, .3))

    def vis(self, side, seconds):
        i = int(round(seconds * FPS - self.lead))
        return 0 <= i < self.n and bool(self.visible[side][i])


def judge(c):
    T, M = c.T, c.M
    events = [e for e in T['events'] if c.span[0] <= e['t'] < c.span[1]]
    bursts = [dict(e, at=c.vt(e['t'])) for e in events if e['type'] == 'burst']
    shields = [dict(e, at=c.vt(e['t'])) for e in events if e['type'] == 'shield' and e.get('on')]
    r = dict(clip=c.name, motion=M['motion'], light=M['light'], skin=M['skin'], size=c.W, shots=0, found=0, missed=0,
             mixup=0, false=0, shields=0, shield_found=0, false_shield=0, delays=[], lat=[], fails=[])
    used = set()
    for a in M['actions']:
        if a['type'] == 'shield':
            r['shields'] += 1
            hit = [e for e in shields if a['t_start'] - .1 <= e['at'] <= a['t_end'] + .2 and e['hand'] == a['hand']]
            r['shield_found'] += bool(hit)
            if not hit:
                r['fails'].append(dict(kind='shield missed', t0=a['t_start'], t1=a['t_end'], note=a['hand']))
            continue
        r['shots'] += 1
        window = [(i, e) for i, e in enumerate(bursts) if i not in used and a['t_start'] - .1 <= e['at'] <= a['t_end'] + .5]
        want = a['hand']
        good = next(((i, e) for i, e in window if e['hand'] == want), None)
        label = f"{a['type']} {a['kind']} {a['hand']} {a['open_ms']}ms"
        if good:
            used.add(good[0])
            r['found'] += 1
            r['delays'].append((good[1]['at'] - a['t_open']) * 1000)
            r['lat'].append(good[1]['seen'] - good[1]['t'])
        elif window:
            used.update(i for i, _ in window)
            r['mixup'] += 1
            got = '+'.join(e['hand'] for _, e in window)
            r['fails'].append(dict(kind='wrong hand', t0=a['t_close'], t1=a['t_end'], note=f'{label}: fired {got}'))
        else:
            r['missed'] += 1
            r['fails'].append(dict(kind='missed shot', t0=a['t_close'], t1=a['t_end'], note=label))
    for i, e in enumerate(bursts):
        if i not in used:
            r['false'] += 1
            r['fails'].append(dict(kind='false shot', t0=e['at'] - .7, t1=e['at'] + .1, note=f"{e['hand']} {e['tier']} at {e['at']:.2f}s"))
    if M['motion'] in ('relaxed', 'face'):
        r['false_shield'] = len(shields)

    # what the raw tracker saw, and what was drawn
    seen = total = 0
    raw_err = []
    for x in T['raw']:
        if not c.span[0] <= x['t'] < c.span[1]:
            continue
        s = c.vt(x['t'])
        hands = [np.array([1 - sum(h[j][0] for j in PALM) / 5, sum(h[j][1] for j in PALM) / 5]) * c.scale for h in x['hands']]
        for side in SIDES:
            if not c.vis(side, s):
                continue
            total += 1
            d = min((np.linalg.norm(h - c.at(side, s)) for h in hands), default=99)
            if d < 8:
                seen += 1
                raw_err.append(float(d))
    r['tracker_seen'] = [seen, total]
    r['raw_err'] = raw_err
    draws = [(c.vt(d['t']), d) for d in T['draws'] if c.span[0] <= d['t'] < c.span[1]]
    still, moving, cover, swapped, ghost = [], [], [0, 0], 0, [0, 0]
    jitter, run = [], {s: [] for s in SIDES}

    def flush(side):
        if len(run[side]) >= 8:
            p = np.array(run[side][3:])
            jitter.append(float(np.sqrt(((p - p.mean(0)) ** 2).sum(1).mean())))
        run[side] = []

    big = c.lag_samples = []
    for s, d in draws:
        for side in SIDES:
            p = d[side] and np.array(d[side]) * c.drawn_scale
            if not c.vis(side, s):
                ghost[1] += 1
                ghost[0] += p is not None
                flush(side)
                continue
            cover[1] += 1
            if p is None:
                flush(side)
                continue
            cover[0] += 1
            err = float(np.linalg.norm(p - c.shown(side, s)))
            other = SIDES[side == 'left']
            if err > 12 and np.linalg.norm(p - c.shown(other, s)) < 6:
                swapped += 1
            if c.is_still(side, s):
                still.append(err)
                run[side].append(p)
            else:
                flush(side)
                if c.speed(side, s) > 12:
                    moving.append(err)
            if c.speed(side, s - .1) > 12:
                big.append((c, side, s, p))
    for side in SIDES:
        flush(side)
    r.update(still_err=still, move_err=moving, jitter=jitter, cover=cover, swapped=swapped, ghost=ghost)
    big_err = [e for e in still if e > 10]
    if len(big_err) > 10:
        r['fails'].append(dict(kind='hand drawn far off', t0=c.lead / FPS + 1, t1=c.lead / FPS + 3, note=f'{len(big_err)} still samples over 10% off'))
    ages = [x['age'] for x in T['raw'] if c.span[0] <= x['t'] < c.span[1]]
    r['fps'] = len(ages) / max((draws[-1][0] - draws[0][0]) if draws else 1, 1e-3)   # draws are in video seconds
    r['age'] = float(np.median(ages)) if ages else None
    return r


def lag_of(samples):
    if len(samples) < 20:
        return None
    lags = np.arange(-60, 601, 5)
    err = [np.median([np.linalg.norm(p - c.shown(side, s - L / 1000)) for c, side, s, p in samples]) for L in lags]
    return int(lags[int(np.argmin(err))])


def med(x, f='%.1f'):
    return f % np.median(x) if len(x) else '-'


def strip(c, fail, path):
    from PIL import Image, ImageDraw
    times = np.linspace(fail['t0'] - .05, fail['t1'] + .25, 10)
    raws = [(c.vt(x['t']), x['hands']) for x in c.T['raw'] if c.span[0] <= x['t'] < c.span[1]]
    ev = [(c.vt(e['t']), e) for e in c.T['events'] if c.span[0] <= e['t'] < c.span[1]]
    sheet = Image.new('RGB', (5 * 384, 2 * (384 * c.H // c.W) + 24), 'black')
    ImageDraw.Draw(sheet).text((6, 4), f"{c.name}: {fail['kind']} - {fail['note']}   (green = tracker, red ring = true palm)", fill='white')
    for n, t in enumerate(times):
        k = min(max(int(t * FPS), 0), c.total - 1)
        im = Image.open(f'{VIDEOS}/frames/{c.name}/{k:04d}.jpg').convert('RGB')
        d = ImageDraw.Draw(im)
        u = c.W / 640
        near = min(raws, key=lambda x: abs(x[0] - k / FPS), default=None)
        hands = near[1] if near and abs(near[0] - k / FPS) < .1 else []
        for h in hands:
            p = [(x * c.W, y * c.H) for x, y, *_ in h]
            for f in range(5):
                d.line([p[0]] + p[f * 4 + 1:f * 4 + 5], fill=(60, 255, 90), width=int(2 * u))
        for side in SIDES:
            if c.vis(side, k / FPS):
                x, y = c.M['frames'][max(0, k - c.lead)][side]['palm']
                d.ellipse([x * c.W - 9 * u, y * c.H - 9 * u, x * c.W + 9 * u, y * c.H + 9 * u], outline=(255, 40, 40), width=int(2 * u))
        im = im.resize((384, 384 * c.H // c.W))
        d = ImageDraw.Draw(im)
        near_ev = [f"{e['type']} {e['hand']}" for s, e in ev if abs(s - k / FPS) < .08]
        d.rectangle([0, 0, 384, 16], fill='black')
        d.text((4, 2), f"{k / FPS:.2f}s  tracker: {len(hands)} hand(s)  {' '.join(near_ev)}", fill=(255, 230, 120) if near_ev else 'white')
        sheet.paste(im, (n % 5 * 384, 24 + n // 5 * (384 * c.H // c.W)))
    sheet.save(path, quality=85)


clips = [Clip(p) for p in sorted(glob.glob(f'{TRACES}/*.trace.json'))]
rows = [judge(c) for c in clips]
is_speed = clips[0].T.get('speed')
print(('SPEED RUN (real time)' if is_speed else 'RECOGNITION RUN (slowed clock, every frame processed)'))
print(f"{'clip':30}{'found':>7}{'miss':>5}{'mix':>4}{'false':>6}{'delay':>7}{'shield':>7}{'seen':>6}{'still%':>7}{'move%':>6}{'shake%':>7}{'lag':>5}")
for c, r in zip(clips, rows):
    r['lag'] = lag_of(c.lag_samples)
    s, t = r['tracker_seen']
    print(f"{r['clip']:30}{r['found']:>4}/{r['shots']:<2}{r['missed']:>5}{r['mixup']:>4}{r['false']:>6}{med(r['delays'], '%.0f'):>7}"
          f"{(str(r['shield_found']) + '/' + str(r['shields'])) if r['shields'] else (str(r['false_shield']) + ' false' if r['false_shield'] else '-'):>7}"
          f"{(100 * s // t) if t else 0:>5}%{med(r['still_err']):>7}{med(r['move_err']):>6}{med(r['jitter'], '%.2f'):>7}{str(r['lag'] if r['lag'] is not None else '-'):>5}")


def total(key):
    return sum(r[key] for r in rows)


def pool(key):
    return [v for r in rows for v in r[key]]


def p90(x):
    return '%.1f' % np.percentile(x, 90) if x else '-'


seen = [sum(r['tracker_seen'][i] for r in rows) for i in (0, 1)]
cover = [sum(r['cover'][i] for r in rows) for i in (0, 1)]
ghost = [sum(r['ghost'][i] for r in rows) for i in (0, 1)]
summary = dict(
    clips=len(rows), shots=total('shots'), found=total('found'), missed=total('missed'), mixup=total('mixup'), false_shots=total('false'),
    shields=f"{total('shield_found')}/{total('shields')}", false_shields=total('false_shield'),
    delay_ms_median=med(pool('delays'), '%.0f'), delay_ms_p90=p90(pool('delays')),
    tracker_sees_pct=round(100 * seen[0] / max(seen[1], 1), 1), tracker_err_pct=med(pool('raw_err')),
    drawn_present_pct=round(100 * cover[0] / max(cover[1], 1), 1), drawn_ghost_pct=round(100 * ghost[0] / max(ghost[1], 1), 1),
    still_err_pct=med(pool('still_err')), still_err_p90=p90(pool('still_err')), move_err_pct=med(pool('move_err')), move_err_p90=p90(pool('move_err')),
    shake_pct=med(pool('jitter'), '%.2f'), drawn_lag_ms=lag_of([x for c in clips for x in c.lag_samples]),
    side_swapped_samples=total('swapped'))
if is_speed:
    summary.update(tracking_fps=med([r['fps'] for r in rows], '%.0f'), capture_to_result_ms=med([r['age'] for r in rows if r['age']], '%.0f'),
                   capture_to_shot_ms=med(pool('lat'), '%.0f'))
print()
for k, v in summary.items():
    print(f'  {k:22} {v}')

rank = {'false shot': 0, 'missed shot': 1, 'wrong hand': 2, 'hand drawn far off': 3, 'shield missed': 4}
fails = sorted(((rank[f['kind']], r['missed'] + r['false'] + r['mixup'], i, f) for i, r in enumerate(rows) for f in r['fails']),
               key=lambda x: (x[0], -x[1]))
picked, seen_clips, seen_kinds = [], set(), {}
for _, _, i, f in fails:
    if i not in seen_clips and seen_kinds.get(f['kind'], 0) < 2 and len(picked) < 3:
        picked.append((i, f))
        seen_clips.add(i)
        seen_kinds[f['kind']] = seen_kinds.get(f['kind'], 0) + 1
os.makedirs(OUT, exist_ok=True)
for old in glob.glob(f'{OUT}/worst-*.jpg'):
    os.remove(old)
print('\nworst failures:')
for n, (i, f) in enumerate(picked, 1):
    path = f'{OUT}/worst-{n}.jpg'
    strip(clips[i], f, path)
    print(f"  {n}. {rows[i]['clip']}: {f['kind']} - {f['note']}  ({path})")
print('\nall failures:')
for r in rows:
    for f in r['fails']:
        print(f"  {r['clip']}: {f['kind']} - {f['note']}")
json.dump(dict(summary=summary, clips=[{k: v for k, v in r.items() if k not in ('raw_err', 'still_err', 'move_err', 'jitter', 'delays', 'lat')}
                                       | dict(delay_ms=med(r['delays'], '%.0f'), still_err=med(r['still_err']), move_err=med(r['move_err']),
                                              shake=med(r['jitter'], '%.2f')) for r in rows]),
          open(f'{OUT}/score.json', 'w'), indent=1)
