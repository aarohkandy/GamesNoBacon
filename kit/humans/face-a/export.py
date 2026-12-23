"""blender -b --python export.py -- role : rigged game head GLB (bones spine_03 neck_01 head jaw eye_L eye_R,
ARKit morphs + HUMANS.md aliases) plus head_<role>_spec.jpg / _height.png for kit/skin.js userData."""
import bpy, sys, os, zlib, struct, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import strands
from mathutils import Vector
from mathutils.bvhtree import BVHTree
role = sys.argv[sys.argv.index('--') + 1]
m, v = neutral(role)
OFF = np.array((0, 159.63, 5.57))  # ICT cm -> body skeleton (cm, glTF axes): eye centres meet eye_L / eye_R
D = out(role, 'game'); os.makedirs(D, exist_ok=True)
def B(a):
    a = (np.asarray(a, float) + OFF) * .01; return np.stack([a[..., 0], -a[..., 2], a[..., 1]], -1)
def Bg(a): return (a[0], -a[2], a[1])

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def body_neck():
    """this person's own neck (body GLB head_skin + neck stub), in head space (ICT cm), as a BVH"""
    bpy.ops.import_scene.gltf(filepath=f'{ict.ROOT}/body/{role}.glb')
    rig = next(o for o in sc.collection.all_objects if o.type == 'ARMATURE')
    gl = lambda p: np.array((p[0], p[2], -p[1]))  # Blender Z-up back to glTF Y-up
    d = gl(rig.matrix_world @ rig.data.bones['head'].head_local) - np.array((0, 1.5984, .0494))  # heads are built on sil
    V, F = [], []
    for o in sc.collection.all_objects:
        if o.type == 'MESH' and o.name.split('.')[0] in ('head_skin', 'body'):
            n = len(V)
            V += [tuple((gl(o.matrix_world @ q.co) - d) * 100 - OFF) for q in o.data.vertices]
            F += [[n + i for i in f.vertices] for f in o.data.polygons]
    for o in list(sc.collection.all_objects): bpy.data.objects.remove(o)
    global BODY
    BODY = np.array(V)
    return BVHTree.FromPolygons(V, F)

NECK = body_neck()

# ---- morph names
ARK = {}
for i, n in enumerate(m.names):
    if n.startswith('Pupil') or n.startswith('cheekRaiser'): continue
    a = n.replace('_L', 'Left').replace('_R', 'Right')
    if a.startswith(('browInnerUp', 'cheekPuff')): a = a.replace('Left', '').replace('Right', '')
    ARK.setdefault(a, []).append((i, 1.0))
for alias, src in dict(blinkL=['eyeBlinkLeft'], blinkR=['eyeBlinkRight'], mouthWide=['mouthStretchLeft', 'mouthStretchRight'],
                       browUp=['browInnerUp', 'browOuterUpLeft', 'browOuterUpRight'], browDown=['browDownLeft', 'browDownRight'],
                       smile=['mouthSmileLeft', 'mouthSmileRight'], frown=['mouthFrownLeft', 'mouthFrownRight']).items():
    ARK[alias] = [t for s in src for t in ARK[s]]
DELTA = {a: sum(m.ex[i] * w for i, w in t) for a, t in ARK.items()}
jawd = np.linalg.norm(DELTA['jawOpen'], axis=1)

# ---- rig
arm = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', arm); sc.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
EYE = ROLES[role]['shape'].get('eyes', 0)
BONES = [('spine_03', None, (0, 117.31, 1.21), 'up'), ('neck_01', 'spine_03', (0, 148.58, .99), 'up'), ('head', 'neck_01', (0, 159.84, 4.94), 'up'),
         ('jaw', 'head', (0, 159.6, 6.0), 'fwd'), ('eye_L', 'head', (2.93 + EYE, 163.3, 13.34), 'fwd'), ('eye_R', 'head', (-2.93 - EYE, 163.3, 13.34), 'fwd')]
for name, parent, pos, d in BONES:
    b = arm.edit_bones.new(name); p = np.array(pos) * .01; b.head = Bg(p)
    b.tail = Bg(p + (np.array((0, .03, 0)) if d == 'up' else np.array((0, 0, .02))))
    if parent: b.parent = arm.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')

