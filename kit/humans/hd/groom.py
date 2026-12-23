"""Strand groom on any head mesh, baked to layered hair cards. Run inside Blender:
  blender -b --factory-startup --python groom.py -- --head FILE --style sil|mara|teo|ines|oda --game --out DIR
          [--objects a,b] [--eyes "x,y,z x,y,z"]   (eye centres: LEFT then RIGHT, Blender Z-up after import)
FILE: .glb .obj .ply or .blend. Head faces -Y after import. Eye objects (name has eye/sclera/iris) are found
by themselves. Any unit: the head is normalised by the eye distance and the hair comes back in FILE's space.
Writes hair_<style>.glb (mesh, MASK, V axis root->tip), hair_<style>_aux.png (R=AO G=root-tip B=strand id),
hair_<style>_flow.png, hair_<style>_strands.blend (curves for Cycles) and hair_<style>.json.
Canonical space used below: metres, origin between the eyes, x = her left, y = up, z = forward.
"""
import bpy, sys, os, math, json, random, argparse, struct
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

V = Vector
IPD = .063
O = V((0, .025, -.078))  # centre of the cranium: hairline and scalp are angles seen from here
ATLAS_W, ATLAS_H, STRIPS = 2048, 1024, 16
SW = ATLAS_W // STRIPS
UP = V((0, 1, 0))

# hairline: (azimuth degrees from the front, lowest elevation with hair)
HAIRLINE = [(0, 23.5), (25, 23), (43, 19), (60, 4), (70, -23), (78, -27), (86, -5), (94, -4), (106, -11), (122, -33), (150, -45), (180, -48)]

STYLES = {
    "mara": dict(
        base=(27, 20, 18), tip=(48, 33, 25), light=(84, 60, 43), grey=0.0, part=.021, wave=.0022, seed=3,
        layers=[  # name, cards, segments, width, lift, strips, child strands per card
            ("under", 120, 12, .024, .0012, (0, 1, 2, 3, 4, 5), 110),
            ("body", 138, 12, .017, .0042, (0, 2, 4, 6, 7, 8, 9), 80),
            ("outer", 100, 12, .011, .0075, (6, 7, 8, 9, 10, 11), 45),
            ("face", 16, 12, .008, .0035, (8, 9, 10, 11), 26),
            ("fly", 100, 8, .007, .010, (12, 13), 6),
            ("hairline", 90, 4, .007, .0007, (14, 15), 14)]),
    "sil": dict(
        base=(52, 22, 15), tip=(84, 34, 22), light=(112, 56, 36), grey=0.0, part=-.024, wave=.0016, seed=11,
        layers=[
            ("under", 200, 5, .015, .0010, (0, 1, 2, 3, 4, 5), 90),
            ("body", 290, 5, .0095, .0035, (4, 5, 6, 7, 8, 9), 55),
            ("outer", 220, 5, .0065, .0062, (8, 9, 10, 11), 30),
            ("fly", 70, 4, .005, .008, (12, 13), 4),
            ("hairline", 170, 3, .006, .0006, (14, 15), 12)]),
}

# cards for the games. many thin ones; a hair-coloured scalp with a soft stippled edge; matte thin tips.
# gloss scales the strand-id channel skin.js takes its highlights from: low = no grey sheen under hard lamps
def cast(under, body, outer, hairline, baby, fly=90, segs=4):
    return [("under", under, segs, .0078, .0010, (0, 1, 2, 3, 4, 5, 6, 7), 1),
            ("body", body, segs, .0052, .0032, (4, 5, 6, 7, 8, 9, 10, 11), 1),
            ("outer", outer, segs, .0036, .0056, (8, 9, 10, 11), 1),
            ("fly", fly, 3, .0026, .007, (12, 13), 1),
            ("hairline", hairline, 3, .0030, .0006, (14, 15), 1),
            ("baby", baby, 2, .0022, .0003, (12, 13), 1)]

GAME = {
    "sil": dict(base=(88, 44, 20), tip=(118, 63, 31), light=(140, 85, 46), grey=0.0, part=-.024, wave=.0016, seed=11,
                how="sil", side=.082, gloss=.40, fill=.95, fat=1.25, layers=cast(180, 380, 270, 200, 300) + [
        ("fringe", 100, 8, .0044, .0030, (8, 9, 10, 11), 1)]),
    "mara": dict(base=(32, 22, 17), tip=(50, 36, 28), light=(76, 58, 45), grey=0.0, part=.019, wave=.0020, seed=3,
                 how="mara", gloss=.55, fill=.96, fat=1.3, layers=[
        ("under", 150, 10, .0170, .0018, (0, 1, 2, 3, 4, 5), 1),
        ("body", 166, 10, .0090, .0062, (2, 4, 6, 7, 8, 9), 1),
        ("outer", 120, 10, .0052, .0100, (8, 9, 10, 11), 1),
        ("face", 22, 10, .0052, .0050, (6, 7, 8, 9, 10, 11), 1),
        ("fringe", 46, 10, .0046, .0038, (4, 6, 7, 8, 9, 10), 1),
        ("fly", 30, 6, .0030, .012, (12, 13), 1),
        ("hairline", 120, 3, .0032, .0006, (14, 15), 1),
        ("baby", 320, 2, .0022, .0003, (12, 13), 1)]),
    "teo": dict(base=(40, 26, 18), tip=(58, 40, 28), light=(82, 58, 42), grey=0.0, part=-.030, wave=.0008, seed=23,
                how="sil", side=.052, length=.48, gloss=.22, fill=.96, layers=cast(240, 520, 320, 300, 240, 60, 3)),
    "ines": dict(base=(67, 55, 47), tip=(97, 84, 72), light=(136, 120, 105), grey=.42, greyc=(194, 194, 190), part=.017,
                 wave=.0018, seed=31, how="mara", tuck=False, cut=-.090, cross=.0008, gloss=.55, fill=.93, fat=1.3, layers=[
        ("under", 90, 10, .0170, .0022, (0, 1, 2, 3, 4, 5), 1),
        ("body", 166, 10, .0090, .0075, (2, 4, 6, 7, 8, 9), 1),
        ("outer", 120, 10, .0052, .0120, (8, 9, 10, 11), 1),
        ("face", 26, 10, .0050, .0060, (6, 7, 8, 9, 10, 11), 1),
        ("fringe", 34, 10, .0046, .0040, (4, 6, 7, 8, 9, 10), 1),
        ("fly", 14, 8, .0015, .008, (12, 13), 1),
        ("baby", 220, 2, .0022, .0003, (12, 13), 1)]),
    "oda": dict(base=(143, 139, 133), tip=(174, 170, 164), light=(196, 194, 189), grey=.75, greyc=(183, 180, 175),
                part=.008, wave=.0042, seed=47, how="back", tuck=False, cut=-.078, gloss=.45, fill=.55, layers=[
        ("hairline", 190, 6, .0036, .0012, (8, 9, 10, 11, 14, 15), 1),
        ("sides", 230, 10, .0028, .0070, (10, 11, 12, 13, 14, 15), 1),
        ("wisp", 30, 12, .0014, .0040, (12, 13), 1),
        ("fringe", 14, 9, .0022, .0030, (12, 13), 1),
        ("baby", 260, 2, .0022, .0003, (12, 13), 1)]),
}
GREY = (150, 145, 136)
for _name, _n in (("sil", 800), ("mara", 820), ("teo", 820), ("ines", 700), ("oda", 540)):
    GAME[_name]["layers"] = list(GAME[_name]["layers"]) + [("edge", _n, 2, .0018, .0002, (12, 13, 14, 15), 1)]
EXTEND = math.radians(9.5)

