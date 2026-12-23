"""Shared by tex.py, render.py, export.py. All in ICT cm, +Y up, +Z front."""
import os, sys, zlib, struct, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ict

# seeds: (identity seed, weight). Mara and Teo carry 'oda' so the family reads. Shape numbers are cm.
ODA = 38
ROLES = {
    'sil': dict(seeds=[(1, .80), (27, .45)], age=35, female=1, freckles=1, eye=(.27, .34, .25), brow=(.075, .036, .018), browline=(.18, .12), scarf=(.012, .030, .034), scarfup=1.0, teethback=.3,
                shape=dict(ear=.76, earup=.45, tip=(.35, -.65), hook=.25, thin=.10, planes=.20, crease=.18, jaw=-.55, cheek=.20, bone=.45,
                           hollow=-.17, chin=-.1, point=-.06, slim=.3, eyes=.05, eyesize=1.09, lips=1.08, short=.93, girth=1.08, neckup=1.9)), 
    'mara': dict(seeds=[(85, .85), (ODA, .55)], age=34, female=1, freckles=0, eye=(.20, .14, .09), brow=(.016, .010, .007), browline=(-.28, -.05), browk=1.35, scarf=(.19, .11, .025),
                 shape=dict(ear=.80, earup=.35, tip=(.20, -.40), thin=.14, planes=.22, crease=.16, jaw=-.40, bone=.30,
                            hollow=-.07, point=.04, chin=.15, eyes=-.10, eyesize=1.04, mouth=1.13, lips=.80, pout=.38, short=.98, girth=1.06)),
    'teo': dict(seeds=[(39, .95), (ODA, .50)], age=27, female=0, freckles=0, eye=(.22, .15, .09), brow=(.022, .013, .008), browline=(-.2, .15), browk=1.5, scarf=(.045, .010, .008),
                shape=dict(ear=.94, earup=.1, slim=1.3, skull=0, jaw=.12, chin=1.15, point=-.16, cheek=-.14, brow=.60, planes=.28, crease=.14, bone=.28, hollow=.26, mouth=1.02, lips=.85,
                           tip=(-.2, .2), ala=.18, eyesize=.95, deep=.18, girth=1.10, short=1.085, neckup=1.6)),
    'ines': dict(seeds=[(2, 1.0), (25, .5)], age=52, female=1, freckles=0, eye=(.30, .37, .46), brow=(.085, .065, .05), browline=(.42, .12), browk=.5, scarf=(.010, .014, .030), scarfup=2.8,
                 shape=dict(ear=.80, earup=.25, planes=.07, crease=.14, thin=.08, hook=.05, tip=(.12, -.35), bone=.46, hollow=.10, deep=.05, hood=.10, slim=.6, eyes=-.10, bridge=.16,
                            jowl=.10, naso=.15, bags=.07, lips=.58, short=.975, jaw=-.40, chin=.0, point=.0, brow=-.30, neck=.5, girth=1.02, neckup=4.4,
                            eyesize=1.07, cheek=.12, smile=.05)),
    'oda': dict(seeds=[(1, .8), (ODA, .55)], age=76, female=1, freckles=0, eye=(.27, .22, .15), brow=(.36, .34, .32), browline=(.30, .05), browk=.45,
                scarf=(.070, .030, .022), headscarf=(.10, .035, .028),
                shape=dict(ear=.92, earup=0, lobe=.45, tip=(-.10, -.20), ala=.12, thin=.05, planes=.06, crease=.22, bone=.20, hollow=.22,
                           sunk=.45, deep=.14, hood=.38, bags=.40, naso=.24, jowl=.88, sag=.34, wattle=1.1, slim=0, eyes=-.10, point=-.10, smile=.34, lips=.50, pout=.18,
                           jaw=.05, cheek=.45, chin=-.42, brow=-.25, eyesize=.99, short=.915, neck=1.4, girth=1.09, neckup=1.3)),
}
LM = [1225,1888,1052,367,1719,1722,2199,1447,966,3661,4390,3927,3924,2608,3272,4088,3443,268,493,1914,2044,1401,3615,4240,4114,2734,2509,978,4527,4942,4857,1140,2075,1147,4269,3360,1507,1542,1537,1528,1518,1511,3742,3751,3756,3721,3725,3732,5708,5695,2081,0,4275,6200,6213,6346,6461,5518,5957,5841,5702,5711,5533,6216,6207,6470,5517,5966]
SKIN = ('M_Face', 'M_BackHead')

