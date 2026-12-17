"""Shared geometry helpers for the two original orbital rescue craft."""

import itertools
import sys
from math import cos, pi, sin
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any, cast

import bpy
import numpy as np
from mathutils import Matrix, Vector

OUT = Path(__file__).resolve().parent
ARGS = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
V = Vector
EX, EY, EZ = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
bpy.ops.wm.read_factory_settings(use_empty=True)
work = TemporaryDirectory(prefix="kestrel-metal-")
verts, faces, face_ids, uvs = [], [], [], []
materials = []


# Procedural weathering is baked into small albedo maps. No runtime texture fetches.
def wear_grid(n=512):
    gen = np.random.default_rng(6474)
    noise = np.ones((n, n))
    for f, amp in ((4, 0.03), (16, 0.035), (64, 0.025), (256, 0.018), (512, 0.05)):
        base = gen.normal(0, 1, (f, f))
        xy = np.arange(n) * f / n
        t = xy % 1
        k = xy.astype(int)
        rows = base[k, :] * (1 - t[:, None]) + base[(k + 1) % f, :] * t[:, None]
        noise += amp * (rows[:, k] * (1 - t) + rows[:, (k + 1) % f] * t)
    # Worn cerametal, brushed in one direction. All randoms are stable across exports.
    for _ in range(1400):
        r, c = gen.integers(n, size=2)
        h = gen.integers(2, 24)
        noise[r : r + h, c] *= gen.uniform(0.71, 1.15)
    for _ in range(42):
        r, c = gen.integers(n, size=2)
        h, w = gen.integers(10, 85), gen.integers(1, 10)
        noise[r : r + h, c : c + w] *= gen.uniform(0.86, 1.04)
    return np.clip(noise, 0.47, 1.2)


WEAR = wear_grid()


def mat(name, color, metal, rough, glow: float = 0, weather=True):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    graph = m.node_tree
    if graph is None:
        raise RuntimeError(f"Missing node graph for {name}")
    # RNA exposes a runtime-specific socket subtype for each input.
    p = cast(Any, graph.nodes["Principled BSDF"])
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    p.inputs["Base Color"].default_value = (*color, 1)
    m.diffuse_color = cast(Any, (*color, 1))
    if glow:
        p.inputs["Emission Color"].default_value = (*color, 1)
        p.inputs["Emission Strength"].default_value = glow
    if weather and not glow:
        n = WEAR.shape[0]
        pix = np.ones((n, n, 4), dtype=np.float32)
        pix[:, :, :3] = np.array(color)[None, None, :] * WEAR[:, :, None]
        img = bpy.data.images.new(name + " · weather", width=n, height=n, alpha=False)
        cast(Any, img.pixels).foreach_set(pix.ravel())
        img.filepath_raw = str(Path(work.name) / (name + ".png"))
        img.file_format = "PNG"
        img.save()
        img = bpy.data.images.load(img.filepath_raw)
        tex = cast(bpy.types.ShaderNodeTexImage, graph.nodes.new("ShaderNodeTexImage"))
        tex.image = img
        if tex.outputs is None:
            raise RuntimeError("Missing texture sockets")
        graph.links.new(tex.outputs["Color"], p.inputs["Base Color"])
    materials.append(m)
    return len(materials) - 1


W = mat("01 Polar ceramic", (0.765, 0.765, 0.696), 0.22, 0.41)
S = mat("02 Mist ceramic", (0.445, 0.474, 0.46), 0.26, 0.44)
M = mat("03 Oxidized titanium", (0.187, 0.217, 0.24), 0.57, 0.39)
F = mat("04 Chassis", (0.047, 0.065, 0.083), 0.56, 0.46)
I = mat("05 Nickel engine steel", (0.36, 0.41, 0.44), 0.79, 0.29)
K = mat("06 Carbon", (0.016, 0.023, 0.029), 0.32, 0.54)
R = mat("07 Safety vermilion", (0.88, 0.085, 0.019), 0.36, 0.35)
G = mat("08 Smoke canopy", (0.013, 0.087, 0.125), 0.64, 0.15, weather=False)
C = mat("09 Ion blue", (0.035, 0.64, 1), 0.16, 0.25, 5.5)
A = mat("10 Running amber", (1, 0.16, 0.015), 0.09, 0.26, 4.5)
L = mat("11 Deck light", (0.7, 0.87, 1), 0.08, 0.19, 4.0)
B = mat("12 Burnished bronze", (0.5, 0.259, 0.092), 0.68, 0.36)