def smooth(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)

# ------------------------------------------------------------------ head
def load_head(args):
    path = args.head
    ext = os.path.splitext(path)[1].lower()
    if ext == ".blend":
        with bpy.data.libraries.load(path) as (src, dst):
            names = args.objects.split(",") if args.objects else src.objects
            dst.objects = [n for n in src.objects if any(n == m or n.startswith(m + ".") for m in names)]
        objs = [o for o in dst.objects if o]
        for o in objs:
            bpy.context.scene.collection.objects.link(o)
            for m in o.modifiers:
                if m.type == "MULTIRES":
                    m.levels = min(2, m.total_levels)
    else:
        before = set(bpy.data.objects)
        if ext == ".obj":
            bpy.ops.wm.obj_import(filepath=path)
        elif ext == ".ply":
            bpy.ops.wm.ply_import(filepath=path)
        else:
            bpy.ops.import_scene.gltf(filepath=path)
        objs = [o for o in bpy.data.objects if o not in before]
        if args.objects:
            objs = [o for o in objs if o.type == "MESH" and any(o.name.startswith(m) for m in args.objects.split(","))]
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    eyes, skin = [], []
    for o in objs:
        if o.type != "MESH":
            continue
        n = o.name.lower()
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        co = [o.matrix_world @ v.co for v in me.vertices]
        if any(k in n for k in ("eye", "sclera", "iris")) and not any(k in n for k in ("lash", "brow", "lid")):
            eyes.append(sum(co, V()) / len(co))
        elif not any(k in n for k in ("lash", "brow", "teeth", "tongue", "hair", "cloth", "coat", "jacket", "shoe", "boot", "trouser")):
            skin.append((co, [list(p.vertices) for p in me.polygons]))
    if args.eyes:
        l, r = [V(tuple(map(float, e.split(",")))) for e in args.eyes.split()]
    else:
        assert eyes, "no eye objects found: pass --eyes"
        xs = sorted(e.x for e in eyes)
        mid = (xs[0] + xs[-1]) / 2
        L = [e for e in eyes if e.x > mid]; R = [e for e in eyes if e.x <= mid]
        l, r = sum(L, V()) / len(L), sum(R, V()) / len(R)
    mid, x = (l + r) / 2, (l - r).normalized()
    up = V((0, 0, 1)); up = (up - x * up.dot(x)).normalized()
    fwd = x.cross(up)
    s = (l - r).length / IPD
    to_c = lambda p: V(((p - mid).dot(x), (p - mid).dot(up), (p - mid).dot(fwd))) / s
    from_c = lambda q: mid + (x * q[0] + up * q[1] + fwd * q[2]) * s
    verts, polys = [], []
    for co, ps in skin:
        base = len(verts)
        verts += [to_c(p) for p in co]
        polys += [[base + i for i in p] for p in ps]
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    return BVHTree.FromPolygons(verts, polys), to_c, from_c, s

class Head:
    def __init__(self, bvh):
        self.bvh = bvh

    def ray(self, d):
        """outer scalp surface in direction d from the cranium centre"""
        o, far = O.copy(), None
        travelled = 0.0
        while travelled < .22:
            hit, n, _, dist = self.bvh.ray_cast(o, d, .22 - travelled)
            if hit is None:
                break
            far = (hit, n)
            travelled += dist + 1e-4
            o = hit + d * 1e-4
        if far is None:
            p = O + d * .09
            return p, d.copy()
        hit, n = far
        return hit, (n if n.dot(d) > 0 else -n)

    def nearest(self, p):
        loc, n, _, _ = self.bvh.find_nearest(p)
        return loc, n

    def push(self, p, h):
        loc, n, _, _ = self.bvh.find_nearest(p)
        off = p - loc
        if off.length > .03:
            return p, n
        if off.dot(n) < h:
            return loc + n * h, n
        return p, n

def dir_of(th, ph):
    return V((math.sin(th) * math.cos(ph), math.sin(ph), math.cos(th) * math.cos(ph)))

def angles(p):
    d = (p - O).normalized()
    return math.atan2(d.x, d.z), math.asin(max(-1, min(1, d.y)))

def hairline(th):
    """lowest elevation (radians) with hair at azimuth th, with a ragged edge"""
    a = abs(math.degrees(th))
    xs, ys = zip(*HAIRLINE)
    base = float(np.interp(a, xs, ys))
    rag = 1.5 * math.sin(th * 23 + 1.3) + 1.1 * math.sin(th * 51 + .4) + .8 * math.sin(th * 97 + 2.0)
    rag += .9 * math.sin(th * 7.0)  # left and right differ
    return math.radians(base + rag * .8)

def roots(head, rng, count, lo=0.0, hi=9.0):
    """random points on the scalp between lo and hi radians above the hairline, spread by golden-angle jitter"""
    out = []
    while len(out) < count:
        y = rng.uniform(-.8, 1.0)
        th = rng.uniform(-math.pi, math.pi)
        ph = math.asin(y)
        m = ph - hairline(th)
        if not (lo <= m < hi):
            continue
        p, n = head.ray(dir_of(th, ph))
        out.append((p, n, m, th))
    return out

# ------------------------------------------------------------------ grooming
def tangent(v, n):
    t = v - n * v.dot(n)
    return t.normalized() if t.length > 1e-5 else V((0, -1, 0))

def grow_mara(head, rng, root, n, th, segs_fine, lift, kind, st):
    p = root + n * .0005
    path = [p.copy()]
    part = st["part"] + .004 * math.sin(root.z * 90)
    side = 1.0 if root.x + rng.gauss(0, st.get("cross", 0)) > part else -1.0
    top = smooth(-.01, .06, root.y)
    front = smooth(-.07, .0, root.z)
    comb = V((side * 1.0, -.25 - .6 * front, -.55 + .4 * front)) * top + V((side * .08, -1.0, -.12)) * (1 - top)
    if kind == "face":
        comb = V((side * (.7 if side > 0 else .5), -.8, -.2))
    d = tangent(comb, n)
    d = (d + n * (.10 + lift * 18)).normalized()
    tuck = st.get("tuck", True) and side < 0 and root.z > -.078 and root.y > -.02 and kind != "face"
    way = [V((-.079, .034, -.068)), V((-.087, .018, -.102)), V((-.082, -.032, -.112)), V((-.074, -.092, -.090))]
    wi = 0
    cut = st.get("cut", -.106) - .014 * front + .012 * smooth(-.09, -.15, root.z) + rng.gauss(0, .0045) + (rng.random() < .07) * rng.uniform(-.014, .03)
    step = .0075
    arc = 0.0
    phase, freq = rng.random() * 6.28, rng.uniform(55, 85)
    for i in range(segs_fine):
        hang = smooth(.055, -.01, p.y)
        g = V((0, -1, 0))
        _, nn = head.nearest(p)
        flow = tangent(comb if p.y > .03 else V((side * .05, -1, -.08)), nn)
        d = d * 1.0 + flow * (.42 * (1 - hang)) + g * (.16 + .75 * hang) * (1 - .5 * (1 - hang))
        if tuck and wi < len(way):
            to = way[wi] - p
            if to.length < .022 or (wi < 2 and p.z < way[wi].z):
                wi += 1
            else:
                d = d.normalized() * .55 + to.normalized() * .8
        if kind == "face" and p.y < .02:  # front pieces hang close and curve in toward the chin
            d += V((side * (.066 - .02 * smooth(-.04, -.11, p.y)) - p.x, 0, 0)) * 14
        ends = smooth(cut + .045, cut, p.y)
        if ends > 0:  # bob ends turn under
            d += V((-p.x * 6, -.1, (-.055 - p.z) * 3)) * ends * .32
        d.normalize()
        q = p + d * step
        arc += step
        h = .0007 + lift * smooth(0, .035, arc) * (1 - .45 * smooth(cut + .05, cut, q.y)) * (1 + .9 * smooth(.04, .09, q.y))
        q, nn = head.push(q, h)
        # volume: hair stands off the skull, the bob swings clear of the neck
        if q.y < .02 and q.z < -.045 and not (tuck and wi < 4):
            r = math.hypot(q.x, q.z + .07)
            want = .093 + lift * 1.6 - .010 * smooth(cut + .04, cut, q.y)
            if r < want:
                k = 1 + (want - r) / max(r, 1e-4) * .45
                q = V((q.x * k, q.y, -.07 + (q.z + .07) * k))
        # keep the face clear: nothing in front of the cheeks, brows or eyes
        if q.z > -.052 and q.y < .048 and not (kind == "face" and q.y < -.05):
            want = .072 + lift * .8 + .006 * smooth(-.02, .01, q.z)
            if abs(q.x) < want:
                q.x = (math.copysign(want, q.x) * .6 + q.x * .4) if abs(q.x) > .045 else math.copysign(want, side)
        if q.z > -.02 and q.y < .068 and abs(q.x) < .062 and q.y > .03:
            q.x += side * .006
        w = st["wave"] * math.sin(arc * freq + phase) * smooth(.04, .14, arc)
        d = (q - p).normalized() if (q - p).length > 1e-6 else d
        q = q + d.orthogonal().normalized() * w * .35
        p = q
        path.append(p.copy())
        if p.y < cut or (tuck and wi >= len(way) and p.y < cut + .01):
            break
    return path

