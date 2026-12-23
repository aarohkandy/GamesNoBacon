"""My head (face path C): Blender Studio Human Base Meshes v1.4.1, "Body Female - Realistic" (CC0, Dan Ulrich),
sculpted into a fictional person with painted skin, built eyes, brow and lash strands.
  blender -b --factory-startup --python head.py -- BUNDLE.blend mara|sil OUT.blend
Canonical space: metres from the midpoint between the eyes, x = her left, y = up, z = forward."""
import bpy, sys, os, math, random
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

V = Vector
bundle, who, out = sys.argv[sys.argv.index("--") + 1:]
NAME = "GEO-body_female_realistic"
EYE_X, EYE_R = .0327, .0120
rng = random.Random({"mara": 4, "sil": 9}[who])
nr = np.random.default_rng({"mara": 4, "sil": 9}[who])

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
with bpy.data.libraries.load(bundle) as (src, dst):
    dst.objects = [n for n in src.objects if n == NAME or n.startswith(NAME + ".")]
sc = bpy.context.scene
for o in dst.objects:
    sc.collection.objects.link(o)
body = next(o for o in dst.objects if o.name == NAME)
eyes = [o for o in dst.objects if o != body]
mr = next(m for m in body.modifiers if m.type == "MULTIRES")
mr.levels = mr.render_levels = mr.sculpt_levels = mr.total_levels
bpy.context.view_layer.update()
import heapq
base_me, M = body.data, body.matrix_world
mid = sum((o.matrix_world.translation for o in eyes), V()) / 2
bco = [M @ v.co - mid for v in base_me.vertices]  # x, -z, y of the canonical space
adj = {}
for e in base_me.edges:
    a, b = e.vertices
    adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)

def walk(seeds):
    dist = {i: 0.0 for i in seeds}
    q = [(0.0, i) for i in seeds]
    while q:
        d, i = heapq.heappop(q)
        if d > dist[i] or d > .12:
            continue
        for j in adj[i]:
            nd = d + (bco[i] - bco[j]).length
            if nd < dist.get(j, 1e9):
                dist[j] = nd
                heapq.heappush(q, (nd, j))
    return dist

chain = [i for i, p in enumerate(bco) if abs(p.x) < .0006 and -.082 < p.z < -.056 and p.y < .02]
# the two lips are separate chains down the middle: split them into connected runs
S_, runs = set(chain), []
while S_:
    run = [S_.pop()]
    for i in run:
        for j in adj[i]:
            if j in S_:
                S_.remove(j); run.append(j)
    runs.append(run)
runs.sort(key=len, reverse=True)
up_run, low_run = sorted(runs[:2], key=lambda r: -sum(bco[i].z for i in r) / len(r))
du, dl = walk(up_run), walk(low_run)
lab = base_me.attributes.new("jaw", "FLOAT", "POINT")
lab.data.foreach_set("value", np.array([min(max((du.get(i, .2) - dl.get(i, .2)) / .006 + .5, 0), 1) for i in range(len(bco))], np.float32))
me = bpy.data.meshes.new_from_object(body.evaluated_get(bpy.context.evaluated_depsgraph_get()))
me.transform(body.matrix_world)
mid = sum((o.matrix_world.translation for o in eyes), V()) / 2
for o in [body] + eyes:
    bpy.data.objects.remove(o)
me.transform(Matrix.Translation(V((0, 0, 1.6)) - mid))
mid = V((0, 0, 1.6))
bm = bmesh = None
import bmesh
bm = bmesh.new()
bm.from_mesh(me)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < 1.6 - .33 or abs(v.co.x) > .23], context="VERTS")
bm.to_mesh(me)
bm.free()
head = bpy.data.objects.new("head", me)
sc.collection.objects.link(head)

n = len(me.vertices)
co = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3).astype(np.float64)
P = np.stack([co[:, 0], co[:, 2] - 1.6, -co[:, 1]], 1)  # canonical
nw = np.empty(n * 3, np.float32); me.vertices.foreach_get("normal", nw); nw = nw.reshape(-1, 3)
N = np.stack([nw[:, 0], nw[:, 2], -nw[:, 1]], 1).astype(np.float64)

def sm(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def gauss(c, r, mirror=False):
    q = P.copy()
    if mirror:
        q[:, 0] = np.abs(q[:, 0])
    return np.exp(-(((q - np.array(c)) / np.array(r)) ** 2).sum(1))

D = np.zeros_like(P)
jl = np.empty(n, np.float32); me.attributes["jaw"].data.foreach_get("value", jl)

def move(c, r, d, left=1.0, right=1.0):
    """pull the flesh at c by d. both sides, each with its own strength: nobody is symmetric"""
    for s, k in ((1, left), (-1, right)):
        if k:
            w = gauss((c[0] * s, c[1], c[2]), r)
            D[:] += w[:, None] * np.array((d[0] * s, d[1], d[2])) * k

def puff(c, r, amt, left=1.0, right=1.0):
    for s, k in ((1, left), (-1, right)):
        if k:
            D[:] += (gauss((c[0] * s, c[1], c[2]), r) * amt * k)[:, None] * N

def seg_dist(pts):
    best = np.full(n, 1e9)
    along = np.zeros(n)
    total = sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))
    run = 0.0
    for a, b in zip(pts, pts[1:]):
        a, b = np.array(a), np.array(b)
        d = b - a
        t = np.clip((P - a) @ d / (d @ d), 0, 1)
        dist = np.linalg.norm(P - a - t[:, None] * d, axis=1)
        hit = dist < best
        best[hit] = dist[hit]
        along[hit] = (run + t[hit] * np.linalg.norm(d)) / total
        run += np.linalg.norm(d)
    return best, along

def crease(pts, width, depth, left=1.0, right=1.0, lip=.35):
    """a fold: a narrow valley with a soft roll above it, fading out at both ends"""
    for s, k in ((1, left), (-1, right)):
        if not k:
            continue
        d, a = seg_dist([(x * s, y, z) for x, y, z in pts])
        d2, _ = seg_dist([(x * s, y + width * 1.6, z) for x, y, z in pts])
        fade = np.sin(np.clip(a, .02, .98) * math.pi) ** .6
        D[:] -= (np.exp(-(d / width) ** 2) * fade * depth * k * 1.5)[:, None] * N
        D[:] += (np.exp(-(d2 / (width * 1.5)) ** 2) * fade * depth * k * lip)[:, None] * N

