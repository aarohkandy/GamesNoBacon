"""blender -b --python tex.py -- role part(face|head|eye) : procedural skin and eye maps in UV space."""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
role, part = sys.argv[sys.argv.index('--') + 1:][:2]
m, v = neutral(role); L = v[LM]

def raster(mats, W, attr):
    ids, faces, uv, _ = m.part(*mats)
    P = attr[ids]; img = np.zeros((W, W, 3), np.float32); cov = np.zeros((W, W), bool); k = 0
    for f in faces:
        t = uv[k:k + len(f)].copy(); k += len(f)
        t[:, 0] -= np.floor(t[:, 0].min() + 1e-4)
        xy = np.stack([t[:, 0] * W - .5, (1 - t[:, 1]) * W - .5], 1)
        for i in range(1, len(f) - 1):
            a, b, c = xy[0], xy[i], xy[i + 1]
            lo = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1, 0)
            hi = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 2, W)
            if (hi <= lo).any(): continue
            det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(det) < 1e-9: continue
            X, Y = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1]))
            l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / det
            l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / det
            l2 = 1 - l0 - l1
            s = (l0 >= -.002) & (l1 >= -.002) & (l2 >= -.002)
            img[Y[s], X[s]] = l0[s, None] * P[f[0]] + l1[s, None] * P[f[i]] + l2[s, None] * P[f[i + 1]]
            cov[Y[s], X[s]] = True
    for it in range(12):  # dilate past the seams
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
            new = ~cov & np.roll(cov, d, ax)
            img[new] = np.roll(img, d, ax)[new]; cov |= new
    return img, cov

def hsh(ix, iy, iz, s):
    h = (ix.astype(np.uint32) * np.uint32(374761393) + iy.astype(np.uint32) * np.uint32(668265263)
         + iz.astype(np.uint32) * np.uint32(1274126177) + np.uint32(s * 1013))
    h = (h ^ (h >> np.uint32(13))) * np.uint32(1103515245)
    return ((h >> np.uint32(8)).astype(np.float32)) / np.float32(16777216)

def vnoise(P, cell, s=0):
    q = P / np.asarray(cell, np.float32); i = np.floor(q).astype(np.int32); f = q - i; f = f * f * (3 - 2 * f)
    r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                r = r + w * hsh(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, s)
    return r

def worley(P, cell, s=0):
    """distance (cm) to nearest jittered point, and that point's random value"""
    q = P / np.float32(cell); i = np.floor(q).astype(np.int32)
    side = np.where(q - i < .5, -1, 1).astype(np.int32)
    best = np.full(len(P), 9, np.float32); val = np.zeros(len(P), np.float32)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                c = i + side * np.array([dx, dy, dz], np.int32)
                d = 0
                for k in range(3):
                    d = d + (c[:, k] + .15 + .7 * hsh(c[:, 0], c[:, 1], c[:, 2], s + k + 1) - q[:, k]) ** 2
                near = d < best
                best = np.where(near, d, best); val = np.where(near, hsh(c[:, 0], c[:, 1], c[:, 2], s + 9), val)
    return np.sqrt(best) * cell, val

def g(P, c, r): return np.exp(-(((P - c) ** 2).sum(1)) / (r * r))
def mix(a, b, w): return a + (np.asarray(b, np.float32) - a) * w[:, None]
def segd(P, pts):
    d = np.full(len(P), 1e9, np.float32)
    for a, b in zip(pts[:-1], pts[1:]):
        ab = b - a; t = np.clip((P - a) @ ab / (ab @ ab), 0, 1)
        d = np.minimum(d, np.linalg.norm(P - a - t[:, None] * ab, axis=1))
    return d
def inpoly(x, y, poly):
    inside = np.zeros(len(x), bool)
    for (x1, y1), (x2, y2) in zip(poly, np.roll(poly, -1, 0)):
        cross = (y1 > y) != (y2 > y)
        inside ^= cross & (x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-9) + x1)
    return inside
def boxblur(a, r):
    for ax in (0, 1):
        c = np.cumsum(np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in range(2)], mode='edge'), ax, dtype=np.float64)
        a = ((np.take(c, range(2 * r + 1, c.shape[ax]), ax) - np.take(c, range(0, c.shape[ax] - 2 * r - 1), ax)) / (2 * r + 1)).astype(np.float32)
    return a

