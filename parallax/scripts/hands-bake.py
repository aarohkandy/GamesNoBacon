# Bare hands for first person: kit/humans arms -> smoother mesh plus film-resolution skin.
#   Blender -b -P scripts/hands-bake.py      (BLENDER_USER_RESOURCES under downloads/)
# Reads kit/humans/out/arms_bare.glb and the CC0 MakeHuman skin and nail mask in downloads/mpfb.
# Writes public/models/arms_bare.glb (no images), arms_skin{,_n,_d}.jpg and arms_sleeve{,_n}.jpg.
# _d packs: R how much light gets through, G roughness, B bone and vein shadow.
import os, sys, math
import numpy as np
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
OUT = os.path.join(ROOT, "GamesNoBacon", "parallax", "public", "models")
MPFB = os.path.join(ROOT, "downloads", "mpfb")
SKIN = os.path.join(MPFB, "system", "x", "skins", "middleage_caucasian_male", "middleage_lightskinned_male_diffuse.png")
NAILS = os.path.join(MPFB, "blender-user", "extensions", "user_default", "mpfb", "data", "textures", "mpfb_fingernails.jpg")
SIZE, SLEEVE_SIZE = 2048, 1024
rng = np.random.default_rng(11)


def pixels(path):
    im = bpy.data.images.load(path)
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[..., :3]   # row 0 = bottom = v 0


def save(name, a, data=False):
    h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=True)
    if data:
        im.colorspace_settings.name = "Non-Color"
    im.pixels.foreach_set(np.dstack([np.clip(a, 0, 1), np.ones((h, w))]).astype(np.float32).ravel())
    im.filepath_raw = os.path.join(OUT, name + ".jpg")
    im.file_format = "JPEG"
    im.save(quality=90)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- 3D noise
def hashed(ix, iy, iz, seed):
    n = (ix * 374761393 + iy * 668265263 + iz * 1442695041 + seed * 2246822519) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffff) / 16777215.0


def vnoise(p, cell, seed=0):
    q = p / cell
    i = np.floor(q).astype(np.int64)
    f = (q - i).astype(np.float32)
    f = f * f * (3 - 2 * f)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * hashed(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed).astype(np.float32)
    return out


def cells(p, cell, seed=0):
    """Worley: distance to the nearest and second nearest feature point, in cells."""
    q = p / cell
    i = np.floor(q).astype(np.int64)
    f1 = np.full(len(p), 9, np.float32)
    f2 = f1.copy()
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = i + (dx, dy, dz)
                pt = c + np.stack([hashed(c[:, 0], c[:, 1], c[:, 2], seed + k) for k in range(3)], 1)
                d = np.linalg.norm(q - pt, axis=1).astype(np.float32)
                near = d < f1
                f2 = np.where(near, f1, np.minimum(f2, d))
                f1 = np.where(near, d, f1)
    return f1, f2


# ---------------------------------------------------------------- mesh
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "kit", "humans", "out", "arms_bare.glb"))
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
arms = [bpy.data.objects["arms_L"], bpy.data.objects["arms_R"]]
sleeves = [bpy.data.objects["sleeve_L"], bpy.data.objects["sleeve_R"]]
joint = {b.name: np.array(rig.matrix_world @ b.head_local) for b in rig.data.bones}


def world(o):
    co = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get("co", co)
    m = np.array(o.matrix_world)
    return co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]