# ------------------------------------------------------------ who she is
S = who == "sil"
# skull and jaw
puff((.052, -.020, -.004), (.017, .011, .030), .0030 if not S else .0022, 1.0, .72)       # cheekbones
puff((.043, -.052, .004), (.015, .017, .030), -.0030 if not S else -.0022, .8, 1.0)       # hollow under them
puff((.062, .016, -.020), (.012, .022, .022), -.0022, 1.0, .8)                            # temples
move((.056, -.072, -.030), (.022, .024, .032), (.0022, -.001, 0) if S else (.0012, 0, 0), 1.0, .75)  # jaw angle
move((0, -.104, .020), (.019, .013, .022), (0, -.0030, .0030) if S else (0, -.0018, .0014), .5, .5)  # chin
move((.022, -.100, .012), (.010, .010, .016), (.0022, -.0012, 0) if S else (.0005, 0, 0), 1.0, .6)
# brow and eyes
puff((.026, .019, .012), (.018, .0055, .020), .0024 if S else .0014, 1.0, .85)            # brow ridge
puff((.033, .006, .012), (.014, .0045, .012), -.0007 if not S else .0006, .7, 1.0)       # socket / hooded lid
# nose
move((.008, -.010, .020), (.0055, .022, .020), (-.0016, 0, .0012), 1.0, .9)               # narrow bridge
if S:
    puff((0, -.012, .030), (.006, .007, .012), .0022, .5, .5)                             # old break
    move((0, -.022, .036), (.009, .016, .014), (-.0022, 0, 0), .5, .5)
    move((0, -.033, .044), (.010, .009, .012), (.0004, -.0016, .0010), .5, .5)
    move((.016, -.038, .026), (.006, .007, .010), (.0008, 0, 0), 1.0, .7)
else:
    move((0, -.030, .042), (.008, .013, .014), (.0010, .0006, .0012), .5, .5)
    move((.016, -.038, .026), (.006, .007, .010), (-.0016, 0, 0), 1.0, .85)
# mouth
if S:
    puff((0, -.0625, .034), (.014, .0035, .008), -.0010, .5, .5)
    puff((0, -.0745, .031), (.014, .0040, .008), -.0012, .5, .5)
    move((.026, -.069, .022), (.008, .007, .012), (.0022, -.0010, 0), 1.0, .5)
else:
    puff((.004, -.0755, .032), (.012, .0038, .008), .0012, .7, .5)
    puff((.006, -.0615, .034), (.006, .0030, .008), .0007, 1.0, .7)
    move((.025, -.069, .022), (.007, .007, .012), (-.0010, -.0006, 0), 1.0, .3)
move((.025, -.069, .022), (.007, .007, .010), (0, -.0012 if S else -.0009, -.0004), .2, 1.0)  # one corner lower
move((0, -.045, .030), (.030, .040, .040), (.0012 if S else -.0008, 0, 0), .5, .5)        # face not on one axis
move((.033, 0, 0), (.020, .014, .025), (0, -.0009, 0), 0, 1.0)                            # one eye sits lower
# folds and age
age = 1.7 if S else .7
crease([(.018, -.036, .030), (.026, -.050, .027), (.031, -.064, .020), (.031, -.078, .016)], .0022, .0010 * age, 1.0, .75)   # nasolabial
crease([(.017, -.006, .014), (.027, -.0145, .016), (.040, -.0165, .010), (.050, -.012, -.002)], .0022, .0008 * age, .8, 1.0) # tear trough
puff((.031, -.0105, .012), (.010, .0034, .010), .0009 * (1.0 if S else .5), 1.0, .8)                                            # lower lid roll
crease([(.020, .0085, .013), (.032, .0115, .015), (.045, .0075, .006)], .0011, .0006, 1.0, .9, .8)                              # upper lid fold
crease([(.0045, -.043, .036), (.0058, -.057, .036)], .0018, -.0005, 1.0, 1.0, 0)                                                # philtrum ridges
for y, k in ((.036, 1.0), (.047, .7), (.057, .4)):
    crease([(-.040, y - .002, .000), (-.012, y + .001, .010), (.014, y - .0015, .010), (.040, y + .001, .000)], .0009, .00034 * age * k, .5, .5, .8)
crease([(.0050, .014, .016), (.0065, .030, .012)], .0012, .00045 * age, 1.0, .5)                                                # frown line
if S:
    for dy in (-.003, .004):
        crease([(.045, dy * .4, .002), (.056, dy * 2, -.012)], .0007, .00035, 1.0, 1.0)                                          # crow's feet
    crease([(.027, -.072, .018), (.030, -.088, .012)], .0018, .0006, .6, 1.0)                                                    # mouth to chin
# neck: two tendons and the hollow between
crease([(.040, -.100, -.055), (.020, -.150, -.030), (.012, -.190, -.022)], .0050, -.0016, .7, 1.0, 0)
puff((0, -.182, -.020), (.010, .013, .030), -.0018, .5, .5)
# her face at this moment: brows up unevenly, lids low on the iris, lips parted, breath held
move((.014, .022, .014), (.012, .008, .022), (-.0009, .0028, 0), 1.0, .45)
move((.044, .024, .004), (.014, .008, .022), (0, -.0004, 0), .3, 1.0)
mouth_y = -.0684
# part the lips: the jaw and lower lip drop, tapering to the corners
taper = np.clip(1 - (np.abs(P[:, 0]) / .027) ** 2, 0, 1)
low = jl.astype(np.float64) * sm(-.150, -.110, P[:, 1]) * sm(-.050, -.005, P[:, 2]) * taper
drop = .0046 if not S else .0030
D[:, 1] -= low * drop
D[:, 2] -= low * drop * .12
upl = (1 - jl) * sm(mouth_y + .006, mouth_y, P[:, 1]) * sm(.012, .026, P[:, 2]) * taper
D[:, 1] += upl * drop * .10
for s, k in ((1, 1.0), (-1, .85)):  # upper lids roll down over the eyeball
    c = np.array((s * EYE_X, 0, 0))
    q = P - c
    dist = np.linalg.norm(q, axis=1)
    w = sm(.0215, .0130, dist) * sm(.0012, .0045, q[:, 1] - .0012 * np.abs(q[:, 0]) / .012) * sm(-.002, .006, q[:, 2])
    ang = math.radians(11.5 if not S else 12.5) * k * w
    y, z = q[:, 1].copy(), q[:, 2].copy()
    D[:, 1] += y * np.cos(ang) - z * np.sin(ang) - y
    D[:, 2] += y * np.sin(ang) + z * np.cos(ang) - z