def grow_sil(head, rng, root, n, th, segs_fine, lift, kind, st):
    p = root + n * .0005
    path = [p.copy()]
    part = st["part"] + .005 * math.sin(root.z * 70)
    side = 1.0 if root.x + rng.gauss(0, st.get("cross", 0)) > part else -1.0
    top = smooth(.03, .085, root.y)
    front = smooth(-.055, .005, root.z)
    back = smooth(-.10, -.15, root.z)
    # top and fringe sweep away from the parting and fall forward; sides and nape lie down and back
    sweep = V((side * (1.0 if side > 0 else .55), -.22, .12 + .55 * front - .5 * (1 - front)))
    lie = V((side * .10, -1.0, -.45 + .3 * back))
    comb = sweep * top + lie * (1 - top)
    length = (st.get("side", .052) + .022 * top + .012 * front * top) * rng.uniform(.70, 1.22) * (1 - .3 * back) * st.get("length", 1)
    if kind == "hairline":
        length = rng.uniform(.008, .026)
    d = (tangent(comb, n) + n * (.16 + lift * 26 + (.10 if rng.random() < .1 else 0))).normalized()
    swirl = math.sin(root.x * 95 + root.z * 70) * .55 + math.sin(root.z * 140 - root.y * 80) * .3
    d = (d + d.cross(n) * swirl * .5).normalized()
    step = length / segs_fine
    arc = 0.0
    for i in range(segs_fine):
        _, nn = head.nearest(p)
        d = d + tangent(comb, nn) * .16 + V((0, -1, 0)) * (.07 + .12 * arc / length) + d.cross(nn) * swirl * .10
        d.normalize()
        q = p + d * step
        arc += step
        h = .0006 + lift * smooth(0, .018, arc) * (1 + .5 * top)
        q, _ = head.push(q, h)
        # fringe stops above the brows
        if q.z > -.02 and q.y < .046 - .24 * (q.x - part) + .010 * math.sin(q.x * 260 + root.z * 90) + rng.uniform(-.019, .022) and abs(q.x) < .058:
            break
        d = (q - p).normalized() if (q - p).length > 1e-6 else d
        p = q
        path.append(p.copy())
    return path

KNOT = V((0, -.030, -.175))  # low at the back of the head

def grow_back(head, rng, root, n, th, segs_fine, lift, kind, st):
    """drawn off the face and pinned low at the back, ears left clear"""
    p = root + n * .0005
    path = [p.copy()]
    side = 1.0 if root.x + rng.gauss(0, st.get("cross", 0)) > st["part"] else -1.0
    knot = KNOT + V((rng.gauss(0, .010), rng.gauss(0, .009), 0))
    d = tangent(V((side * .7, .1, -1.0)), n)
    d = (d + n * (.12 + lift * 20)).normalized()
    phase = rng.random() * 6.28
    stop = rng.uniform(.012, .034)
    for i in range(70):
        _, nn = head.nearest(p)
        to = knot - p
        over = smooth(-.085, -.02, p.z)  # from the front, over the top first
        aim = to.normalized() * (1 - over) + V((side * .35, .15, -1.0)) * over
        near = smooth(.070, .030, to.length)  # projected on the scalp the last stretch would circle and fly off
        steer = tangent(aim, nn) * (1 - near) + to.normalized() * near
        d = (d * (.55 - .35 * near) + steer * (.45 + .35 * near) + d.cross(nn) * math.sin(i * .5 + phase) * .06 * (1 - near)).normalized()
        q = p + d * .0075
        h = .0006 + lift * smooth(0, .03, i * .0075) * (1 - smooth(.06, .02, to.length))
        q, _ = head.push(q, h)
        if abs(q.x) > .058 and -.104 < q.z < -.052 and -.06 < q.y < .016:  # above the ear, never across it
            q.y = .016 + rng.uniform(0, .004)
        d = (q - p).normalized() if (q - p).length > 1e-6 else d
        p = q
        path.append(p.copy())
        if (knot - p).length < stop or p.z < knot.z:
            break
    return path

def knot_guide(head, rng):
    """one turn of hair coiled into the low knot"""
    base, n = head.ray((KNOT - O).normalized())
    axis = n.normalized()
    u = axis.orthogonal().normalized(); w = axis.cross(u)
    r = rng.uniform(.008, .024)
    a0, turn = rng.random() * 6.28, rng.uniform(2.2, 4.4) * rng.choice((-1, 1))
    lift = .006 + rng.uniform(0, .012) * (1 - r / .03)
    pts = []
    for i in range(16):
        t = i / 15
        a = a0 + turn * t
        rr = r * (1 + .12 * math.sin(a * 2 + a0))
        pts.append(base + u * math.cos(a) * rr + w * math.sin(a) * rr * .82 + axis * (lift + .003 * math.sin(a * 3)))
    return pts

def fringe_path(head, rng, root, n, st):
    """swept from the parting across the forehead, ending above the brow on the far side"""
    s = -1.0 if st["part"] > 0 else 1.0
    p = root + n * .0008
    path = [p.copy()]
    d = tangent(V((s * rng.uniform(.6, 1.2), rng.uniform(-.75, -.05), rng.uniform(.2, .7))), n)
    low = rng.uniform(.022, .062)
    lift = rng.uniform(.0018, .0062)
    for i in range(rng.randint(7, 17)):
        _, nn = head.nearest(p)
        d = (d + tangent(V((s, -.55 - .025 * i, .10 - .06 * i)), nn) * .22).normalized()
        q = p + d * .0072
        q, _ = head.push(q, .0008 + lift * smooth(0, .03, i * .0072))
        if q.y < low and abs(q.x) < .052:
            break
        d = (q - p).normalized() if (q - p).length > 1e-6 else d
        p = q
        path.append(p.copy())
    return path