def weights(P, jd):
    """P in ICT cm, jd = jawOpen travel per vertex"""
    y, z = P[:, 1], P[:, 2]; front = smooth(-1, 4, z)
    head = front * smooth(-11, -7.6, y) + (1 - front) * smooth(-6.5, -1.5, y)
    neck = (1 - head) * smooth(-16, -11, y)
    jaw = head * np.clip(jd / max(jawd.max() * .8, 1e-6), 0, 1)
    return dict(head=head - jaw, jaw=jaw, neck_01=neck, spine_03=1 - head - neck)

def make(name, P, faces, uvs, mat, deltas, w, mat2=None, split=0):
    """faces from index `split` on use mat2"""
    me = bpy.data.meshes.new(name); me.from_pydata(B(P).tolist(), [], faces)
    u = uvs.copy(); k = 0
    for f in faces:
        u[k:k + len(f), 0] -= np.floor(u[k:k + len(f), 0].min() + 1e-4); k += len(f)
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', u.astype(np.float32).ravel())
    for p in me.polygons: p.use_smooth = True
    me.materials.append(mat)
    if mat2:
        me.materials.append(mat2)
        me.polygons.foreach_set('material_index', (np.arange(len(faces)) >= split).astype(np.int32))
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    for bone, val in w.items():
        g = ob.vertex_groups.new(name=bone)
        for i in np.nonzero(val > .002)[0]: g.add([int(i)], float(val[i]), 'REPLACE')
    live = {a: d for a, d in deltas.items() if np.abs(d).max() > .025}
    if live:
        ob.shape_key_add(name='Basis')
        for a, d in live.items():
            k = ob.shape_key_add(name=a, from_mix=False); k.value = 0  # Blender 5 starts keys at 1: the GLB would load maxed out
            k.data.foreach_set('co', B(P + d).astype(np.float32).ravel())
    ob.parent = rig; ob.modifiers.new('a', 'ARMATURE').object = rig
    return ob

def cluster(ids, faces, uvs, cell, keep=()):
    """grid vertex clustering: the only decimation that keeps morph targets"""
    P = v[ids]; key = {}; remap = np.zeros(len(ids), int)
    for i, p in enumerate(P):
        k = ('k', i) if ids[i] in keep or not cell else tuple(np.floor(p / cell).astype(int))
        remap[i] = key.setdefault(k, len(key))
    n = len(key); cnt = np.bincount(remap, minlength=n)[:, None]
    def avg(a):
        o = np.zeros((n, 3)); np.add.at(o, remap, a); return o / cnt
    nf, nu, k, seen = [], [], 0, set()
    for f in faces:
        q, t = [], []
        for j, i in enumerate(f):
            r = int(remap[i])
            if r not in q: q.append(r); t.append(uvs[k + j])
        k += len(f)
        if len(q) >= 3 and frozenset(q) not in seen: seen.add(frozenset(q)); nf.append(q); nu += t
    rep = np.zeros(n, int); rep[remap] = ids
    return avg(P), nf, np.array(nu), {a: avg(d[ids]) for a, d in DELTA.items()}, avg(jawd[ids][:, None] * (1, 0, 0))[:, 0], rep

# ---- textures
def read_png(path):
    d = open(path, 'rb').read(); i = 8; idat = b''
    while i < len(d):
        L = struct.unpack('>I', d[i:i + 4])[0]; t = d[i + 4:i + 8]
        if t == b'IHDR': w, h, depth, ct = struct.unpack('>IIBB', d[i + 8:i + 18])
        if t == b'IDAT': idat += d[i + 8:i + 8 + L]
        i += 12 + L
    c = {0: 1, 2: 3, 6: 4}[ct]
    raw = np.frombuffer(zlib.decompress(idat), 'u1').reshape(h, -1)[:, 1:]
    return np.ascontiguousarray(raw).view('>u2' if depth == 16 else 'u1').reshape(h, w, c).astype(np.float32) / (65535 if depth == 16 else 255)