P = P + D
low_face = sm(-.040, -.090, P[:, 1]) * sm(-.150, -.105, P[:, 1]) * sm(-.07, -.02, P[:, 2])
P[:, 0] *= 1 + low_face * (.055 if S else -.060)

def world(p):
    return np.stack([p[:, 0], -p[:, 2], p[:, 1] + 1.6], 1)

me.vertices.foreach_set("co", world(P).astype(np.float32).ravel())
me.update()
for p in me.polygons:
    p.use_smooth = True

# ------------------------------------------------------------ paint
def lin(c):
    return (np.array(c, np.float64) / 255) ** 2.2

def mix(col, rgb, w):
    w = np.clip(w, 0, 1)[:, None]
    col *= 1 - w
    col += lin(rgb) * w

def vnoise(cell, seed):
    r = np.random.default_rng(seed).random((64, 64, 64)).astype(np.float32)
    q = P / cell + 137.0
    i = np.floor(q).astype(int); f = q - i; f = f * f * (3 - 2 * f); i %= 64; j = (i + 1) % 64
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                v = r[(j if dx else i)[:, 0], (j if dy else i)[:, 1], (j if dz else i)[:, 2]]
                out += v * (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
    return out

base = (176, 144, 130) if not S else (170, 137, 122)
col = np.tile(lin(base), (n, 1))
mix(col, (172, 140, 112), gauss((0, .045, .0), (.045, .024, .05)) * .45)                      # sallow forehead
mix(col, (176, 112, 98), gauss((.046, -.030, .006), (.018, .015, .03), True) * (.34 if not S else .42))  # cheeks
mix(col, (170, 100, 90), gauss((0, -.032, .044), (.012, .010, .016)) * .55)                   # nose tip
mix(col, (168, 98, 90), gauss((.015, -.041, .024), (.006, .006, .012), True) * .6)            # alar
mix(col, (170, 112, 100), gauss((0, -.102, .022), (.018, .012, .02)) * .3)                    # chin
mix(col, (180, 108, 92), sm(.069, .080, np.abs(P[:, 0])) * gauss((0, -.008, -.085), (.2, .030, .030)) * .6)  # ears
mix(col, (128, 104, 112), gauss((.027, -.0105, .012), (.012, .0055, .012), True) * (.55 if not S else .7))   # under eye
mix(col, (150, 108, 108), gauss((.031, .008, .012), (.014, .0055, .012), True) * .5)          # lids
mix(col, (164, 92, 88), gauss((.0315, -.0062, .0115), (.012, .0018, .006), True) * .55)       # lid rims
mix(col, (150, 96, 90), gauss((.017, -.001, .010), (.0035, .003, .006), True) * .6)           # tear duct
mix(col, (146, 130, 124), sm(-.045, -.075, P[:, 1]) * sm(-.19, -.13, P[:, 1]) * .16)          # greyer jaw
d_ = P - np.array((0, .025, -.078))
az = np.degrees(np.abs(np.arctan2(d_[:, 0], d_[:, 2])))
el = np.degrees(np.arcsin(np.clip(d_[:, 1] / np.linalg.norm(d_, axis=1), -1, 1)))
edge_ = np.interp(az, [0, 25, 43, 60, 70, 78, 86, 94, 106, 122, 150, 180], [23.5, 23, 19, 4, -23, -27, -5, -4, -11, -33, -45, -48])
mix(col, (92, 62, 52) if not S else (116, 66, 50), sm(-1.0, 9.0, el - edge_) * (P[:, 1] > -.09) * .62)   # roots under the hair
# lips: an outline, not a blob
ax = np.abs(P[:, 0])
up = np.interp(ax, [0, .0035, .0065, .012, .018, .0255], [-.0600, -.0585, -.0582, -.0612, -.0645, -.0702]) - (.0007 if S else 0)
dn = np.interp(ax, [0, .008, .015, .021, .0255], [-.0795, -.0790, -.0765, -.0736, -.0702]) + (.0010 if S else 0)
yy = P[:, 1] - D[:, 1]  # painted on the closed mouth
lip = sm(dn - .0012, dn + .0009, yy) * sm(up + .0009, up - .0008, yy) * sm(.008, .022, P[:, 2]) * sm(.0262, .0235, ax)
mix(col, (150, 88, 84) if not S else (146, 92, 86), lip * .82)
mix(col, (112, 56, 58), lip * np.exp(-((yy - mouth_y) / .0026) ** 2) * .55)
closed = BVHTree.FromPolygons([V(p) for p in co], [list(p.vertices) for p in me.polygons])
inside = np.zeros(n)
for i in np.flatnonzero((np.abs(co[:, 0]) < .027) & (np.abs(co[:, 2] - 1.6 - mouth_y) < .012) & (co[:, 1] < 0)):
    if closed.ray_cast(V(co[i]) + V(nw[i].tolist()) * 3e-4 + V((0, -3e-4, 0)), V((0, -1, 0)))[0]:
        inside[i] = 1
mix(col, (92, 40, 40), inside * .9)
brow_y = np.interp(ax, [.010, .022, .035, .046, .054], [.018, .0215, .0235, .0230, .018] if not S else [.0180, .0195, .0208, .0208, .0175])
mix(col, (112, 84, 66), np.exp(-(((P[:, 1] - brow_y) / .0038) ** 2)) * sm(.008, .014, ax) * sm(.058, .046, ax) * sm(.0, .01, P[:, 2]) * .34)
# mottle at three sizes, red and sallow patches
col *= (1 + (vnoise(.012, 1) - .5) * .14 + (vnoise(.0042, 2) - .5) * .11 + (vnoise(.0014, 3) - .5) * .09)[:, None]
redn = np.clip((vnoise(.0085, 4) - .55) * 2.6, 0, 1)
mix(col, (172, 104, 94), redn * .24 * sm(-.03, .0, P[:, 2]))
mix(col, (150, 128, 100), np.clip((vnoise(.007, 5) - .6) * 2.6, 0, 1) * .18)

# freckles, moles, a scar: each drawn on the vertices near a point picked on the surface
from mathutils.kdtree import KDTree
kd = KDTree(n)
for i, p in enumerate(P):
    kd.insert(p, i)
kd.balance()

def dot(c, radius, rgb, k):
    for _, i, d in kd.find_range(c, radius * 1.4):
        w = k * min(max((radius * 1.3 - d) / (radius * .7), 0), 1)
        col[i] += (lin(rgb) - col[i]) * w

front = np.flatnonzero((N[:, 2] > .25) & (P[:, 1] > -.06) & (P[:, 1] < .06) & (ax < .062) & ~((np.abs(P[:, 1]) < .009) & (np.abs(ax - .033) < .017)))
weight = np.exp(-(((P[front, 1] + .022) / .022) ** 2)) + .12
pick = nr.choice(front, 800 if S else 160, p=weight / weight.sum())
for i in pick:
    dot(P[i], rng.uniform(.0004, .0012), (128, 82, 62), rng.uniform(.18, .55) if S else rng.uniform(.12, .32))
for c in ([(.031, -.047, .022), (-.012, -.083, .022), (-.047, .004, .004)] if not S else [(-.028, -.058, .022), (.051, -.038, .000), (.010, .052, .010)]):
    j = kd.find(c)[1]
    dot(P[j], .0013, (96, 62, 52), .8)
if S:  # an old split through the left brow and one on the chin
    for a, b in (((.040, .031, .008), (.047, .014, .010)), ((-.010, -.095, .030), (.000, -.099, .032))):
        for t in np.linspace(0, 1, 30):
            j = kd.find(V(a).lerp(V(b), t))[1]
            dot(P[j], .0007, (188, 150, 142), .55)

ca = me.color_attributes.new("skin", "FLOAT_COLOR", "POINT")
ca.data.foreach_set("color", np.concatenate([np.clip(col, 0, 1), np.ones((n, 1))], 1).astype(np.float32).ravel())
rough = np.full(n, .56)
rough -= gauss((0, -.02, .036), (.012, .030, .03)) * .16 + gauss((0, .045, .005), (.035, .02, .05)) * .08
rough -= lip * .08 + gauss((.031, -.0065, .012), (.013, .002, .008), True) * .22
rough += (vnoise(.005, 6) - .5) * .18 + (vnoise(.0022, 12) - .5) * .12
ra = me.attributes.new("rough", "FLOAT", "POINT")
ra.data.foreach_set("value", np.clip(rough, .2, .75).astype(np.float32))
la = me.attributes.new("lip", "FLOAT", "POINT")
la.data.foreach_set("value", lip.astype(np.float32))

def skin_shader():
    m = bpy.data.materials.new("skin_" + who)
    m.use_nodes = True
    nt = m.node_tree
    L = nt.links.new
    b = nt.nodes["Principled BSDF"]
    node = lambda t: nt.nodes.new(t)
    attr = lambda name: (lambda a: (setattr(a, "attribute_name", name), a)[1])(node("ShaderNodeAttribute"))
    colr, rgh, lp = attr("skin"), attr("rough"), attr("lip")
    tc = node("ShaderNodeTexCoord")

    def noise(scale, detail=2.0, stretch=None):
        t = node("ShaderNodeTexNoise")
        t.inputs["Scale"].default_value = scale
        t.inputs["Detail"].default_value = detail
        if stretch:
            mp = node("ShaderNodeMapping")
            mp.inputs["Scale"].default_value = stretch
            L(tc.outputs["Object"], mp.inputs["Vector"])
            L(mp.outputs[0], t.inputs["Vector"])
        else:
            L(tc.outputs["Object"], t.inputs["Vector"])
        return t.outputs["Fac"]

    def math_(op, a, c):
        t = node("ShaderNodeMath")
        t.operation = op
        for k, x in enumerate((a, c)):
            if isinstance(x, float):
                t.inputs[k].default_value = x
            else:
                L(x, t.inputs[k])
        return t.outputs[0]

    vor = node("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 760
    warp = node("ShaderNodeVectorMath")
    warp.operation = "ADD"
    wn = node("ShaderNodeTexNoise")
    wn.inputs["Scale"].default_value = 260
    L(tc.outputs["Object"], wn.inputs["Vector"])
    sca = node("ShaderNodeVectorMath")
    sca.operation = "SCALE"
    sca.inputs["Scale"].default_value = .0016
    L(wn.outputs["Color"], sca.inputs[0])
    L(tc.outputs["Object"], warp.inputs[0])
    L(sca.outputs[0], warp.inputs[1])
    L(warp.outputs[0], vor.inputs["Vector"])
    pore = math_("MINIMUM", math_("MULTIPLY", vor.outputs["Distance"], 2.6), 1.0)  # pits
    lines = noise(900, 3.0, (1.0, 1.0, 3.2))      # fine creasing
    lump = noise(230, 2.0)                        # uneven flesh
    lips = noise(1100, 2.0, (2.6, 1.0, .35))      # vertical lip lines
    h = math_("ADD", math_("MULTIPLY", pore, .55), math_("MULTIPLY", lines, .55))
    h = math_("ADD", h, math_("MULTIPLY", lump, 1.5))
    h = math_("ADD", h, math_("MULTIPLY", math_("MULTIPLY", lips, lp.outputs["Fac"]), 3.0))
    bump = node("ShaderNodeBump")
    bump.inputs["Strength"].default_value = .55
    bump.inputs["Distance"].default_value = .0006
    L(h, bump.inputs["Height"])
    L(bump.outputs[0], b.inputs["Normal"])
    # pits hold a little less light and colour
    mulc = node("ShaderNodeVectorMath")
    mulc.operation = "SCALE"
    L(colr.outputs["Color"], mulc.inputs[0])
    L(math_("ADD", math_("MULTIPLY", pore, .16), .875), mulc.inputs["Scale"])
    L(mulc.outputs[0], b.inputs["Base Color"])
    L(math_("ADD", rgh.outputs["Fac"], math_("MULTIPLY", math_("SUBTRACT", noise(1500, 1.0), .5), .34)), b.inputs["Roughness"])
    b.inputs["Subsurface Weight"].default_value = 1.0
    b.inputs["Subsurface Scale"].default_value = .0015
    b.inputs["Subsurface Radius"].default_value = (1.0, .48, .26)
    b.inputs["Specular IOR Level"].default_value = .33
    return m

me.materials.clear()
me.materials.append(skin_shader())

def obj_from(name, verts, faces, mat):
    m = bpy.data.meshes.new(name)
    m.from_pydata([tuple(v) for v in verts], [], faces)
    for p in m.polygons:
        p.use_smooth = True
    m.materials.append(mat)
    o = bpy.data.objects.new(name, m)
    sc.collection.objects.link(o)
    return o

# ------------------------------------------------------------ eyes
def eye(side):
    nu, nv = 192, 150
    th = np.linspace(0, 1, nv) ** 1.7 * (math.pi - 1e-3) + 5e-4  # rings crowd round the pupil
    ph = np.linspace(0, 2 * math.pi, nu, endpoint=False)
    T, F = np.meshgrid(th, ph, indexing="ij")
    iris_a, pupil_a = math.radians(29.5), math.radians(10.0)
    bulge = .0009 * sm(math.radians(33), math.radians(8), T)
    r = EYE_R + bulge
    X = np.stack([r * np.sin(T) * np.cos(F), -r * np.cos(T), r * np.sin(T) * np.sin(F)], -1)  # front = -Y
    verts = X.reshape(-1, 3)
    faces = [(i * nu + j, (i + 1) * nu + j, (i + 1) * nu + (j + 1) % nu, i * nu + (j + 1) % nu) for i in range(nv - 1) for j in range(nu)]
    t, f = T.ravel(), F.ravel()
    q = t / iris_a
    er = np.random.default_rng(31)
    fib = lambda k: np.interp((f / (2 * math.pi) * k + 3 * q * (k % 3 == 0)) % k, np.arange(k + 1), np.r_[(a := er.random(k)), a[0]])
    fibres = fib(90) * .55 + fib(41) * .3 + fib(17) * .15
    main_ = lin((74, 92, 98) if not S else (84, 96, 70))
    ic = main_[None, :] * (.45 + 1.25 * sm(.3, .75, fibres))[:, None]
    ic += (lin((122, 86, 44)) - ic) * (sm(.62, .40, q) * .75)[:, None]        # warm collar round the pupil
    ic *= (1 - .78 * sm(.76, 1.02, q))[:, None]                               # dark limbal ring
    ic *= sm(pupil_a / iris_a - .03, pupil_a / iris_a + .05, q)[:, None] * .96 + .01
    white = np.tile(lin((176, 166, 160)), (len(t), 1))                        # grey, not white
    white += (lin((168, 118, 110)) - white) * (sm(.75, 1.45, t) * .8)[:, None]
    for _ in range(46):                                                       # veins creeping in from the corners
        a0 = er.choice([0.0, math.pi]) + er.normal(0, .55)
        t0 = er.uniform(1.25, 1.5)
        for k in range(40):
            a0 += er.normal(0, .05); t0 -= er.uniform(.004, .02)
            if t0 < .62:
                break
            d = np.hypot((t - t0), np.angle(np.exp(1j * (f - a0))) * math.sin(t0))
            w = np.clip(1 - d / .016, 0, 1) * .42 * min(1, (t0 - .6) * 2)
            white += (lin((140, 52, 46)) - white) * w[:, None]
    edge = sm(.93, 1.09, q)[:, None]
    c = ic * (1 - edge) + white * edge
    m = bpy.data.materials.new("eyes_%s_%d" % (who, side > 0))
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    a = nt.nodes.new("ShaderNodeAttribute"); a.attribute_name = "c"
    nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = .42
    b.inputs["Specular IOR Level"].default_value = .2
    b.inputs["Coat Weight"].default_value = 1.0
    b.inputs["Coat Roughness"].default_value = .015
    b.inputs["Coat IOR"].default_value = 1.38
    o = obj_from("eye_L" if side > 0 else "eye_R", verts, faces, m)
    att = o.data.color_attributes.new("c", "FLOAT_COLOR", "POINT")
    att.data.foreach_set("color", np.concatenate([c, np.ones((len(c), 1))], 1).astype(np.float32).ravel())
    o.location = (side * EYE_X, .0004, 1.6 - (.0009 if side < 0 else 0))
    o.rotation_euler = (math.radians(1.5), 0, math.radians(-2.2 * side + 1.0))  # both on the same point
    return o

eyes = [eye(1), eye(-1)]

# ------------------------------------------------------------ lid margins, wet line, lashes, brows
tri = [list(p.vertices) for p in me.polygons]
Wc = world(P)
bvh = BVHTree.FromPolygons([V(p) for p in Wc], tri)

def skin_at(x, y):
    """front surface of the face at canonical (x, y): point and normal, in world space"""
    hit, nn, _, _ = bvh.ray_cast(V((x, -.4, 1.6 + y)), V((0, 1, 0)))
    return (hit, nn) if hit else (V((x, -.008, 1.6 + y)), V((0, -1, 0)))

def margins(side):
    cols = []
    for dx in np.linspace(-EYE_R * 1.15, EYE_R * 1.15, 47):
        lo = hi = None
        for dy in np.arange(-.0085, .0085, .00012):
            inside = (EYE_R + .0004) ** 2 - dx * dx - dy * dy
            if inside <= 0:
                continue
            hit = bvh.ray_cast(V((side * EYE_X + dx, -.4, 1.6 + dy)), V((0, 1, 0)))[0]
            eye_y = -math.sqrt(inside) + .0004
            if hit is None or hit.y > eye_y + .0002:
                lo = dy if lo is None else lo
                hi = dy
        if lo is not None and hi - lo > .0004:
            x = side * EYE_X + dx
            depth = lambda dy: min(skin_at(x, dy)[0].y, -math.sqrt(max(EYE_R ** 2 - dx * dx - dy * dy, 0)) + .0004)
            cols.append((x, lo, hi, depth(lo - .00045), depth(hi + .00045)))
    return cols

def tube(name, pts, radius, mat, seg=6, ribs=0.0):
    verts, faces = [], []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        u = t.orthogonal().normalized(); w = t.cross(u)
        rr = radius * math.sin(math.pi * (i + .5) / len(pts)) ** .5 * (1 + ribs * abs(math.sin(i * math.pi / 2.2)))
        verts += [p + (u * math.cos(k / seg * 6.283) + w * math.sin(k / seg * 6.283)) * rr for k in range(seg)]
    for i in range(len(pts) - 1):
        faces += [(i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k) for k in range(seg)]
    return obj_from(name, verts, faces, mat)

wet = bpy.data.materials.new("wet")
wet.use_nodes = True
wb = wet.node_tree.nodes["Principled BSDF"]
wb.inputs["Base Color"].default_value = (.9, .82, .8, 1)
wb.inputs["Roughness"].default_value = .02
wb.inputs["Transmission Weight"].default_value = 1.0
wb.inputs["IOR"].default_value = 1.34

def curves(name, strands, r0, mat):
    cd = bpy.data.hair_curves.new(name)
    cd.add_curves([len(s) for s in strands])
    cd.attributes["position"].data.foreach_set("vector", np.array([p for s in strands for p in s], np.float32).ravel())
    rad = cd.attributes.get("radius") or cd.attributes.new("radius", "FLOAT", "POINT")
    rad.data.foreach_set("value", np.array([r0 * (1 - .85 * i / (len(s) - 1)) for s in strands for i in range(len(s))], np.float32))
    cd.materials.append(mat)
    o = bpy.data.objects.new(name, cd)
    sc.collection.objects.link(o)
    return o

def hair_bsdf(name, rgb, rough=.35):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    h = nt.nodes.new("ShaderNodeBsdfHairPrincipled")
    h.parametrization = "COLOR"
    h.inputs["Color"].default_value = (*lin(rgb), 1)
    h.inputs["Roughness"].default_value = rough
    nt.links.new(h.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
    return m

lash_m = hair_bsdf("lash", (18, 12, 10), .34)
brow_m = hair_bsdf("brow", (40, 30, 24) if not S else (74, 46, 32), .5)
lashes = []
for side in (1, -1):
    cols = margins(side)
    assert len(cols) > 10, ("lid margin not found", side, len(cols))
    xs = np.array([c[0] for c in cols])
    lo = np.polyval(np.polyfit(xs, [c[1] for c in cols], 4), xs)
    hi = np.polyval(np.polyfit(xs, [c[2] for c in cols], 4), xs)
    zl = np.polyval(np.polyfit(xs, [c[3] for c in cols], 4), xs)
    zh = np.polyval(np.polyfit(xs, [c[4] for c in cols], 4), xs)
    low_pts = [V((x, zl[i] - .0001, 1.6 + lo[i] + .00012)) for i, x in enumerate(xs)]
    tube("wet_line_%s" % ("L" if side > 0 else "R"), low_pts[2:-2], .00030, wet)
    for upper, count, ymar, zmar in ((True, 130, hi, zh), (False, 70, lo, zl)):
        for k in range(count):
            u = min(max((k + rng.random()) / count, 0), 1)
            x = xs[0] + (xs[-1] - xs[0]) * (.06 + .9 * u)
            outer = (x - side * EYE_X) * side / EYE_R  # +1 toward the temple
            root = V((x, float(np.interp(x, xs, zmar)) - .0003, 1.6 + float(np.interp(x, xs, ymar)) + (.00025 if upper else -.00045)))
            L = (.0052 + .0030 * max(0, 1 - (outer - .35) ** 2)) * rng.uniform(.6, 1.15) if upper else .0030 * rng.uniform(.5, 1.2)
            d = V((side * outer * .45 + rng.gauss(0, .12), -1.0, (-.22 if upper else -.35) + rng.gauss(0, .1))).normalized()
            curl = V((0, -.1, 1.0 if upper else -.55))
            pts = [root + d * (L * t) + curl * (L * .42 * t * t) for t in np.linspace(0, 1, 7)]
            lashes.append(pts)
curves("lashes", lashes, 8.0e-5, lash_m)

brows = []
for side, lift in ((1, .0016), (-1, -.0004)):
    path = [(.0095, .0170), (.021, .0212), (.034, .0236), (.045, .0228), (.0545, .0175)] if not S else [(.0085, .0172), (.022, .0192), (.035, .0210), (.046, .0212), (.0550, .0172)]
    bx, by = zip(*path)
    for k in range(1150 if not S else 1300):
        u = rng.random() ** 1.05
        x = bx[0] + (bx[-1] - bx[0]) * u
        w = (.0056 if not S else .0064) * (1 - .66 * max(0, u - .35) / .65) * min(1, .45 + u * 3)
        y = float(np.interp(x, bx, by)) + lift * (1 - u) * .6 + rng.gauss(0, w * .52)
        x += rng.gauss(0, .0009)
        root, nn = skin_at(side * x, y)
        ang = math.radians(78 - 105 * min(1, u * 1.7) + rng.gauss(0, 22))  # up at the nose, lying out, down at the tail
        d = V((side * math.cos(ang), 0, math.sin(ang)))
        d = (d - nn * d.dot(nn)).normalized()
        L = rng.uniform(.0028, .0075) * (1 - .35 * u)
        pts = [root + nn * (.0001 + .0011 * t * (1 - .5 * t)) + d * (L * t) + V((0, 0, -.0006 * t * t)) for t in np.linspace(0, 1, 6)]
        brows.append(pts)
curves("brows", brows, 3.0e-5, brow_m)

# peach fuzz: only seen where a rim light catches it
fz = hair_bsdf("fuzz", (200, 172, 150), .5)
pool = np.flatnonzero((P[:, 2] > -.06) & (P[:, 1] > -.12) & (P[:, 1] < .05) & (lip < .1) & ~((np.abs(P[:, 1]) < .012) & (np.abs(ax - .033) < .02)))
fuzz = []
for i in nr.choice(pool, 9000):
    p = V(Wc[i]); nn = V((N[i, 0], -N[i, 2], N[i, 1]))
    d = (nn * .5 + V((rng.gauss(0, .5), rng.gauss(0, .5), rng.uniform(-1, 0)))).normalized()
    fuzz.append([p, p + d * .0007, p + d * .0013 + V((0, 0, -.0003))])
curves("fuzz", fuzz, 6.0e-6, fz)

# ------------------------------------------------------------ upper teeth behind the lip
enamel = bpy.data.materials.new("enamel")
enamel.use_nodes = True
eb = enamel.node_tree.nodes["Principled BSDF"]
eb.inputs["Base Color"].default_value = (*lin((150, 134, 112)), 1)
eb.inputs["Roughness"].default_value = .18
eb.inputs["Subsurface Weight"].default_value = .5
eb.inputs["Subsurface Scale"].default_value = .002
x = 0.0
for k, wid in enumerate((.0083, .0064, .0072)):
    for side in (1, -1):
        cx = side * (x + wid / 2 + (rng.uniform(-.0002, .0002)))
        z = .0256 - cx * cx * 24
        cy = mouth_y + .0030 + rng.uniform(-.0004, .0004) + (.0008 if k == 1 else 0) + cx * cx * 4
        bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, -z, 1.6 + cy))
        t = bpy.context.object
        t.name = "tooth"
        t.scale = (wid * .995, .0030, (.0086, .0076, .0088)[k])
        t.rotation_euler = (0, rng.uniform(-.04, .04), side * math.atan(cx * side * 28))
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bv = t.modifiers.new("b", "BEVEL"); bv.width = .0011; bv.segments = 3
        for f in t.data.polygons:
            f.use_smooth = True
        t.data.materials.append(enamel)
    x += wid

# ------------------------------------------------------------ coat: a shell off the shoulders and a turned collar
def fabric(name, rgb, rough, weave, sheen=.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    L = nt.links.new
    b = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    def noise(scale, detail=3.0):
        t = nt.nodes.new("ShaderNodeTexNoise")
        t.inputs["Scale"].default_value = scale
        t.inputs["Detail"].default_value = detail
        L(tc.outputs["Object"], t.inputs["Vector"])
        return t.outputs["Fac"]
    def ramp(fac, lo, hi):
        r = nt.nodes.new("ShaderNodeMapRange")
        r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = .32, .68
        r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = lo, hi
        L(fac, r.inputs["Value"])
        return r.outputs[0]
    base = nt.nodes.new("ShaderNodeRGB")
    base.outputs[0].default_value = (*lin(rgb), 1)
    mul = nt.nodes.new("ShaderNodeVectorMath")
    mul.operation = "SCALE"
    L(base.outputs[0], mul.inputs[0])
    L(ramp(noise(26, 5), .82, 1.16), mul.inputs["Scale"])   # wear, salt, old wet
    L(mul.outputs[0], b.inputs["Base Color"])
    L(ramp(noise(55, 4), rough - .16, rough + .2), b.inputs["Roughness"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = .8
    bump.inputs["Distance"].default_value = .0006
    add = nt.nodes.new("ShaderNodeMath")
    L(noise(weave, 2), add.inputs[0])
    big = nt.nodes.new("ShaderNodeMath"); big.operation = "MULTIPLY"; big.inputs[1].default_value = .9
    L(noise(38, 3), big.inputs[0])
    L(big.outputs[0], add.inputs[1])
    crm = nt.nodes.new("ShaderNodeMapping")
    crm.inputs["Scale"].default_value = (1.0, 1.0, 3.6)
    crm.inputs["Rotation"].default_value = (0, .5, 0)
    L(tc.outputs["Object"], crm.inputs["Vector"])
    cr = nt.nodes.new("ShaderNodeTexNoise")
    cr.inputs["Scale"].default_value = 48
    cr.inputs["Detail"].default_value = 4
    cr.inputs["Distortion"].default_value = 1.2
    L(crm.outputs[0], cr.inputs["Vector"])
    ridge = nt.nodes.new("ShaderNodeMath"); ridge.operation = "PINGPONG"; ridge.inputs[1].default_value = .5
    L(cr.outputs["Fac"], ridge.inputs[0])
    gain = nt.nodes.new("ShaderNodeMath"); gain.operation = "MULTIPLY"; gain.inputs[1].default_value = 3.0
    L(ridge.outputs[0], gain.inputs[0])
    total = nt.nodes.new("ShaderNodeMath")
    L(add.outputs[0], total.inputs[0])
    L(gain.outputs[0], total.inputs[1])
    L(total.outputs[0], bump.inputs["Height"])
    L(bump.outputs[0], b.inputs["Normal"])
    b.inputs["Sheen Weight"].default_value = sheen
    b.inputs["Specular IOR Level"].default_value = .25
    return m

coat_m = fabric("coat_" + who, (104, 80, 40) if not S else (40, 46, 36), .66 if not S else .72, 900)
lining = fabric("lining_" + who, (48, 40, 30), .85, 500, .3)
knit = fabric("knit_" + who, (92, 84, 72) if S else (44, 46, 52), .92, 260, .5)
stitch = fabric("stitch_" + who, (80, 62, 34) if not S else (30, 34, 24), .7, 900)

NN = N  # base normals

def shell(name, keep, off, mat, folds=0.0, thick=.0):
    ids = np.flatnonzero(keep)
    remap = -np.ones(n, int); remap[ids] = np.arange(len(ids))
    faces = [[int(remap[i]) for i in f] for f in tri if all(remap[i] >= 0 for i in f)]
    q = P[ids] + NN[ids] * off
    if folds:
        x, y, z = q[:, 0], q[:, 1], q[:, 2]
        ang = np.arctan2(y + .14, np.abs(x) + .02)
        h = np.sin(ang * 13 + np.sin(x * 40) * 2.2) * .55 + np.sin(ang * 29 + z * 55) * .25 + (vnoise(.07, 8)[ids] - .5) * 1.4
        q = q + NN[ids] * (h * folds * sm(-.175, -.215, y))[:, None]
    o = obj_from(name, world(q), faces, mat)
    if thick:
        md = o.modifiers.new("t", "SOLIDIFY"); md.thickness = thick; md.offset = 1
    return o

r_front = sm(-.04, .03, P[:, 2])
neck_y = -.150 - .012 * r_front
opening = (P[:, 2] > -.03) & (ax < np.maximum(0, (neck_y - P[:, 1]) * 0 + .052 - (-.150 - P[:, 1]) * .42)) & (P[:, 1] > -.29)
shell("jumper", P[:, 1] < -.156, .0050, knit)
shell("coat", (P[:, 1] < neck_y - .012) & ~opening, .0130, coat_m, folds=.0024, thick=.0022)

axis_z = -.047

def surf_r(a, y):
    o = V((0, -axis_z, 1.6 + y))
    hit = bvh.ray_cast(o, V((math.sin(a), -math.cos(a), 0)))[0]
    return (hit - o).length if hit else .09

def neck_ring(y, nu=120, win=12):
    a = np.linspace(0, 2 * math.pi, nu, endpoint=False)
    r = np.array([min(surf_r(x, y), .085) for x in a])
    k = np.hanning(2 * win + 1); k /= k.sum()
    return a, np.convolve(np.r_[r[-win:], r, r[:win]], k, "valid")

def collar(name, rows, gap, mat, thick, y0, nu=120):
    """rows: (height above the neck base, clearance off the neck). a storm collar: stands, then folds"""
    ang, rr = neck_ring(y0 + .030)
    verts, faces = [], []
    for i in range(nu + 1):
        a = gap + (2 * math.pi - 2 * gap) * i / nu
        front = max(0.0, math.cos(a))
        end = max(0.0, 1 - min(a - gap, 2 * math.pi - gap - a) / .8)
        base = y0 - .022 * front ** 2
        neck = float(np.interp(a, ang, rr, period=2 * math.pi))
        for j, (dy, off) in enumerate(rows):
            fold = j / (len(rows) - 1)
            y = base + dy - end * .026 * fold + .0012 * math.sin(a * 5 + j * .7)
            r = neck + off * (1 + .5 * end * fold)
            v = V((math.sin(a) * r, -axis_z - math.cos(a) * r, 1.6 + y))
            hit, nn, _, _ = bvh.find_nearest(v)
            out_ = V((math.sin(a), -math.cos(a), .4)).normalized()
            if nn.dot(out_) < 0:
                nn = -nn
            clear = .017 * min(1, fold * 2)
            d = (v - hit).dot(nn)
            if d < clear:
                v += nn * (clear - d)
            verts.append(v)
    m = len(rows)
    for i in range(nu):
        for j in range(m - 1):
            k = i * m + j
            faces.append((k, k + m, k + m + 1, k + 1))
    o = obj_from(name, verts, faces, mat)
    md = o.modifiers.new("s", "SUBSURF"); md.levels = md.render_levels = 2
    md2 = o.modifiers.new("t", "SOLIDIFY"); md2.thickness = thick; md2.offset = 0
    return [verts[i * m + m - 2].lerp(verts[i * m + m - 1], .4) for i in range(nu + 1)]

ang, rr = neck_ring(-.142)
ring = [V((math.sin(a) * (r + .0035), -axis_z - math.cos(a) * (r + .0035), 1.6 - .150 - .011 * max(0, math.cos(a)) ** 2)) for a, r in zip(ang, rr)]
fine = [ring[i % len(ring)].lerp(ring[(i + 1) % len(ring)], k / 4) for i in range(len(ring) + 1) for k in range(4)]
for dz, rad in ((0, .0030), (-.0048, .0036), (-.0100, .0040)):
    tube("rib", [p + V((0, 0, dz)) for p in fine], rad, knit, 10, ribs=.28)

edge = collar("coat_collar", [(-.036, .020), (-.010, .016), (.012, .016), (.020, .022), (.008, .032), (-.012, .040), (-.030, .046)], .50 if S else .40, coat_m, .0026, -.172)
for k in range(2, len(edge) - 3, 2):  # a line of stitches just in from the edge
    a, b = edge[k], edge[k + 1]
    out_ = V((a.x, a.y - (-axis_z), .02)).normalized() * .0030
    tube("stitch", [a + out_, a.lerp(b, .5) + out_, b + out_], .0005, stitch, 5)

# rain caught on the cloth
drop_m = bpy.data.materials.new("rain")
drop_m.use_nodes = True
db = drop_m.node_tree.nodes["Principled BSDF"]
db.inputs["Base Color"].default_value = (.8, .84, .9, 1)
db.inputs["Roughness"].default_value = .03
db.inputs["Transmission Weight"].default_value = .9
db.inputs["IOR"].default_value = 1.33
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
dm = bpy.data.meshes.new("drop")
bm.to_mesh(dm)
bm.free()
dm.materials.append(drop_m)
for p_ in dm.polygons:
    p_.use_smooth = True
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
placed = 0
for cloth in ("coat", "coat_collar"):
    o = bpy.data.objects[cloth].evaluated_get(dg)
    tree = BVHTree.FromObject(o, dg)
    for _ in range(9000):
        if placed >= (420 if cloth == "coat" else 620):
            break
        x, y = rng.uniform(-.17, .17), rng.uniform(-.24, -.14)
        hit, nn, _, _ = tree.ray_cast(V((x, -.4, 1.6 + y)), V((0, 1, 0)))
        if not hit:
            continue
        d = bpy.data.objects.new("rain", dm)
        sc.collection.objects.link(d)
        r = .00035 + rng.random() ** 3 * .0012
        d.location = hit + nn * r * .15
        d.rotation_euler = nn.to_track_quat("Z", "Y").to_euler()
        d.scale = (r, r * rng.uniform(1.0, 1.5), r * .55)
        placed += 1

bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out), compress=True)
print("INFO", who, "head verts", n)