def wisp_path(head, rng, st):
    """a loose strand that has slipped out at the temple and hangs beside the face"""
    side = rng.choice((-1.0, 1.0))
    root, n = head.ray(dir_of(side * rng.uniform(.62, 1.05), hairline(side * .85) + rng.uniform(.0, .10)))
    p = root + n * .001
    path = [p.copy()]
    d = tangent(V((side * .3, -.2, .1)), n)
    wide = rng.uniform(.072, .082)
    for i in range(rng.randint(9, 17)):
        d = (d + V((0, -.42, 0)) + V((side * math.sin(i * .5) * .03, 0, math.sin(i * .35 + 1) * .025))).normalized()
        q = p + d * .0065
        if q.y < .02 and abs(q.x) < wide:
            q.x += (side * wide - q.x) * .45
        q, _ = head.push(q, .003)
        d = (q - p).normalized() if (q - p).length > 1e-6 else d
        p = q
        path.append(p.copy())
    return path

def resample(path, n):
    seg = [(b - a).length for a, b in zip(path, path[1:])]
    cum = np.concatenate([[0], np.cumsum(seg)])
    L = cum[-1]
    t = np.linspace(0, L, n + 1)
    arr = np.array(path)
    return np.stack([np.interp(t, cum, arr[:, k]) for k in range(3)], 1), L

def make_guides(head, st, style):
    rng = random.Random(st["seed"])
    grow = GROW[st.get("how", style)]
    guides = []
    for name, count, segs, width, lift, strips, kids in st["layers"]:
        if name in ("under", "body", "outer"):
            width *= st.get("fat", 1)
        lo, hi = (0.0, .10) if name == "hairline" else (-.045, .06) if name == "baby" else ((.02, 9) if name != "under" else (.035, 9))
        picked = []
        if name == "knot":
            for _ in range(count):
                pts, L = resample(knot_guide(head, rng), segs)
                picked.append(dict(pts=pts, L=L, layer=name, width=width * rng.uniform(.7, 1.3), strip=rng.choice(strips), kids=kids, lift=0, m=1))
            guides += picked
            continue
        if name == "sides":  # hangs below a headscarf, over and behind the ears
            found = []
            while len(found) < count:
                for r in roots(head, rng, 300, -.02, .16):
                    if .80 < abs(r[3]) < 2.6:
                        found.append(r)
            for root, n, m, th in found[:count]:
                path = grow_mara(head, rng, root, n, th, 30, lift * rng.uniform(.5, 1.5), "body", st)
                if len(path) < 3:
                    continue
                pts, L = resample(path, segs)
                picked.append(dict(pts=pts, L=L, layer=name, width=width * rng.uniform(.6, 1.3), strip=rng.choice(strips),
                                   kids=kids, lift=lift, m=m))
            guides += picked
            print("INFO layer", name, len(picked))
            continue
        if name == "edge":  # the hairline as seen: fine short hairs, none the same length, thinning outwards
            found = []
            while len(found) < count:
                found += [r for r in roots(head, rng, 400, -.045, .065) if abs(r[3]) < 1.75 and rng.random() < .3 + .7 * smooth(-.045, .02, r[2])]
            for root, n, m, th in found[:count]:
                path = grow(head, rng, root, n, th, 14, lift, "hairline", st)
                if len(path) < 2:
                    continue
                along = path[min(2, len(path) - 1)] - path[0]
                along = tangent(along.normalized() + V((rng.gauss(0, .28), rng.gauss(0, .28), rng.gauss(0, .28))), n)
                L_ = .004 + .013 * rng.random() ** 1.6
                pts, L = resample([path[0] + along * (L_ * t) + n * (L_ * .10 * t * t) for t in (0, .5, 1.0)], segs)
                picked.append(dict(pts=pts, L=L, layer=name, width=width * rng.uniform(.55, 1.35) * (1 - .4 * smooth(.6, 1.2, abs(th))),
                                   strip=rng.choice(strips), kids=kids, lift=lift, m=m))
            guides += picked
            print("INFO layer", name, len(picked))
            continue
        if name in ("fringe", "wisp"):
            found = []
            if name == "fringe":
                s0 = -1.0 if st["part"] > 0 else 1.0
                while len(found) < count:
                    for r in roots(head, rng, 200, .0, .28):
                        if abs(r[3]) < 1.0 and -.008 < (r[0].x - st["part"]) * s0 < .030:
                            found.append(r)
                found = found[:count]
            for i in range(count):
                path = wisp_path(head, rng, st) if name == "wisp" else fringe_path(head, rng, found[i][0], found[i][1], st)
                if len(path) < 3:
                    continue
                pts, L = resample(path, segs)
                picked.append(dict(pts=pts, L=L, layer=name, width=width * rng.uniform(.6, 1.3), strip=rng.choice(strips),
                                   kids=kids, lift=lift, m=1))
            guides += picked
            print("INFO layer", name, len(picked))
            continue
        if name == "face":  # the loose front pieces that frame a bob: most on the side that is not tucked
            found = []
            while len(found) < count:
                for r in roots(head, rng, count, .01, .16):
                    if abs(r[3]) < .9 and r[0].x > st["part"]:
                        found.append(r)
            found = found[:count]
        else:
            found = roots(head, rng, count, lo, hi)
        how = st.get("how", style)
        for root, n, m, th in found:
            fine = 46 if how == "mara" else 14
            path = grow(head, rng, root, n, th, fine, lift * rng.uniform(.75, 1.3), name, st)
            if name == "hairline" and how == "mara":
                path = path[:rng.randint(3, 7)]
            if name == "baby":  # short fine ones that go their own way
                keep = V((rng.gauss(0, .6), rng.gauss(-.2, .5), rng.gauss(0, .6)))
                keep = tangent(keep, n) if keep.length > 1e-3 else V((0, -1, 0))
                along = (path[min(2, len(path) - 1)] - path[0]).normalized()
                along = (along + keep * .7 + n * .12).normalized()
                L_ = rng.uniform(.005, .015)
                bend = V((rng.gauss(0, .3), -.3, rng.gauss(0, .3)))
                path = [path[0] + along * (L_ * t) + bend * (L_ * .4 * t * t) for t in (0, .35, .7, 1.0)]
            if len(path) < 3:
                continue
            if name == "fly":  # strays leave the mass
                k0 = rng.uniform(.25, .75)
                drift = V((rng.gauss(0, 1), rng.gauss(.4, 1), rng.gauss(0, 1))).normalized() * rng.uniform(.006, .018)
                path = [q + drift * smooth(k0, 1, i / (len(path) - 1)) for i, q in enumerate(path)]
                path = [q if not (q.z > -.04 and abs(q.x) < .066 and q.y < .045) else V((math.copysign(.069, q.x), q.y, q.z)) for q in path]
            pts, L = resample(path, segs)
            picked.append(dict(pts=pts, L=L, layer=name, width=width * rng.uniform(.75, 1.25) * (1 if L > .02 else .7),
                               strip=rng.choice(strips), kids=kids, lift=lift, m=m))
            if name == "baby":
                picked[-1]["width"] = width * rng.uniform(.7, 1.2)
        guides += picked
        print("INFO layer", name, len(picked), "mean length cm", round(100 * float(np.mean([g["L"] for g in picked])), 1))
    return clean_outline(head, loosen(head, guides, st, style))