def half(a, to):
    while a.shape[0] > to: a = (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4
    return a

def save(a, name, jpg=True):
    p = f'{D}/{name}.png'; write_png(p, (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    if not jpg: return p
    im = bpy.data.images.load(p); im.file_format = 'JPEG'; q = f'{D}/{name}.jpg'
    im.save(filepath=q, quality=92); return q

def material(name, col, nrm=None, rough=.55, alpha=False):
    mat = bpy.data.materials.new(name); mat.use_nodes = True; nt = mat.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    if col:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(col); nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if alpha:
            gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = .3
            nt.links.new(t.outputs['Alpha'], gt.inputs[0]); nt.links.new(gt.outputs[0], b.inputs['Alpha'])
    if nrm:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(nrm); t.image.colorspace_settings.name = 'Non-Color'
        n = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs['Color'], n.inputs['Color']); nt.links.new(n.outputs['Normal'], b.inputs['Normal'])
    mat.use_backface_culling = False
    return mat

skinmat = {}
for part in ('face', 'head'):
    col = half(read_png(out(role, part + '_col.png')), 2048)
    nrm = half(read_png(out(role, part + '_nrm.png')), 2048)
    skinmat[part] = material(f'skin_{role}_{part}', save(col, part + '_col'), save(nrm, part + '_nrm'))
    ro = half(read_png(out(role, part + '_rough.png')), 1024)
    save(np.clip(.78 - ro * 1.15, 0, 1), f'head_{role}_{part}_spec')
    save(half(read_png(out(role, part + '_height.png')), 2048), f'head_{role}_{part}_height', jpg=False)

# ---- skin (face + back head stay ONE mesh: two meshes shade with a hard seam at the hairline)


def cut(ids, faces, uvs, test):
    nf, nu, k = [], [], 0
    for f in faces:
        if any(test(v[ids[i]]) for i in f): nf.append(f); nu += list(uvs[k:k + len(f)])
        k += len(f)
    used = sorted({i for f in nf for i in f}); r = {o: n for n, o in enumerate(used)}
    return ids[used], [[r[i] for i in f] for f in nf], np.array(nu)

def under_collar(p): return p[1] > -11.6  # the body's skin ends at neck_01, inside the collar
fids, ffaces, fuvs = cut(*m.part('M_Face')[:3], under_collar)
face_set = set(fids.tolist())
ids, faces, uvs, _ = m.part('M_BackHead')
SOCKET = (11248, 13293)
lining = [f for f in faces if any(SOCKET[0] <= ids[i] <= SOCKET[1] for i in f)]
k, nf, nu = 0, [], []
for f in faces:
    if not any(SOCKET[0] <= ids[i] <= SOCKET[1] for i in f): nf.append(f); nu += list(uvs[k:k + len(f)])
    k += len(f)
used = sorted({i for f in nf for i in f}); r = {o: n for n, o in enumerate(used)}
mouth_ids = ids
ids, faces, uvs = ids[used], [[r[i] for i in f] for f in nf], np.array(nu)
ids, faces, uvs = cut(ids, faces, uvs, under_collar)
keep = set(ids.tolist()) & face_set
P, faces, uvs, deltas, jd, rep = cluster(ids, faces, uvs, .85, keep)
at = {int(i): n for n, i in enumerate(fids)}
new = [i for i in range(len(P)) if int(rep[i]) not in keep]
remap = np.array([at.get(int(rep[i]), -1) if int(rep[i]) in keep else -1 for i in range(len(P))])
remap[new] = np.arange(len(new)) + len(fids)
allP = np.concatenate([v[fids], P[new]]).astype(float)
alljd = np.concatenate([jawd[fids], jd[new]])
alld = {a: np.concatenate([d[fids], deltas[a][new]]) for a, d in DELTA.items()}
make('head', allP, ffaces + [[int(remap[i]) for i in f] for f in faces], np.concatenate([fuvs, uvs]), skinmat['face'], alld, weights(allP, alljd), skinmat['head'], len(ffaces))


def mouth():
    """the closed bag behind the lips: dark red-brown at the front, near black at the back"""
    used = sorted({i for f in lining for i in f}); r = {o: n for n, o in enumerate(used)}
    ids = mouth_ids[used]; F = [[r[i] for i in f] for f in lining]
    z = v[ids][:, 2]; depth = np.clip((z.max() - z) / 3.2, 0, 1)
    ramp = np.linspace(0, 1, 64)[None, :, None]
    col = (1 - ramp) ** 1.6 * np.array((.36, .115, .10)) + (1 - (1 - ramp) ** 1.6) * np.array((.035, .012, .012))  # sRGB
    mat = material(f'mouth_{role}', save(np.repeat(col, 8, 0).astype(np.float32), 'mouth'), rough=.6)
    uv = np.array([(.02 + .96 * depth[i], .5) for f in F for i in f])
    make('mouth', v[ids], F, uv, mat, {a: d[ids] for a, d in DELTA.items()}, weights(v[ids], jawd[ids]))

mouth()

def scarf(P):
    """a knit collar over the join between head and body"""
    ring = P[(np.abs(P[:, 1] + 9.6) < .6)]
    cz = (ring[:, 2].max() + ring[:, 2].min()) / 2
    rx, rz = np.abs(ring[:, 0]).max(), (ring[:, 2].max() - ring[:, 2].min()) / 2
    cloud = np.concatenate([P, BODY])
    n, rows = 56, [(-9.3, .02), (-8.9, .42), (-9.25, .72), (-10.0, .55), (-10.7, .85), (-11.3, .5), (-12.0, .2), (-13.2, .12), (-14.6, .12)]
    th = np.arange(n) / n * 2 * np.pi
    V = []
    for k, (yy, out_) in enumerate(rows):
        fold = .16 * np.sin(3 * th + 1.7 * k) + .09 * np.sin(8 * th - 2.3 * k)
        x = np.sin(th) * (rx + out_ + fold); z = cz + np.cos(th) * (rz + out_ + fold) + .55 * max(0, -11.5 - yy) * np.clip(np.cos(th), 0, 1)  # follow the chest forward
        y = yy + ROLES[role].get('scarfup', 0) * max(0, 1 - k / 6) - .75 * np.clip(np.cos(th), 0, 1) ** 2 * max(0, 1 - k / 5) + .12 * np.sin(5 * th + k)
        # whatever skin lies under this ring stays under it
        band = cloud[np.abs(cloud[:, 1] - y.mean()) < .9] - (0, 0, cz)
        ang = np.arctan2(band[:, 0], band[:, 2]); rad = np.hypot(band[:, 0], band[:, 2])
        near = rad < max(rx, rz) + 1.4
        need = np.array([rad[near & (np.abs(np.angle(np.exp(1j * (ang - t)))) < .2)].max(initial=0) for t in th])
        need = np.maximum(need, (np.roll(need, 1) + np.roll(need, -1)) / 2) + .3
        now = np.hypot(x, z - cz); grow = np.maximum(need / np.maximum(now, 1e-6), 1)
        x, z = x * grow, cz + (z - cz) * grow
        V.append(np.stack([x, y, z], 1))
    V = np.concatenate(V)
    F = [[k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i] for k in range(len(rows) - 1) for i in range(n)]
    cloth = material(f'scarf_{role}', None, rough=.92)
    cloth.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*ROLES[role].get('scarf', (.02, .022, .025)), 1)
    make('scarf', V, F, np.zeros((len(F) * 4, 2)), cloth, {}, weights(V, np.zeros(len(V))))

scarf(allP)

def headscarf():
    """cloth over the skull from a little behind the hairline, tied at the nape: the face stays open"""
    ids, faces, _, _ = m.part('M_Face', 'M_BackHead')
    P = v[ids]; by = brow_y(v)
    h = hairline(P, by) + .4 - .15 * np.sin(P[:, 0] * 1.3) * np.sin(P[:, 2] * .9)
    on = (h > 0) & (P[:, 1] > -3.0)
    sel = [f for f in faces if all(on[i] for i in f)]
    used = sorted({i for f in sel for i in f}); r = {o: n for n, o in enumerate(used)}
    Q = P[used].astype(float)
    c = np.array((0, 4.0, 0)); d = Q - c; d /= np.linalg.norm(d, axis=1)[:, None]
    fold = .18 * np.sin(Q[:, 0] * 1.9 + Q[:, 1]) * np.sin(Q[:, 2] * 1.4 - Q[:, 1] * .7)
    Q += d * (.55 + .5 * smooth(.0, 3.0, h[used]) + fold)[:, None]
    F = [[r[i] for i in f] for f in sel]
    # whole faces leave a stair-stepped hem: relax the open edge along itself
    count = {}
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]): count[frozenset((a, b))] = count.get(frozenset((a, b)), 0) + 1
    hem = {}
    for e, n in count.items():
        if n == 1:
            a, b = tuple(e); hem.setdefault(a, []).append(b); hem.setdefault(b, []).append(a)
    for _ in range(8):
        Q0 = Q.copy()
        for i, near in hem.items(): Q[i] = .5 * Q0[i] + .5 * Q0[near].mean(axis=0)
    # cloth, all in two maps: soft folds that run back to a knot at the nape, a weave, and a faded colour
    ax = np.array((0, -1.5, -9.0)) - c; ax /= np.linalg.norm(ax)
    up = np.array((0, 1.0, 0)) - ax * ax[1]; up /= np.linalg.norm(up); right = np.cross(up, ax)
    q = Q - c; q /= np.linalg.norm(q, axis=1)[:, None]
    uv = np.stack([np.arctan2(q @ right, q @ up) / (2 * np.pi) + .5, np.arccos(np.clip(q @ ax, -1, 1)) / np.pi], 1)
    per = []
    for f in F:
        a = uv[f].copy()
        if np.ptp(a[:, 0]) > .5: a[a[:, 0] < .5, 0] += 1
        per.append(a)
    W, H, R = 1024, 512, 9.5  # texels, and the skull's radius in cm
    u, w = np.meshgrid((np.arange(W) + .5) / W, 1 - (np.arange(H) + .5) / H)  # row 0 of the image is v = 1
    psi, th = (u - .5) * 2 * np.pi, w * np.pi
    ph = 5 * psi + 1.1 * np.sin(2 * th + psi) + .4 * np.sin(3 * psi)
    fold = np.sin(ph) + .28 * np.sin(2 * ph + 1.0)
    rib = np.abs(np.sin(np.pi * u * 96 + .7 * np.sin(2 * np.pi * w * 17)))
    stitch = np.abs(np.sin(np.pi * w * 70 + 1.6 * rib))
    weave = 1.9 * (.6 * rib + .4 * stitch) - 1.2 + .5 * np.sin(2 * np.pi * u * 211 + 9 * w) * np.sin(2 * np.pi * w * 157 + 5 * u)
    soft = smooth(.25, .9, th) * smooth(.35, 1.2, np.abs(psi))  # none at the front, where they ran into one pleat
    height = .46 * fold * soft * (.75 + .25 * np.sin(2 * psi + 3 * th)) + .045 * weave
    dx = np.gradient(height, axis=1) / (2 * np.pi * R * np.maximum(np.sin(th), .2) / W)
    dy = -np.gradient(height, axis=0) / (np.pi * R / H)
    n = np.stack([-dx, -dy, np.ones_like(dx)], 2); n /= np.linalg.norm(n, axis=2)[..., None]
    base = np.array(ROLES[role]['headscarf']) * .68
    base = base * .72 + base.mean() * .28  # washed out
    patch = np.sin(5 * psi + 4 * np.sin(3 * th)) * np.sin(7 * th + 2 * np.sin(4 * psi))
    shade = (1 + .05 * patch) * (1 - .14 * np.clip(-fold, 0, 1) * soft) * (1 + .2 * weave)
    col = np.clip(base[None, None] * shade[..., None], 0, 1) ** (1 / 2.2)
    cloth = material(f'headscarf_{role}', save(col, 'headscarf_col'), save(n * .5 + .5, 'headscarf_nrm', jpg=False), rough=1.0)
    make('headscarf', Q, F, np.concatenate(per), cloth, {}, weights(Q, np.zeros(len(Q))))
    # a rolled hem, 6 to 8 mm thick and slightly uneven, along the whole open edge
    seen = set()
    for start in hem:
        if start in seen: continue
        loop, prev, i = [start], None, start
        seen.add(start)
        while True:
            step = [j for j in hem[i] if j != prev and j not in seen]
            if not step: break
            prev, i = i, step[0]; loop.append(i); seen.add(i)
        if len(loop) < 8: continue
        L = Q[loop].copy(); closed = loop[0] in hem[loop[-1]]
        for _ in range(3): L = .5 * L + .25 * (np.roll(L, 1, 0) + np.roll(L, -1, 0)) if closed else L
        out_ = L - c; out_ /= np.linalg.norm(out_, axis=1)[:, None]
        along = np.roll(L, -1, 0) - np.roll(L, 1, 0)
        if not closed: along[0], along[-1] = L[1] - L[0], L[-1] - L[-2]
        along /= np.maximum(np.linalg.norm(along, axis=1), 1e-6)[:, None]
        across = np.cross(along, out_); across /= np.maximum(np.linalg.norm(across, axis=1), 1e-6)[:, None]
        k = np.arange(len(L))
        rad = .17 + .025 * np.sin(k * .9) + .018 * np.sin(k * 2.3 + 1.0)
        ring = np.arange(8) / 8 * 2 * np.pi
        T_ = np.concatenate([L + out_ * (.1 + rad * np.cos(t))[:, None] + across * (rad * np.sin(t))[:, None] for t in ring])
        n = len(L)
        Ft = [[a * n + i, a * n + (i + 1) % n, ((a + 1) % 8) * n + (i + 1) % n, ((a + 1) % 8) * n + i] for a in range(8) for i in range(n if closed else n - 1)]
        uvt = []
        for a_ in range(8):
            for i in range(n if closed else n - 1):
                uvt += [(i * .012, a_ / 60), ((i + 1) * .012, a_ / 60), ((i + 1) * .012, (a_ + 1) / 60), (i * .012, (a_ + 1) / 60)]
        make(f'headscarf_hem{len(seen)}', T_, Ft, np.array(uvt), cloth, {}, weights(T_, np.zeros(len(T_))))