def out(role, name=''):
    d = f'{ict.ROOT}/out/{role}'; os.makedirs(d, exist_ok=True); return f'{d}/{name}'

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def write_png(path, a):
    """a: HxW, HxWx3 or HxWx4, uint8 or uint16"""
    if a.ndim == 2: a = a[..., None]
    h, w, c = a.shape; depth = 16 if a.dtype == np.uint16 else 8
    raw = a.astype('>u2' if depth == 16 else 'u1').reshape(h, -1).view('u1')
    data = np.concatenate([np.zeros((h, 1), 'u1'), raw], 1).tobytes()
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, depth, {1: 0, 3: 2, 4: 6}[c], 0, 0, 0))
                           + chunk(b'IDAT', zlib.compress(data, 3)) + chunk(b'IEND', b''))

def hairline(P, brow):
    """signed cm above the hairline (+ = scalp)"""
    phi = np.degrees(np.arctan2(np.abs(P[..., 0]), P[..., 2] - 1.0))
    H = np.interp(phi, [0, 22, 38, 50, 60, 68, 76, 84, 100, 120, 145, 180],
                       [4.9, 5.2, 5.0, 3.9, 1.6, -2.3, -1.6, -.1, -.4, -3.6, -6.0, -7.5])
    return P[..., 1] - (brow + H)

def brow_y(v): return float(v[LM[17:27], 1].mean())

def weights_id(role):
    S = ROLES[role]['seeds']
    return sum(w * ict.random_id(s) for s, w in S) / np.sqrt(sum(w * w for _, w in S))

