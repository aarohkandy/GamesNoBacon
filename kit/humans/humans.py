"""Build rigged GLB humans with MPFB (CC0 MakeHuman assets).
BLENDER_USER_RESOURCES=../../downloads/mpfb/blender-user blender -b --python-exit-code 1 --python humans.py -- NAME...
"""
import bpy, bmesh, sys, os, math, random
import numpy as np
from mathutils import Vector, Quaternion, Euler, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from mathutils.interpolate import poly_3d_calc
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

HERE = os.path.dirname(os.path.abspath(__file__))
DL = os.path.join(HERE, "..", "..", "downloads", "mpfb")
SYS = os.path.join(DL, "system", "x")
FU = os.path.join(DL, "faceunits", "x", "targets", "faceunits")
OUT = os.path.join(HERE, "out")
TEX = os.path.join(OUT, "tex")
os.makedirs(TEX, exist_ok=True)
V = Vector

MORPHS = {
    "blinkL": ["eyeBlinkLeft"], "blinkR": ["eyeBlinkRight"], "jawOpen": ["jawOpen"],
    "mouthPucker": [("mouthPucker", 1), ("mouthFunnel", .35)],
    "mouthWide": ["mouthStretchLeft", "mouthStretchRight", ("mouthSmileLeft", .25), ("mouthSmileRight", .25)],
    "mouthClose": ["mouthClose"],
    "browUp": ["browInnerUp", "browOuterUpLeft", "browOuterUpRight"],
    "browDown": ["browDownLeft", "browDownRight"],
    "smile": ["mouthSmileLeft", "mouthSmileRight", ("cheekSquintLeft", .5), ("cheekSquintRight", .5)],
    "frown": ["mouthFrownLeft", "mouthFrownRight"],
}
# single ARKit units under their own names, for the face film code (film cast only)
ARKIT = {n: [n] for n in ("browInnerUp", "browOuterUpLeft", "browOuterUpRight", "browDownLeft", "browDownRight",
    "eyeSquintLeft", "eyeSquintRight", "eyeWideLeft", "eyeWideRight", "mouthSmileLeft", "mouthSmileRight", "mouthFrownLeft", "mouthFrownRight")}

# ------------------------------------------------------------------ textures
def pixels(path, size=1024):
    im = bpy.data.images.load(path)
    w, h = im.size
    if max(w, h) > size:
        k = size / max(w, h)
        im.scale(int(w * k), int(h * k))
        w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)

def save_img(name, a, alpha=False, data=False):
    h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=True)
    if a.shape[2] == 3:
        a = np.dstack([a, np.ones((h, w), np.float32)])
    im.pixels.foreach_set(np.clip(a, 0, 1).astype(np.float32).ravel())
    path = os.path.join(TEX, name + (".png" if alpha else ".jpg"))
    im.filepath_raw = path
    im.file_format = "PNG" if alpha else "JPEG"
    im.save(quality=88)
    bpy.data.images.remove(im)
    out = bpy.data.images.load(path)
    if data:
        out.colorspace_settings.name = "Non-Color"
    return out

def noise(h, w, cell, seed=0):
    r = np.random.default_rng(seed)
    ny, nx = max(round(h / cell), 1), max(round(w / cell), 1)
    g = r.random((ny, nx)).astype(np.float32)
    y = np.arange(h) * ny / h
    x = np.arange(w) * nx / w
    yi, xi = y.astype(int), x.astype(int)
    fy, fx = (y - yi)[:, None], (x - xi)[None, :]
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    x1, y1 = (xi + 1) % nx, (yi + 1) % ny
    a = g[yi][:, xi] * (1 - fx) + g[yi][:, x1] * fx
    b = g[y1][:, xi] * (1 - fx) + g[y1][:, x1] * fx
    return a * (1 - fy) + b * fy

def normal_from_height(hgt, strength):
    dx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * strength
    dy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * strength
    n = np.dstack([-dx, -dy, np.ones_like(dx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * .5 + .5

def blur(a, r):
    for ax in (0, 1):
        c = np.cumsum(np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in range(2)], mode="edge"), axis=ax, dtype=np.float64)
        n = a.shape[ax]
        a = ((np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis=ax) - np.take(c, range(0, n), axis=ax)) / (2 * r + 1)).astype(np.float32)
    return a

def tint(a, color, keep=.55):
    """recolour a diffuse map but keep its fold/detail luminance"""
    lum = a[..., :3] @ np.array([.3, .59, .11], np.float32)
    m = lum[a[..., 3] > .5].mean() if (a[..., 3] > .5).any() else lum.mean()
    f = 1 - keep + keep * lum / max(m, .03)
    out = a.copy()
    out[..., :3] = np.clip(f[..., None] * np.array(color, np.float32), 0, 1)
    return out

def material(name, img=None, color=(1, 1, 1), rough=.6, normal=None, nstrength=1.0, metal=0.0, cut=None, double=False, emit=0.0, blend=False, rough_img=None):
    old = bpy.data.materials.get(name)
    if old:
        return old
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Base Color"].default_value = (*[c ** 2.2 for c in color], 1)
    if emit:
        b.inputs["Emission Color"].default_value = (*[c ** 2.2 for c in color], 1)
        b.inputs["Emission Strength"].default_value = emit
    if img:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = img
        nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
        if blend:
            nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
        if cut is not None:
            gt = nt.nodes.new("ShaderNodeMath")
            gt.operation = "GREATER_THAN"
            gt.inputs[1].default_value = cut
            nt.links.new(t.outputs["Alpha"], gt.inputs[0])
            nt.links.new(gt.outputs[0], b.inputs["Alpha"])
    if rough_img:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = rough_img
        nt.links.new(t.outputs["Color"], b.inputs["Roughness"])
    if normal:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = normal
        n = nt.nodes.new("ShaderNodeNormalMap")
        n.inputs["Strength"].default_value = nstrength
        nt.links.new(t.outputs["Color"], n.inputs["Color"])
        nt.links.new(n.outputs["Normal"], b.inputs["Normal"])
    m.use_backface_culling = not double
    return m

def set_mat(o, m):
    o.data.materials.clear()
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.material_index = 0

def cloth_mat(name, color, rough=.8, scale=2, wrinkle=.6, seed=1):
    """woven/leather-like generated maps, for the pieces we model ourselves"""
    s = 512
    fine = noise(s, s, scale, seed)
    mid = noise(s, s, 14, seed + 1)
    big = noise(s, s, 70, seed + 2)
    col = np.array(color, np.float32) * (.86 + .1 * fine + .1 * mid + .12 * big - .04)[..., None]
    # hanging folds (stretched down v) and short creases across them
    yy, xx = np.mgrid[0:s, 0:s]
    bend = ((noise(s, s, 128, seed + 6) - .5) * 70).astype(int)  # folds wander, never ruled lines
    fold = noise(8, s, 40, seed + 3)[0][(xx + bend) % s]
    crease = noise(8, s, 28, seed + 4)[0][(yy + bend) % s] * np.clip(noise(s, s, 100, seed + 7) * 3 - 1.3, 0, 1)
    col *= (.9 + .2 * fold)[..., None]  # rubbed ridges, dirt in the troughs
    hgt = fine * .7 + mid * .9 + big * wrinkle * 2 + fold * wrinkle * 6 + crease * crease * wrinkle * 2.5
    # uneven sheen: worn and wet patches against dry weave. One flat value reads as vinyl.
    rgh = np.clip(rough + (noise(s, s, 90, seed + 5) - .5) * .42 + (.5 - fold) * .16 + (fine - .5) * .14, .2, 1)
    return material(name, save_img(name, col), rough=rough, normal=save_img(name + "_n", normal_from_height(hgt, .7), data=True), double=True,
                    rough_img=save_img(name + "_r", np.dstack([rgh] * 3), data=True))