if 'headscarf' in ROLES[role]: headscarf()

tm = material(f'teeth_{role}', None, rough=.25); tm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.45, .40, .32, 1)
gm = material(f'tongue_{role}', None, rough=.35); gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.16, .045, .05, 1)
MOLARS = [(17039, 17606), (18679, 19246), (19247, 19813), (20884, 21450)]
for name, mat, mats, cell in (('teeth', tm, 'M_Teeth', 0), ('tongue', gm, 'M_GumsTongue', .24)):
    ids, faces, uvs, _ = m.part(mats)
    if name == 'teeth':
        k, nf, nu = 0, [], []
        for f in faces:
            if not any(a <= ids[f[0]] <= b for a, b in MOLARS): nf.append(f); nu += list(uvs[k:k + len(f)])
            k += len(f)
        used = sorted({i for f in nf for i in f}); r = {o: n for n, o in enumerate(used)}
        ids, faces, uvs = ids[used], [[r[i] for i in f] for f in nf], np.array(nu)
    P, faces, uvs, deltas, jd, _ = cluster(ids, faces, uvs, cell)
    P = P - np.array((0, 0, ROLES[role].get('teethback', 0)))  # a wide open smile must not push teeth through the lip
    make(name, P, faces, uvs, mat, deltas, weights(P, jd))