if part == 'eye':
    centres = {}
    ids = m.part('M_ScleraLeft')[0]; P0 = v[ids]
    A = np.c_[2 * P0, np.ones(len(P0))]; c = np.linalg.lstsq(A, (P0 ** 2).sum(1), rcond=None)[0][:3].astype(np.float32)
    for mat, name in (('M_ScleraLeft', 'sclera'), ('M_IrisLeft', 'iris')):
        W = 1024; img, cov = raster([mat], W, v); P = img.reshape(-1, 3); d = P - c
        th = np.degrees(np.arccos(np.clip(d[:, 2] / (np.linalg.norm(d, axis=1) + 1e-9), -1, 1)))
        psi = np.arctan2(d[:, 1], d[:, 0])
        col = np.tile(np.float32((.66, .63, .61)), (len(P), 1))
        col = mix(col, (.62, .46, .44), smooth(30, 70, th) * (.55 + .45 * vnoise(P, .25, 3)))
        vein = 1 - np.clip(np.abs(vnoise(P, .17, 4) - .5) * 14, 0, 1)
        col = mix(col, (.55, .26, .24), vein * smooth(28, 55, th) * .45)
        ring = np.stack([np.cos(psi), np.sin(psi), th / 40], 1).astype(np.float32)
        fib = vnoise(ring, (.06, .06, .5), 5) * .65 + vnoise(ring, (.025, .025, .12), 6) * .35
        iris = np.array(ROLES[role]['eye'], np.float32) * (.45 + 1.1 * fib)[:, None]
        iris = mix(iris, (.40, .27, .12), smooth(15, 8, th) * (.3 + .5 * fib))
        iris = mix(iris, (.06, .07, .08), smooth(19, 24, th) * .9)
        iris = mix(iris, (.008, .006, .006), smooth(9, 7.6, th))
        col = mix(col, (.25, .25, .25), smooth(29, 23, th) * .55)
        col = col + (iris - col) * smooth(25, 22.5, th)[:, None]
        write_png(out(role, f'{name}.png'), (np.clip(col, 0, 1).reshape(W, W, 3) * 255 + .5).astype(np.uint8))
    sys.exit()

face = part == 'face'
W = 4096 if face else 2048
mats = ['M_Face'] if face else ['M_BackHead']
img, cov = raster(mats, W, v)
P = img[cov]
x, y, z = P[:, 0], P[:, 1], P[:, 2]
by = brow_y(v)
eyeR, eyeL = L[36:42].mean(0), L[42:48].mean(0)
nose = L[30]
chin = L[8]
n1, n2, n3, n4 = vnoise(P, 1.7, 1), vnoise(P, .55, 2), vnoise(P, .19, 3), vnoise(P, .06, 4)

front = smooth(2.0, 5.0, z)
lips = (inpoly(x, y, L[48:60, :2]) & (z > L[48, 2] - 1.6)).astype(np.float32)
inner = inpoly(x, y, L[60:68, :2]) & (z > L[48, 2] - 1.6)
full = np.zeros((W, W), np.float32); full[cov] = lips; lips = boxblur(boxblur(full, 9 if face else 1), 9 if face else 1)[cov]
del full
nosew = g(P, nose, 1.3) + .7 * g(P, L[31], .9) + .7 * g(P, L[35], .9)
cheeks = g(P, L[2] * .45 + nose * .55, 2.0) + g(P, L[14] * .45 + nose * .55, 2.1)
forehead = smooth(by + .6, by + 2.0, y) * front
lid = np.clip(1 - np.minimum(segd(P, np.r_[L[36:42], L[36:37]]), segd(P, np.r_[L[42:48], L[42:43]])) / .55, 0, 1)
under = g(P, eyeR + (0, -1.25, .1), 1.05) + g(P, eyeL + (0, -1.2, .1), 1.1)
ears = smooth(6.3, 7.3, np.abs(x)) * g(P * (0, 1, 1), np.array((0, 1.5, 0), np.float32), 4)
upper = L[33, 1] + .15 - .12 * np.clip(np.abs(x) - 2.5, 0, None) ** 2 * 2
beard = smooth(.5, -.6, y - upper) * smooth(chin[1] - 4.5, chin[1] - 1.5, y) * smooth(.0, 2.5, z) * (1 - np.clip(lips * 2, 0, 1))
beard *= smooth(8.0, 6.0, np.abs(x)) * (1 - ROLES[role]['female'])
age = ROLES[role]['age']; old = float(smooth(30, 62, np.float32(age)))
scalp = smooth(-.55, .75, hairline(P, by) + (n3 - .5) * .9 + (n4 - .5) * .5)
browd = np.minimum(segd(P, L[17:22]), segd(P, L[22:27]))
brow = smooth(.62, .1, browd + (n3 - .5) * .45)

