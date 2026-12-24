"""train.py data.npz... --out weights.bin [--steps N]: the hand-state net (light-net.js runs it in the game).
A small fully convolutional net: 160x120 grey picture in, 40x30 map out: fist, half, open heat and log hand size."""
import json, struct, sys
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

W, H, STRIDE = 160, 120, 4


class Sep(nn.Module):
    def __init__(self, a, b, s=1):
        super().__init__()
        self.d = nn.Conv2d(a, a, 3, s, 1, groups=a, bias=False)
        self.p = nn.Conv2d(a, b, 1, bias=False)
        self.n = nn.BatchNorm2d(b)

    def forward(self, x):
        return F.relu(self.n(self.p(self.d(x))))


class Net(nn.Module):
    def __init__(self, a=16, b=40, c=80):
        super().__init__()
        self.c = nn.Conv2d(1, a, 3, 2, 1, bias=False)
        self.n = nn.BatchNorm2d(a)
        self.a = Sep(a, b, 2)      # 30x40
        self.b = Sep(b, b)
        self.c2 = Sep(b, c, 2)     # 15x20
        self.d = Sep(c, c)
        self.e = Sep(c, c)
        self.f = Sep(c, c)
        self.g = Sep(c, c)
        self.up = nn.Conv2d(c, b, 1)
        self.h = Sep(b, b)
        self.i = Sep(b, b)
        self.out = nn.Conv2d(b, 4, 1)
        with torch.no_grad():
            self.out.bias[:] = torch.tensor([-4.0, -4.0, -4.0, 2.5])

    def forward(self, x):
        x = F.relu(self.n(self.c(x)))
        s = self.b(self.a(x))
        y = self.g(self.f(self.e(self.d(self.c2(s)))))
        y = F.interpolate(self.up(y), scale_factor=2, mode='nearest')
        return self.out(self.i(self.h(s + y)))


def augment(x, y):
    """x: B,1,H,W 0..255; y: B,4,4. Geometry, then what a webcam in a bad room does to a picture."""
    B = x.shape[0]
    r = lambda a, b: torch.rand(B) * (b - a) + a
    scale = torch.exp(r(np.log(.7), np.log(1.5)))
    ang = r(-.35, .35)
    tx, ty = r(-.18, .18) * W, r(-.15, .15) * H
    flip = (torch.rand(B) < .5).float() * -2 + 1
    cos, sin = torch.cos(ang), torch.sin(ang)
    # output pixel = c + s*R*(flip*(input - c)) + t ; grid_sample wants the inverse, in -1..1 units
    theta = torch.zeros(B, 2, 3)
    theta[:, 0, 0] = flip * cos / scale
    theta[:, 0, 1] = flip * sin / scale * (H / W)
    theta[:, 1, 0] = -sin / scale * (W / H)
    theta[:, 1, 1] = cos / scale
    theta[:, 0, 2] = -(theta[:, 0, 0] * tx * 2 / W + theta[:, 0, 1] * ty * 2 / H)
    theta[:, 1, 2] = -(theta[:, 1, 0] * tx * 2 / W + theta[:, 1, 1] * ty * 2 / H)
    grid = F.affine_grid(theta, list(x.shape), align_corners=False)
    mean = x.mean((2, 3), keepdim=True)
    x = F.grid_sample(x - mean, grid, align_corners=False, padding_mode='reflection') + mean
    px, py = y[:, :, 0] - W / 2, y[:, :, 1] - H / 2
    f, s = flip[:, None], scale[:, None]
    nx = s * (cos[:, None] * f * px - sin[:, None] * py) + W / 2 + tx[:, None]
    ny = s * (sin[:, None] * f * px + cos[:, None] * py) + H / 2 + ty[:, None]
    out = y.clone()
    valid = y[:, :, 3] >= 0
    out[:, :, 0], out[:, :, 1], out[:, :, 2] = nx, ny, y[:, :, 2] * s
    out[:, :, 3] = torch.where(valid & (nx >= 0) & (nx < W) & (ny >= 0) & (ny < H), y[:, :, 3], torch.tensor(-1.0))
    # motion blur: a few shifted copies
    for i in torch.nonzero(torch.rand(B) < .3).flatten().tolist():
        a = float(torch.rand(1)) * 6.28
        n = int(torch.randint(2, 7, (1,)))
        x[i] = sum(torch.roll(x[i], (round(np.sin(a) * k), round(np.cos(a) * k)), (1, 2)) for k in range(n)) / n
    soft = torch.rand(B) < .25
    if soft.any():
        x[soft] = F.avg_pool2d(F.pad(x[soft], (1, 1, 1, 1), mode='reflect'), 3, 1)
    v = lambda a, b: r(a, b)[:, None, None, None]
    x = (x.clamp(0, 255) / 255) ** torch.exp(v(-.7, .7)) * 255
    dark = torch.where(torch.rand(B) < .5, torch.exp(r(np.log(.07), np.log(.6))), r(.7, 1.25))[:, None, None, None]
    x = x * dark + torch.randn_like(x) * v(0, 6)
    return x.clamp(0, 255).round(), out


def normalise(x):
    mean = x.mean((2, 3), keepdim=True)
    std = x.std((2, 3), keepdim=True, unbiased=False)
    return (x - mean) / std.clamp(min=2.5)