em = material(f'eyes_{role}', save(read_png(out(role, 'sclera.png')), 'eye'), rough=.12)
for side, bone, short in (('Left', 'eye_L', 'L'), ('Right', 'eye_R', 'R')):
    ids, faces, uvs, _ = m.part('M_Sclera' + side)
    n = len(ids); w = dict(head=np.zeros(n)); w[bone] = np.ones(n)
    make(f'eye_{short}_mesh', v[ids], faces, uvs, em, {}, w)

# ---- strands as ribbons
def ribbons(name, lines, w0, w1, mat, bind_ids, sliced=1, up=None):
    n, K, _ = lines.shape; R = np.random.default_rng(31)
    skin = strands.Skin(m, v)
    normals = np.array([skin.near(l[0])[1] for l in lines]) if up is None else np.tile(up, (n, 1))
    t = np.gradient(lines, axis=1); side = np.cross(t, normals[:, None, :]); side /= np.linalg.norm(side, axis=2, keepdims=True) + 1e-9
    wd = np.linspace(w0, w1, K)[None, :, None] * R.uniform(.7, 1.3, (n, 1, 1))
    P = np.stack([lines - side * wd / 2, lines + side * wd / 2], 2).reshape(-1, 3)
    u0 = R.integers(0, sliced, n) / sliced
    faces, uvs = [], []
    for s in range(n):
        for k in range(K - 1):
            a = s * K * 2 + k * 2
            faces.append([a, a + 1, a + 3, a + 2])
            va, vb = 1 - k / (K - 1), 1 - (k + 1) / (K - 1)
            uvs += [(u0[s], va), (u0[s] + .999 / sliced, va), (u0[s] + .999 / sliced, vb), (u0[s], vb)]
    # ride the nearest mesh vertex so lids, brows and scalp carry their strands through every morph
    t_ = KDTree(len(bind_ids))
    for i in bind_ids: t_.insert(Vector(v[i]), int(i))
    t_.balance()
    near = np.array([t_.find(Vector(p))[1] for p in P])
    make(name, P, faces, np.array(uvs), mat, {a: d[near] for a, d in DELTA.items()}, weights(P, jawd[near]))

