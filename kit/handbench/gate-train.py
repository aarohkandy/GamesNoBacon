"""gate-train.py data.json [--out throw-gate-weights.js]
Make data.json: DET=.25 TRK=.3 CROP=1 python lm.py <dir> <videos> (landmarks, on a server), then
  node gate-data.mjs --fist <fist.ts> --out data.json  set:<landmarks>:<truth dir or IPN Annot_List.txt> ...
IPN videos 01-04 train, 05 is held out. Licence: LICENSE-IPN.txt.
Trains the throw gate (throw-gate.js) on gate-data.mjs output and says, by five folds over whole videos,
how many real throws it keeps and how many false ones it lets through at each threshold. Needs numpy."""
import json, sys
import numpy as np

args = sys.argv[1:]
opt = lambda k, d=None: args[args.index(k) + 1] if k in args else d
rows = json.load(open(args[0]))
X = np.array([r['x'] for r in rows], float)
y = np.array([r['y'] for r in rows], float)
videos = np.array([r['set'] + '/' + r['name'] for r in rows])
# one motion = the candidates of one hand in one video with no gap over half a second
order = sorted(range(len(rows)), key=lambda i: (videos[i], rows[i]['hand'], rows[i]['k']))
event = np.zeros(len(rows), int)
n = 0
for a, b in zip([None] + order[:-1], order):
    if a is None or videos[a] != videos[b] or rows[a]['hand'] != rows[b]['hand'] or rows[b]['k'] - rows[a]['k'] > 15 or y[a] != y[b]:
        n += 1
    event[b] = n
size = np.bincount(event)
weight = 1 / np.sqrt(size[event])
weight[y > 0] *= .5 * weight.sum() / weight[y > 0].sum()
weight[y == 0] *= .5 * (weight[y == 0].sum() + weight[y > 0].sum()) / weight[y == 0].sum()
weight /= weight.mean()
mean, scale = X.mean(0), X.std(0) + 1e-6
Z = np.clip((X - mean) / scale, -4, 4)


def train(take, seed, hidden=(20, 10), steps=2500):
    rng = np.random.default_rng(seed)
    sizes = [Z.shape[1], *hidden, 1]
    W = [rng.normal(0, 1 / np.sqrt(a), (b, a)) for a, b in zip(sizes, sizes[1:])]
    B = [np.zeros(b) for b in sizes[1:]]
    params = W + B
    m = [np.zeros_like(p) for p in params]
    v = [np.zeros_like(p) for p in params]
    pool = np.flatnonzero(take)
    for step in range(1, steps + 1):
        i = rng.choice(pool, 256)
        h = [Z[i] + rng.normal(0, .12, Z[i].shape)]
        for l in range(len(W)):
            a = h[-1] @ W[l].T + B[l]
            h.append(np.maximum(a, 0) if l < len(W) - 1 else a)
        p = 1 / (1 + np.exp(-np.clip(h[-1][:, 0], -30, 30)))
        d = ((p - y[i]) * weight[i])[:, None] / len(i)
        gw, gb = [None] * len(W), [None] * len(B)
        for l in reversed(range(len(W))):
            gw[l] = d.T @ h[l] + 2e-3 * W[l]
            gb[l] = d.sum(0)
            if l:
                d = (d @ W[l]) * (h[l] > 0)
        lr = .006 * min(1, step / 100) * (1 - .9 * step / steps)
        for k, g in enumerate(gw + gb):
            m[k] = .9 * m[k] + .1 * g
            v[k] = .99 * v[k] + .01 * g * g
            params[k] -= lr * (m[k] / (1 - .9 ** step)) / (np.sqrt(v[k] / (1 - .99 ** step)) + 1e-8)
    return [(w, b) for w, b in zip(W, B)]


def run(net, data):
    h = data
    for l, (w, b) in enumerate(net):
        h = h @ w.T + b
        if l < len(net) - 1:
            h = np.maximum(h, 0)
    return 1 / (1 + np.exp(-h[:, 0]))


names = np.unique(videos)
fold_of = {v: i % 5 for i, v in enumerate(np.random.default_rng(3).permutation(names))}
fold = np.array([fold_of[v] for v in videos])
score = np.zeros(len(y))
for f in range(5):
    nets = [train(fold != f, s) for s in range(3)]
    score[fold == f] = np.mean([run(net, Z[fold == f]) for net in nets], 0)

sets = np.array([r['set'] for r in rows])
print(f'{len(y)} candidates, {int(y.sum())} true, {n} motions')
first = {}
for i in order:
    first.setdefault(event[i], rows[i]['k'])
for th in (0, .15, .3, .5, .7, .85):
    fired = {}
    for i in order:
        if score[i] >= th:
            fired.setdefault(event[i], rows[i]['k'])
    line = f'  threshold {th:.2f}:'
    for s in np.unique(sets):
        for truth, word in ((1, 'kept'), (0, 'false let through')):
            ids = np.unique(event[(sets == s) & (y == truth)])
            if len(ids):
                hit = [e for e in ids if e in fired]
                late = [fired[e] - first[e] for e in hit]
                line += f'  {s} {word} {len(hit)}/{len(ids)}' + (f' (+{np.mean(late):.1f}f)' if truth and late else '')
    print(line)

if opt('--out'):
    nets = [train(np.ones(len(y), bool), s) for s in range(5)]
    r = lambda a: np.round(a, 3).tolist()
    weights = dict(mean=[round(float(v), 4) for v in mean], scale=[round(float(v), 4) for v in scale],
                   layers=[[dict(w=r(w), b=r(b)) for w, b in net] for net in nets])
    open(opt('--out'), 'w').write('// Made by kit/handbench/gate-train.py. Trained on rendered hands and the IPN Hand videos (CC BY 4.0).\n'
                                  'export const WEIGHTS = ' + json.dumps(weights, separators=(',', ':')) + '\n')
    print('weights written')