def shape_field(v, p):
    """per-vertex offset (cm) on top of the identity: a smooth field, so every expression shape inherits it"""
    Q = v.copy(); L = v[LM]
    def G(c, r): return np.exp(-(((v - c) ** 2).sum(1)) / (2 * r * r))[:, None]
    x, y, z = v[:, 0], v[:, 1], v[:, 2]; sx = np.sign(x)
    def bump(c, r): return np.exp(-((y - c) / r) ** 2)
    front = smooth(0, 4, z)
    mir = lambda c, s: np.float32((s * abs(c[0]), c[1], c[2]))
    # ears: shrink, lay back against the skull, lift
    k = p.get('ear', 1)
    w = smooth(6.9, 7.9, np.abs(x)) * smooth(-3.0, -1.8, y) * smooth(5.2, 4.0, y) * smooth(-4.2, -3.0, z) * smooth(3.4, 2.2, z)
    root = np.stack([sx * 7.3, np.full_like(y, 1.4), np.full_like(z, .6)], 1)
    d = v - root; d[:, 0] *= max(1 - (1 - k) * 2.4, .4) if k < 1 else k; d[:, 1:] *= k
    Q += w[:, None] * (root + d - v + np.float32((0, p.get('earup', 0), 0)))
    # nose: length, hook, tip width, side planes of the bridge, crease round each nostril
    up, fwd = p.get('tip', (0, 0))
    Q += G(L[30], 1.15) * np.float32((0, up, fwd))
    Q += G(L[29], .95) * np.float32((0, 0, -p.get('hook', 0)))
    Q[:, 0] -= (x - L[30, 0]) * p.get('thin', 0) * G(L[30] + np.float32((0, -.2, -.6)), .95)[:, 0]
    for s, i in ((-1, 31), (1, 35)):
        a = mir(L[i], s)
        Q += G(a, .75) * np.float32((s * p.get('ala', 0), up * .25, 0))
        Q += G(a + np.float32((s * .62, .30, -.25)), .30) * np.float32((0, 0, -p.get('crease', 0)))
        for j, q in ((27, .7), (28, 1.0), (29, 1.0), (30, .5)):
            Q += G(L[j] + np.float32((s * .80, -.1, -.55)), .36) * np.float32((-s * .35, 0, -1)) * p.get('planes', 0) * q
    Q += G(L[28] + np.float32((0, 0, .1)), .45) * np.float32((0, 0, p.get('planes', 0) * .35))
    # jaw, cheeks, temples
    side = sx * smooth(2.6, 5.2, np.abs(x)) * front
    Q[:, 0] += side * p.get('cheek', 0) * bump(.6, 2.2)
    # the jaw reaches further back than the face, or widening it leaves a step in front of the ear
    Q[:, 0] += sx * smooth(2.0, 5.0, np.abs(x)) * smooth(-2.5, 4.0, z) * p.get('jaw', 0) * bump(-3.8, 2.8) * smooth(-9.5, -6.0, y)
    Q[:, 0] -= sx * p.get('temple', 0) * smooth(5.5, 6.8, np.abs(x)) * bump(4.8, 2.0) * smooth(2.6, 4.5, z)
    for s in (1, -1):
        Q += G(np.float32((s * 5.5, 1.5, 7.7)), 1.15) * np.float32((s * .8, .15, .6)) * p.get('bone', 0)
        h = G(np.float32((s * 4.7, -1.4, 8.1)), 1.15) * p.get('hollow', 0); Q += h * np.float32((-s * .75, 0, -.75))
        Q += G(np.float32((s * 6.3, 5.6, 6.0)), 1.3) * np.float32((-s, 0, -.4)) * p.get('sunk', 0)
    c = L[8]
    Q += G(c, 1.5) * np.float32((0, 0, p.get('chin', 0)))
    Q[:, 0] -= x * p.get('point', 0) * G(c + np.float32((0, .6, -1.0)), 2.2)[:, 0]
    # a narrower lower face, tapering from under the cheekbones to the chin
    Q[:, 0] -= x * .075 * p.get('slim', .45) * smooth(-.5, -4.5, y) * smooth(-10.5, -7.0, y) * smooth(-2.5, 2.5, z)
    # a narrower skull at the temples (outside the eyes), and a softer nose bridge
    Q[:, 0] -= x * .03 * p.get('skull', 1) * smooth(4.0, 6.0, np.abs(x)) * smooth(.5, 4.0, y)
    Q[:, 2] -= p.get('bridge', 0) * G(L[28], .55)[:, 0]
    # eyes: each globe with its lids and socket
    for s in (1, -1):
        c = np.float32((s * 2.93, 3.67, 7.77)); dist = np.sqrt(((v - c) ** 2).sum(1))
        w = smooth(3.9, 2.1, dist)[:, None]
        Q += w * (v - c) * (p.get('eyesize', 1) - 1)
        Q[:, 0] += s * p.get('eyes', 0) * w[:, 0]
        Q[:, 2] -= p.get('deep', 0) * w[:, 0]
        Q += G(c + np.float32((s * .5, 1.35, 1.3)), .65) * np.float32((0, -p.get('hood', 0), 0))
        Q += G(c + np.float32((0, -1.75, 1.0)), .6) * np.float32((0, -.3, 1)) * p.get('bags', 0)
    Q[:, 2] += p.get('brow', 0) * bump(L[19, 1], .9) * front * smooth(6.0, 3.0, np.abs(x))
    # age: folds from nose to mouth, jowls, loose neck
    def groove(a, b, r, depth):
        ab = b - a; t = np.clip((v - a) @ ab / (ab @ ab), 0, 1)
        d = np.linalg.norm(v - a - t[:, None] * ab, axis=1)
        return (np.exp(-(d / r) ** 2) * front)[:, None] * np.float32((0, 0, -depth))
    if p.get('naso'):
        for s, i, mc in ((-1, 31, 48), (1, 35, 54)):
            a, m0 = L[i] + np.float32((s * .5, .5, -.3)), L[mc] + np.float32((s * .7, 0, -.4))
            Q += groove(a, m0, .55, p['naso'])
            Q += groove(L[mc] + np.float32((s * .35, -.4, -.3)), L[mc] + np.float32((s * .7, -2.0, -1.0)), .35, p['naso'] * .6)
    for s, i in ((-1, 4), (1, 12)):
        Q += G(L[i] + np.float32((-s * .4, .9, 1.0)), 1.05) * np.float32((s * .25, -1.0, .35)) * p.get('jowl', 0)
    for gx in (-1.1, 1.1):  # two loose cords under the chin
        Q += groove(np.float32((gx, -7.6, 8.0)), np.float32((gx * 1.5, -12.0, 5.5)), .45, -.45 * p.get('neck', 0))
    Q += G(np.float32((0, -8.0, 7.5)), 1.6) * np.float32((0, -.6, .2)) * p.get('neck', 0)
    mouth = (L[62] + L[66]) / 2
    if p.get('lips', 1) != 1:
        w = G(mouth, 1.0)[:, 0] * smooth(2.9, 1.9, np.abs(x))
        Q[:, 1] += (mouth[1] - y) * (1 - p['lips']) * w * smooth(1.3, .8, np.abs(y - mouth[1]))
    Q[:, 0] += x * (p.get('mouth', 1) - 1) * G(mouth, 1.6)[:, 0]
    Q[:, 2] -= p.get('pout', 0) * G(mouth + np.float32((0, 0, .4)), 1.1)[:, 0]
    # very old: long lobes, sagging mouth corners and outer brows, a jawline broken by the jowls
    if p.get('lobe'):
        w = smooth(6.6, 7.6, np.abs(x)) * smooth(.4, -1.6, y) * smooth(-4.0, -2.5, y) * smooth(-3.5, -2.0, z) * smooth(3.6, 2.4, z)
        Q[:, 1] -= w * p['lobe']
    for i in (48, 54):
        Q += G(L[i], .7) * np.float32((0, -p.get('droop', 0), 0))
    for i in (17, 26):
        Q += G(L[i], 1.2) * np.float32((0, -.8 * p.get('droop', 0), 0))
    for i, j in ((5, 6), (11, 10)):
        c = (L[i] + L[j]) / 2
        Q += G(c + np.float32((0, .25, 0)), .85) * np.float32((np.sign(c[0]) * .25, -1.0, .35)) * p.get('sag', 0)
        Q += G((c + L[8]) / 2 + np.float32((0, .75, 0)), .6) * np.float32((0, 0, -.8)) * p.get('sag', 0)
    # loose skin: it hangs under the chin and blurs the angle between jaw and neck
    g = p.get('wattle', 0)
    if g:
        for s in (1, -1):
            Q += G(np.float32((s * 3.3, -5.6, 7.4)), 1.2) * np.float32((s * .25, -.55, .1)) * g
    # a face that rests in a smile: corners up, apples of the cheeks full, lower lids lifted a little
    g = p.get('smile', 0)
    if g:
        for s, i in ((-1, 48), (1, 54)):
            Q += G(L[i], .62) * np.float32((s * .3, 1.0, -.1)) * g
            Q += G(np.float32((s * 3.9, .3, 9.6)), 1.15) * np.float32((s * .15, .55, .75)) * g
        for i in (40, 41, 46, 47):
            Q += G(L[i] + np.float32((0, -.15, 0)), .4) * np.float32((0, .22, .05)) * g
    # a shorter neck: the bust rises towards the head (eyes must stay on their bones)
    nu = p.get('neckup', 1.0); Q[:, 1] += nu * smooth(-6.8, min(-12.0, -6.8 - 2.2 * nu), y)
    # neck girth: thick under Teo, slight under the young women; nothing moves at the seam below
    g = p.get('girth', 1) - 1
    if g:
        w = smooth(-6.0, -10.0, y) * smooth(-17.0, -11.5, y)
        Q[:, 0] += g * w * x; Q[:, 2] += .7 * g * w * (z - 1.0)
    # height of everything under the eyes: mid-face and chin together
    f = p.get('short', 1)
    if f != 1:
        t = np.clip(3.0 - y, 0, None)
        Q[:, 1] += (1 - f) * t * smooth(0, 1.6, t) * smooth(-13.5, -8.0, y) * front
    return (Q - v).astype(np.float32)