def refine(o, levels):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.mesh.tris_convert_to_quads(uvs=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    old = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
    md = o.modifiers.new("sub", "SUBSURF")
    md.levels = md.render_levels = levels
    md.uv_smooth = "PRESERVE_BOUNDARIES"
    bpy.ops.object.modifier_move_to_index(modifier=md.name, index=0)
    bpy.ops.object.modifier_apply(modifier=md.name)
    # Catmull-Clark thins the fingers: give most of that back.
    me = o.data
    me.update()
    normals = [v.normal.copy() for v in me.vertices]
    for v, n in zip(me.vertices, normals):
        hit, hn, _, dist = old.find_nearest(v.co)
        if hit is not None:
            v.co += n * max(-.004, min(.004, (hit - v.co).dot(n))) * .85
    for p in me.polygons:
        p.use_smooth = True
    me.update()


for o in arms + sleeves:
    refine(o, 2)

# ---------------------------------------------------------------- hand frames
def frame(s):
    W = joint["hand_" + s]
    D = np.cross(joint["index_01_" + s] - W, joint["pinky_01_" + s] - W)
    D /= np.linalg.norm(D)
    if D[2] < 0:       # the relaxed bind pose shows the back of the hand upward
        D = -D
    F = joint["middle_01_" + s] - W
    F /= np.linalg.norm(F)
    D -= F * D.dot(F)
    D /= np.linalg.norm(D)
    A = np.cross(F, D)
    if A.dot(joint["index_01_" + s] - joint["pinky_01_" + s]) < 0:
        A = -A
    return W, F, D, A


FINGERS = ("thumb", "index", "middle", "ring", "pinky")


def chains(o, s):
    """finger -> [wrist or base, joint, joint, joint, tip]"""
    co = world(o)
    names = {g.index: g.name for g in o.vertex_groups}
    out = {}
    for f in FINGERS:
        pts = [joint[f"{f}_0{i}_{s}"] for i in (1, 2, 3)]
        d = pts[2] - pts[1]
        d /= np.linalg.norm(d)
        reach = 0
        for v in o.data.vertices:
            if any(names[g.group] == f"{f}_03_{s}" and g.weight > .5 for g in v.groups):
                reach = max(reach, (co[v.index] - pts[2]).dot(d))
        out[f] = [joint["hand_" + s]] + pts + [pts[2] + d * reach]
    return out


def thickness(o):
    """How far light has to travel through the flesh behind each vertex."""
    tree = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
    out = np.zeros(len(o.data.vertices), np.float32)
    for v in o.data.vertices:
        n = v.normal
        u = n.orthogonal().normalized()
        w = n.cross(u)
        ds = []
        for du, dw in ((0, 0), (.5, 0), (-.5, 0), (0, .5), (0, -.5)):
            d = (-n + u * du + w * dw).normalized()
            hit = tree.ray_cast(v.co + d * .0006, d, .1)
            ds.append(hit[3] if hit[0] is not None else .06)
        out[v.index] = float(np.median(ds))
    return out


# ---------------------------------------------------------------- UV packing
def islands(objs, density):
    """Re-lay every UV island into one square, texel density per island set by density(obj, loop ids)."""
    found = []
    for o in objs:
        me = o.data
        uv = np.empty(len(me.loops) * 2)
        me.uv_layers.active.data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 2)
        parent = list(range(len(me.polygons)))

        def root(i):
            while parent[i] != i:
                parent[i] = parent[parent[i]]
                i = parent[i]
            return i

        seen = {}
        for p in me.polygons:
            for li in p.loop_indices:
                key = (me.loops[li].vertex_index, round(uv[li, 0], 5), round(uv[li, 1], 5))
                if key in seen:
                    parent[root(p.index)] = root(seen[key])
                else:
                    seen[key] = p.index
        groups = {}
        for p in me.polygons:
            groups.setdefault(root(p.index), []).append(p.index)
        co = world(o)
        for faces in groups.values():
            loops = [li for fi in faces for li in me.polygons[fi].loop_indices]
            a3 = a2 = 0
            for fi in faces:
                ls = list(me.polygons[fi].loop_indices)
                for k in range(1, len(ls) - 1):
                    t = [ls[0], ls[k], ls[k + 1]]
                    q = co[[me.loops[i].vertex_index for i in t]]
                    a3 += np.linalg.norm(np.cross(q[1] - q[0], q[2] - q[0]))
                    e, g = uv[t[1]] - uv[t[0]], uv[t[2]] - uv[t[0]]
                    a2 += abs(e[0] * g[1] - e[1] * g[0])
            local = uv[loops] - uv[loops].min(0)
            local *= math.sqrt(a3 / max(a2, 1e-12)) * density(o, loops)
            if local[:, 1].max() > local[:, 0].max():
                local = np.stack([local[:, 1], local[:, 0].max() - local[:, 0]], 1)
            found.append((o, loops, local))
    found.sort(key=lambda i: -i[2][:, 1].max())
    margin = .006

    def shelves(k):
        x = y = margin
        tall = 0
        at = []
        for _, _, local in found:
            w, h = local.max(0) * k
            if x + w + margin > 1:
                x, y, tall = margin, y + tall + margin, 0
            if w + 2 * margin > 1:
                return None
            at.append((x, y))
            x += w + margin
            tall = max(tall, h)
        return at if y + tall + margin <= 1 else None

    lo, hi = .01, 100
    for _ in range(50):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if shelves(mid) else (lo, mid)
    at = shelves(lo)
    layers = {}
    for (o, loops, local), place in zip(found, at):
        uv = layers.get(o.name)
        if uv is None:
            me = o.data
            me.uv_layers.new(name="packed", do_init=True)
            uv = layers[o.name] = np.empty(len(me.loops) * 2)
            me.uv_layers["packed"].data.foreach_get("uv", uv)
            uv = layers[o.name] = uv.reshape(-1, 2)
        uv[loops] = local * lo + place
    for o in objs:
        o.data.uv_layers["packed"].data.foreach_set("uv", layers[o.name].ravel())