from mathutils import Vector
from mathutils.kdtree import KDTree

def flat(name, rgb, rough):
    mat = material(name, None, rough=rough); mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*rgb, 1); return mat

lash_ids = m.part('M_EyeLashes')[0]
skin_ids = m.part('M_Face', 'M_BackHead')[0]
L_ = strands.lashes(m, v)
L_ = L_[L_[:, 0, 1] > v[LM[36:48], 1].mean()][::3]  # upper lids only: the lower row read as a dotted line
ribbons('lashes', L_[:, [0, 2, 3, 5]], .035, .004, flat(f'lashes_{role}', (.018, .010, .008), .5), lash_ids, up=np.array((0, .3, 1.0)))
def brow_shape(B_):
    """each person's own line: (arch at the middle, drop at the tail), cm"""
    arch, tail = ROLES[role].get('browline', (0, 0))
    u = np.clip((np.abs(B_[..., 0]) - 1.0) / 4.5, 0, 1)
    B_[..., 1] += arch * np.sin(np.pi * u) - tail * u * u
    B_[..., 2] += .03
    return B_

ribbons('brows', brow_shape(strands.brows(m, v, count=850, K=3)), .05 * ROLES[role].get('browk', 1), .008, flat(f'brows_{role}', ROLES[role]['brow'], .9), skin_ids)