def poly(points, m, inside=None, normal=None):
    pts = list(map(V, points))
    norm = (pts[1] - pts[0]).cross(pts[2] - pts[0])
    if not isinstance(norm, Vector):
        raise TypeError("Expected 3D polygon vertices")
    if norm.length_squared < 1e-12:
        return
    center = sum(pts, V((0, 0, 0))) / len(pts)
    if (inside is not None and norm.dot(center - V(inside)) < 0) or (
        normal is not None and norm.dot(V(normal)) < 0
    ):
        pts.reverse()
        norm = -norm
    axis = max(range(3), key=lambda i: abs(norm[i]))
    uvaxes = ((1, 2), (0, 2), (0, 1))[axis]
    n = len(verts)
    faces.append(tuple(range(n, n + len(pts))))
    face_ids.append(m)
    for p in pts:
        verts.append((p.x, p.y, p.z))
        uvs.append((p[uvaxes[0]] / 5.7, p[uvaxes[1]] / 5.7))


def box(pos, size, m, b: float = 0, rot=None):
    c = V(pos)
    h = V(size) * 0.5
    b = min(b, min(h.x, h.y, h.z) * 0.8)
    tr = rot or Matrix.Identity(3)

    def P(*xyz):
        return c + tr @ V(xyz)

    # Generate six inset faces, twelve chamfers, eight corner cuts.
    h0 = h - V((b, b, b))
    for i in range(3):
        j, k = (i + 1) % 3, (i + 2) % 3
        for s in (-1, 1):
            pts = []
            for a, d in ((1, 1), (1, -1), (-1, -1), (-1, 1)):
                v = V((0, 0, 0))
                v[i] = s * h[i]
                v[j] = a * h0[j]
                v[k] = d * h0[k]
                pts.append(P(*v))
            poly(pts, m, c)
            if b:
                for sign in (-1, 1):
                    pts = []
                    for t, e in ((0, 1), (0, -1), (1, -1), (1, 1)):
                        v = V((0, 0, 0))
                        v[i] = s * (h[i] - b * t)
                        v[j] = sign * (h0[j] + b * t)
                        v[k] = e * h0[k]
                        pts.append(P(*v))
                    poly(pts, m, c)
    if b:
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    q = V((sx * h0.x, sy * h0.y, sz * h0.z))
                    poly([P(*(q + d)) for d in (EX * sx * b, EY * sy * b, EZ * sz * b)], m, c)


def rod(a, b, r, m, n=8, r2=None, cap=True):
    a, b = V(a), V(b)
    d = (b - a).normalized()
    u = cast(Vector, d.cross(EZ if abs(d.z) < 0.8 else EY)).normalized()
    v = cast(Vector, d.cross(u))
    t = [cos(i * 2 * pi / n) * u + sin(i * 2 * pi / n) * v for i in range(n)]
    l = [a + r * w for w in t]
    rr = [b + (r if r2 is None else r2) * w for w in t]
    for i in range(n):
        poly((l[i - 1], l[i], rr[i], rr[i - 1]), m, (a + b) * 0.5)
    if cap:
        poly(l, m, normal=-d)
        poly(rr, m, normal=d)


def rail(a, b, r, m, n=6):
    rod(a, b, r, m, n, cap=False)


def line(points, r, m, n=6):
    for a, b in itertools.pairwise(points):
        rail(a, b, r, m, n)