def raster(objs, size, extra):
    """Per texel: position, normal, mm per texel along u and v, source uv, and per-vertex extras."""
    maps = {k: np.zeros((size, size, c), np.float32) for k, c in (("p", 3), ("n", 3), ("du", 1), ("dv", 1), ("src", 2), ("x", 1))}
    owner = np.full((size, size), -1, np.int8)
    for index, o in enumerate(objs):
        me = o.data
        me.calc_loop_triangles()
        co = world(o)
        m = np.array(o.matrix_world)[:3, :3]
        nv = np.empty(len(me.vertices) * 3)
        me.vertices.foreach_get("normal", nv)
        nv = nv.reshape(-1, 3) @ m.T
        layers = []
        for name in (me.uv_layers[0].name, "packed"):
            a = np.empty(len(me.loops) * 2)
            me.uv_layers[name].data.foreach_get("uv", a)
            layers.append(a.reshape(-1, 2))
        src, dst = layers
        x = extra[o.name]
        for tri in me.loop_triangles:
            vi = list(tri.vertices)
            li = list(tri.loops)
            t = dst[li] * size
            x0, y0 = np.floor(t.min(0) - 1).astype(int)
            x1, y1 = np.ceil(t.max(0) + 1).astype(int)
            x0, y0 = max(x0, 0), max(y0, 0)
            x1, y1 = min(x1, size - 1), min(y1, size - 1)
            e1, e2 = t[1] - t[0], t[2] - t[0]
            det = e1[0] * e2[1] - e1[1] * e2[0]
            if abs(det) < 1e-9:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5 - t[0, 0], np.arange(y0, y1 + 1) + .5 - t[0, 1])
            b = (gx * e2[1] - gy * e2[0]) / det
            c = (gy * e1[0] - gx * e1[1]) / det
            pad = 1.2 / math.sqrt(abs(det))
            inside = (b >= -pad) & (c >= -pad) & (b + c <= 1 + pad)
            if not inside.any():
                continue
            xs = (gx[inside] + t[0, 0]).astype(int)
            ys = (gy[inside] + t[0, 1]).astype(int)
            w = np.stack([1 - b[inside] - c[inside], b[inside], c[inside]], 1)
            q = co[vi]
            q1, q2 = q[1] - q[0], q[2] - q[0]
            dpx = (q1 * e2[1] - q2 * e1[1]) / det
            dpy = (q2 * e1[0] - q1 * e2[0]) / det
            maps["p"][ys, xs] = w @ q
            maps["n"][ys, xs] = w @ nv[vi]
            maps["du"][ys, xs] = np.linalg.norm(dpx) * 1000
            maps["dv"][ys, xs] = np.linalg.norm(dpy) * 1000
            maps["src"][ys, xs] = w @ src[li]
            maps["x"][ys, xs] = (w @ x[vi])[:, None]
            owner[ys, xs] = index
    return maps, owner