def hair_texture():
    R = np.random.default_rng(8); H, W, S = 512, 512, 8
    a = np.zeros((H, W), np.float32); shade = np.ones((H, W), np.float32)
    yy = np.arange(H)
    for s in range(S):
        for _ in range(26):
            x0 = s * 64 + R.uniform(5, 59); wob = R.uniform(0, 3); ph = R.uniform(0, 6.3); end = int(H * R.uniform(.55, 1.0)); tone = R.uniform(.55, 1.45)
            x = x0 + wob * np.sin(yy / 90 + ph) + (s * 64 + 32 - x0) * .35 * (yy / H) ** 2
            width = 1.5 * np.clip((end - yy) / (end * .5), 0, 1)
            for dx in range(-2, 3):
                xi = np.clip(np.round(x).astype(int) + dx, 0, W - 1)
                al = np.clip(width + .5 - np.abs(xi - x), 0, 1) * (yy < end)
                better = al > a[yy, xi]
                shade[yy[better], xi[better]] = tone; a[yy, xi] = np.maximum(a[yy, xi], al)
    rgb = np.array(ROLES[role]['brow'], np.float32) ** .45 * shade[..., None]
    p = f'{D}/hair.png'; write_png(p, (np.clip(np.dstack([rgb, a]), 0, 1) * 255 + .5).astype(np.uint8)); return p

H = strands.hair(m, v, count=2100, K=8, seed=5)
H = H[:, [0, 1, 3, 5, 7]]
ribbons('hair', H, .62, .18, material(f'hair_{role}', hair_texture(), rough=.42, alpha=True), skin_ids, sliced=8)

tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in sc.collection.objects if o.type == 'MESH'}
print('tris', tris, 'head without hair', sum(n for k, n in tris.items() if k != 'hair'))
bpy.ops.export_scene.gltf(filepath=f'{D}/head_{role}.glb', export_format='GLB', export_yup=True, export_skins=True, export_morph=True,
                          export_morph_normal=False, export_try_sparse_sk=True, export_animations=False, export_image_format='AUTO')
print('morphs', len(DELTA), sorted(DELTA))
print('bytes', os.path.getsize(f'{D}/head_{role}.glb'))