def clean_outline(head, guides):
    """A clean outline beats loose strands: in the film they read as bent wire. No stray layer, and on the crown and
    back nothing stands more than 1 cm off the scalp: such cards are laid down to it, given 8 segments and rounded."""
    out, laid = [], 0
    for g in guides:
        if g["layer"] == "fly":
            continue
        pts = [V(p) for p in g["pts"]]
        place = []  # per point: 0 free, 1 crown or back
        for v in pts:
            th, ph = angles(v)
            place.append(max(smooth(.15, .45, ph), smooth(1.4, 1.9, abs(th)) * smooth(-.01, .02, v.y)))
        cap = max(.010 - g["width"] * .2, .004)
        if not any(w > .3 and (v - head.nearest(v)[0]).length > cap for v, w in zip(pts, place)):
            out.append(g)
            continue
        laid += 1
        if len(pts) < 9:
            pts = [V(p) for p in resample(pts, 8)[0]]
        for i, v in enumerate(pts):
            th, ph = angles(v)
            w = max(smooth(.15, .45, ph), smooth(1.4, 1.9, abs(th)) * smooth(-.01, .02, v.y))
            off = v - head.nearest(v)[0]
            if off.length > cap:
                pts[i] = v - off.normalized() * (off.length - cap) * w
        for _ in range(3):  # no corners
            pts = [pts[0]] + [(a + b * 2 + c) / 4 for a, b, c in zip(pts, pts[1:], pts[2:])] + [pts[-1]]
        out.append(dict(g, pts=np.array(pts)))
    print("INFO outline laid down", laid, "dropped", len(guides) - len(out))
    return out

def shifted(head, pts, move, keep=1.0):
    """the same lock, its first `keep` of the way, drifting by move(point) more toward the tip"""
    n = len(pts) - 1
    path = []
    for i in range(n + 1):
        x = i * keep
        j = min(int(x), n - 1)
        p = V(pts[j]).lerp(V(pts[j + 1]), x - j)
        p, _ = head.push(p + move(p) * (i / n), .0007)
        path.append(p)
    return resample(path, n)

