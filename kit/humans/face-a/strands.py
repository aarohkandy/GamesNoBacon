"""Hair, brow and lash polylines (ICT cm) grown on an ICT head. Used by render.py and export.py."""
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree
from common import *

def surface(m, v):
    """skin vertex ids, triangles (global ids), vertex normals"""
    sel = np.isin(m.fmat, [m.mats.index(s) for s in SKIN]); q = m.faces[sel]
    tri = np.concatenate([q[:, [0, 1, 2]], q[q[:, 3] >= 0][:, [0, 2, 3]]])
    fn = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]])
    N = np.zeros_like(v)
    for k in range(3): np.add.at(N, tri[:, k], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    return np.unique(tri), tri, N

class Skin:
    def __init__(self, m, v):
        self.ids, self.tri, self.N = surface(m, v); self.v = v
        self.t = KDTree(len(self.ids))
        for i in self.ids: self.t.insert(Vector(v[i]), int(i))
        self.t.balance()
    def near(self, p):
        i = self.t.find(Vector(p))[1]; return self.v[i], self.N[i]
    def lift(self, p, h, top=9.0):
        q, n = self.near(p); d = float(np.dot(p - q, n))
        if d < h: return p + n * (h - d)
        return p - n * (d - top) * .7 if d > top else p

def norm(a): return a / (np.linalg.norm(a) + 1e-9)

def hair(m, v, count=62000, K=8, seed=5, length=1.0, part_x=2.2, clump=.75):
    R = np.random.default_rng(seed); s = Skin(m, v); by = brow_y(v)
    A, B, C = v[s.tri[:, 0]], v[s.tri[:, 1]], v[s.tri[:, 2]]
    area = np.linalg.norm(np.cross(B - A, C - A), axis=1)
    mid = (A + B + C) / 3; area = area * (hairline(mid, by) > -1.6)
    fn = np.cross(B - A, C - A); area = area * (1 + 1.3 * (np.abs(fn[:, 1]) / (np.linalg.norm(fn, axis=1) + 1e-9) < .45))  # sides need the density
    n = int(count * 1.8)
    f = R.choice(len(area), n, p=area / area.sum())
    r1 = np.sqrt(R.random(n))[:, None]; r2 = R.random(n)[:, None]
    root = A[f] * (1 - r1) + B[f] * (r1 * (1 - r2)) + C[f] * (r1 * r2)
    hl = hairline(root, by)
    keep = R.random(n) < smooth(-1.0, 1.1, hl + .35 * np.sin(root[:, 0] * 2.3 + root[:, 2]) * np.cos(root[:, 0] * 5.1)) ** 1.6
    root, hl = root[keep][:count], hl[keep][:count]
    n = len(root); P = np.zeros((n, K, 3), np.float32)
    for i in range(n):
        p = root[i].astype(float); q, nr = s.near(p)
        x, y, z = p
        top = float(smooth(.35, .8, nr[1])); side = 1.0 if x > part_x else -1.0
        front = float(smooth(2.0, 6.0, z))
        d = np.array([side * (1.0 * top + .1), -.9 * (1 - top) - .12, .55 * front * top + .25 * top - .45 * (1 - top) * (z < 3)])
        # locks: neighbouring roots share a lean, so the surface breaks into tufts instead of a cap
        lock = np.sin(x * 3.1 + z * 1.7) , np.sin(y * 2.9 - z * 3.7), np.sin(z * 2.3 + x * 4.1)
        d = norm(d + .42 * np.array(lock) + R.normal(0, .14, 3))
        d = norm(d - nr * np.dot(d, nr))
        L = (1.9 + 3.0 * top + .9 * front * top) * R.uniform(.55, 1.3) * length * (1 + .3 * np.sin(x * 2.2 + z * 3.3))
        if hl[i] < .6: L *= .45 + .9 * max(hl[i] + .3, 0)
        d = norm(d + nr * (.55 * top + .18))
        seg = L / (K - 1); P[i, 0] = p - nr * .02; lift = R.uniform(.08, .28) + .85 * top * R.uniform(.3, 1)
        for k in range(1, K):
            p = p + d * seg
            d = norm(d + np.array([0, -.30, 0]) - nr * .05)
            p = s.lift(p, lift * min(1, k / 2.5), lift * 1.5 + .25)
            P[i, k] = p
    # damp clumps: tips gather onto a neighbouring guide
    g = R.choice(n, max(1, n // 30), replace=False)
    t = KDTree(len(g))
    for j, i in enumerate(g): t.insert(Vector(P[i, 0]), j)
    t.balance()
    owner = np.array([g[t.find(Vector(P[i, 0]))[1]] for i in range(n)])
    w = (np.linspace(0, 1, K) ** 1.3)[None, :, None] * clump * R.uniform(.5, 1, (n, 1, 1))
    P = P * (1 - w) + (P[owner] + (P[:, :1] - P[owner][:, :1]) * .12) * w
    P += R.normal(0, .025, P.shape) * np.linspace(0, 1, K)[None, :, None]
    # flyaways
    fly = R.random(n) < .012
    P[fly] += (R.normal(0, .35, (fly.sum(), 1, 3)) * np.linspace(0, 1, K)[None, :, None] ** 2)
    return P

def brows(m, v, count=1100, K=5, seed=9):
    """fine hairs combed along the brow bone: upright at the head, lying outward, turning down at the tail"""
    R = np.random.default_rng(seed); s = Skin(m, v); L = v[LM]; out = []
    for poly, sign, dense in ((L[17:22][::-1], -1, 1.0), (L[22:27], 1, .9)):  # inner -> outer
        seg = np.linalg.norm(np.diff(poly, axis=0), axis=1); cum = np.r_[0, np.cumsum(seg)] / seg.sum()
        at = lambda t: np.array([np.interp(t, cum, poly[:, k]) for k in range(3)])
        for _ in range(int(count * dense)):
            t = R.random() if R.random() < .45 else float(np.clip(R.normal(.38, .2), 0, 1))
            c = at(t); thick = .36 * (1 - .6 * t ** 2)
            across = R.normal(0, .42)
            c[1] += across * thick - .42
            q, n = s.near(c); p = q + n * .02
            tan = norm(at(min(t + .08, 1)) - at(max(t - .08, 0)))
            up = 1.5 * max(0, 1 - t * 3.2) + .22 - .55 * max(0, t - .55) - .3 * across
            d = tan + np.array([0, up, 0]) + R.normal(0, .07, 3)
            d = norm(d - n * np.dot(d, n)); length = R.uniform(.4, .75) * (1 - .25 * t)
            line = [p]
            for k in range(1, K):
                p = p + d * length / (K - 1); p = s.lift(p, .025 + .05 * (k / K))
                line.append(p)
            out.append(line)
    return np.array(out, np.float32)

def lashes(m, v, K=6, seed=13):
    R = np.random.default_rng(seed); ids = m.mats.index('M_EyeLashes')
    sel = np.where(m.fmat == ids)[0]
    parent = {}
    def find(a):
        while parent.setdefault(a, a) != a: parent[a] = parent[parent[a]]; a = parent[a]
        return a
    for f in sel:
        q = [i for i in m.faces[f] if i >= 0]
        for i in q[1:]: parent[find(i)] = find(q[0])
    comps = {}
    for f in sel: comps.setdefault(find(m.faces[f][0]), []).append(f)
    skin = Skin(m, v); out = []
    eyeR, eyeL = v[LM[36:42]].mean(0), v[LM[42:48]].mean(0)
    for faces in comps.values():
        tris = []
        for f in faces:
            q = [(m.uv[m.fuv[f][k]], v[m.faces[f][k]]) for k in range(4) if m.faces[f][k] >= 0]
            for k in range(1, len(q) - 1): tris.append((q[0], q[k], q[k + 1]))
        U = np.array([[c[0] for c in t] for t in tris]); X = np.array([[c[1] for c in t] for t in tris])
        lo, hi = U.reshape(-1, 2).min(0), U.reshape(-1, 2).max(0)
        U = (U - lo) / (hi - lo)
        def at(s_, t_):
            p = np.array([s_, t_]); a = U[:, 0]; e1 = U[:, 1] - a; e2 = U[:, 2] - a; d = p - a
            det = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]
            det = np.where(np.abs(det) < 1e-9, 1e-9, det)
            u = (d[:, 0] * e2[:, 1] - d[:, 1] * e2[:, 0]) / det; w = (e1[:, 0] * d[:, 1] - e1[:, 1] * d[:, 0]) / det
            bad = np.maximum(np.maximum(-u, -w), u + w - 1); i = int(np.argmin(bad))
            return X[i, 0] + u[i] * (X[i, 1] - X[i, 0]) + w[i] * (X[i, 2] - X[i, 0])
        def dist(t_): return np.mean([np.linalg.norm(at(s_, t_) - skin.near(at(s_, t_))[0]) for s_ in (.2, .35, .5, .65, .8)])
        flip = dist(.03) > dist(.97)
        centre = np.mean(X.reshape(-1, 3), 0)
        upper = centre[1] > (eyeL if centre[0] > 0 else eyeR)[1]
        for _ in range(58 if upper else 22):
            s_ = R.uniform(.03, .97); lean = R.normal(0, .035); ln = R.uniform(.55, 1.0) * (.85 if upper else .5)
            line = []
            for k in range(K):
                t_ = k / (K - 1) * ln
                line.append(at(np.clip(s_ + lean * t_, 0, 1), 1 - t_ if flip else t_) + R.normal(0, .006, 3) * k)
            out.append(line)
    return np.array(out, np.float32)