# ------------------------------------------------------------------ mesh helpers
def co_of(o):
    a = np.empty(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get("co", a)
    return a.reshape(-1, 3)

def group_weights(o, pred):
    ids = {g.index for g in o.vertex_groups if pred(g.name)}
    return np.array([sum(g.weight for g in v.groups if g.group in ids) for v in o.data.vertices])

ARM = lambda n: n.startswith(("upperarm", "lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky"))
HAND = lambda n: n.startswith(("hand", "thumb", "index", "middle", "ring", "pinky"))

def delete_verts(o, mask):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(mask)[0]], context="VERTS")
    bm.to_mesh(o.data)
    bm.free()

def delete_faces(o, pred):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if pred(f)], context="FACES")
    bm.to_mesh(o.data)
    bm.free()

def new_obj(name, verts, faces, rig, uvs=None, weights=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    uv = me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        p.use_smooth = True
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index
            uv.data[li].uv = uvs[vi] if uvs else (verts[vi][0] * 4, verts[vi][2] * 4)
    if weights:
        for vi, w in enumerate(weights):
            for bone, val in w.items():
                g = o.vertex_groups.get(bone) or o.vertex_groups.new(name=bone)
                g.add([vi], val, "REPLACE")
    bind(o, rig)
    return o

def bind(o, rig):
    o.parent = rig
    if not any(m.type == "ARMATURE" for m in o.modifiers):
        o.modifiers.new("Armature", "ARMATURE").object = rig

def nearest_weights(src, pts):
    kd = KDTree(len(src.data.vertices))
    for v in src.data.vertices:
        kd.insert(v.co, v.index)
    kd.balance()
    names = [g.name for g in src.vertex_groups]
    out = []
    for p in pts:
        v = src.data.vertices[kd.find(V(p))[1]]
        out.append({names[g.group]: g.weight for g in v.groups if g.weight > .01})
    return out

def shell(name, src, keep, offset, rig, smooth=0):
    """copy the faces of src whose verts are all in keep, pushed out along normals (keeps weights/uv)"""
    o = src.copy()
    o.data = src.data.copy()
    o.name = o.data.name = name
    bpy.context.scene.collection.objects.link(o)
    delete_verts(o, ~keep)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for _ in range(smooth):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * offset
    bm.to_mesh(o.data)
    bm.free()
    bind(o, rig)
    return o

def decimate(o, ratio, protect=None):
    bpy.context.view_layer.objects.active = o
    md = o.modifiers.new("dec", "DECIMATE")
    md.ratio = ratio
    md.use_collapse_triangulate = True
    if protect is not None:
        g = o.vertex_groups.new(name="_thin")
        for i in np.nonzero(~protect)[0]:
            g.add([int(i)], 1.0, "REPLACE")
        md.vertex_group = "_thin"
    while o.modifiers[0] != md:
        bpy.ops.object.modifier_move_up(modifier=md.name)
    bpy.ops.object.modifier_apply(modifier=md.name)
    if protect is not None:
        o.vertex_groups.remove(o.vertex_groups["_thin"])

def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)

def surface(o, delta=None):
    co = co_of(o)
    polys = [list(p.vertices) for p in o.data.polygons]
    return BVHTree.FromPolygons([V(c) for c in co], polys), co, polys

def add_shapes(o, deltas, src=None):
    """deltas: name -> (N,3). src=(bvh,co,polys) interpolates from the pre-decimation surface."""
    if not deltas:
        return
    if src:
        bvh, sco, polys = src
        maps = []
        for v in o.data.vertices:
            loc, _, fi, _ = bvh.find_nearest(v.co)
            ids = polys[fi]
            maps.append((ids, poly_3d_calc([V(sco[i]) for i in ids], loc)))
        deltas = {k: np.array([sum((d[i] * w for i, w in zip(ids, ws)), np.zeros(3)) for ids, ws in maps]) for k, d in deltas.items()}
    live = {k: d for k, d in deltas.items() if np.abs(d).max() > 4e-4}
    if not live:
        return
    o.shape_key_add(name="Basis", from_mix=False)
    co = co_of(o)
    for k, d in live.items():
        sk = o.shape_key_add(name=k, from_mix=False)
        sk.data.foreach_set("co", (co + d).astype(np.float32).ravel())
        sk.value = 0

# ------------------------------------------------------------------ MPFB
def read_target(path, n):
    d = np.zeros((n, 3))
    for line in open(path):
        p = line.split()
        if len(p) == 4 and p[0].isdigit() and int(p[0]) < n:
            x, y, z = map(float, p[1:])
            d[int(p[0])] = (x * .1, -z * .1, y * .1)
    return d

def mhclo_map(path, n_base):
    idx, w, inside = [], [], False
    for line in open(path, encoding="utf-8", errors="ignore"):
        p = line.split()
        if not p:
            continue
        if p[0] == "verts":
            inside = True
            continue
        if not inside:
            continue
        if len(p) == 1 and p[0].isdigit():
            idx.append((int(p[0]),) * 3)
            w.append((1, 0, 0))
        elif len(p) >= 6 and p[0].isdigit():
            idx.append(tuple(map(int, p[:3])))
            w.append(tuple(map(float, p[3:6])))
        else:
            break
    return np.array(idx), np.array(w)

ASSETS = {}
def add_asset(bm_, kind, folder, name, atype):
    path = os.path.join(SYS, folder, name, name + ".mhclo")
    o = HumanService.add_mhclo_asset(path, bm_, asset_type=atype, subdiv_levels=0, set_up_rigging=True)
    o.name = o.data.name = kind
    for md in list(o.modifiers):
        if md.type != "ARMATURE":
            o.modifiers.remove(md)
    ASSETS[kind] = (o, path, name, folder)
    return o

def make_human(spec):
    macro = TargetService.get_default_macro_info_dict()
    macro.update(spec.get("macro", {}))
    base = HumanService.create_human(macro_detail_dict=macro, feet_on_ground=True)
    TargetService.bake_targets(base)
    rig = HumanService.add_builtin_rig(base, "game_engine")
    return base, rig

def add_eye_bones(rig, eyes):
    co = co_of(eyes)
    centers = {"eye_L": co[co[:, 0] > 0].mean(0), "eye_R": co[co[:, 0] < 0].mean(0)}
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    eb = rig.data.edit_bones
    for n, c in centers.items():
        b = eb.new(n)
        b.head = V(c)
        b.tail = V(c) + V((0, -.03, 0))
        b.parent = eb["head"]
    bpy.ops.object.mode_set(mode="OBJECT")
    return centers

def split_eyes(eyes, rig, mat):
    out = []
    for n, sign in (("eye_L", 1), ("eye_R", -1)):
        o = eyes.copy()
        o.data = eyes.data.copy()
        o.name = o.data.name = n + "_mesh"
        bpy.context.scene.collection.objects.link(o)
        delete_verts(o, co_of(o)[:, 0] * sign < 0)
        o.vertex_groups.clear()
        o.vertex_groups.new(name=n).add(range(len(o.data.vertices)), 1.0, "REPLACE")
        set_mat(o, mat)
        out.append(o)
    bpy.data.objects.remove(eyes)
    return out

# ------------------------------------------------------------------ garments modelled here
def angle_radius(pts, z, ang_n, band, cx, cy):
    """max horizontal radius per angle sector of the points near height z"""
    r = np.zeros(ang_n)
    sel = pts[np.abs(pts[:, 2] - z) < band]
    for p in sel:
        dx, dy = p[0] - cx, p[1] - cy
        a = int((math.atan2(dx, -dy) % (2 * math.pi)) / (2 * math.pi) * ang_n) % ang_n
        r[a] = max(r[a], math.hypot(dx, dy))
    for _ in range(2):  # fill holes + round out
        r = np.maximum(r, (np.roll(r, 1) + np.roll(r, -1)) / 2)
        r = np.maximum(r, (np.roll(r, 2) + np.roll(r, -2)) / 2)
    return r