def dilate(img, mask, steps=8):
    img, mask = img.copy(), mask.copy()
    for _ in range(steps):
        for axis, shift in ((0, 1), (0, -1), (1, 1), (1, -1)):
            m = np.roll(mask, shift, axis) & ~mask
            img[m] = np.roll(img, shift, axis)[m]
            mask |= m
    return img


def normal_map(height, du, dv, mask):
    h = dilate(height, mask, 4)
    sx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2 / np.maximum(du, .02)
    sy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2 / np.maximum(dv, .02)
    n = np.dstack([-sx, -sy, np.ones_like(sx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    n[~mask] = (0, 0, 1)
    return dilate(n * .5 + .5, mask)


def sample(img, uv):
    h, w = img.shape[:2]
    x = np.clip(uv[:, 0] * w - .5, 0, w - 1.001)
    y = np.clip(uv[:, 1] * h - .5, 0, h - 1.001)
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    return ((img[y0, x0] * (1 - fx) + img[y0, x0 + 1] * fx) * (1 - fy)
            + (img[y0 + 1, x0] * (1 - fx) + img[y0 + 1, x0 + 1] * fx) * fy)


def polyline(u, v, points):
    d = np.full(len(u), 9e9)
    for (ax, ay), (bx, by) in zip(points[:-1], points[1:]):
        ex, ey = bx - ax, by - ay
        t = np.clip(((u - ax) * ex + (v - ay) * ey) / (ex * ex + ey * ey), 0, 1)
        d = np.minimum(d, np.hypot(u - ax - ex * t, v - ay - ey * t))
    return d


def mix(a, color, k):
    return a + (np.array(color, np.float32) - a) * k[:, None]


# ---------------------------------------------------------------- skin
def hand_density(o, loops):
    co = world(o)[[o.data.loops[i].vertex_index for i in loops]]
    s = "l" if o.name.endswith("L") else "r"
    return 1.0 if ((co - joint["hand_" + s]) @ frame(s)[1]).mean() > -.02 else .5


islands(arms, hand_density)
extra = {o.name: thickness(o) for o in arms}
maps, owner = raster(arms, SIZE, extra)
mask = owner >= 0
print("texels", int(mask.sum()))
source, nails = pixels(SKIN), pixels(NAILS)

albedo = np.zeros((SIZE, SIZE, 3), np.float32)
height = np.zeros((SIZE, SIZE), np.float32)   # mm
data = np.zeros((SIZE, SIZE, 3), np.float32)

for index, o in enumerate(arms):
    s = "l" if o.name.endswith("L") else "r"
    where = np.nonzero(owner == index)
    p = maps["p"][where].astype(np.float64)
    n = maps["n"][where].astype(np.float64)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    src = maps["src"][where]
    thick = maps["x"][where][:, 0]
    N = len(p)
    color = sample(source, src)
    nail = smooth(.25, .75, sample(nails, src)[:, 0])
    W, F, D, A = frame(s)
    u, v = (p - W) @ A, (p - W) @ F
    ndor = n @ D
    hand = smooth(-.03, .01, v)
    L = np.linalg.norm(joint["index_01_" + s] - W)
    half = np.linalg.norm(joint["index_01_" + s] - joint["pinky_01_" + s]) / 2
    um = (joint["index_01_" + s] - W) @ A - half   # middle of the palm across

    # nearest finger segment
    chain = chains(o, s)
    best = np.full(N, 9e9)
    finger = np.zeros(N, int)
    for fi, f in enumerate(FINGERS):
        pts = chain[f]
        for k in range(1 if f != "thumb" else 0, 4):
            a, b = pts[k], pts[k + 1]
            e = b - a
            t = np.clip((p - a) @ e / e.dot(e), 0, 1)
            d = np.linalg.norm(p - a - t[:, None] * e, axis=1)
            m = d < best
            best = np.where(m, d, best)
            finger = np.where(m, fi, finger)

    wob = (vnoise(p, .0035, 1) - .5) * .0022 + (vnoise(p, .0013, 2) - .5) * .0007
    ridge = lambda x, w: np.exp(-(x / w) ** 2)
    fold = np.zeros(N)    # mm, negative = crease
    knuckle = np.zeros(N)
    bone = np.zeros(N)
    tip = np.zeros(N)
    lunula = np.zeros(N)
    edge = np.zeros(N)
    for fi, f in enumerate(FINGERS):
        pts = chain[f]
        mine = finger == fi
        last = pts[4] - pts[3]
        length = np.linalg.norm(last)
        last /= length
        on = (nail > .6) & mine
        dors = n[on].mean(0) if on.sum() > 20 else D
        dors -= last * dors.dot(last)
        dors /= np.linalg.norm(dors)
        for k in (1, 2, 3):
            J = pts[k]
            axis = pts[k + 1] - J
            axis /= np.linalg.norm(axis)
            a = (p - J) @ axis
            side = n @ (dors - axis * dors.dot(axis))
            near = ridge(np.linalg.norm(p - J - a[:, None] * axis, axis=1), .019) * (mine | ((k == 1) & (best < .02)))
            back = smooth(.15, .7, side) * near
            front = smooth(.2, .75, -side) * near
            if k == 1:
                if f != "thumb":
                    knuckle += back * ridge(a, .008)
                    for off, depth in ((.008, .14), (.0115, .09)):
                        fold -= depth * back * ridge(a + wob * 2 - off, .0006) * ridge(a - off, .006)
                    # where the finger meets the palm
                    fold -= .55 * front * ridge(a + wob * .6 - .016, .0007)
                    fold -= .3 * front * ridge(a + wob - .0128, .0005)
                else:
                    knuckle += back * ridge(a, .008) * .5
            else:
                big = 1.0 if k == 2 or f == "thumb" else .6
                knuckle += back * ridge(a, .006) * big * .8
                for off, depth, width in ((-.0042, .16, .00045), (-.0017, .3, .0005), (.0006, .36, .00055), (.0031, .24, .0005), (.0055, .12, .0004)):
                    fold -= big * depth * back * ridge(a + wob * 1.3 - off, width) * ridge(np.abs(side - 1), 1.1) * smooth(.25, .5, vnoise(p, .0045, 20 + k))
                fold -= .6 * big * front * ridge(a + wob * .5, .0006)
                fold -= .35 * big * front * ridge(a + wob * .5 - .0024, .00045)
        for k in (1, 2, 3):
            a, b = pts[k], pts[k + 1]
            e = b - a
            t = (p - a) @ e / e.dot(e)
            d = np.linalg.norm(p - a - np.clip(t, 0, 1)[:, None] * e, axis=1)
            axis = e / np.linalg.norm(e)
            side = n @ (dors - axis * dors.dot(axis))
            bone = np.maximum(bone, mine * smooth(.04, .28, t) * smooth(.98, .72, t) * smooth(.25, .95, np.abs(side)) * (d < .016))
        t = (p - pts[3]) @ last / length
        tip = np.maximum(tip, mine * smooth(.45, 1, t))
        lunula = np.maximum(lunula, mine * ridge(t - .36, .09))
        edge = np.maximum(edge, mine * smooth(.84, .93, t))
    # metacarpals fan across the back of the hand
    ray = np.full(N, 9e9)
    for f in FINGERS[1:]:
        ray = np.minimum(ray, polyline(u, v, [(0 + um * .5, L * .15), ((chain[f][1] - W) @ A, (chain[f][1] - W) @ F)]))
    back_hand = smooth(.25, .7, ndor) * hand * smooth(L * 1.05, L * .9, v) * smooth(.0, .02, v)
    tendon = back_hand * ridge(ray, .0032)
    bone = np.maximum(bone, back_hand * ridge(ray, .006) * .8)

    # veins: two trunks on the back, one up the forearm, branching
    vu, vv = u + (vnoise(p, .012, 3) - .5) * .007, v + (vnoise(p, .012, 4) - .5) * .007
    vein = np.minimum.reduce([
        polyline(vu, vv, [(um - .012, -.11), (um - .006, -.03), (um - .012, L * .25), (um - .02, L * .55), (um - .012, L * .86)]),
        polyline(vu, vv, [(um - .006, -.03), (um + .01, L * .1), (um + .013, L * .45), (um + .006, L * .72), (um + .014, L * .9)]),
        polyline(vu, vv, [(um - .02, L * .55), (um - .03, L * .84)]),
        polyline(vu, vv, [(um + .013, L * .45), (um + .028, L * .6), (um + .03, L * .8)]),
    ])
    veins = ridge(vein, .0016) * smooth(.15, .6, ndor) * smooth(-.14, -.08, v)

    # palm lines
    palm = smooth(.3, .75, -ndor) * hand * smooth(L * 1.1, L, v)
    pu, pv = u - um + (vnoise(p, .006, 5) - .5) * .0025, v + (vnoise(p, .006, 6) - .5) * .0025
    lines = np.zeros(N)
    for pts2, depth in (
        ([(-half * 1.5, L * .72), (-half * .6, L * .71), (half * .1, L * .76), (half * .6, L * .88)], .6),
        ([(half * 1.3, L * .68), (half * .5, L * .63), (-half * .2, L * .55), (-half * .9, L * .45)], .5),
        ([(half * 1.3, L * .68), (half * .6, L * .55), (half * .25, L * .36), (half * .15, L * .12)], .6),
        ([(half * .2, L * .1), (-half * .1, L * .45), (-half * .15, L * .66)], .2),
    ):
        lines = np.maximum(lines, depth * ridge(polyline(pu, pv, pts2), .00065))
    fold -= lines * palm * .6
    # wrist creases
    for off in (.002, -.006):
        fold -= .25 * smooth(.3, .7, -ndor) * ridge(v + wob - off, .0007) * ridge(u - um, .03)

    # pores, the diamond weave of skin, and slack mottled relief
    f1, f2 = cells(p, .00085, 7)
    pore = smooth(.42, .05, f1)
    g1, g2 = cells(p, .0021, 8)
    weave = smooth(.14, 0, g2 - g1)
    g3, g4 = cells(p, .0052, 9)
    weave2 = smooth(.09, 0, g4 - g3) * smooth(.45, .7, vnoise(p, .011, 10))
    lump = (vnoise(p, .0045, 11) - .5) * .12 + (vnoise(p, .0019, 12) - .5) * .06
    grain = (vnoise(p, .00045, 13) - .5) * .03
    on_back = smooth(-.3, .4, ndor)
    skin_h = (-.05 * pore - .06 * weave * (.5 + on_back * .5) - .08 * weave2 * on_back + lump + grain) * (1 - nail)
    skin_h += fold * (1 - nail) + .5 * knuckle + .28 * veins + .2 * tendon
    # nail: a smooth raised plate with fine lengthwise ridges and a gap at the cuticle
    rim = nail * (1 - nail) * 4
    skin_h += nail * (.42 + (vnoise(p, .0006, 14) - .5) * .025) - .22 * rim

    # rain standing on the back of the hand
    pool = np.nonzero((ndor > .2) & (v > -.13) & (nail < .1))[0]
    beads = np.zeros(N)
    pick = rng.choice(pool, 120, replace=False)
    radii = .00045 + rng.random(120) ** 3 * .0014
    for c, r in zip(p[pick], radii):
        d = p - c
        close = np.nonzero((np.abs(d[:, 0]) < r) & (np.abs(d[:, 1]) < r) & (np.abs(d[:, 2]) < r))[0]
        q = 1 - (d[close] ** 2).sum(1) / r ** 2
        keep = close[q > 0]
        dome = np.sqrt(q[q > 0])
        skin_h[keep] += dome * r * 1000 * .5
        beads[keep] = np.maximum(beads[keep], smooth(0, .25, dome))

    # colour
    m1, m2, m3 = vnoise(p, .016, 15), vnoise(p, .0055, 16), vnoise(p, .0022, 17)
    color = color ** 1.12
    color = mix(color, (color @ np.array((.3, .59, .11), np.float32))[:, None], np.full(N, .12, np.float32))
    color = color * (1 + ((m2 - .5) * .09 + (m3 - .5) * .08)[:, None])
    color = mix(color, (.62, .29, .25), np.clip(knuckle * .5 + tip * .3 * (1 - nail) + palm * .1 + smooth(.55, .8, m1) * .12, 0, .65))
    color = mix(color, (.74, .66, .55), np.clip(smooth(.55, .8, 1 - m1) * .18 + palm * smooth(.5, .8, m2) * .2, 0, 1))
    color = mix(color, (.40, .42, .42), veins * .09 + ridge(vein, .0042) * smooth(.15, .6, ndor) * .05)
    creased = np.clip(-fold / .45, 0, 1)
    color = color * (1 - (creased * .3 + pore * .09 + weave * .05)[:, None])
    color = mix(color, (.45, .27, .2), np.clip(creased * .35 + rim * .25, 0, .5))
    freckle = smooth(.82, .9, vnoise(p, .0017, 18)) * smooth(.5, .65, vnoise(p, .02, 19)) * on_back
    color = mix(color, (.45, .24, .13), freckle * .45)
    # nails
    plate = np.clip(np.array((.70, .44, .41), np.float32) * (1 + (m3 - .5) * .1)[:, None], 0, 1)
    plate = mix(plate, (.82, .68, .63), lunula * .7)
    plate = mix(plate, (.78, .72, .62), edge * .85)
    plate = mix(plate, (.24, .17, .12), smooth(.93, .99, edge) * smooth(.4, .6, m3) * .7)
    color = color + (plate - color) * (nail * .92)[:, None]
    color = color * (1 - beads * .08)[:, None]
    # a night's work on them: grime in blotches, blood close under the cold skin, never one even tone
    grime = smooth(.5, .78, vnoise(p, .009, 22) * .6 + vnoise(p, .0028, 23) * .4)
    color = mix(color, (.22, .17, .13), grime * .32 * (1 - nail))
    color = color * (1 + (vnoise(p, .028, 24) - .5) * .28)[:, None]
    color = mix(color, (.56, .26, .24), smooth(.55, .8, vnoise(p, .007, 25)) * .16 * (1 - nail))

    rough = .64 + (m2 - .5) * .2 + (m3 - .5) * .16 + pore * .08 + creased * .12
    rough = rough + (.27 - rough) * smooth(.58, .74, vnoise(p, .013, 21)) * .9   # wet patches
    rough = rough + (.2 - rough) * nail
    rough = rough + (.05 - rough) * beads

    thin = smooth(.052, .006, thick)
    data[where] = np.stack([np.clip(thin, 0, 1), np.clip(rough, 0, 1), np.clip(bone * .85 + knuckle * .75 + veins * .8 + tendon * .25 + creased * .2, 0, 1)], 1)
    albedo[where] = np.clip(color, 0, 1)
    height[where] = skin_h

save("arms_skin", dilate(albedo, mask))
save("arms_skin_n", normal_map(height, maps["du"][..., 0], maps["dv"][..., 0], mask), data=True)
save("arms_skin_d", dilate(data, mask), data=True)

# ---------------------------------------------------------------- sleeves: waxed canvas, rolled at the cuff
def along(o):
    """metres from the sleeve's wrist end back toward the elbow, and the forearm axis"""
    s = "l" if o.name.endswith("L") else "r"
    W, E = joint["hand_" + s], joint["lowerarm_" + s]
    axis = (W - E) / np.linalg.norm(W - E)
    t = (world(o) - E) @ axis
    return t.max() - t, axis, E


for o in sleeves:
    a, axis, E = along(o)
    co = world(o)
    out = co - E - ((co - E) @ axis)[:, None] * axis
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    crumple = (vnoise(co, .045, 30) - .5) * .009 + (vnoise(co * (1, 1, 1) + np.outer((co - E) @ axis, axis) * 1.6, .03, 31) - .5) * .007
    roll = .0065 * np.exp(-((a - .014) / .011) ** 2) - .0025 * np.exp(-((a - .031) / .004) ** 2)
    move = out * (crumple + roll)[:, None]
    inverse = np.linalg.inv(np.array(o.matrix_world)[:3, :3])
    for v, d in zip(o.data.vertices, move @ inverse.T):
        v.co += Vector(d)
    o.data.update()

islands(sleeves, lambda o, loops: 1.0)
extra = {o.name: along(o)[0].astype(np.float32) for o in sleeves}
maps, owner = raster(sleeves, SLEEVE_SIZE, extra)
mask = owner >= 0
where = np.nonzero(mask)
p = maps["p"][where].astype(np.float64)
a = maps["x"][where][:, 0]
w1 = vnoise(p, .0007, 40)
# two thread directions, read from position so seams in the UVs never show
weave = np.sin(p[:, 0] * 4200 + p[:, 2] * 2100) * np.sin(p[:, 1] * 3300 - p[:, 2] * 2600)
wear = smooth(.52, .75, vnoise(p, .03, 41) * .6 + vnoise(p, .008, 42) * .4)
damp = smooth(.45, .65, vnoise(p, .05, 43))
crease = 1 - np.abs(vnoise(p, .022, 44) * 2 - 1)
folds = smooth(.82, 1, crease)
stitch = sum(np.exp(-((a - k) / .0008) ** 2) for k in (.026, .0295)) * smooth(-.35, .1, np.sin(p[:, 0] * 900 + p[:, 2] * 1300 + p[:, 1] * 700))
hem = np.exp(-((a - .033) / .0016) ** 2)
h = weave * .09 + (w1 - .5) * .1 + folds * .9 + (vnoise(p, .006, 45) - .5) * .35 - hem * .6 + stitch * .35
col = np.tile(np.array((.135, .112, .082), np.float32), (len(p), 1)) * (1 + (w1 - .5) * .35 + weave * .09 + (vnoise(p, .013, 46) - .5) * .3)[:, None]
col = mix(col, (.27, .23, .17), wear * .5 + folds * wear * .4)
col = col * (1 - damp * .3 - hem * .35)[:, None]
col = mix(col, (.34, .28, .18), stitch * .7)

out_c = np.zeros((SLEEVE_SIZE, SLEEVE_SIZE, 3), np.float32)
out_n = out_c[..., 0].copy()
out_c[where] = np.clip(col, 0, 1)
out_n[where] = h
save("arms_sleeve", dilate(out_c, mask))
n = normal_map(out_n, maps["du"][..., 0], maps["dv"][..., 0], mask)
save("arms_sleeve_n", n, data=True)

# ---------------------------------------------------------------- export, pictures kept outside
for o in arms + sleeves:
    me = o.data
    me.uv_layers.remove(me.uv_layers[0])
    me.materials.clear()
skin_m = bpy.data.materials.new("skin_arms_bare")
cloth_m = bpy.data.materials.new("sleeve_arms_bare")
for o in arms:
    o.data.materials.append(skin_m)
for o in sleeves:
    o.data.materials.append(cloth_m)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "arms_bare.glb"), export_format="GLB", export_animations=False,
                          export_image_format="NONE", export_morph=False, export_extras=False)
print("tris", sum(len(o.data.polygons) * 2 for o in arms + sleeves))