# ---- colour
col = np.tile(np.float32((.665, .515, .445)), (len(P), 1))
col *= (1 + (n1 - .5) * .09 + (n2 - .5) * .05 + (n4 - .5) * .06)[:, None]
col += (n2 - .5)[:, None] * np.float32((.050, -.022, -.018))
col += (vnoise(P, .9, 11) - .5)[:, None] * np.float32((.02, .025, -.02))
col = mix(col, (.55, .40, .32), np.clip((n3 - .68) * 1.1, 0, .22))
col = mix(col, (.66, .36, .34), np.clip(nosew * .50 + cheeks * .28 + ears * .5 + g(P, chin + (0, 1, 0), 1.6) * .2, 0, .8) * (.55 + .9 * n2))
col = mix(col, (.45, .33, .35), np.clip(under * (.6 + .4 * n3), 0, 1) * .55)
col = mix(col, (.56, .31, .30), lid * .55)
beardc = beard * (.6 + .8 * n2)
col = mix(col, col * np.float32((.89, .91, .92)), np.clip(beardc, 0, 1))
d, r = worley(P, .085, 20)
stub = smooth(.026, .012, d) * beard * (r < .8)
col = mix(col, (.30, .18, .13), stub * .36)
d, r = worley(P, .36, 30)
if ROLES[role]['freckles']:  # few, small, soft: across nose and cheeks
    d, r = worley(P, .22, 31)
    freck = smooth(.095, .030, d + (n4 - .5) * .05) * (r < .16) * np.clip(g(P, nose + (0, .9, -1), 2.9) + forehead * .10, 0, 1)
    col = mix(col, (.50, .31, .22), freck * (.20 + 1.9 * r))
if old:
    d, r = worley(P, .75, 32)
    spot = smooth(.20, .05, d + (n3 - .5) * .2) * (r < .14 * old) * front
    col = mix(col, (.47, .31, .21), spot * old * .55)
    col = mix(col, col.mean(1, keepdims=True) * np.float32((1.06, .99, .92)), np.full(len(P), .22 * old, np.float32))
d, r = worley(P, .9, 40)
mole = smooth(.11, .06, d) * (r < .035) * front
col = mix(col, (.30, .18, .14), mole * .8)
lipc = np.tile(np.float32((.575, .360, .350)), (len(P), 1)) * (1 + (n3 - .5) * .22 + (n4 - .5) * .14)[:, None]
lipc = mix(lipc, col, smooth(.55, .05, lips) * .5)
col = col + (lipc - col) * np.clip(lips * 1.15, 0, 1)[:, None]
col = mix(col, (.30, .13, .12), inner.astype(np.float32) * .6)
col = mix(col, tuple(np.float32(ROLES[role]['brow']) ** .45), brow * (.30 + .45 * n4))
d, r = worley(P, .11, 50)
grey = role in ('ines', 'oda')  # brown under grey hair read as dirt
col = mix(col, (.45, .43, .40) if grey else tuple(np.float32(ROLES[role]['brow']) ** .42), scalp * np.clip(.50 + .45 * smooth(.04, .02, d), 0, 1) * (.3 if grey else 1))
if 'headscarf' in ROLES[role]:  # the small shadow the rolled hem throws on the forehead and temples
    hem = hairline(P, by) + .4 - .15 * np.sin(P[:, 0] * 1.3) * np.sin(P[:, 2] * .9)
    col = col * (1 - .34 * smooth(-1.1, -.15, hem) * (P[:, 1] > -3.0))[:, None]

# ---- height (cm)
h = (vnoise(P, .8, 6) - .5) * .012 + (vnoise(P, .24, 7) - .5) * .007 + (n4 - .5) * .0028
h += (vnoise(P, .028, 8) - .5) * .0016
d, r = worley(P, .068, 60)
pore = smooth(.030, .006, d) * (.35 + r) * (1 - np.clip(lips * 2, 0, 1))
depth = .0047 * (1 + 2.0 * np.clip(nosew, 0, 1) + .9 * np.clip(cheeks, 0, 1))
h -= pore * depth
d2, _ = worley(P, .15, 61)
h += smooth(.02, .09, d2) * .0022  # skin cell plates
cre = vnoise(P, (.085, .55, .55), 62)
h -= np.clip(1 - np.abs(cre - .5) * 7, 0, 1) * .016 * lips
h += lips * (vnoise(P, (.2, .5, .5), 63) - .5) * .02
warp = (vnoise(P, 1.1, 64) - .5) * .7 + (vnoise(P, .3, 65) - .5) * .16
for k, (off, amp) in enumerate(((1.55, .010), (2.75, .015), (3.95, .009))):
    dl = y - (by + off + .012 * x * x + warp)
    h -= amp * (.35 + 2.3 * old) * np.exp(-(dl / .075) ** 2) * smooth(4.6, 2.2, np.abs(x + (k - 1) * .5)) * front * (.4 + 1.2 * vnoise(P, .9, 66 + k))
