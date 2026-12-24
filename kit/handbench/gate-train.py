"""gate-train.py data.json [--out throw-gate-weights.js]
Make data.json: lm.py (landmarks) and net/nets.mjs (our nets) over the clips, then
  node gate-data.mjs --fist <fist.ts> --out data.json  set:<landmarks>:<truth dir or IPN Annot_List.txt> ...
Trains the judge of a whole throw (throw-gate.js) and says, by five folds over whole videos, how many real throws
it finds by itself and how often it speaks where nothing was thrown, at each threshold. Needs numpy and torch."""
import json, sys
import numpy as np
import torch

args = sys.argv[1:]
opt = lambda k, d=None: args[args.index(k) + 1] if k in args else d
rows = json.load(open(args[0]))
X = np.array([r['x'] for r in rows], np.float32)
y = np.array([r['y'] for r in rows], np.float32)
sets = np.array([r['set'] for r in rows])
videos = np.array([r['set'] + '/' + r['name'].replace('-half', '').replace('-rough', '') for r in rows])
torch.set_num_threads(8)
mean, scale = X.mean(0), X.std(0) + .05
Z = torch.from_numpy(np.clip((X - mean) / scale, -4, 4))
Y = torch.from_numpy(y)
# half of what is shown is throws; of the rest, the hard ones (a fist a moment ago and fingers out now) count more
weight = np.ones(len(y))
for s in np.unique(sets):
    weight[sets == s] *= len(y) / (sets == s).sum()
weight[y > 0] *= .5 / weight[y > 0].sum()
weight[y == 0] *= .5 / weight[y == 0].sum()


def train(take, seed, steps=6000):
    torch.manual_seed(seed)
    net = torch.nn.Sequential(torch.nn.Linear(X.shape[1], 40), torch.nn.ReLU(), torch.nn.Linear(40, 20), torch.nn.ReLU(), torch.nn.Linear(20, 1))
    o = torch.optim.AdamW(net.parameters(), lr=8e-3, weight_decay=.06)
    sched = torch.optim.lr_scheduler.OneCycleLR(o, 8e-3, total_steps=steps)
    p = torch.from_numpy(weight * take)
    for _ in range(steps):
        i = torch.multinomial(p, 256, replacement=True)
        out = net(Z[i] + torch.randn(256, X.shape[1]) * .1)[:, 0]
        loss = torch.nn.functional.binary_cross_entropy_with_logits(out, Y[i])
        o.zero_grad()
        loss.backward()
        o.step()
        sched.step()
    return net


names = np.unique(videos)
fold_of = {v: i % 4 for i, v in enumerate(np.random.default_rng(3).permutation(names))}
fold = np.array([fold_of[v] for v in videos])
score = np.zeros(len(y))
for f in range(4):
    nets = [train(fold != f, s) for s in range(2)]
    with torch.no_grad():
        score[fold == f] = np.mean([torch.sigmoid(n(Z[fold == f])[:, 0]).numpy() for n in nets], 0)

events = {}
for i, r in enumerate(rows):
    if r['y'] and r['event']:
        events.setdefault((r['set'], r['name'], r['event']), []).append(i)
minutes = {s: len({(r['name'], r['k']) for r in rows if r['set'] == s}) / 30 / 60 for s in np.unique(sets)}
print(f'{len(y)} moments, {int(y.sum())} of a throw, {len(events)} throws; minutes of hands judged', {s: round(m, 1) for s, m in minutes.items()})
for th in (.15, .3, .5, .7, .85, .93):
    line = f'  threshold {th:.2f}:'
    for s in np.unique(sets):
        mine = [v for (a, _, _), v in events.items() if a == s]
        false, last = 0, {}
        for i, r in enumerate(rows):
            if r['set'] != s or y[i] or score[i] < th or r['name'].endswith(('-half', '-rough')):
                continue
            key = (r['name'], r['hand'])
            if r['k'] - last.get(key, -99) > 18:
                false += 1
            last[key] = r['k']
        if mine:
            line += f'  {s} found {sum(score[v].max() >= th for v in mine)}/{len(mine)}'
        line += f'  {s} false {false} ({false / minutes[s] * 5:.1f}/5min)'
    print(line)

if opt('--out'):
    nets = [train(np.ones(len(y)), 10 + s) for s in range(4)]
    r = lambda a: np.round(a, 3).tolist()
    weights = dict(mean=[round(float(v), 4) for v in mean], scale=[round(float(v), 4) for v in scale],
                   layers=[[dict(w=r(l.weight.detach().numpy()), b=r(l.bias.detach().numpy())) for l in n if isinstance(l, torch.nn.Linear)] for n in nets])
    open(opt('--out'), 'w').write('// Made by kit/handbench/gate-train.py. Trained on rendered hands and the IPN Hand videos (CC BY 4.0).\n'
                                  'export const WEIGHTS = ' + json.dumps(weights, separators=(',', ':')) + '\n')
    print('weights written')