def plate(outline, z1, z2, m, edge=None, tilt: float = 0):
    low = [V((x, y, z1 + tilt * abs(x))) for x, y in outline]
    high = [V((x, y, z2 + tilt * abs(x))) for x, y in outline]
    poly(high, m, normal=EZ)
    poly(low, edge if edge is not None else m, normal=-EZ)
    c = sum(low + high, V((0, 0, 0))) / (2 * len(low))
    for i in range(len(low)):
        poly((low[i - 1], low[i], high[i], high[i - 1]), edge if edge is not None else m, c)


def fin(xyz, t, m, edge=None):
    left = [V(p) - EX * t / 2 for p in xyz]
    right = [V(p) + EX * t / 2 for p in xyz]
    poly(left, m, normal=-EX)
    poly(right, m, normal=EX)
    c = sum(left + right, V((0, 0, 0))) / (2 * len(left))
    for i in range(len(left)):
        poly((left[i - 1], left[i], right[i], right[i - 1]), m if edge is None else edge, c)


def section(row, dx: float = 0, extra: float = 0):
    # Octagonal, beveled transverse section, ordered clockwise when looking aft.
    y, w, floor, ceiling = row[:4]
    x = dx + (row[4] if len(row) > 4 else 0)
    w += extra
    floor -= extra
    ceiling += extra
    h = ceiling - floor
    return [
        V((x + w * u, y, floor + h * v))
        for (u, v) in ((-0.67, 1), (0.67, 1), (1, 0.715), (1, 0.27), (0.74, 0), (-0.74, 0), (-1, 0.27), (-1, 0.715))
    ]


def loft(rows, m: int | list[int], dx: float = 0, extra: float = 0, caps=True):
    sections = [section(row, dx, extra) for row in rows]
    for a, b in itertools.pairwise(sections):
        c = sum(a + b, V((0, 0, 0))) / 16
        for k in range(8):
            poly((a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k]), m if isinstance(m, int) else m[k], c)
    if caps:
        poly(sections[0], m if isinstance(m, int) else m[0], normal=-EY)
        poly(sections[-1], m if isinstance(m, int) else m[0], normal=EY)


def interp(a, b, f):
    return tuple(x + (y - x) * f for x, y in zip(a, b))


def panels(rows, mats, dx: float = 0, extra=0.08, omit=()):
    for i, (a, b) in enumerate(itertools.pairwise(rows)):
        if i in omit:
            continue
        inset = min(0.16, 0.065 / abs(b[0] - a[0]))
        c = interp(a, b, inset)
        d = interp(a, b, 1 - inset)
        loft([c, d], mats[i % len(mats)], dx, extra)


def turbine(x, y, z, r):
    def disk(y1, y2, rad, mat, r2=None, n=24, cap=True):
        rod((x, y + y1 * r, z), (x, y + y2 * r, z), rad * r, mat, n, (r2 * r) if r2 else None, cap)

    disk(-1.1, -0.34, 1.11, F, 1.03)
    for j in range(5):
        disk(-1.02 + j * 0.13, -0.97 + j * 0.13, 1.115 - 0.016 * j, I if j % 2 == 0 else M)
    disk(-0.42, -0.05, 1.02, K, 0.92)
    disk(-0.15, 0.06, 0.965, B, 0.945)
    disk(0.06, 0.12, 0.95, M, 0.91)
    disk(0.12, 0.16, 0.81, K)
    disk(0.16, 0.17, 0.73, C)
    disk(0.17, 0.19, 0.66, F)
    disk(0.19, 0.20, 0.56, C)
    disk(0.20, 0.22, 0.48, G)
    disk(0.22, 0.245, 0.30, C)
    disk(0.245, 0.31, 0.22, I, 0.13)
    for j in range(18):
        a = j * 2 * pi / 18
        # Variable-geometry nozzle petals with alternating hot shell and heat shield.
        dx, dz = cos(a), sin(a)
        q = Matrix.Rotation(-a, 3, "Y")
        box(
            (x + dx * r * 0.977, y - 0.15 * r, z + dz * r * 0.977),
            (0.092 * r, 0.56 * r, 0.25 * r),
            M if j % 3 else I,
            0,
            q,
        )
        if j % 3 == 0:
            box((x + dx * r * 0.99, y + 0.135 * r, z + dz * r * 0.99), (0.062 * r, 0.034 * r, 0.125 * r), C, 0, q)


