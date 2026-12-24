"""The closer look: a very small net that sees one hand, cut out of the full-size picture, and says fist, half, open or
no hand at all (light-net.js createCropNet runs it in the game). Each crop is normalised by its own brightness, so a
lamp-lit room looks to it much as a bright one does.
  crop.py data OUT.npz SPEC...   SPEC = synth:<videos dir>[:every]  (renders: mp4 + truth json side by side)
                                        ipn:<video dir>:<landmarks dir>[:every]
  crop.py train data.npz... --out weights.bin [--steps N]"""
import glob, json, os, struct, sys
from multiprocessing import Pool
import numpy as np

SIDE, BIG = 48, 72      # net input, and the stored crop (room to shift and scale it while training)
AROUND = 3.2            # crop side in hand sizes (wrist to middle knuckle): the same in light-net.js
PALM, TIPS, MCPS = (0, 5, 9, 13, 17), (8, 12, 16, 20), (5, 9, 13, 17)


def size_of(xy):
    return max(float(np.linalg.norm(xy[0] - xy[9])), .96 * float(np.linalg.norm(xy[5] - xy[17])))


def cut(grey, cx, cy, side):
    """A square of the picture around (cx, cy), `side` pixels wide, as BIG x BIG of which the middle BIG/1.5 is `side`."""
    import cv2
    whole = side * BIG / SIDE
    k = whole / BIG
    if k > 1.6:   # area average first, or a big hand turns into speckle
        f = 1.0 / (k / 1.2)
        grey = cv2.resize(grey, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
        cx, cy, k = cx * f, cy * f, k * f
    m = np.float32([[k, 0, cx - k * BIG / 2], [0, k, cy - k * BIG / 2]])
    return cv2.warpAffine(grey, m, (BIG, BIG), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderValue=119)


def kind(o, straightest):
    return 0 if o < 1.28 and straightest < 1.65 else 2 if o > 1.6 else 1


def ratios(p):
    d = lambda a, b: float(np.linalg.norm(p[a] - p[b]))
    return [d(t, 0) / max(d(m, 0), d(0, 9) * .3) for t, m in zip(TIPS, MCPS)]


def elsewhere(rng, grey, spots, n):
    """Crops with no hand in them: walls, faces, collars, the mug."""
    h, w = grey.shape
    out = []
    for _ in range(n * 6):
        if len(out) == n:
            break
        s = float(np.exp(rng.uniform(np.log(.05), np.log(.2)))) * h
        x = rng.uniform(.1, .9) * w if rng.random() < .5 else rng.normal(.5, .1) * w
        y = rng.uniform(.1, .95) * h if rng.random() < .5 else rng.normal(.45, .15) * h
        if all(np.hypot(x - a, y - b) > 1.5 * max(s, c) for a, b, c in spots):
            out.append(cut(grey, x, y, AROUND * s))
    return out


def one(args):
    import cv2
    cv2.setNumThreads(1)
    what, video, label, every = args
    name = os.path.splitext(os.path.basename(video))[0]
    path = label if what == 'synth' else f'{label}/{name}.json'
    if not os.path.exists(path):
        return []
    data = json.load(open(path))
    cap = cv2.VideoCapture(video)
    rng = np.random.default_rng(sum(name.encode()))
    lead = data.get('lead', 0)
    out, k = [], -1
    while True:
        ok, f = cap.read()
        k += 1
        if not ok:
            break
        if (k + len(name)) % every:
            continue
        i = k - lead
        if i < 0 or i >= len(data['frames']):
            continue
        grey = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
        h, w = grey.shape
        row = data['frames'][i]
        spots, hands = [], []
        if what == 'synth':
            for x in row.values():
                xy = np.array(x['lm']) * (w, h)
                c = xy[list(PALM)].mean(0)
                S = size_of(xy)
                spots.append((c[0], c[1], S))
                if x['inside'] >= 12 and 0 <= c[0] < w and 0 <= c[1] < h:
                    hands.append((c, S, kind(x['o'], max(ratios(xy)))))
        else:
            for lm, wl in zip(row['h'], row['w']):
                xy = np.array(lm)[:, :2] * (w, h)
                c = xy[list(PALM)].mean(0)
                S = size_of(xy)
                spots.append((c[0], c[1], S))
                p = np.array(wl) if len(wl) == 21 else xy
                a, b = sum(ratios(xy)) / 4, sum(ratios(p)) / 4
                # real hands are labelled only where MediaPipe is in no doubt, in the picture and in depth
                # one finger out (pointing) is not a fist, and not sure enough to teach as anything
                y = 0 if max(a, b) < 1.2 and max(max(ratios(xy)), max(ratios(p))) < 1.6 else 2 if min(a, b) > 1.7 else 1 if 1.4 < a < 1.55 and 1.4 < b < 1.55 else None
                if y is not None and S > .04 * h:
                    hands.append((c, S, y))
        for c, S, y in hands:
            out.append((cut(grey, c[0], c[1], AROUND * S), y))
        if what == 'synth' or (k // every) % 3 == 0 and row['h']:
            out += [(x, 3) for x in elsewhere(rng, grey, spots, 1)]
    return out


def make(out, specs):
    jobs = []
    for spec in specs:
        p = spec.split(':')
        if p[0] == 'synth':
            jobs += [('synth', v, v[:-4] + '.json', int(p[2]) if len(p) > 2 else 2) for v in sorted(glob.glob(p[1] + '/*.mp4'))]
        else:
            jobs += [('ipn', v, p[2], int(p[3]) if len(p) > 3 else 6) for v in sorted(glob.glob(p[1] + '/*.avi'))]
    with Pool(int(os.environ.get('JOBS', 12))) as pool:
        results = pool.map(one, jobs, chunksize=1)
    rows = [r for x in results for r in x]
    src = np.concatenate([np.full(len(x), 0 if j[0] == 'synth' else 1) for j, x in zip(jobs, results)])
    X = np.stack([r[0] for r in rows])
    Y = np.array([r[1] for r in rows])
    np.savez(out, X=X, Y=Y, src=src)
    print(len(Y), 'crops; fist/half/open/none', [int((Y == c).sum()) for c in range(4)], 'ipn', int(src.sum()))


def train(args):
    import torch
    import torch.nn as nn
    import torch.nn.functional as F

    def opt(k, d):
        if k not in args:
            return d
        i = args.index(k)
        v = args[i + 1]
        del args[i:i + 2]
        return v
    out, steps = opt('--out', 'crop-net.bin'), int(opt('--steps', 9000))
    torch.set_num_threads(int(opt('--threads', 12)))
    torch.manual_seed(1)

    class Sep(nn.Module):
        def __init__(self, a, b, s=1):
            super().__init__()
            self.d = nn.Conv2d(a, a, 3, s, 1, groups=a, bias=False)
            self.p = nn.Conv2d(a, b, 1, bias=False)
            self.n = nn.BatchNorm2d(b)

        def forward(self, x):
            return F.relu(self.n(self.p(self.d(x))))

    class Net(nn.Module):
        def __init__(self):
            super().__init__()
            self.c = nn.Conv2d(1, 16, 3, 2, 1, bias=False)
            self.n = nn.BatchNorm2d(16)
            self.body = nn.ModuleList([Sep(16, 32, 2), Sep(32, 32), Sep(32, 64, 2), Sep(64, 64), Sep(64, 96, 2), Sep(96, 96)])
            self.a = nn.Linear(96 * 9, 48)
            self.b = nn.Linear(48, 4)

        def forward(self, x):
            x = F.relu(self.n(self.c(x)))
            for m in self.body:
                x = m(x)
            return self.b(F.relu(self.a(F.dropout(x.flatten(1), .2, self.training))))

    data = [np.load(p) for p in args]
    X = torch.from_numpy(np.concatenate([d['X'] for d in data]))
    Y = torch.from_numpy(np.concatenate([d['Y'] for d in data])).long()
    src = np.concatenate([d['src'] for d in data])
    held = torch.from_numpy(np.random.default_rng(1).random(len(Y)) < .02)
    share = np.array([.34, .14, .28, .24])     # fist, half, open, none
    weight = np.zeros(len(Y))
    for c in range(4):
        for s, part in ((0, .7), (1, .3)):
            m = (Y.numpy() == c) & (src == s) & ~held.numpy()
            if m.any():
                weight[m] = share[c] * part / m.sum()
    weight = torch.from_numpy(weight)

    def augment(x, train=True):
        B = x.shape[0]
        r = lambda a, b: torch.rand(B) * (b - a) + a
        ang, scale = r(-.4, .4), torch.exp(r(np.log(.78), np.log(1.28)))
        flip = (torch.rand(B) < .5).float() * 2 - 1
        theta = torch.zeros(B, 2, 3)
        k = SIDE / BIG / scale
        theta[:, 0, 0] = torch.cos(ang) * k * flip
        theta[:, 0, 1] = -torch.sin(ang) * k
        theta[:, 1, 0] = torch.sin(ang) * k * flip
        theta[:, 1, 1] = torch.cos(ang) * k
        theta[:, 0, 2], theta[:, 1, 2] = r(-.11, .11), r(-.11, .11)
        x = F.grid_sample(x - 119, F.affine_grid(theta, [B, 1, SIDE, SIDE], align_corners=False), align_corners=False, padding_mode='border') + 119
        for i in torch.nonzero(torch.rand(B) < .35).flatten().tolist():     # motion blur
            a = float(torch.rand(1)) * 6.28
            n = int(torch.randint(2, 8, (1,)))
            x[i] = sum(torch.roll(x[i], (round(np.sin(a) * j), round(np.cos(a) * j)), (1, 2)) for j in range(n)) / n
        soft = torch.rand(B) < .25
        if soft.any():
            x[soft] = F.avg_pool2d(F.pad(x[soft], (1, 1, 1, 1), mode='reflect'), 3, 1)
        v = lambda a, b: r(a, b)[:, None, None, None]
        x = (x.clamp(0, 255) / 255) ** torch.exp(v(-.6, .6)) * 255
        # a light from one side, then a dark room: gain down, and the camera's noise on what is left
        ramp = torch.linspace(-1, 1, SIDE)
        side = (ramp[None, None, None, :] * v(-.35, .35) + ramp[None, None, :, None] * v(-.35, .35))
        dark = torch.where(torch.rand(B) < .5, torch.exp(r(np.log(.07), np.log(.6))), r(.65, 1.2))[:, None, None, None]
        x = x * (1 + side) * dark
        x = x + torch.randn_like(x) * v(0, 5) + F.interpolate(torch.randn(B, 1, SIDE // 3, SIDE // 3), SIDE) * v(0, 3)
        return x.clamp(0, 255).round()

    def normalise(x):
        mean = x.mean((2, 3), keepdim=True)
        std = x.std((2, 3), keepdim=True, unbiased=False)
        return (x - mean) / std.clamp(min=2.5)

    net = Net()
    print('parameters', sum(p.numel() for p in net.parameters()), 'crops', len(Y), flush=True)
    o = torch.optim.AdamW(net.parameters(), lr=5e-3, weight_decay=.05)
    sched = torch.optim.lr_scheduler.OneCycleLR(o, 5e-3, total_steps=steps, pct_start=.05)
    torch.manual_seed(2)
    test = augment(X[held][:, None].float()), Y[held]
    total = 0
    for step in range(1, steps + 1):
        i = torch.multinomial(weight, 128, replacement=True)
        loss = F.cross_entropy(net(normalise(augment(X[i][:, None].float()))), Y[i], label_smoothing=.04)
        o.zero_grad()
        loss.backward()
        o.step()
        sched.step()
        total += float(loss.detach())
        if step % 500 == 0 or step == steps:
            net.eval()
            with torch.no_grad():
                p = net(normalise(test[0])).argmax(1)
            net.train()
            table = [[int(((test[1] == a) & (p == b)).sum()) for b in range(4)] for a in range(4)]
            print(step, round(total / 500, 3), 'held crops, true row x said column', table, flush=True)
            total = 0
            export(net, out)
    export(net, out)


def export(net, path):
    """The same layout as train.py: JSON header length, header, float32 weights; batch norm folded in."""
    import torch
    layers, blobs = [], []
    was = net.training
    net.eval()

    def add(kind, m, bn=None):
        w = m.weight.detach().clone()
        b = m.bias.detach().clone() if m.bias is not None else torch.zeros(w.shape[0])
        if bn is not None:
            k = bn.weight / torch.sqrt(bn.running_var + bn.eps)
            b = bn.bias + (b - bn.running_mean) * k
            w = w * k[:, None, None, None]
        layers.append(dict(kind=kind, i=getattr(m, 'in_channels', None) or m.in_features, o=w.shape[0], s=m.stride[0] if hasattr(m, 'stride') else 1))
        blobs.extend([w.detach().numpy().astype(np.float32).ravel(), b.detach().numpy().astype(np.float32).ravel()])

    add('conv', net.c, net.n)
    for m in net.body:
        add('dw', m.d)
        add('pw', m.p, m.n)
    add('fc', net.a)
    add('fc', net.b)
    head = json.dumps(dict(side=SIDE, layers=layers)).encode()
    head += b' ' * (-len(head) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<I', len(head)) + head + b''.join(b.tobytes() for b in blobs))
    net.train(was)


if __name__ == '__main__':
    if sys.argv[1] == 'data':
        make(sys.argv[2], sys.argv[3:])
    else:
        train(sys.argv[2:])
