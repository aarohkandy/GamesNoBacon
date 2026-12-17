"""Small, deterministic glTF writer for opaque procedural surfaces in metres."""
from __future__ import annotations

import json
import math
import struct
from pathlib import Path
from typing import Callable, NamedTuple, Sequence

Point = tuple[float, float, float]
Color = int
Paint = int | Callable[[int, int], int]

# Materials share vertex colours. Cloth and tapered lines have no alpha sorting.
PALETTE = {
    "Enamel": (0.06, 0.33),
    "Alloy": (0.61, 0.29),
    "Canvas": (0.00, 0.83),
    "Timber": (0.01, 0.63),
    "Glass": (0.32, 0.15),
}


def add(a: Point, b: Point) -> Point:
    return a[0] + b[0], a[1] + b[1], a[2] + b[2]


def sub(a: Point, b: Point) -> Point:
    return a[0] - b[0], a[1] - b[1], a[2] - b[2]


def mul(a: Point, s: float) -> Point:
    return a[0] * s, a[1] * s, a[2] * s


def mix(a: Point, b: Point, s: float) -> Point:
    return add(a, mul(sub(b, a), s))


def cross(a: Point, b: Point) -> Point:
    x, y, z = a
    u, v, w = b
    return y*w-z*v, z*u-x*w, x*v-y*u


def unit(v: Point) -> Point:
    return mul(v, 1.0 / math.hypot(*v))


def srgb(rgb: Color) -> bytes:
    def channel(shift):
        c = ((rgb >> shift) & 255) / 255.0
        return round(255 * (c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4))
    return bytes((channel(16), channel(8), channel(0), 255))


class Vertex(NamedTuple):
    p: Point
    normal: Point
    color: int


class Mesh:
    def __init__(self):
        self.vertices: dict[str, dict[Vertex, int]] = {m: {} for m in PALETTE}
        self.indices: dict[str, list[int]] = {m: [] for m in PALETTE}

    def patch(self, rows: Sequence[Sequence[Point]], paint: Paint, mat="Enamel",
              close=False, smooth=True):
        """Smooth a rectangular grid. A closed row wraps horizontally."""
        width = len(rows[0])
        faces = []
        normals: list[list[Point]] = [[(0, 0, 0)] * width for _ in rows]
        for j in range(len(rows) - 1):
            for i in range(width if close else width - 1):
                k = (i + 1) % width
                corners = ((j, i), (j, k), (j+1, k), (j+1, i))
                a, b, c, d = (rows[v][u] for v, u in corners)
                n = unit(cross(sub(c, a), sub(d, b)))
                for v, u in corners:
                    normals[v][u] = add(normals[v][u], n)
                color = paint(j, i) if callable(paint) else paint
                faces.append((corners, color, n))
        vertices = self.vertices[mat]
        for corners, color, n in faces:
            def index(v, u):
                vertex = Vertex(rows[v][u], unit(normals[v][u]) if smooth else n, color)
                return vertices.setdefault(vertex, len(vertices))
            a, b, c, d = (index(v, u) for v, u in corners)
            self.indices[mat].extend((a, b, c, a, c, d))

    def quad(self, a, b, c, d, color, mat="Enamel"):
        self.patch(((a, b), (d, c)), color, mat)

    def tri(self, a: Point, b: Point, c: Point, paint: int, mat="Enamel"):
        n = unit(cross(sub(b, a), sub(c, a)))
        vertices = self.vertices[mat]
        for p in (a, b, c):
            self.indices[mat].append(vertices.setdefault(Vertex(p, n, paint), len(vertices)))

    def block(self, p: Point, size: Point, color: int, mat="Enamel"):
        x, y, z = p
        a, b, c = mul(size, .5)
        sides = [[(x + i*a, h, z + k*c)
                  for i, k in ((-1, -1), (-1, 1), (1, 1), (1, -1))]
                 for h in (y-b, y+b)]
        self.patch(sides, color, mat, True, False)
        for side in sides:
            self.quad(*side, color, mat)

    def tube(self, a: Point, b: Point, r: float, color: int, mat="Alloy",
             n=5, end=None, caps=False):
        axis = unit(sub(b, a))
        e = unit(cross(axis, (0, 1, 0) if abs(axis[1]) < .9 else (1, 0, 0)))
        f = cross(axis, e)
        vectors = [add(mul(e, math.cos(t)), mul(f, math.sin(t)))
                   for t in (math.tau*i/n for i in range(n))]
        shape = [[add(pos, mul(v, radius)) for v in vectors]
                 for pos, radius in ((a, r), (b, end if end is not None else r))]
        self.patch(shape, color, mat, True)
        if caps:
            for ring in shape:
                for i in range(1, n-1):
                    self.tri(ring[0], ring[i], ring[i+1], color, mat)

    def line(self, path, r, color, mat="Alloy", n=4):
        for a, b in zip(path, path[1:]):
            self.tube(a, b, r, color, mat, n)

    def export(self, path: Path):
        data = bytearray()
        views, accessors, primitives, materials = [], [], [], []

        def accessor(chunk, count, component, kind, target, **kwargs):
            views.append(dict(buffer=0, byteOffset=len(data), byteLength=len(chunk), target=target))
            data.extend(chunk)
            data.extend(b'\x00' * (-len(data) % 4))
            accessors.append(dict(bufferView=len(views)-1, componentType=component,
                                  count=count, type=kind, **kwargs))
            return len(accessors)-1

        for name, (metallic, roughness) in PALETTE.items():
            vertices = list(self.vertices[name])
            indices = self.indices[name]
            if not vertices:
                continue
            p = [v.p for v in vertices]
            axis = list(zip(*p))
            pos = accessor(b''.join(struct.pack('<3f', *v) for v in p),
                           len(p), 5126, 'VEC3', 34962,
                           min=list(map(min, axis)), max=list(map(max, axis)))
            nor = accessor(b''.join(struct.pack('<3f', *v.normal) for v in vertices),
                           len(p), 5126, 'VEC3', 34962)
            col = accessor(b''.join(srgb(v.color) for v in vertices),
                           len(p), 5121, 'VEC4', 34962, normalized=True)
            idx = accessor(struct.pack(f'<{len(indices)}H', *indices),
                           len(indices), 5123, 'SCALAR', 34963)
            primitives.append(dict(attributes=dict(POSITION=pos, NORMAL=nor, COLOR_0=col),
                                   indices=idx, material=len(materials)))
            materials.append(dict(name=name, doubleSided=True, pbrMetallicRoughness=dict(
                metallicFactor=metallic, roughnessFactor=roughness)))
            print(name, len(vertices), "vertices", len(indices)//3, "triangles")
        doc = dict(asset=dict(version="2.0", generator="Arcade Shipyard / Cape Solis"),
                   scene=0, scenes=[dict(nodes=[0])],
                   nodes=[dict(name="Solis 39", mesh=0)],
                   meshes=[dict(name="Solis 39", primitives=primitives)],
                   materials=materials, buffers=[dict(byteLength=len(data))],
                   bufferViews=views, accessors=accessors)
        encoded = json.dumps(doc, separators=(',', ':'), allow_nan=False).encode()
        encoded += b' ' * (-len(encoded) % 4)
        path.write_bytes(struct.pack('<4sIII4s', b'glTF', 2, 28+len(encoded)+len(data),
                                    len(encoded), b'JSON') + encoded +
                         struct.pack('<I4s', len(data), b'BIN\x00') + data)