# Registration is geometry so small decals remain legible during a grazing flyby.
def code(center, right, up, scale, text="74", material=K):
    segs = [
        ((0, 2), (1, 2)),
        ((1, 2), (1, 1)),
        ((1, 1), (1, 0)),
        ((0, 0), (1, 0)),
        ((0, 1), (0, 0)),
        ((0, 2), (0, 1)),
        ((0, 1), (1, 1)),
    ]
    for i, digit in enumerate(text):
        origin = V(center) + right * ((i * 1.47 - (len(text) - 1) * 0.735 - 0.5) * scale) - up * scale
        for k in {"7": [0, 1, 2], "4": [1, 2, 5, 6], "0": [0, 1, 2, 3, 4, 5]}[digit]:
            a, b = segs[k]
            p = origin + (right * a[0] + up * a[1]) * scale
            q = origin + (right * b[0] + up * b[1]) * scale
            w = (q - p).normalized().cross(right.cross(up)).normalized() * 0.095 * scale
            poly([p - w, p + w, q + w, q - w], material, normal=right.cross(up))


class Skin:
    def __init__(self, rows, idx, side, xc, gap):
        a, b = rows[idx : idx + 2]
        margin = min(0.16, 0.065 / (b[0] - a[0]))
        start = section(interp(a, b, margin), xc, gap)
        end = section(interp(a, b, 1 - margin), xc, gap)
        self.A, self.B = start[side], start[(side + 1) % 8]
        self.C, self.D = end[side], end[(side + 1) % 8]
        self.normal = (self.B - self.A).cross(self.C - self.A).normalized()
        if self.normal.dot(self.A - sum(start, V((0, 0, 0))) / 8) < 0:
            self.normal.negate()
        self.width = (self.B - self.A).length
        self.length = (self.C - self.A).length

    def point(self, u, t, h):
        return self.A.lerp(self.B, u).lerp(self.C.lerp(self.D, u), t) + self.normal * h

    def inset(self, u, t, du, dt, h, m, edgem=None, depth: float = 0):
        pts = [self.point(a, b, h) for a, b in ((u, t), (u + du, t), (u + du, t + dt), (u, t + dt))]
        poly(pts, m, normal=self.normal)
        if depth:
            center = sum(pts, V((0, 0, 0))) / 4 - self.normal * depth * 0.5
            for i in range(4):
                p, q = pts[i - 1], pts[i]
                poly(
                    [p, q, q - self.normal * depth, p - self.normal * depth],
                    edgem if edgem is not None else m,
                    center,
                )

    def mark(self, u, t, du, dt, h, m=F):
        self.inset(u, t, du, dt, h, m)

    def grille(self, u, t, du, dt, n, h=0.065):
        self.inset(u, t, du, dt, h, F, K, h + 0.01)
        self.inset(u + 0.02, t + 0.015, du - 0.04, dt - 0.03, h + 0.011, K)
        for k in range(n):
            v = t + dt * (0.07 + 0.86 * k / n)
            self.inset(u + 0.038, v, du - 0.076, dt * 0.45 / n, h + 0.045, M, F, 0.026)

    def door(self, u, t, du, dt, h=0.077, paint=S):
        self.inset(u, t, du, dt, h, F, K, h)
        self.inset(u + 0.016, t + 0.014, du - 0.032, dt - 0.028, h + 0.03, paint, M, 0.03)
        for j in (u + 0.04, u + du - 0.084):
            self.mark(j, t + 0.034, 0.037, 0.032, h + 0.047, F)
            self.mark(j, t + dt - 0.064, 0.037, 0.032, h + 0.047, F)
        self.mark(u + 0.067, t + dt * 0.53, 0.053, dt * 0.23, h + 0.043, K)
        self.mark(u + du * 0.44, t + 0.046, du * 0.34, 0.023, h + 0.05, R)