def loosen(head, guides, st, style):
    """Within 13 mm of the forehead hairline a wide card reads as a slab cut from paper: two narrow sparse ones
    of different length leave separate strands with skin between. Mara's cheek pieces get a dense backing."""
    rng = random.Random(st["seed"] + 77)
    out = []
    for g in guides:
        pts = g["pts"]
        # mara: dense hair behind whatever hangs along the cheek, so no skin shows in stripes
        if style == "mara" and g["layer"] in ("face", "body", "under") and any(p[1] < .005 and p[2] > -.07 for p in pts):
            back, L = shifted(head, pts, lambda p: V((-p.x, 0, O.z - p.z)).normalized() * .006 + V((0, 0, -.006)))
            out.append(dict(g, pts=back, L=L, width=g["width"] * 1.3, strip=rng.choice((4, 6, 7)), extra=True))
        front = g["layer"] not in ("edge", "baby") and any(
            abs(th) < 1.3 and ph < hairline_smooth(th) + math.radians(4.5) + .14
            for th, ph in (angles(V(p)) for p in pts if style != "mara" or p[1] > .025))
        if not front:
            out.append(g)
            continue
        for k in range(2):
            off = V((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized() * rng.uniform(.0012, .0048) * k
            new, L = shifted(head, pts, lambda p: off, rng.uniform(.6, 1.0))
            out.append(dict(g, pts=new, L=L, width=g["width"] * .48, strip=rng.choice((8, 9, 10, 11, 14, 15)), whole=g, extra=k > 0))
    return out

def frames(head, pts):
    """tangent, side and outward normal at every point of a polyline"""
    T = np.gradient(pts, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    N = []
    for p, t in zip(pts, T):
        p, t = V(p), V(t)
        loc, nn = head.nearest(p)
        out = p - loc
        out = nn if out.length < 1e-4 or out.dot(nn) <= 0 else (nn + out.normalized()).normalized()
        out = (out + (p - O).normalized() * .6).normalized()
        out = tangent(out, t)
        N.append(out)
    N = np.array(N)
    for i in range(1, len(N)):
        N[i] = N[i - 1] * .45 + N[i] * .55
        N[i] /= np.linalg.norm(N[i]) + 1e-9
    S = np.cross(T, N)
    S /= np.linalg.norm(S, axis=1, keepdims=True) + 1e-9
    return T, S, N

# ------------------------------------------------------------------ baked maps
class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.rgb = np.zeros((h, w, 3), np.float32)
        self.aux = np.zeros((h, w, 3), np.float32)  # AO, root-to-tip, strand id
        self.flow = np.zeros((h, w, 3), np.float32)
        self.a = np.zeros((h, w), np.float32)

    def stroke(self, xy, width, rgb, ao, t, sid, wrap=False):
        """anti-aliased strand over what is already there. xy (N,2) pixels; width, ao, t (N,) ; rgb (N,3)"""
        d = np.diff(xy, axis=0)
        ln = np.hypot(d[:, 0], d[:, 1])
        k = np.maximum((ln / .5).astype(int), 1)
        idx = np.repeat(np.arange(len(d)), k)
        f = (np.arange(k.sum()) - np.repeat(np.cumsum(k) - k, k)) / np.repeat(k, k)
        pt = xy[idx] + d[idx] * f[:, None]
        step = (ln / k)[idx]
        lerp = lambda a: a[idx] + (a[idx + 1] - a[idx]) * (f[:, None] if a.ndim == 2 else f)
        wd, ao, t, col = lerp(width), lerp(ao), lerp(t), lerp(rgb)
        dirs = d[idx] / (ln[idx][:, None] + 1e-9)
        x0 = np.floor(pt[:, 0] - .5).astype(int); y0 = np.floor(pt[:, 1] - .5).astype(int)
        fx = pt[:, 0] - .5 - x0; fy = pt[:, 1] - .5 - y0
        xs = np.concatenate([x0, x0 + 1, x0, x0 + 1]); ys = np.concatenate([y0, y0, y0 + 1, y0 + 1])
        wt = np.concatenate([(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy]) * np.tile(wd * step, 4)
        src = np.tile(np.arange(len(pt)), 4)
        if wrap:
            xs = xs % self.w
        ok = (xs >= 0) & (xs < self.w) & (ys >= 0) & (ys < self.h) & (wt > 0)
        key, wt, src = (ys * self.w + xs)[ok], wt[ok], src[ok]
        if not len(key):
            return
        uniq, first, inv = np.unique(key, return_index=True, return_inverse=True)
        cov = np.minimum(np.bincount(inv, wt), 1.0).astype(np.float32)
        s = src[first]
        y, x = uniq // self.w, uniq % self.w
        c = cov[:, None]
        self.rgb[y, x] = col[s] * c + self.rgb[y, x] * (1 - c)
        self.aux[y, x] = np.stack([ao[s], t[s], np.full(len(s), sid)], 1) * c + self.aux[y, x] * (1 - c)
        self.flow[y, x] = np.stack([dirs[s, 0] * .5 + .5, dirs[s, 1] * .5 + .5, np.ones(len(s))], 1) * c + self.flow[y, x] * (1 - c)
        self.a[y, x] = cov + self.a[y, x] * (1 - cov)

    def finish(self):
        """un-premultiply and fill the empty texels with the surrounding colour so mips never go dark"""
        k = np.maximum(self.a, 1e-4)[..., None]
        rgb, aux, flow = self.rgb / k, self.aux / k, self.flow / k
        mean = self.rgb.sum((0, 1)) / max(self.a.sum(), 1)
        col = self.rgb.copy(); wsum = self.a.copy()
        for r in (2, 8, 32):
            bc, bw = box(self.rgb, r), box(self.a[..., None], r)[..., 0]
            need = wsum < .02
            col[need] = bc[need]; wsum[need] = bw[need]
        fill = np.where(wsum[..., None] > 1e-3, col / np.maximum(wsum, 1e-4)[..., None], mean)
        rgb = np.where(self.a[..., None] > .25, rgb, fill)
        return np.clip(rgb, 0, 1), np.clip(aux, 0, 1), np.clip(flow, 0, 1), np.clip(self.a, 0, 1)

def box(a, r):
    for ax in (0, 1):
        pad = [(r + 1, r) if i == ax else (0, 0) for i in range(3)]
        c = np.cumsum(np.pad(a, pad, mode="edge"), axis=ax, dtype=np.float64)
        n = a.shape[ax]
        a = ((np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis=ax) - np.take(c, range(0, n), axis=ax)) / (2 * r + 1)).astype(np.float32)
    return a

def hair_colour(rng, st):
    base, tip, light = (np.array(st[k], np.float32) / 255 for k in ("base", "tip", "light"))
    if rng.random() < st.get("grey", 0):
        base = tip = np.array(st.get("greyc", GREY), np.float32) / 255 * rng.uniform(.80, 1.06)
    r = rng.random()
    if r < .09:
        base, tip = light * .8, light
    elif r < .16:
        base, tip = base * .6, tip * .65
    k = rng.uniform(.72, 1.32)
    return base * k, tip * k

def strip_atlas(st):
    """each column is one clump seen flat: root at image top (v=1), tip at the bottom"""
    rng = random.Random(st["seed"] + 100)
    nr = np.random.default_rng(st["seed"])
    canvas = Canvas(ATLAS_W, ATLAS_H)
    # strip -> strands, sub clumps, earliest end, waviness px
    spec = [(190, 5, .55, 3)] * 6 + [(105, 4, .5, 4)] * 4 + [(50, 3, .45, 5)] * 2 + [(9, 9, .45, 4)] * 2 + [(26, 5, .35, 4)] * 2
    for i, (count, nsub, end_lo, wave) in enumerate(spec):
        x0 = i * SW
        thin = i >= 12
        subs = [(rng.uniform(.2, .8), rng.uniform(.25, .75), rng.random() * 6.28, rng.uniform(1.0, 2.4)) for _ in range(nsub)]
        strands = sorted((rng.random() for _ in range(count)))  # depth, back first
        for depth in strands:
            u0 = min(max(.5 + rng.gauss(0, .23), .05), .95) if not thin else rng.uniform(.15, .85)
            cx, _, ph, fr = min(subs, key=lambda s: abs(s[0] - u0) + rng.random() * .25)
            end = rng.uniform(end_lo, 1.0) ** .9
            t = np.linspace(0, end, 90)
            conv = smooth_np(.05, 1.0, t) * (.25 if thin else .78)
            u = u0 + (cx - u0) * conv
            own = rng.random() * 6.28
            u = u + (wave * np.sin(t * fr * 6.28 + ph) + wave * .35 * np.sin(t * rng.uniform(5, 9) * 6.28 + own)) / SW * smooth_np(0, .3, t)
            u += (u0 - .5) * .12 * np.sin(t * 3.14)
            u = np.clip(u, .035, .965)
            xy = np.stack([x0 + u * SW, ATLAS_H * t - .5], 1)  # root at the top of the image
            taper = np.clip((end - t) / .34, 0, 1) ** .8
            t0 = rng.random() ** 2 * .10
            width = (.55 + .75 * taper) * rng.uniform(.7, 1.25) * (.9 if i >= 14 else 1.0) * np.clip((t - t0) / .07, 0, 1)
            a, b = hair_colour(rng, st)
            if "gloss" in st:
                width = width * (1 - .40 * smooth_np(.5, 1.0, t))
            f = st.get("aof", .34)
            ao = (f + (1 - f) * depth ** .8) * (.62 + .38 * smooth_np(0, .22, t))
            col = (a + (b - a) * smooth_np(.15, .95, t)[:, None]) * ao[:, None] ** .8
            col *= (1 + .09 * np.sin(t * rng.uniform(20, 50) + own))[:, None]
            canvas.stroke(xy, width * (np.clip(taper * 2, 0, 1)), col.astype(np.float32), ao, t, rng.random())
    rgb, aux, flow, a = canvas.finish()
    if "gloss" in st:
        aux[..., 2] *= st["gloss"] * (1 - .85 * smooth_np(.45, 1.0, aux[..., 1]))
    return rgb, aux, flow, a

def smooth_np(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def cap_maps(head, st, style, size=(2048, 1024)):
    """scalp: the first centimetre of every hair, drawn where it grows. u = azimuth, v = hairline -> crown"""
    w, h = size
    canvas = Canvas(w, h)
    rng = random.Random(st["seed"] + 200)
    how = st.get("how", style)
    grow = GROW[how]
    ext = EXTEND if st.get("fill") else 0.0
    def uv(p):
        th, ph = angles(p)
        lo = cap_lo(th, ext)
        return (th / (2 * math.pi) + .5) * w, h * (1 - (ph - lo) / (math.pi / 2 - lo)) - .5, th
    strokes = 0
    for root, n, m, th in roots(head, rng, 22000, -.02, 9):
        dens = smooth(-.02, .16, m)  # sparse and fine at the hairline, so skin shows through
        if rng.random() > .10 + .90 * dens:
            continue
        path = [root + n * .0005]
        d = None
        g = grow(head, rng, root, n, th, 10 if how == "mara" else 6, .0006, "cap", st)
        keep = 3 if how == "mara" else 4
        g = g[:keep]
        if len(g) < 2:
            continue
        pts = np.array([uv(q)[:2] for q in g], np.float32)
        if np.abs(np.diff(pts[:, 0])).max() > w / 2:
            pts[pts[:, 0] < w / 2, 0] += w
        if np.abs(np.diff(pts[:, 0])).max() > w / 12:  # the pole smears one hair right round the map
            continue
        a, b = hair_colour(rng, st)
        t = np.linspace(0, .25, len(g))
        ao = np.full(len(g), .42 + .3 * rng.random())
        col = np.tile(a * .85, (len(g), 1)).astype(np.float32)
        width = np.linspace(1.15, .5, len(g)) * (.45 + .75 * dens)
        canvas.stroke(pts, width * 1.35, col, ao, t, rng.random(), wrap=True)
        strokes += 1
    print("INFO cap strokes", strokes)
    rgb, aux, flow, a = canvas.finish()
    if st.get("fill"):  # hair-coloured ground under the strokes: no bare parting, a soft hairline shadow
        nr = np.random.default_rng(st["seed"] + 7)
        def noise(cx, cy):
            g = nr.random((h // cy + 2, w // cx + 2)).astype(np.float32)
            y, x = np.arange(h) / cy, np.arange(w) / cx
            iy, ix = y.astype(int), x.astype(int)
            fy, fx = (y - iy)[:, None].astype(np.float32), (x - ix)[None, :].astype(np.float32)
            top = g[iy][:, ix] * (1 - fx) + g[iy][:, ix + 1] * fx
            bot = g[iy + 1][:, ix] * (1 - fx) + g[iy + 1][:, ix + 1] * fx
            return top * (1 - fy) + bot * fy
        th = (np.arange(w) + .5) / w * 2 * math.pi - math.pi
        lo = np.array([cap_lo(t, ext) for t in th], np.float32)
        line = np.array([hairline_smooth(t) for t in th], np.float32) + math.radians(4.5)
        v = 1 - (np.arange(h, dtype=np.float32)[:, None] + .5) / h
        e = np.degrees(lo + (math.pi / 2 - lo) * v - line)  # degrees above the hairline
        e = e + (noise(20, 40) - .5) * 1.6
        streak, grain = noise(3, 14), noise(5, 7)
        front = smooth_np(95, 55, np.abs(np.degrees(th)))[None, :]  # the line you see on a face fades in over 1.5 cm
        under = st["fill"] * smooth_np(-4.5, 7.5, e) ** 1.5
        under = np.clip(under * smooth_np(0, .02, v), 0, 1).astype(np.float32)
        base, tip = (np.array(st[k], np.float32) / 255 for k in ("base", "tip"))
        if st.get("grey"):
            base = base * .7 + np.array(st.get("greyc", GREY), np.float32) / 255 * .3
        ground = (base * .75 + tip * .25) * (.70 + .50 * streak)[..., None]
        have = np.clip(a, 0, 1)[..., None] * smooth_np(0.0, 9.0, e)[..., None]
        rgb = (rgb * have + ground * (1 - have)).astype(np.float32)
        a = (have[..., 0] + under * (1 - have[..., 0])).astype(np.float32)
        if st.get("grey"):  # pale hair: a dark hairline on skin reads as dots. a third there; none at a headscarf's edge
            a *= (smooth_np(5.0, 18.0, e) if how == "back" else .33 + .67 * smooth_np(3.0, 13.0, e)).astype(np.float32)
    return rgb, aux, flow, a

def hairline_smooth(th):
    a = abs(math.degrees(th))
    xs, ys = zip(*HAIRLINE)
    return math.radians(float(np.interp(a, xs, ys)) - 4.5)

def cap_lo(th, ext):
    """lower edge of the scalp cap. the soft shadow reaches under the hairline, except over the ears"""
    a = abs(math.degrees(th))
    return hairline_smooth(th) - ext * (1 - smooth(66, 78, a) * smooth(120, 106, a))

# ------------------------------------------------------------------ meshes
def cap_mesh(head, ext=0.0, nu=60, nv=13):
    verts, uvs, nrms, faces = [], [], [], []
    pole, up = head.ray(V((0.0, 1.0, 0.0)))
    pole = V((0.0, pole.y, O.z))
    for i in range(nu + 1):
        th = -math.pi + 2 * math.pi * i / nu
        lo = cap_lo(th, ext)
        for j in range(nv + 1):
            t = j / nv
            ph = lo + (math.pi / 2 - lo) * t ** 1.25  # closer rows where the edge fades
            p, n = (pole, up) if j == nv else head.ray(dir_of(th, ph))  # one point at the top, so it welds
            verts.append(p + n * .0024)
            nrms.append((n + (p - O).normalized()).normalized())
            uvs.append((i / nu, .012 + .976 * t ** 1.25))  # off the map's ends: mips wrap them into a dashed line
    for i in range(nu):
        for j in range(nv):
            a = i * (nv + 1) + j
            faces.append((a, a + nv + 1, a + nv + 2, a + 1))
    return verts, faces, uvs, nrms

def card_mesh(head, guides):
    verts, uvs, nrms, faces = [], [], [], []
    for g in guides:
        pts = g["pts"]
        T, S, N = frames(head, pts)
        n = len(pts) - 1
        base = len(verts)
        u0 = g["strip"] * SW / ATLAS_W + 1 / ATLAS_W
        u1 = (g["strip"] + 1) * SW / ATLAS_W - 1 / ATLAS_W
        flip = random.Random(base).random() < .5
        if flip:
            u0, u1 = u1, u0
        vlen = 1.0
        for i in range(n + 1):
            s = i / n
            w = g["width"] * .5 * (.62 + .38 * smooth(0, .18, s)) * (1 - .84 * smooth(.45, 1, s))
            for k, u in ((-1, u0), (1, u1)):
                p = V(pts[i]) + V(S[i]) * (w * k)
                if i < 2:
                    p, _ = head.push(p, .0009)
                verts.append(p)
                uvs.append((u, 1 - s * vlen))
                radial = (p - O).normalized()
                nrms.append((V(N[i]) * .55 + radial * .65 + V(S[i]) * (.28 * k)).normalized())
            if i < n:
                a = base + i * 2
                faces.append((a, a + 1, a + 3, a + 2))
    return verts, faces, uvs, nrms

def save_png(path, rgb, a=None, data=False, k=1):
    if k > 1:  # painted at full size for smooth strands, stored smaller: a card is only a few pixels wide on screen
        small = lambda x: x.reshape(x.shape[0] // k, k, x.shape[1] // k, k, -1).mean((1, 3))
        if a is not None:
            aa = small(a[..., None])
            rgb = np.where(aa > 1e-3, small(rgb * a[..., None]) / np.maximum(aa, 1e-3), small(rgb))
            a = aa[..., 0]
        else:
            rgb = small(rgb)
    if data:  # skin.js reads only the strand id (blue); constant channels cost nothing in a PNG
        rgb, a = rgb * np.array((0, 0, 1), np.float32), None
    h, w = rgb.shape[:2]
    im = bpy.data.images.new(os.path.basename(path), w, h, alpha=True)
    px = np.dstack([rgb, a if a is not None else np.ones((h, w), np.float32)]).astype(np.float32)
    im.pixels.foreach_set(px[::-1].ravel())  # canvas row 0 is the top (v = 1)
    im.filepath_raw = path
    im.file_format = "PNG"
    im.save()
    bpy.data.images.remove(im)
    out = bpy.data.images.load(path)
    if data:
        out.colorspace_settings.name = "Non-Color"
    return out

def card_material(name, img, extra):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = .46
    b.inputs["Specular IOR Level"].default_value = .32
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = img
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    m.use_backface_culling = False
    m.surface_render_method = "DITHERED"
    for k, v in extra.items():
        m[k] = v
    return m

def add_mesh(name, data, mat, from_c, to_dir):
    verts, faces, uvs, nrms = data
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(from_c(v)) for v in verts], [], faces)
    uv = me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        p.use_smooth = True
        for li in p.loop_indices:
            uv.data[li].uv = uvs[me.loops[li].vertex_index]
    me.normals_split_custom_set_from_vertices([tuple(to_dir(n)) for n in nrms])
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o

# ------------------------------------------------------------------ strands for Cycles and for the other paths
def strands(head, guides, st, from_c, scale, style):
    rng = random.Random(st["seed"] + 300)
    nr = np.random.default_rng(st["seed"] + 300)
    out, counts = [], []
    N = 22 if style == "mara" else 9
    for g in guides:
        pts, L = resample([V(p) for p in g["pts"]], N)
        T, S, Nn = frames(head, pts)
        kids = int(g["kids"] * (1.8 if style == "mara" and g["layer"] != "fly" else 1.25 if style == "sil" else 1))
        s = np.linspace(0, 1, N + 1)
        spread = g["width"] * .55
        a = nr.normal(0, .55, kids) * spread
        b = nr.normal(0, .30, kids) * spread * .45
        clump = .82 if style == "sil" else .6
        sub = nr.integers(0, 4, kids)
        subo = nr.normal(0, .35, (4, 2)) * spread
        for k in range(kids):
            c = smooth_np(.1, 1, s)[:, None] * (clump if g["layer"] != "fly" else .15)
            off = S * a[k] + Nn * b[k]
            goal = S * subo[sub[k], 0] + Nn * subo[sub[k], 1] * .4
            wav = st["wave"] * np.sin(s * L * rng.uniform(150, 260) + rng.random() * 6.28) * smooth_np(0, .3, s)
            p = pts + off * (1 - c) + goal * c + S * (wav * .5)[:, None] + Nn * (wav * .25)[:, None]
            if rng.random() < .025:
                p = p + (nr.normal(0, 1, 3) * .006) * smooth_np(.3, 1, s)[:, None]
            end = rng.uniform(.72, 1.0)
            if end < .99:
                t = s * end
                p = np.stack([np.interp(t, s, p[:, j]) for j in range(3)], 1)
            for i in (0, 1, N // 2):
                q, _ = head.push(V(p[i]), .0006)
                p[i] = q
            out.append([from_c(V(q)) for q in p])
    print("INFO strands", len(out))
    cd = bpy.data.hair_curves.new("hair_strands")
    cd.add_curves([N + 1] * len(out))
    co = np.array(out, np.float32).reshape(-1, 3)
    cd.attributes["position"].data.foreach_set("vector", co.ravel())
    rad = cd.attributes.get("radius") or cd.attributes.new("radius", "FLOAT", "POINT")
    r = (np.linspace(1, .25, N + 1) * 4.2e-5 * scale).astype(np.float32)
    rad.data.foreach_set("value", np.tile(r, len(out)))
    o = bpy.data.objects.new("hair_strands", cd)
    bpy.context.scene.collection.objects.link(o)
    m = bpy.data.materials.new("strand_" + style)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    h = nt.nodes.new("ShaderNodeBsdfHairPrincipled")
    h.parametrization = "COLOR"
    base = (np.array(st["base"]) * .4 + np.array(st["tip"]) * .6) / 255
    h.inputs["Color"].default_value = (*(base ** 2.2 * (.14 if style == "mara" else .40)), 1)
    h.inputs["Roughness"].default_value = .34 if style == "sil" else .40
    h.inputs["IOR"].default_value = 1.42
    h.inputs["Radial Roughness"].default_value = .45
    h.inputs["Random Roughness"].default_value = .4
    nt.links.new(h.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
    cd.materials.append(m)
    return o

def mask_alpha(path, cutoffs):
    """Blender writes BLEND; the games want alpha-tested cards (skin.js uses alphaToCoverage)"""
    b = open(path, "rb").read()
    n = struct.unpack_from("<I", b, 12)[0]
    j = json.loads(b[20:20 + n])
    for m in j["materials"]:
        m["alphaMode"], m["alphaCutoff"], m["doubleSided"] = "MASK", cutoffs[m["name"]], True
    js = json.dumps(j, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    rest = b[20 + n:]
    open(path, "wb").write(struct.pack("<4sII", b"glTF", 2, 20 + len(js) + len(rest)) + struct.pack("<I4s", len(js), b"JSON") + js + rest)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--head", required=True)
    ap.add_argument("--style", required=True, choices=["sil", "mara", "teo", "ines", "oda"])
    ap.add_argument("--out", required=True)
    ap.add_argument("--objects", default="")
    ap.add_argument("--eyes", default="")
    ap.add_argument("--game", action="store_true")
    ap.add_argument("--hairline", default="", help="JSON [[azimuth, elevation], ...] in place of the built-in line")
    args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
    os.makedirs(args.out, exist_ok=True)
    style = args.style
    if args.game:
        st = {"cross": .0022, **GAME[style]}
        # temples and sideburns come further down than a bare skull would suggest
        HAIRLINE[:] = [(0, 23.0), (25, 22), (43, 15), (60, -1), (70, -26), (78, -31), (86, -6), (94, -5), (106, -12), (122, -33), (150, -45), (180, -48)]
    else:
        st = STYLES[style]
    if args.hairline:
        # behind the ears the hair comes lower than the textured line, or a crop reads as an undercut
        HAIRLINE[:] = [(a, e - 7.0 * smooth(100, 125, a) - 4.0 * smooth(55, 20, a) - 8.0 * smooth(36, 50, a) * smooth(82, 68, a))
                       for a, e in json.load(open(args.hairline))]
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    bvh, to_c, from_c, scale = load_head(args)
    head = Head(bvh)
    to_dir = lambda n: (from_c(V(n)) - from_c(V())).normalized()
    guides = make_guides(head, st, style)
    name = "hair_" + style
    path = lambda suffix: os.path.abspath(os.path.join(args.out, name + suffix))

    rgb, aux, flow, a = strip_atlas(st)
    img = save_png(path("_cards.png"), rgb, a, k=2)
    save_png(path("_aux.png"), aux, a, data=True, k=2)
    save_png(path("_flow.png"), flow, a, data=True, k=2)
    crgb, caux, cflow, ca = cap_maps(head, st, style)
    cimg = save_png(path("_scalp.png"), crgb, ca, k=2)
    save_png(path("_scalp_aux.png"), caux, ca, data=True, k=4)

    m1 = card_material(name, img, {"hdHair": True, "hdMaps": {"aux": name + "_aux.png", "flow": name + "_flow.png"}})
    m2 = card_material(name + "_scalp", cimg, {"hdHair": True, "hdMaps": {"aux": name + "_scalp_aux.png"}})
    cards = add_mesh("hair", card_mesh(head, guides), m1, from_c, to_dir)
    cap = add_mesh("hair_scalp", cap_mesh(head, EXTEND if st.get("fill") else 0.0), m2, from_c, to_dir)
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (cards, cap)}
    print("INFO tris", tris, "total", sum(tris.values()))
    bpy.ops.object.select_all(action="DESELECT")
    cards.select_set(True); cap.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path(".glb"), export_format="GLB", use_selection=True, export_yup=True,
                              export_extras=True, export_image_format="WEBP", export_image_quality=90, export_apply=False)
    mask_alpha(path(".glb"), {name: .3, name + "_scalp": .12})
    if args.game:  # beyond 2.5 m: the same scalp, a fifth of the cards made wider, maps at a quarter
        # the whole locks, not the thinned front ones, five segments so they curve, and dense strips: no wire, no notch
        bulk = [g.get("whole", g) for g in guides if g["layer"] not in ("fly", "baby", "wisp", "edge") and not g.get("extra")
                and (g["layer"] != "hairline" or style == "mara")]
        far = [dict(g, pts=resample([V(p) for p in g["pts"]], 5)[0], width=g["width"] * 2.4,
                    strip=g["strip"] if g["strip"] < 8 else 4 + g["strip"] % 4) for g in bulk[::max(1, len(bulk) // 260)]]
        for o in (cards, cap):
            bpy.data.objects.remove(o)
        m1.name, m2.name = name + "_far", name + "_far_scalp"
        for m, src, tag in ((m1, (rgb, a), "_cards_far.png"), (m2, (crgb, ca), "_scalp_far.png")):
            next(n for n in m.node_tree.nodes if n.type == "TEX_IMAGE").image = save_png(path(tag), *src, k=4)
        small = [add_mesh("hair", card_mesh(head, far), m1, from_c, to_dir),
                 add_mesh("hair_scalp", cap_mesh(head, EXTEND if st.get("fill") else 0.0, 24, 8), m2, from_c, to_dir)]
        bpy.ops.object.select_all(action="DESELECT")
        for o in small:
            o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=path("_far.glb"), export_format="GLB", use_selection=True, export_yup=True,
                                  export_extras=True, export_image_format="WEBP", export_image_quality=85)
        mask_alpha(path("_far.glb"), {m1.name: .3, m2.name: .12})
        print("INFO far tris", sum(len(p.vertices) - 2 for o in small for p in o.data.polygons))
    if not args.game:
        strands(head, guides, st, from_c, scale, style)
    if not args.game:
        bpy.ops.wm.save_as_mainfile(filepath=path("_strands.blend"), compress=True)
    eyes = [list(from_c(V((IPD / 2 * s, 0, 0)))) for s in (1, -1)]
    json.dump(dict(style=style, tris=tris, atlas=[ATLAS_W // 2, ATLAS_H // 2], scalp=[1024, 512], head=os.path.basename(args.head), eyes_blender=eyes),
              open(path(".json"), "w"), indent=1)

GROW = dict(sil=grow_sil, mara=grow_mara, back=grow_back)
main()