def tube(name, rows, rig, weights_fn, cx, cy, gap=0.0, uvscale=3.0):
    """rows: list of (z, radius_per_angle). angle 0 is the front (-Y). gap = half-width (rad) of front opening"""
    n = len(rows[0][1])
    verts, uvs, faces = [], [], []
    for z, r in rows:
        for i in range(n + 1):
            a = gap + (2 * math.pi - 2 * gap) * i / n
            k = a / (2 * math.pi) * n
            rr = r[int(k) % n] * (1 - k % 1) + r[(int(k) + 1) % n] * (k % 1)
            verts.append((cx + math.sin(a) * rr, cy - math.cos(a) * rr, z))
            uvs.append((i / n * uvscale * .9, z * uvscale))
    for j in range(len(rows) - 1):
        for i in range(n):
            a = j * (n + 1) + i
            faces.append((a, a + n + 1, a + n + 2, a + 1))
    return new_obj(name, verts, faces, rig, uvs, [weights_fn(v) for v in verts])

def torso_points(objs):
    pts = []
    for o in objs:
        arm = group_weights(o, ARM)
        pts.append(co_of(o)[arm < .25])
    return np.vstack(pts)

def add_skirt_bones(rig, cy):
    """four coat panels hung at hip height; the clips drive them (see coat_follow)"""
    z = rig.data.bones["thigh_l"].head_local.z
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    eb = rig.data.edit_bones
    for fb, y in (("f", cy - .06), ("b", cy + .03)):
        for s, x in (("l", .09), ("r", -.09)):
            b = eb.new(f"skirt_{fb}_{s}")
            b.head, b.tail = V((x, y, z)), V((x, y, z - .3))
            b.parent = eb["pelvis"]
    bpy.ops.object.mode_set(mode="OBJECT")

def skirt(name, srcs, rig, z_top, z_bot, flare, gap, mat, pad=.014):
    pts = torso_points(srcs)
    cy = float(pts[np.abs(pts[:, 2] - z_top) < .05][:, 1].mean())
    n, nz, rows, prev = 40, 12, [], None
    for j in range(nz + 1):
        t = j / nz
        z = z_top + (z_bot - z_top) * t
        r = angle_radius(pts, z, n, .04, 0, cy) + .009 + (pad - .009) * min(t * 4, 1)
        if prev is not None:
            r = np.maximum(r, prev + flare / nz)
        prev = r
        a = np.arange(n) * 2 * math.pi / n
        fold = .016 * t ** .7 * (np.sin(a * 7 + 1.3) * .6 + np.sin(a * 11 + .4 + t) * .4 + np.sin(a * 4 + 2.6) * .5)
        rows.append((z, r + fold))
    hem = rows[-1][1]
    rows += [(z_bot - .004, hem - .006), (z_bot + .022, hem - .013)]  # turned hem
    if rig.get("film"):
        add_skirt_bones(rig, cy)
    def w(v):
        if not rig.get("film"):  # game bodies: the shared bone set only
            t = min(max((z_top - v[2]) / (z_top - z_bot) * 1.6 - .1, 0), 1)
            t = t * t * (3 - 2 * t) * .82
            l = min(max(.5 + v[0] / .14, 0), 1)
            return {"pelvis": 1 - t, "thigh_l": t * l, "thigh_r": t * (1 - l)}
        t = min(max((z_top - v[2]) / (z_top - z_bot) * 2.0 - .1, 0), 1)
        t = t * t * (3 - 2 * t)
        l = min(max(.5 + v[0] / .24, 0), 1)
        f = min(max(.5 - (v[1] - cy) / .14, 0), 1)
        near = {k: x for k, x in nearest_weights(srcs[0], [v])[0].items() if k == "pelvis" or k.startswith("spine")}
        total = sum(near.values())
        top = {k: x / total for k, x in near.items()} if total else {"pelvis": 1.0}
        out = {k: x * (1 - t) for k, x in top.items()}
        out.update({"skirt_f_l": t * l * f, "skirt_f_r": t * (1 - l) * f,
                    "skirt_b_l": t * l * (1 - f), "skirt_b_r": t * (1 - l) * (1 - f)})
        return out
    o = tube(name, rows, rig, w, 0, cy, gap)
    set_mat(o, mat)
    return o, cy

def band(name, srcs, rig, z, height, mat, pad=.008, gap=0.0, lift=0.0):
    pts = torso_points(srcs)
    cy = float(pts[np.abs(pts[:, 2] - z) < .05][:, 1].mean())
    r = angle_radius(pts, z, 40, height, 0, cy) + pad
    rows = [(z - height / 2, r), (z, r + .002 + lift / 2), (z + height / 2, r + lift)]
    src = srcs[0]
    ws = {}
    o = tube(name, rows, rig, lambda v: {}, 0, cy, gap)
    for i, w in enumerate(nearest_weights(src, [v.co for v in o.data.vertices])):
        for b, val in w.items():
            (o.vertex_groups.get(b) or o.vertex_groups.new(name=b)).add([i], val, "REPLACE")
    set_mat(o, mat)
    return o