for eye in (eyeR, eyeL):
    for off, amp in ((.95, .012), (1.3, .008), (1.62, .005)):
        dl = y - (eye[1] - off - .10 * (x - eye[0]) ** 2 * -1 - .18 * (x - eye[0]) ** 2 + warp * .25)
        h -= amp * (.45 + 1.8 * old) * np.exp(-(dl / .045) ** 2) * smooth(1.9, .6, np.abs(x - eye[0])) * front
    # upper lid crease
    dl = y - (eye[1] + .78 - .22 * (x - eye[0]) ** 2)
    h -= .02 * np.exp(-(dl / .07) ** 2) * smooth(2.0, 1.1, np.abs(x - eye[0])) * front
# glabella
for gx in (-.42, .50):
    h -= .008 * np.exp(-((x - gx + warp * .2) / .06) ** 2) * g(P, np.array((gx, by + .4, L[27, 2]), np.float32), 1.1)
h += stub * .006
def fold(pts, width, depth):
    global h, col
    d = segd(P + (n3 - .5)[:, None] * .10, np.asarray(pts, np.float32))
    k = np.exp(-(d / width) ** 2) * front
    h = h - depth * k
    col = mix(col, col * np.float32((.86, .80, .79)), np.clip(k * depth * 9, 0, .6))
for s, ala, corner, eo, ji in ((-1, L[31], L[48], L[36], L[5]), (1, L[35], L[54], L[45], L[11])):
    # nasolabial fold, marionette line, crow's feet
    fold([ala + (s * .35, .35, -.1), (ala + corner) / 2 + (s * .75, .1, -.1), corner + (s * .55, -.15, -.2)], .13 + .05 * old, .008 + .085 * old ** 2)
    fold([corner + (s * .25, -.3, -.2), corner + (s * .45, -1.1, -.5), corner + (s * .65, -2.0, -.9)], .12, .060 * old ** 2)
    for a, ln in ((.45, 1.5), (.05, 1.8), (-.4, 1.4), (-.75, 1.0)):
        o = eo + (s * .35, a * .25, -.2)
        fold([o, o + (s * ln * .6, a * ln * .55, -ln * .45), o + (s * ln, a * ln, -ln)], .055, .030 * old ** 2)
    fold([eo + (-s * 2.1, -.55, .3), eo + (-s * 1.1, -1.15, .5), eo + (s * .1, -.75, -.1)], .10, .004 + .045 * old ** 2)  # tear trough
for k in range(-6, 7):  # vertical lines around old lips
    o = np.array((k * .34 + .07 * (k % 3), L[51, 1] + .55, L[51, 2] - .03 * k * k), np.float32)
    fold([o, o + (.02 * k, -.75, .25)], .035, .028 * old ** 3)

# ---- roughness
rough = .54 - .09 * np.clip(nosew, 0, 1) - .07 * forehead - .04 * np.clip(cheeks, 0, 1)
rough += (n3 - .5) * .16 + (n2 - .5) * .10 + pore * .12 + beard * .05 + scalp * .25
rough = rough + (.33 + (n4 - .5) * .2 - rough) * np.clip(lips, 0, 1)
rough = rough + (.26 - rough) * lid * lid

def full(a, fill):
    im = np.empty((W, W) + a.shape[1:], np.float32); im[:] = fill; im[cov] = a; return im
tag = part
write_png(out(role, f'{tag}_col.png'), (np.clip(full(col, .55), 0, 1) * 255 + .5).astype(np.uint8))
write_png(out(role, f'{tag}_rough.png'), (np.clip(full(rough, .5), 0, 1) * 255 + .5).astype(np.uint8))
H = full(h, 0)
write_png(out(role, f'{tag}_height.png'), (np.clip(H / .1 + .5, 0, 1) * 65535).astype(np.uint16))
px = np.linalg.norm(np.gradient(img, axis=1), axis=2); py = np.linalg.norm(np.gradient(img, axis=0), axis=2)
med = np.median(px[cov]); px = np.clip(px, med * .4, med * 3); py = np.clip(py, med * .4, med * 3)
nx = -np.gradient(H, axis=1) / px; ny = np.gradient(H, axis=0) / py
N = np.stack([nx, ny, np.ones_like(nx)], 2); N /= np.linalg.norm(N, axis=2, keepdims=True)
write_png(out(role, f'{tag}_nrm.png'), ((N * .5 + .5) * 255 + .5).astype(np.uint8))
print('done', part, 'px cm', med)