CLOSE = [1.16, .17]  # blink: upper lid travel, lower lid rise (cm)

def seal_lids(m, N, size=1):
    """a shaped eye needs its own blink: push closed lids (and lashes) out to clear the eyeball"""
    balls = [m.part('M_Sclera' + s, 'M_Iris' + s)[0] for s in ('Left', 'Right')]
    free = np.ones(len(N), bool)
    for ids in balls: free[ids] = False
    for k, name in enumerate(m.names):
        if not name.startswith('eyeBlink'): continue
        # ICT's blink leaves a slit on these eyes: the upper lid travels further and the lower one comes up to meet it
        m.ex[k][free] *= CLOSE[0] * size
        moving = np.linalg.norm(m.ex[k], axis=1) > .01
        for i in ((46, 47) if name.endswith('_L') else (40, 41)):
            g = np.exp(-(((N - N[LM[i]]) ** 2).sum(1)) / (2 * .42 ** 2))
            m.ex[k][:, 1] += (CLOSE[1] * g * (free & moving)).astype(np.float32)
        B = N + m.ex[k]
        for ids in balls:
            P = N[ids]; c = np.linalg.lstsq(np.c_[2 * P, np.ones(len(P))], (P ** 2).sum(1), rcond=None)[0][:3]
            rb = np.linalg.norm(P - c, axis=1); dirs = (P - c) / rb[:, None]
            idx = np.nonzero(free & (np.linalg.norm(m.ex[k], axis=1) > .03) & (np.linalg.norm(B - c, axis=1) < rb.max() + .5))[0]
            if not len(idx): continue
            d = B[idx] - c; r = np.linalg.norm(d, axis=1); u = d / r[:, None]
            need = np.where(u @ dirs.T > np.cos(np.radians(11)), rb[None, :], 0).max(1) + .09
            # the game draws its own eyeball (kit/skin.js: radius from the lid distance, cornea bulging .1 cm): clear that too
            rest = N[free] - c
            dist = np.linalg.norm(rest, axis=1); front = np.sort(dist[(rest[:, 2] > .4) & (dist < 2.2)])
            R = np.clip(front[int(len(front) * .03)] - .01, 1.05, 1.45)
            lim, rc = .5, R * .66
            zc = R * np.cos(lim) - np.sqrt(rc * rc - (R * np.sin(lim)) ** 2)
            ang = np.maximum(np.arccos(np.clip(u[:, 2], -1, 1)) - .2, 0)  # the eye may look a little aside
            b = np.cos(ang) * zc
            ball = np.where(ang < lim, np.maximum(R, b + np.sqrt(np.maximum(0, b * b - zc * zc + rc * rc))), R)
            need = np.maximum(need, ball + .075)
            push = (r < need) & (need > .1) & (u[:, 2] > .3)
            m.ex[k][idx[push]] = (c + u[push] * need[push, None] - N[idx[push]]).astype(np.float32)

def neutral(role):
    m = ict.Model(); v = m.shape(weights_id(role))
    m.offset = shape_field(v, ROLES[role]['shape'])
    seal_lids(m, v + m.offset, ROLES[role]['shape'].get('eyesize', 1))
    return m, v + m.offset