def limb_tube(name, targets, rig, bone, rows, mat, reach=.11, n=24):
    """conforming tube round a limb. rows: (t along bone, clearance). The outermost layer wins."""
    b = rig.data.bones[bone]
    a, d = b.head_local, b.tail_local - b.head_local
    ax = d.normalized()
    u = ax.orthogonal().normalized()
    w = ax.cross(u)
    bvhs = [surface(o)[0] for o in targets]
    verts, faces, prev = [], [], [.04] * n
    for t, pad in rows:
        c = a + d * t
        rad = []
        for i in range(n):
            dr = u * math.cos(i / n * 2 * math.pi) + w * math.sin(i / n * 2 * math.pi)
            far = 0
            for bvh in bvhs:
                o0, gone = c.copy(), 0
                while gone < reach:
                    hit = bvh.ray_cast(o0, dr, reach - gone)
                    if hit[0] is None:
                        break
                    gone += hit[3] + 1e-4
                    far = max(far, gone)
                    o0 = c + dr * gone
            rad.append(far or prev[i])
        prev = rad
        rad = [(rad[i - 1] + 2 * rad[i] + rad[(i + 1) % n]) / 4 for i in range(n)]
        for i in range(n):
            dr = u * math.cos(i / n * 2 * math.pi) + w * math.sin(i / n * 2 * math.pi)
            verts.append(c + dr * (rad[i] + pad))
    for j in range(len(rows) - 1):
        for i in range(n):
            faces.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    o = new_obj(name, verts, faces, rig, uvs=[((i % n) / n, (i // n) * .12) for i in range(len(verts))], weights=nearest_weights(targets[0], verts))
    set_mat(o, mat)
    return o

def cap(rig, head_pts, hair, z_brow, mat_crown, mat_band, mat_visor, mat_badge):
    z0 = z_brow + .032
    cy = float(head_pts[np.abs(head_pts[:, 2] - z0) < .02][:, 1].mean())
    n = 32
    pts = head_pts if hair is None else np.vstack([head_pts, co_of(hair)])
    r = angle_radius(head_pts, z0, n, .022, 0, cy) + .008
    for _ in range(4):
        r = (np.roll(r, 1) + r + np.roll(r, -1)) / 3
    ztop = max(float(head_pts[:, 2].max()) + .016, z0 + .08)
    front = np.cos(np.arange(n) * 2 * math.pi / n)  # +1 front
    w = lambda v: {"head": 1.0}
    b = tube("cap_band", [(z0, r), (z0 + .036, r + .002)], rig, w, 0, cy)
    set_mat(b, mat_band)
    top = r + .03 + .008 * front
    crown = tube("cap_crown", [(z0 + .036, r + .002), (ztop - .012, top), (ztop + .006, top - .012), (ztop + .012, r * .55), (ztop + .014, r * .02)], rig, w, 0, cy)
    set_mat(crown, mat_crown)
    for v in crown.data.vertices:  # german/soviet style: front rides higher than the back
        if v.co.z > z0 + .05:
            v.co.z += (-(v.co.y - cy)) * .12
    verts, faces = [], []
    m = 16
    for i in range(m + 1):
        a = -1.15 + 2.3 * i / m
        rr = r[int(round(a / (2 * math.pi) * n)) % n]
        ext = .058 * math.cos(a / 1.15 * math.pi / 2) ** .6
        verts.append((math.sin(a) * rr, cy - math.cos(a) * rr, z0 + .004))
        verts.append((math.sin(a) * (rr + ext * .7), cy - math.cos(a) * (rr + ext), z0 - .012))
    for i in range(m):
        k = i * 2
        faces.append((k, k + 1, k + 3, k + 2))
    vis = new_obj("cap_visor", verts, faces, rig, weights=[{"head": 1.0}] * len(verts))
    set_mat(vis, mat_visor)
    yf = cy - r[0] - .006
    zb = z0 + .048
    badge = new_obj("cap_badge", [(0, yf - .006, zb + .018), (-.012, yf, zb), (0, yf - .006, zb - .016), (.012, yf, zb)], [(0, 1, 2, 3)], rig, weights=[{"head": 1.0}] * 4)
    set_mat(badge, mat_badge)
    if hair is not None:
        delete_faces(hair, lambda f: f.calc_center_median().z > z0 + .006)
    return [b, crown, vis, badge]

def button(name, rig, pos, mat, src, r=.012):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
    verts = [V((v.co.x, v.co.y * .45, v.co.z)) + V(pos) for v in bm.verts]
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    o = new_obj(name, verts, faces, rig, weights=nearest_weights(src, [V(pos)] * len(verts)))
    set_mat(o, mat)
    return o

# ------------------------------------------------------------------ posing
def qx(d): return Quaternion((1, 0, 0), math.radians(d))
def qy(d): return Quaternion((0, 1, 0), math.radians(d))
def qz(d): return Quaternion((0, 0, 1), math.radians(d))

class Pose:
    """rotations are expressed in armature axes, relative to the posed parent. Character faces -Y, left = +X"""
    def __init__(self, rig):
        self.rig = rig
        self.rel = {}
        self.loc = {}
        self.scale = {}

    def world(self, name):
        b = self.rig.data.bones[name]
        q = Quaternion()
        chain = []
        while b:
            chain.append(b.name)
            b = b.parent
        for n in reversed(chain):
            q = q @ self.rel.get(n, Quaternion())
        return q

    def rot(self, name, q):
        self.rel[name] = q @ self.rel.get(name, Quaternion())

    def point(self, name, direction):
        b = self.rig.data.bones[name]
        rest = (b.tail_local - b.head_local).normalized()
        parent = self.world(b.parent.name) if b.parent else Quaternion()
        self.rel[name] = Quaternion()
        cur = parent @ rest
        self.rel[name] = parent.inverted() @ cur.rotation_difference(V(direction).normalized()) @ parent

    def palm_normal(self, s):
        B = self.rig.data.bones
        hand = B["hand_" + s]
        d = B["middle_01_" + s].head_local - hand.head_local
        across = B["index_01_" + s].head_local - B["pinky_01_" + s].head_local
        n = d.cross(across).normalized()
        return -n if s == "l" and n.z > 0 or s == "r" and n.z > 0 else n

    def twist_palm(self, s, target):
        """roll forearm+hand about their own axis so the palm faces target"""
        hand = "hand_" + s
        for name, frac in (("lowerarm_" + s, .5), (hand, 1.0)):
            b = self.rig.data.bones[name]
            axis = (self.world(name) @ (b.tail_local - b.head_local)).normalized()
            n = self.world(hand) @ self.palm_normal(s)
            n = (n - axis * n.dot(axis)).normalized()
            t = V(target) - axis * V(target).dot(axis)
            t.normalize()
            ang = math.atan2(axis.dot(n.cross(t)), n.dot(t)) * frac
            parent = self.world(b.parent.name)
            self.rel[name] = parent.inverted() @ Quaternion(axis, ang) @ parent @ self.rel.get(name, Quaternion())

    def curl(self, s, amount, thumb=.5):
        B = self.rig.data.bones
        n = self.palm_normal(s)
        for f, k in (("thumb", thumb), ("index", .7), ("middle", .9), ("ring", 1.05), ("pinky", 1.2)):
            for i in (1, 2, 3):
                b = B[f"{f}_0{i}_{s}"]
                axis = (b.tail_local - b.head_local).cross(n).normalized()
                self.rel[b.name] = Quaternion(axis, math.radians(amount * k * (.8 if i == 1 else 1)))

    def apply(self, frame=None):
        for pb in self.rig.pose.bones:
            r = pb.bone.matrix_local.to_quaternion()
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = r.inverted() @ self.rel.get(pb.name, Quaternion()) @ r
            pb.location = r.inverted() @ V(self.loc.get(pb.name, (0, 0, 0)))
            pb.scale = self.scale.get(pb.name, (1, 1, 1))  # bone space: y runs along the bone
            if frame is not None:
                pb.keyframe_insert("rotation_quaternion", frame=frame)
                if pb.name == "pelvis" or pb.name.startswith("skirt_"):
                    pb.keyframe_insert("location", frame=frame)
                if pb.name.startswith("skirt_f"):
                    pb.keyframe_insert("scale", frame=frame)

def arms_down(p, swing_l=0, swing_r=0, elbow=12, out=.13):
    out += p.rig.get("coat", 0)
    for s, sx, sw in (("l", 1, swing_l), ("r", -1, swing_r)):
        p.point("upperarm_" + s, qx(sw) @ V((sx * out, .03, -1)))
        p.point("lowerarm_" + s, qx(sw - elbow - max(-sw, 0) * .6) @ V((sx * out * .55, -.02, -1)))
        p.point("hand_" + s, qx(sw - elbow - 2) @ V((sx * .03, -.04, -1)))
        p.twist_palm(s, (-sx, .15, 0))
        p.curl(s, 28, .4)

def clip_idle(p, t):
    w = 2 * math.pi * t
    br = math.sin(w * 2)  # two breaths per 6s loop
    sway = math.sin(w)
    p.loc["pelvis"] = (.014 * sway, 0, -.004 - .002 * abs(sway))
    p.rot("pelvis", qy(1.4 * sway))
    p.rot("spine_01", qy(-1.1 * sway))
    p.rot("spine_02", qx(1.0 * br))
    p.rot("spine_03", qx(-1.6 * br) @ qy(-.6 * sway))
    p.rot("neck_01", qx(.7 * br))
    p.rot("head", qz(2.5 * math.sin(w + 1)) @ qx(1.0 * math.sin(w * 2 + 2)))
    for s, sx in (("l", 1), ("r", -1)):
        p.rot("clavicle_" + s, qy(-sx * 1.2 * br))
        p.rot("thigh_" + s, qy(-1.4 * sway))
    arms_down(p, 1.2 * br, 1.2 * br, 12 + br)
    p.rot("thigh_r", qx(-4)); p.rot("calf_r", qx(8)); p.rot("foot_r", qx(-4))

def legs(p, t, swing, knee_swing, knee_stance, bias=0):
    for s, ph in (("l", t), ("r", t + .5)):
        w = 2 * math.pi * ph
        th = -swing * math.cos(w) + bias
        sw = max(0, -math.sin(w)) ** 1.3
        kn = knee_stance + knee_swing * sw + knee_stance * 1.5 * max(0, math.sin(2 * w)) * (math.sin(w) > 0)
        p.rot("thigh_" + s, qx(th))
        p.rot("calf_" + s, qx(kn))
        p.rot("foot_" + s, qx(-(th + kn) * .75 + 8 * sw))

def clip_walk(p, t):
    w = 2 * math.pi * t
    legs(p, t, 24, 56, 6)
    p.loc["pelvis"] = (.018 * math.sin(w), 0, -.032 - .022 * math.cos(2 * w))
    p.rot("pelvis", qz(5 * math.cos(w)) @ qy(3 * math.sin(w)))
    p.rot("spine_01", qx(3) @ qy(-2.5 * math.sin(w)) @ qz(-6 * math.cos(w)))
    p.rot("spine_03", qz(-5 * math.cos(w)))
    p.rot("neck_01", qz(3 * math.cos(w)))
    p.rot("head", qz(2 * math.cos(w)) @ qx(-2 + .8 * math.cos(2 * w)))
    c = math.cos(w)
    arms_down(p, 16 * c, -16 * c, 16, .12)

def clip_run(p, t):
    w = 2 * math.pi * t
    legs(p, t, 38, 95, 16, -8)
    p.loc["pelvis"] = (.012 * math.sin(w), 0, -.05 + .04 * abs(math.sin(2 * w)))
    p.rot("pelvis", qz(8 * math.cos(w)))
    p.rot("spine_01", qx(11) @ qz(-10 * math.cos(w)))
    p.rot("spine_03", qx(4) @ qz(-7 * math.cos(w)))
    p.rot("head", qx(-11) @ qz(5 * math.cos(w)))
    c = math.cos(w)
    for s, sx, sw in (("l", 1, 38 * c), ("r", -1, -38 * c)):
        p.point("upperarm_" + s, qx(sw + 8) @ V((sx * .2, .05, -1)))
        p.point("lowerarm_" + s, qx(sw - 80) @ V((sx * .02, -.05, -1)))
        p.point("hand_" + s, qx(sw - 82) @ V((-sx * .05, -.05, -1)))
        p.twist_palm(s, (-sx, 0, 0))
        p.curl(s, 45, .5)

def clip_aim(p, t):
    br = math.sin(2 * math.pi * t)
    p.loc["pelvis"] = (0, 0, -.035)
    p.rot("pelvis", qz(18))
    p.rot("spine_01", qx(4 + .5 * br))
    p.rot("spine_02", qz(10))
    p.rot("neck_01", qz(-14))
    p.rot("head", qz(-13) @ qx(7) @ qy(-6))
    p.rot("thigh_l", qx(-20)); p.rot("calf_l", qx(20)); p.rot("foot_l", qx(0) @ qz(-18))
    p.rot("thigh_r", qx(8)); p.rot("calf_r", qx(10)); p.rot("foot_r", qx(-18) @ qz(-10))
    p.point("upperarm_r", (-.55, -.15 + .01 * br, -.78))
    p.point("lowerarm_r", (.50, -.82, .28 + .01 * br))
    p.point("hand_r", (.35, -.93, .1))
    p.point("upperarm_l", (-.02, -.78, -.62 + .01 * br))
    p.point("lowerarm_l", (-.55, -.70, .45))
    p.point("hand_l", (-.75, -.65, .1))
    p.twist_palm("r", (.9, 0, -.2))
    p.twist_palm("l", (-.2, .1, .95))
    p.curl("r", 48, .4)
    p.curl("l", 28, .3)

# ---- still-ish poses (6 s breathing loops). Rotations only plus a pelvis drop: no IK.
def breathe(p, t, lean=0.0, nod=0.0):
    br = math.sin(4 * math.pi * t)
    sway = math.sin(2 * math.pi * t)
    p.rot("spine_01", qx(lean * .4) @ qy(.4 * sway))
    p.rot("spine_02", qx(lean * .35 + 1.0 * br))
    p.rot("spine_03", qx(lean * .25 - 1.5 * br))
    p.rot("neck_01", qx(nod * .35 + .6 * br))
    p.rot("head", qx(nod * .65 + .8 * math.sin(2 * math.pi * t + 2)) @ qz(1.5 * sway))
    for s, sx in (("l", 1), ("r", -1)):
        p.rot("clavicle_" + s, qy(-sx * 1.1 * br))
    return br

def arm(p, s, upper, lower, hand, palm, curl, thumb=.4):
    """directions for the LEFT arm (x mirrored for the right)"""
    sx = 1 if s == "l" else -1
    pad = p.rig.get("coat", 0) if lower[2] <= -.9 else 0  # hanging arm: clear the coat
    upper, lower = (upper[0] + pad, upper[1], upper[2]), (lower[0] + pad * .4, lower[1], lower[2])
    for bone, d in (("upperarm_", upper), ("lowerarm_", lower), ("hand_", hand)):
        p.point(bone + s, (sx * d[0], d[1], d[2]))
    p.twist_palm(s, (sx * palm[0], palm[1], palm[2]))
    p.curl(s, curl, thumb)

def thigh_len(p):
    b = p.rig.data.bones
    return (b["calf_l"].head_local - b["thigh_l"].head_local).length

def clip_sit(p, t):
    """hips over the origin, feet forward; seat top = calf length + ankle (about .47 m)"""
    p.loc["pelvis"] = (0, 0, -thigh_len(p) + .015)
    breathe(p, t, 4, 6)
    for s, sx in (("l", 1), ("r", -1)):
        p.rot("thigh_" + s, qz(sx * 6) @ qx(-87))
        p.rot("calf_" + s, qx(84 if s == "l" else 90))
        p.rot("foot_" + s, qx(3 if s == "l" else -3))
        arm(p, s, (.16, -.2, -1), (-.14, -1, -.29), (-.12, -1, -.12), (0, 0, -1), 16, .15)

def clip_hold(p, t):
    """lantern at the chest in two hands: its base sits between hand_l and hand_r"""
    br = breathe(p, t, 2, 14)
    p.rot("thigh_r", qx(-3)); p.rot("calf_r", qx(6)); p.rot("foot_r", qx(-3))
    for s in "lr":
        arm(p, s, (.24, -.2, -.95), (-.2, -.92, .28 + .008 * br), (-.16, -.98, .04), (-.8, 0, .6), 30, .2)

def clip_bowed(p, t):
    breathe(p, t, 20, 46)
    p.loc["pelvis"] = (0, .025, -.012)
    for s in "lr":
        arm(p, s, (.1, -.1, -1), (.03, -.2, -1), (0, -.16, -1), (-1, .2, 0), 30)

def clip_rail(p, t):
    """right hand out, closed on a rail about 1.05 m up and .45 m ahead"""
    br = breathe(p, t, 7, 4)
    p.loc["pelvis"] = (0, -.02, -.01)
    p.rot("thigh_l", qx(-10)); p.rot("calf_l", qx(9)); p.rot("foot_l", qx(1))
    p.rot("thigh_r", qx(6)); p.rot("calf_r", qx(3)); p.rot("foot_r", qx(-9))
    arm(p, "r", (.14, -.62, -.77), (0, -.96, -.28 + .006 * br), (-.04, -1, -.06), (0, 0, -1), 72, .12)
    arm(p, "l", (.14, .03, -1), (.07, -.16, -1), (.03, -.1, -1), (-1, .15, 0), 28)

def clip_kneel(p, t):
    """right knee on the floor, left foot planted ahead, forearm resting on the left knee"""
    b = p.rig.data.bones
    p.loc["pelvis"] = (0, 0, thigh_len(p) + .065 - b["thigh_l"].head_local.z)
    breathe(p, t, 8, 12)
    p.rot("thigh_l", qz(5) @ qx(-86)); p.rot("calf_l", qx(87)); p.rot("foot_l", qx(-1))
    p.rot("thigh_r", qx(4)); p.rot("calf_r", qx(86)); p.rot("foot_r", qx(10)); p.rot("ball_r", qx(-55))
    arm(p, "l", (.1, -.45, -.89), (-.35, -.88, -.3), (-.45, -.8, -.4), (0, 0, -1), 24)
    arm(p, "r", (.14, -.05, -1), (.05, -.2, -1), (0, -.14, -1), (-1, .2, 0), 30)

COAT = {"sit": ((.97, .96), (.97, .96)), "kneel": ((.95, .5), (.8, .8))}  # (left f,b), (right f,b)
GATHER = {"sit": (.74, .74), "kneel": (.74, 1)}  # front panels ride up short on a bent thigh instead of jutting past the knee

def coat_follow(p, clip):
    if "skirt_f_l" not in p.rig.data.bones:
        return
    for s, (f, b) in zip("lr", COAT.get(clip, ((.85, .55), (.85, .55)))):
        th = p.rel.get("thigh_" + s, Quaternion())
        p.rel["skirt_f_" + s] = Quaternion().slerp(th, f)
        p.rel["skirt_b_" + s] = Quaternion().slerp(th, b)
        # sitting: the lap settles on the thighs, the tail is sat on rather than hanging through the seat
        p.loc["skirt_f_" + s] = (0, 0, -.035 if clip == "sit" else 0)
        p.loc["skirt_b_" + s] = (0, 0, .1 if clip == "sit" else 0)
        p.scale["skirt_f_" + s] = (1, GATHER.get(clip, (1, 1))["lr".index(s)], 1)

def animate(rig):
    ad = rig.animation_data_create()
    for name, fn, frames, step in (("idle", clip_idle, 180, 6), ("walk", clip_walk, 32, 2), ("run", clip_run, 22, 1), ("aim", clip_aim, 90, 9),
                                    ("sit", clip_sit, 180, 12), ("hold", clip_hold, 180, 12), ("bowed", clip_bowed, 180, 12), ("rail", clip_rail, 180, 12), ("kneel", clip_kneel, 180, 12)):
        act = bpy.data.actions.new(name)
        ad.action = act
        for f in list(range(0, frames, step)) + [frames]:
            p = Pose(rig)
            fn(p, (f % frames) / frames)
            coat_follow(p, name)
            p.apply(frame=f)
        tr = ad.nla_tracks.new()
        tr.name = name
        tr.strips.new(name, 0, act)
        ad.action = None
        tr.mute = True
    for tr in ad.nla_tracks:
        tr.mute = False
    Pose(rig).apply()

# ------------------------------------------------------------------ build
def export(name, rig, anims=True):
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    for o in bpy.context.scene.objects:
        if o.type == "MESH":
            o.select_set(True)
    path = os.path.join(OUT, name + ".glb")
    bpy.context.scene.render.fps = 30
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True,
                              export_animations=anims, export_animation_mode="NLA_TRACKS", export_morph=True,
                              export_morph_normal=True, export_image_format="AUTO", export_apply=False)
    ms = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    zs = np.concatenate([co_of(o)[:, 2] for o in ms])
    print("INFO", name, "tris", sum(tris(o) for o in ms), "height %.2f" % (zs.max() - zs.min()), "MB %.1f" % (os.path.getsize(path) / 1e6))
    print("PARTS", name, " ".join(f"{o.name}:{tris(o)}" for o in ms))
    print("MATS", name, " ".join(sorted({s.material.name for o in ms for s in o.material_slots})))
    print("BONES", " ".join(b.name for b in rig.data.bones))
    print("MORPHS", name, " ".join(sorted({k.name for o in ms if o.data.shape_keys for k in o.data.shape_keys.key_blocks[1:]})))

def reset():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for coll in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.images, bpy.data.actions):
        for d in list(coll):
            coll.remove(d)
    ASSETS.clear()

def skin_material(tag, spec, base, size=1024):
    folder = os.path.join(SYS, "skins", spec["skin"])
    png = [f for f in os.listdir(folder) if f.endswith(".png") and "diffuse" in f][0]
    a = pixels(os.path.join(folder, png), size)
    h, w = a.shape[:2]
    k_ = w // 1024
    rng = random.Random(7)
    if spec.get("freckles"):
        me = base.data
        uv = me.uv_layers.active.data
        eye = spec["_eye"]
        faces = []
        for p in me.polygons:
            c = p.center
            if c.y < eye[1] + .03 and eye[2] - .06 < c.z < eye[2] + .055 and abs(c.x) < .062 and not (abs(c.z - eye[2]) < .016 and abs(abs(c.x) - .031) < .022) and p.normal.y < -.2:
                weight = p.area * (3.0 if c.z < eye[2] - .008 else .8)  # cheeks and nose
                faces.append((p, weight))
        picks = rng.choices([f for f, _ in faces], [wt for _, wt in faces], k=650)
        col = np.array((.52, .27, .16), np.float32)
        for p in picks:
            r1, r2 = math.sqrt(rng.random()), rng.random()
            li = list(p.loop_indices)
            tri = [li[0], li[1], li[2]] if rng.random() < .5 or len(li) < 4 else [li[0], li[2], li[3]]
            u = uv[tri[0]].uv * (1 - r1) + uv[tri[1]].uv * (r1 * (1 - r2)) + uv[tri[2]].uv * (r1 * r2)
            px, py, rad = u.x * w, u.y * h, rng.uniform(.5, 1.2) * k_
            alpha = rng.uniform(.18, .45)
            for yy in range(int(py - rad - 1), int(py + rad + 2)):
                for xx in range(int(px - rad - 1), int(px + rad + 2)):
                    d = math.hypot(xx + .5 - px, yy + .5 - py)
                    k = alpha * max(0, min(1, rad + .5 - d))
                    if k and 0 <= xx < w and 0 <= yy < h:
                        a[yy, xx, :3] = a[yy, xx, :3] * (1 - k) + col * k
    if spec.get("skin_mul"):
        a[..., :3] *= np.array(spec["skin_mul"], np.float32)
    lum = a[..., :3] @ np.array([.3, .59, .11], np.float32)
    hgt = (lum - blur(lum, 4 * k_)) * 2.2 + noise(h, w, 2 * k_, 3) * .16 + noise(h, w, 5 * k_, 4) * .12
    nrm = save_img(tag + "_skin_n", normal_from_height(hgt, .9), data=True)
    return material("skin_" + tag, save_img(tag + "_skin", a[..., :3]), rough=spec.get("skin_rough", .55), normal=nrm, nstrength=.35)

def asset_texture(kind, key):
    o, path, name, folder = ASSETS[kind]
    d = os.path.dirname(path)
    mh = [f for f in os.listdir(d) if f.endswith(".mhmat")][0]
    for line in open(os.path.join(d, mh), encoding="utf-8", errors="ignore"):
        p = line.split()
        if len(p) > 1 and p[0] == key:
            f = os.path.join(d, p[1])
            return f if os.path.exists(f) else None

def alpha_mat(tag, kind, color, cut, rough, blend=False):
    a = pixels(asset_texture(kind, "diffuseTexture"))
    if color:
        a = tint(a, color, .8)
    return material(f"{kind}_{tag}", save_img(f"{tag}_{kind}", a, alpha=True), rough=rough, cut=cut, double=True, blend=blend)

def islands(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    seen, out = set(), []
    for v in bm.verts:
        if v.index in seen:
            continue
        stack, comp = [v], []
        seen.add(v.index)
        while stack:
            x = stack.pop()
            comp.append(x.index)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y.index not in seen:
                    seen.add(y.index)
                    stack.append(y)
        out.append(comp)
    bm.free()
    return out

def dress(tag, o, kind, colors, z_waist, rough):
    """one MakeHuman outfit -> separate upper/lower materials, retinted, chosen per island by height"""
    d = pixels(asset_texture(kind, "diffuseTexture"))
    nf = asset_texture(kind, "normalmapTexture")
    nrm = save_img(f"{tag}_{kind}_n", pixels(nf)[..., :3], data=True) if nf else None
    co = co_of(o)
    part = {}
    for comp in islands(o):
        z = co[comp, 2]
        k = "lower" if z.mean() < z_waist else "upper"
        for i in comp:
            part[i] = k
    o.data.materials.clear()
    for i, k in enumerate(("upper", "lower")):
        a = tint(d, colors[i], .5) if colors[i] else d
        m = material(f"{'jacket' if k == 'upper' else 'trousers'}_{tag}", save_img(f"{tag}_{kind}_{k}", a[..., :3]), rough=rough, normal=nrm, double=True)
        o.data.materials.append(m)
    for p in o.data.polygons:
        p.material_index = 1 if part[p.vertices[0]] == "lower" else 0

def build(name):
    reset()
    spec = SPECS[name]
    tag = spec.get("tag", name)
    base, rig = make_human(spec)
    n_base = len(base.data.vertices)
    female = spec["macro"].get("gender", .5) < .5

    add_asset(base, "eyes", "eyes", "high-poly", "Eyes") if os.path.isdir(os.path.join(SYS, "eyes", "high-poly")) else None
    add_asset(base, "lashes", "eyelashes", spec.get("lashes", "eyelashes02" if female else "eyelashes01"), "Eyelashes")
    add_asset(base, "brows", "eyebrows", spec.get("brows", "eyebrow001"), "Eyebrows")
    add_asset(base, "teeth", "teeth", "teeth_base", "Teeth")
    add_asset(base, "tongue", "tongue", "tongue01", "Tongue")
    if spec.get("hair"):
        add_asset(base, "hair", "hair", spec["hair"], "Hair")
    add_asset(base, "outfit", "clothes", spec["outfit"], "Clothes")
    add_asset(base, "shoes", "clothes", spec.get("shoes", "shoes03"), "Clothes")

    fu = {}
    def unit(n):
        if n not in fu:
            fu[n] = read_target(os.path.join(FU, n + ".target"), n_base)
        return fu[n]
    delta = {k: sum(unit(x if isinstance(x, str) else x[0]) * (1 if isinstance(x, str) else x[1]) for x in v) for k, v in {**MORPHS, **(ARKIT if spec.get("film") else {})}.items()}

    # per-proxy morph deltas via the mhclo barycentric map
    pdelta = {}
    for kind in ("lashes", "brows", "teeth", "tongue"):
        o, path, _, _ = ASSETS[kind]
        idx, w = mhclo_map(path, n_base)
        assert len(idx) == len(o.data.vertices), (kind, len(idx), len(o.data.vertices))
        pdelta[kind] = {k: (d[idx] * w[..., None]).sum(1) for k, d in delta.items()}

    # strip helpers and the skin hidden under clothes
    masks = [md.vertex_group for md in base.modifiers if md.type == "MASK" and md.vertex_group.lower().startswith("delete")]
    body = group_weights(base, lambda n: n == "body") > .5
    for mg in masks:
        body &= ~(group_weights(base, lambda n: n == mg) > .5)
    for md in list(base.modifiers):
        if md.type != "ARMATURE":
            base.modifiers.remove(md)
    oi = base.data.attributes.new("oi", "INT", "POINT")
    oi.data.foreach_set("value", np.arange(n_base, dtype=np.int32))
    delete_verts(base, ~body)
    base.name = base.data.name = "body"
    keepi = np.empty(len(base.data.vertices), np.int32)
    base.data.attributes["oi"].data.foreach_get("value", keepi)
    base.data.attributes.remove(base.data.attributes["oi"])
    for g in list(base.vertex_groups):
        if g.name not in rig.data.bones:
            base.vertex_groups.remove(g)
    bdelta = {k: d[keepi] for k, d in delta.items()}

    for kind in [k for k in ASSETS if k != "eyes"]:
        o = ASSETS[kind][0]
        for g in list(o.vertex_groups):
            if g.name not in rig.data.bones:
                o.vertex_groups.remove(g)
        bind(o, rig)

    eyes = ASSETS["eyes"][0]
    centers = add_eye_bones(rig, eyes)
    spec["_eye"] = (0, float(centers["eye_L"][1]), float(centers["eye_L"][2]))
    iris = os.path.join(SYS, "eyes", "materials", spec.get("eyes", "brownlight") + "_eye.png")
    ia = pixels(iris, 512)
    ia[..., :3] = (ia[..., :3] * .6 + (ia[..., :3] @ np.array([.3, .59, .11], np.float32))[..., None] * .4) * spec.get("iris_mul", .78)
    eye_m = material("eyes_" + tag, save_img(tag + "_eye", ia, alpha=True), rough=.08, cut=.3)

    skin = skin_material(tag, spec, base)
    set_mat(base, skin)
    for e in split_eyes(eyes, rig, eye_m):
        if tris(e) > spec.get("eye_tris", 420):
            decimate(e, spec.get("eye_tris", 420) / tris(e))
    hc = spec.get("hair_color", (.12, .08, .06))
    set_mat(ASSETS["lashes"][0], alpha_mat(tag, "lashes", (.05, .035, .03), .3, .6))
    set_mat(ASSETS["brows"][0], alpha_mat(tag, "brows", tuple(c * .9 for c in hc), None, .8, blend=True))
    for kind, rough in (("teeth", .3), ("tongue", .45)):
        a = pixels(asset_texture(kind, "diffuseTexture"), 256)
        set_mat(ASSETS[kind][0], material(f"{kind}_{tag}", save_img(f"{tag}_{kind}", a[..., :3] * .85), rough=rough))
    if spec.get("hair"):
        set_mat(ASSETS["hair"][0], alpha_mat(tag, "hair", hc, spec.get("hair_cut", .35), spec.get("hair_rough", .5)))
    if "hair" in ASSETS:
        h = ASSETS["hair"][0]
        nn = np.array([v.normal for v in h.data.vertices], np.float32)
        h.data.vertices.foreach_set("co", (co_of(h) + nn * spec.get("hair_lift", .0035)).astype(np.float32).ravel())
    if spec.get("part_hair"):  # cut the fringe away from the eyes (moving it stretched cards into a visor)
        _, ey, ez = spec["_eye"]
        def fringe(f):
            c = f.calc_center_median()
            return c.y < ey + .025 and abs(c.x) < .062 and c.z < ez + .042
        delete_faces(ASSETS["hair"][0], fringe)
    outfit, shoes = ASSETS["outfit"][0], ASSETS["shoes"][0]
    hips = rig.data.bones["pelvis"].head_local.z
    dress(tag, outfit, "outfit", spec.get("colors", (None, None)), hips - .06, spec.get("cloth_rough", .8))
    sd = pixels(asset_texture("shoes", "diffuseTexture"), 512)
    set_mat(shoes, material("boots_" + tag, save_img(tag + "_boots", tint(sd, spec.get("boot_color", (.07, .055, .045)), .5)[..., :3]), rough=.45, double=True))

    # budget: thin out what the camera never studies
    budget = spec.get("budget", 15000)
    src = surface(base)
    head_w = group_weights(base, lambda n: n in ("head", "neck_01"))
    for kind, lim in (("teeth", spec.get("teeth_tris", 2000)), ("tongue", 150), ("hair", spec.get("hair_tris", 2200)), ("shoes", spec.get("shoe_tris", 600)), ("outfit", spec.get("outfit_tris", 3600)), ("lashes", 500), ("brows", 300)):
        if kind not in ASSETS:
            continue
        o = ASSETS[kind][0]
        if kind == "teeth":  # molars are never seen
            y = co_of(o)[:, 1]
            back = y > y.min() + .021
            pdelta[kind] = {k: d[~back] for k, d in pdelta[kind].items()}
            delete_verts(o, back)
        if tris(o) > lim:
            psrc = surface(o) if kind in pdelta else None
            decimate(o, lim / tris(o))
            if psrc:
                add_shapes(o, pdelta.pop(kind), psrc)
    rig["film"] = bool(spec.get("film"))  # crosswind and parallax load the other bodies by their old names and bones
    extra = spec["garments"](rig, base, outfit, shoes, tag, spec) if spec.get("garments") else []
    boots_done = True
    rest = sum(tris(o) for o in bpy.context.scene.objects if o.type == "MESH" and o != base)
    room = budget - rest - 60
    if tris(base) > room:
        me = base.data
        hw = group_weights(base, lambda n: n == "head")
        front = co_of(base)
        face = (hw > .6) & (front[:, 1] < spec["_eye"][1] + .045) & (front[:, 2] > spec["_eye"][2] - .105) & (front[:, 2] < spec["_eye"][2] + .06)
        decimate(base, max(.12, room / tris(base)), face)
    for kind, d in pdelta.items():
        add_shapes(ASSETS[kind][0], d)
    add_shapes(base, bdelta, src)
    if rig["film"]:
        split_head(tag, spec, rig, base)

    foot = min(float(co_of(o)[:, 2].min()) for o in bpy.context.scene.objects if o.type == "MESH")
    ground(rig, (0, 0, -foot))
    animate(rig)
    export(name, rig)

def split_head(tag, spec, rig, base):
    """everything a replacement head swaps out is its own mesh, prefix head_. Seam at the neck_01 joint, under the collar."""
    cut = rig.data.bones["neck_01"].head_local.z
    up = (group_weights(base, lambda n: n in ("head", "neck_01")) > .3) & (co_of(base)[:, 2] > cut)
    head = base.copy()
    head.data = base.data.copy()
    bpy.context.scene.collection.objects.link(head)
    head.name = head.data.name = "head_skin"
    delete_faces(head, lambda f: not all(up[v.index] for v in f.verts))
    delete_faces(base, lambda f: all(up[v.index] for v in f.verts))
    set_mat(head, skin_material("head_" + tag, spec, head, 2048))
    if base.data.shape_keys:  # no face left on the body
        base.shape_key_clear()
    for kind in ("hair", "lashes", "brows", "teeth", "tongue"):
        if kind in ASSETS:
            o = ASSETS[kind][0]
            o.name = o.data.name = "head_" + kind
    for n in ("eye_L", "eye_R"):
        o = bpy.data.objects[n + "_mesh"]
        o.name = o.data.name = "head_" + n

def ground(rig, offset):
    off = V(offset)
    for o in bpy.context.scene.objects:
        if o.type == "MESH":
            if o.data.shape_keys:
                for k in o.data.shape_keys.key_blocks:
                    for p in k.data:
                        p.co += off
            o.data.transform(Matrix.Translation(off)) if not o.data.shape_keys else None
            o.data.update()
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for b in rig.data.edit_bones:
        b.use_connect = False
    for b in rig.data.edit_bones:
        b.head += off
        b.tail += off
    bpy.ops.object.mode_set(mode="OBJECT")

def gloves(tag, rig, base):
    B = rig.data.bones
    co = co_of(base)
    hand = group_weights(base, HAND)
    keep = hand > .45
    for s in "lr":
        wrist = np.array(B["hand_" + s].head_local)
        keep |= (np.linalg.norm(co - wrist, axis=1) < .065) & (group_weights(base, lambda n: n in ("lowerarm_" + s, "hand_" + s)) > .5)
    g = shell("gloves", base, keep, .0028, rig)
    set_mat(g, cloth_mat("glove_leather_" + tag, (.30, .20, .11), rough=.72, scale=3, wrinkle=.8, seed=11))
    cm = cloth_mat("glove_cuff_" + tag, (.13, .10, .07), seed=13)
    cuffs = [limb_tube("glove_cuff_" + s, [g], rig, "lowerarm_" + s, [(.78, .004), (.80, .007), (.9, .005), (.93, .002)], cm) for s in "lr"]
    delete_verts(base, keep & (hand > .9))
    return [g] + cuffs

def build_arms(name):
    reset()
    spec = SPECS[name]
    gl = spec["gloved"]
    tag = name
    base, rig = make_human(spec)
    n_base = len(base.data.vertices)
    body = group_weights(base, lambda n: n == "body") > .5
    for md in list(base.modifiers):
        if md.type != "ARMATURE":
            base.modifiers.remove(md)
    eye_z = float(co_of(base)[body][:, 2].max()) - .115
    eye_y = rig.data.bones["head"].head_local.y - .08
    keep = body & (group_weights(base, lambda n: n.startswith("lowerarm") or HAND(n)) > .5)
    skin = skin_material(tag, spec, base)
    delete_verts(base, ~keep)
    base.name = base.data.name = "arms"
    for g in list(base.vertex_groups):
        if g.name not in rig.data.bones:
            base.vertex_groups.remove(g)
    set_mat(base, skin)
    # work-jacket sleeves so the elbow end is never visible
    sm = cloth_mat("sleeve_" + tag, (.095, .105, .115), rough=.85, seed=21)
    rows = [(-.08, .012), (.03, .016), (.12, .011), (.2, .015), (.3, .010), (.36, .012), (.39, .009), (.40, .013), (.45, .012), (.455, .004)]
    cuffs = [limb_tube("sleeve_" + s.upper(), [base], rig, "lowerarm_" + s, rows, sm) for s in "lr"]
    extra = gloves(tag, rig, base) if gl else []
    delete_verts(base, _deep(co_of(base), rig, .36))
    p = Pose(rig)
    for s, sx in (("l", 1), ("r", -1)):
        p.point("upperarm_" + s, (sx * .02, -.28, -.96))
        p.point("lowerarm_" + s, (-sx * .16, -.96, .23))
        p.point("hand_" + s, (-sx * .12, -.99, .06))
        p.twist_palm(s, (-sx * .75, 0, -.65))
        p.curl(s, 24, .3)
    p.apply()
    bpy.context.view_layer.update()
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for o in meshes:  # bake the pose in as the new rest
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=[m for m in o.modifiers if m.type == "ARMATURE"][0].name)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply()
    bpy.ops.object.mode_set(mode="OBJECT")
    for o in meshes:
        o.modifiers.new("Armature", "ARMATURE").object = rig
    ground(rig, (0, -eye_y, -eye_z))
    # separate left and right nodes
    for o in list(meshes):
        x = co_of(o)[:, 0]
        if (x > 0).any() and (x < 0).any():
            r = o.copy()
            r.data = o.data.copy()
            bpy.context.scene.collection.objects.link(r)
            base_name = o.name
            delete_verts(o, x < 0)
            delete_verts(r, x > 0)
            o.name = o.data.name = base_name + "_L"
            r.name = r.data.name = base_name + "_R"
    export(name, rig, anims=False)

def _deep(co, rig, lim):
    B = rig.data.bones
    out = np.zeros(len(co), bool)
    for s in "lr":
        a, b = np.array(B["lowerarm_" + s].head_local), np.array(B["lowerarm_" + s].tail_local)
        t = (co - a) @ (b - a) / ((b - a) @ (b - a))
        out |= (t < lim) & (np.abs(co[:, 0] - a[0]) < .3) & (np.sign(co[:, 0]) == np.sign(a[0]))
    return out

M = lambda **k: k
MALE = M(gender=1.0, age=.55, muscle=.6, weight=.5, height=.62, race=M(caucasian=1.0, asian=0.0, african=0.0))
FEMALE = M(gender=0.0, age=.55, muscle=.5, weight=.45, height=.55, cupsize=.45, race=M(caucasian=1.0, asian=0.0, african=0.0))

SPECS = {
    "body_male": M(macro=MALE, skin="young_caucasian_male", hair="short04", outfit="male_casualsuit06", colors=((.36, .36, .34), (.17, .18, .2)), eyes="brown"),
    "body_female": M(macro=FEMALE, skin="young_caucasian_female", hair="ponytail01", outfit="female_casualsuit01", colors=((.36, .34, .33), (.15, .16, .19)), eyes="brown"),
    "arms_bare": M(macro=MALE, skin="young_caucasian_male", gloved=False),
    "arms_gloved": M(macro=MALE, skin="young_caucasian_male", gloved=True),
}

if __name__ == "__main__":
    ex = os.path.join(HERE, "clothed.py")
    if os.path.exists(ex):
        exec(open(ex).read())
    for n in sys.argv[sys.argv.index("--") + 1:]:
        (build_arms if n.startswith("arms") else build)(n)