def targets(y):
    B = y.shape[0]
    gw, gh = W // STRIDE, H // STRIDE
    gx = torch.arange(gw)[None, None, None, :]
    gy = torch.arange(gh)[None, None, :, None]
    cls = y[:, :, 3].long()
    cx, cy = y[:, :, 0] / STRIDE - .5, y[:, :, 1] / STRIDE - .5
    sig = (y[:, :, 2] / STRIDE * .3).clamp(.8, 3)[:, :, None, None]
    g = torch.exp(-((gx - cx.round()[:, :, None, None]) ** 2 + (gy - cy.round()[:, :, None, None]) ** 2) / (2 * sig ** 2))
    skip = (g * (cls == 3)[:, :, None, None]).amax(1)
    g = g * ((cls >= 0) & (cls < 3))[:, :, None, None]
    heat = torch.zeros(B, 3, gh, gw)
    for c in range(3):
        heat[:, c] = (g * (cls == c)[:, :, None, None]).amax(1)
    size = torch.log(y[:, :, 2].clamp(min=3))
    return heat, size, skip, (cx.round().long().clamp(0, gw - 1), cy.round().long().clamp(0, gh - 1), cls >= 0)


def loss_of(out, y):
    heat, size, skip, (ix, iy, valid) = targets(y)
    p = torch.sigmoid(out[:, :3]).clamp(1e-4, 1 - 1e-4)
    pos = (heat > .999).float()
    l = -(torch.log(p) * (1 - p) ** 2 * pos + torch.log(1 - p) * p ** 2 * (1 - heat) ** 4 * (1 - pos))
    # an unsure hand (another state's channel at a hand's centre) costs less than a hand on the wallpaper
    near = heat.amax(1, keepdim=True)
    l = l * torch.where((pos == 0) & (near > .5), torch.tensor(.35), torch.tensor(1.0))
    l = l * torch.where((skip > .3)[:, None] & (pos == 0), torch.tensor(0.0), torch.tensor(1.0))
    l = l.sum() / pos.sum().clamp(min=1)
    b = torch.arange(out.shape[0])[:, None].expand_as(ix)
    ls = (out[b, 3, iy, ix] - size).abs()[valid].mean()
    return l + .5 * ls


def export(net, path):
    """Batch norm folded into the pointwise weights. Layout: JSON header length, header, float32 weights."""
    net.eval()
    layers, blobs = [], []

    def add(kind, conv, bn=None):
        w = conv.weight.detach().clone()
        b = conv.bias.detach().clone() if conv.bias is not None else torch.zeros(w.shape[0])
        if bn is not None:
            k = bn.weight / torch.sqrt(bn.running_var + bn.eps)
            b = bn.bias + (b - bn.running_mean) * k
            w = w * k[:, None, None, None]
        layers.append(dict(kind=kind, i=conv.in_channels, o=conv.out_channels, s=conv.stride[0]))
        blobs.extend([w.detach().numpy().astype(np.float32).ravel(), b.detach().numpy().astype(np.float32).ravel()])

    def sep(m):
        add('dw', m.d)
        add('pw', m.p, m.n)

    add('conv', net.c, net.n)
    for m in (net.a, net.b, net.c2, net.d, net.e, net.f, net.g):
        sep(m)
    add('pw1', net.up)
    sep(net.h)
    sep(net.i)
    add('head', net.out)
    head = json.dumps(dict(w=W, h=H, layers=layers)).encode()
    head += b' ' * (-len(head) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<I', len(head)) + head + b''.join(b.tobytes() for b in blobs))


if __name__ == '__main__':
    args = sys.argv[1:]
    def opt(k, d):
        if k not in args:
            return d
        i = args.index(k)
        v = args[i + 1]
        del args[i:i + 2]
        return v
    out, steps = opt('--out', 'light-net.bin'), int(opt('--steps', 6000))
    init = opt('--init', '')
    share = float(opt('--synth', .55))
    lr = float(opt('--lr', 6e-3))
    torch.set_num_threads(int(opt('--threads', 16)))
    torch.manual_seed(1)
    data = [np.load(p) for p in args]
    X = torch.from_numpy(np.concatenate([d['X'] for d in data]))
    Y = torch.from_numpy(np.concatenate([d['Y'] for d in data]))
    src = np.concatenate([d['src'] for d in data])
    # half of every batch rendered, half real; pictures with a fist come up more often
    has_fist = (Y[:, :, 3] == 0).any(1).numpy()
    # real hands MediaPipe read as neither fist nor open are mostly its own doubt, not a third shape
    ipn = torch.from_numpy(src == 1)[:, None]
    Y[:, :, 3] = torch.where(ipn & (Y[:, :, 3] == 1), torch.tensor(3.0), Y[:, :, 3])
    weight = np.ones(len(X))
    for s in (0, 1):
        m = src == s
        weight[m & has_fist] *= 2.5
        if m.any():
            weight[m] /= weight[m].sum() / (share if s == 0 else 1 - share)
    weight = torch.from_numpy(weight)
    net = Net()
    if init:
        net.load_state_dict(torch.load(init))
    print('parameters', sum(p.numel() for p in net.parameters()), 'pictures', len(X), flush=True)
    opt_ = torch.optim.AdamW(net.parameters(), lr=lr, weight_decay=.02)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt_, lr, total_steps=steps, pct_start=.05)
    total = 0
    for step in range(1, steps + 1):
        i = torch.multinomial(weight, 64, replacement=True)
        x, y = augment(X[i][:, None].float(), Y[i])
        loss = loss_of(net(normalise(x)), y)
        opt_.zero_grad()
        loss.backward()
        opt_.step()
        sched.step()
        total += float(loss.detach())
        if step % 250 == 0:
            print(step, round(total / 250, 3), flush=True)
            total = 0
            torch.save(net.state_dict(), out + '.pt')
            export(net, out)
            net.train()
    export(net, out)
