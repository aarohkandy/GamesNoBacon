"""Shared by tex.py, render.py, export.py. All in ICT cm, +Y up, +Z front."""
import os, sys, zlib, struct, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ict

ROLES = {'sil': dict(seed=27, eye=(.30, .37, .36))}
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

def neutral(role):
    m = ict.Model(); return m, m.shape(ict.random_id(ROLES[role]['seed']))
