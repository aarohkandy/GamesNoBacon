"""blender -b -t N --python render.py -- role variants.json : Cycles look development.
variants.json = [{"out": path, "expr": "neutral|shock", "res": 745, "samples": 128, ...knobs}]"""
import bpy, sys, os, math, json, numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import strands
role, cfg = sys.argv[sys.argv.index('--') + 1:][:2]
variants = json.load(open(cfg))
m, v = neutral(role)
EXPR = dict(
    neutral={'eyeBlink_L': .04, 'eyeBlink_R': .08, 'eyeSquint_L': .10, 'eyeSquint_R': .06, 'browInnerUp_L': .12, 'mouthFrown_L': .08, 'mouthFrown_R': .03, 'jawOpen': .025, 'mouthPress_R': .05},
    shock={'browInnerUp_L': .95, 'browInnerUp_R': .65, 'browOuterUp_L': .5, 'browOuterUp_R': .05, 'eyeWide_L': .22, 'eyeWide_R': .34, 'jawOpen': .16, 'mouthLowerDown_L': .22, 'mouthLowerDown_R': .14, 'mouthStretch_L': .18, 'mouthStretch_R': .10, 'mouthFrown_L': .28, 'mouthFrown_R': .18, 'noseSneer_L': .08},
)

def B(a): a = np.asarray(a, np.float32); return np.stack([a[..., 0], -a[..., 2], a[..., 1]], -1) * .01

def mesh(name, verts, faces, uvs=None, mat=None, smooth_=True):
    me = bpy.data.meshes.new(name); me.from_pydata(verts.tolist(), [], faces)
    if uvs is not None:
        u = uvs.copy(); k = 0
        for f in faces:
            u[k:k + len(f), 0] -= math.floor(u[k:k + len(f), 0].min() + 1e-4); k += len(f)
        me.uv_layers.new(name='uv').data.foreach_set('uv', u.astype(np.float32).ravel())
    for p in me.polygons: p.use_smooth = smooth_
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    if mat: me.materials.append(mat)
    return ob

def curves(name, P, r0, r1, mat):
    n, K, _ = P.shape
    cv = bpy.data.hair_curves.new(name); cv.add_curves([K] * n)
    cv.attributes['position'].data.foreach_set('vector', B(P).astype(np.float32).ravel())
    rad = cv.attributes.get('radius') or cv.attributes.new('radius', 'FLOAT', 'POINT')
    rad.data.foreach_set('value', np.tile(np.linspace(r0, r1, K, dtype=np.float32) * .01, n))
    cv.materials.append(mat)
    ob = bpy.data.objects.new(name, cv); bpy.context.scene.collection.objects.link(ob)
    return ob

def material(name):
    mat = bpy.data.materials.new(name); mat.use_nodes = True
    return mat, mat.node_tree, mat.node_tree.nodes['Principled BSDF']

def principled(name, col, rough, **kw):
    mat, nt, b = material(name)
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough
    for k, val in kw.items(): b.inputs[k.replace('_', ' ')].default_value = val
    return mat

def tex(nt, path, color=True):
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(path); n.extension = 'EXTEND'
    if not color: n.image.colorspace_settings.name = 'Non-Color'
    return n

def skin(part, k):
    mat, nt, b = material('skin_' + part)
    col = tex(nt, out(role, part + '_col.png'))
    hsv = nt.nodes.new('ShaderNodeHueSaturation'); nt.links.new(col.outputs['Color'], hsv.inputs['Color'])
    hsv.inputs['Saturation'].default_value = k.get('sat', .92); hsv.inputs['Value'].default_value = k.get('val', .92)
    nt.links.new(hsv.outputs['Color'], b.inputs['Base Color'])
    ro = tex(nt, out(role, part + '_rough.png'), False)
    mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = k.get('rough', 1.0)
    nt.links.new(ro.outputs['Color'], mu.inputs[0]); nt.links.new(mu.outputs[0], b.inputs['Roughness'])
    nm = tex(nt, out(role, part + '_nrm.png'), False); nn = nt.nodes.new('ShaderNodeNormalMap')
    nn.inputs['Strength'].default_value = k.get('nrm', 1.0); nt.links.new(nm.outputs['Color'], nn.inputs['Color'])
    nt.links.new(nn.outputs['Normal'], b.inputs['Normal'])
    b.subsurface_method = 'RANDOM_WALK_SKIN'
    b.inputs['Subsurface Weight'].default_value = 1.0
    b.inputs['Subsurface Scale'].default_value = k.get('sss', .0028)
    b.inputs['Subsurface Radius'].default_value = (1.0, .42, .22)
    b.inputs['IOR'].default_value = 1.42
    b.inputs['Coat Weight'].default_value = k.get('coat', .05); b.inputs['Coat Roughness'].default_value = .28
    nt.links.new(nn.outputs['Normal'], b.inputs['Coat Normal'])
    return mat

def eye_materials():
    sm, nt, b = material('eye_white')
    nt.links.new(tex(nt, out(role, 'sclera.png')).outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .09
    att = nt.nodes.new('ShaderNodeAttribute'); att.attribute_name = 'cornea'
    tr = nt.nodes.new('ShaderNodeBsdfTransparent'); gl = nt.nodes.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = .015
    fr = nt.nodes.new('ShaderNodeFresnel'); fr.inputs['IOR'].default_value = 1.376
    cor = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(fr.outputs[0], cor.inputs['Fac']); nt.links.new(tr.outputs[0], cor.inputs[1]); nt.links.new(gl.outputs[0], cor.inputs[2])
    mx = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(att.outputs['Fac'], mx.inputs['Fac'])
    nt.links.new(b.outputs[0], mx.inputs[1]); nt.links.new(cor.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    im, nt2, b2 = material('iris')
    t = tex(nt2, out(role, 'iris.png'))
    nt2.links.new(t.outputs['Color'], b2.inputs['Base Color']); b2.inputs['Roughness'].default_value = .35
    nt2.links.new(t.outputs['Color'], b2.inputs['Emission Color']); b2.inputs['Emission Strength'].default_value = .012
    return sm, im

def look(o, tgt): o.rotation_euler = (tgt - o.location).to_track_quat('-Z', 'Y').to_euler()

def area(name, loc, tgt, energy, size, color, sizey=None):
    L = bpy.data.lights.new(name, 'AREA'); L.energy = energy; L.size = size; L.color = color
    if sizey: L.shape = 'RECTANGLE'; L.size_y = sizey
    o = bpy.data.objects.new(name, L); bpy.context.scene.collection.objects.link(o); o.location = loc; look(o, tgt); return o

def loft(name, mat, rows, N=128, fold=0.0, open_front=0.0, lift=None):
    """rows: (y, half width, half depth, centre z). open_front: half angle left open at the throat."""
    rows = np.array(rows, float); t = np.linspace(0, len(rows) - 1, 14 * (len(rows) - 1) + 1)
    y, a, b, c = (np.interp(t, range(len(rows)), rows[:, i]) for i in range(4))
    th = np.linspace(open_front, 2 * math.pi - open_front, N)
    S, C = np.sin(th), np.cos(th)
    f = fold * (np.sin(th[None] * 9 + y[:, None] * 1.3) * np.sin(y[:, None] * .8 + th[None] * 4) + .5 * np.sin(th[None] * 23 - y[:, None] * 2.6 + 2 * np.sin(th[None] * 5)))
    X = S * (a[:, None] + f); Z = c[:, None] + C * (b[:, None] + f); Y = np.repeat(y[:, None], N, 1) + (lift(th, t) if lift else 0)
    P = np.stack([X, Y, Z], 2); n = len(t)
    faces = [[i * N + j, (i + 1) * N + j, (i + 1) * N + j + 1, i * N + j + 1] for i in range(n - 1) for j in range(N - 1)]
    ob = mesh(name, B(P.reshape(-1, 3)), faces, mat=mat)
    so = ob.modifiers.new('t', 'SOLIDIFY'); so.thickness = .0045; so.offset = 0
    bv = ob.modifiers.new('b', 'BEVEL'); bv.width = .0015; bv.segments = 2
    return P

def jacket(mat, stitch, inner):
    v_neck = lambda depth: (lambda th, t: -depth * np.maximum(0, np.cos(th))[None] ** 10 * np.maximum(0, 1 - t / 2.5)[:, None])
    # knitted crew neck under the coat
    loft('jumper', inner, [(-10.9, 5.9, 5.9, 1.3), (-12.0, 6.5, 6.6, 1.2), (-14.5, 8.8, 7.4, .2), (-18, 12, 8.4, -.6), (-24, 15, 9, -1), (-36, 16, 9, -1.2)], fold=.06, lift=v_neck(1.6))
    body = loft('coat', mat, [(-12.4, 7.6, 7.2, .8), (-13.4, 9.4, 7.9, .4), (-15.2, 13.0, 8.7, -.3), (-17.8, 16.8, 9.5, -.7), (-21.5, 19.8, 10.2, -1.0), (-27, 21.6, 10.7, -1.2), (-36, 22.6, 10.8, -1.2)], fold=.10, open_front=.10, lift=v_neck(6.5))
    # stand collar, taller behind, uneven, open at the throat
    stand = lambda th, t: (-3.2 * np.maximum(0, np.cos(th)) ** 3 + .35 * np.sin(th) + .15 * np.sin(th * 7))[None] * (1 - t / 3)[:, None]
    col = loft('collar', mat, [(-8.6, 7.3, 7.0, .2), (-10.4, 7.0, 6.9, .6), (-12.2, 7.8, 7.5, .8), (-13.6, 9.3, 8.1, .4)], fold=.12, open_front=.34, lift=stand)
    for P, rows in ((col, (1, -6)), (body, (4,))):
        for r in rows:
            curves('seam%d' % r, P[r][None, :, :] * 1.012, .045, .045, stitch)
    for j in (0, -1):
        curves('edge%d' % j, body[:, j][None] + np.array((0, 0, .15)), .09, .09, stitch)
        curves('cedge%d' % j, col[:, j][None], .16, .16, stitch)

def build(k):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    vv = m.shape(ict.random_id(ROLES[role]['seed']), EXPR[k.get('expr', 'neutral')])
    ids, faces, uvs, fmat = m.part('M_Face', 'M_BackHead')
    ob = mesh('head', B(vv[ids]), faces, uvs, skin('face', k))
    ob.data.materials.append(skin('head', k))
    ob.data.polygons.foreach_set('material_index', (fmat == m.mats.index('M_BackHead')).astype(np.int32))
    md = ob.modifiers.new('s', 'SUBSURF'); md.levels = 3; md.render_levels = 3; md.uv_smooth = 'PRESERVE_BOUNDARIES'
    teeth = principled('teeth', (.42, .36, .27), .22, Subsurface_Weight=.5, Subsurface_Scale=.002)
    gums = principled('gums', (.20, .055, .06), .32, Subsurface_Weight=.5, Subsurface_Scale=.003)
    wet = principled('wet', (.8, .8, .8), .03, Alpha=.10)
    for name, mat in (('M_Teeth', teeth), ('M_GumsTongue', gums), ('M_LacrimalFluid', wet)):
        ids, faces, uvs, _ = m.part(name)
        ob = mesh(name, B(vv[ids]), faces, None, mat)
        md = ob.modifiers.new('s', 'SUBSURF'); md.render_levels = 1
    face_y, face_z = float(v[LM[36:48], 1].mean()), float(v[LM[30], 2])
    sm, im = eye_materials()
    tgt = Vector(B((0, face_y - k.get('drop', 4.4), face_z - 3.0)).tolist())
    dist = k.get('dist', 1.34); yaw = math.radians(k.get('yaw', 9)); pitch = math.radians(k.get('pitch', 1.5))
    cam_pos = tgt + Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch))) * dist
    for side in ('Left', 'Right'):
        sid = m.part(f'M_Sclera{side}')[0]; A = np.c_[2 * vv[sid], np.ones(len(sid))]
        c = np.linalg.lstsq(A, (vv[sid] ** 2).sum(1), rcond=None)[0][:3]
        # aim the eye a touch off the lens so it looks at something
        aim = Vector((cam_pos.x * 100 + k.get('gx', -4), cam_pos.z * 100 + k.get('gy', -2), -cam_pos.y * 100)) - Vector(c.tolist())
        R = np.array(Vector((0, 0, 1)).rotation_difference(aim.normalized()).to_matrix())
        for part, mat in (('Sclera', sm), ('Iris', im)):
            ids, faces, uvs, _ = m.part(f'M_{part}{side}')
            d = vv[ids] - c
            ob = mesh(f'{part}{side}', B(d @ R.T + c), faces, uvs, mat)
            if part == 'Sclera':
                th = np.degrees(np.arccos(np.clip(d[:, 2] / np.linalg.norm(d, axis=1), -1, 1)))
                ob.data.attributes.new('cornea', 'FLOAT', 'POINT').data.foreach_set('value', (1 - smooth(23.0, 27.0, th)).astype(np.float32))
            md = ob.modifiers.new('s', 'SUBSURF'); md.render_levels = 2
    hm, nt, _ = material('hair'); nt.nodes.remove(nt.nodes['Principled BSDF'])
    hb = nt.nodes.new('ShaderNodeBsdfHairPrincipled'); hb.parametrization = 'COLOR'
    hb.inputs['Color'].default_value = (*k.get('haircol', (.072, .019, .010)), 1)
    hb.inputs['Roughness'].default_value = k.get('hrough', .24); hb.inputs['Radial Roughness'].default_value = .45; hb.inputs['Random Roughness'].default_value = .2; 
    nt.links.new(hb.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    bm, nt, _ = material('brow'); nt.nodes.remove(nt.nodes['Principled BSDF'])
    bb = nt.nodes.new('ShaderNodeBsdfHairPrincipled'); bb.parametrization = 'MELANIN'
    bb.inputs['Melanin'].default_value = .70; bb.inputs['Melanin Redness'].default_value = .75; bb.inputs['Roughness'].default_value = .35; bb.inputs['Random Color'].default_value = .4
    nt.links.new(bb.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    lm_ = principled('lash', (.028, .016, .012), .35)
    groom = os.path.expanduser(f'~/gamesnobacon/heads/out/a/hair_{role}_strands.blend')
    if os.path.exists(groom):
        with bpy.data.libraries.load(groom) as (src, dst): dst.objects = ['hair_strands']
        for o in dst.objects:
            sc.collection.objects.link(o)
            for mat in o.data.materials:
                for n in mat.node_tree.nodes:  # dark red, not orange; a touch glossier, it is damp
                    if n.type != 'BSDF_HAIR_PRINCIPLED': continue
                    for name, f in (('Color', .5), ('Melanin', 1.12), ('Roughness', .85)):
                        s_ = n.inputs.get(name)
                        if s_ is None or s_.is_linked: continue
                        s_.default_value = [c * f for c in s_.default_value[:3]] + [1] if name == 'Color' else min(1.0, s_.default_value * f)
    else:
        curves('hair', strands.hair(m, vv, count=k.get('hairs', 62000), length=k.get('hlen', 1.0), clump=k.get('clump', .85)), .0056, .0012, hm)
    curves('brows', strands.brows(m, vv), .0040, .0006, bm)
    curves('lashes', strands.lashes(m, vv), .0062, .0010, lm_)
    cloth = principled('cloth', (.012, .014, .018), .58, Sheen_Weight=.12, Sheen_Roughness=.4)
    stitch = principled('stitch', (.045, .045, .05), .6)
    knit = principled('knit', (.055, .050, .046), .9, Sheen_Weight=.4)
    for mat, wr, we, dist in ((cloth, 75, 900, .0009), (knit, 90, 520, .0016)):
        nt = mat.node_tree; last = None
        for scale, d in ((wr, dist), (we, .0005)):
            nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = scale; nz.inputs['Detail'].default_value = 4
            co_ = nt.nodes.new('ShaderNodeNewGeometry'); nt.links.new(co_.outputs['Position'], nz.inputs['Vector'])
            bu = nt.nodes.new('ShaderNodeBump'); bu.inputs['Distance'].default_value = d; nt.links.new(nz.outputs['Fac'], bu.inputs['Height'])
            if last: nt.links.new(last, bu.inputs['Normal'])
            last = bu.outputs['Normal']
        nt.links.new(last, nt.nodes['Principled BSDF'].inputs['Normal'])
    jacket(cloth, stitch, knit)
    cam = bpy.data.cameras.new('c'); cam.lens = 85; cam.sensor_width = 36
    cam.dof.use_dof = True; cam.dof.aperture_fstop = k.get('fstop', 2.8)
    cam.dof.focus_distance = (Vector(B((0, face_y, float(v[LM[39], 2]) + .6)).tolist()) - cam_pos).length
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.location = cam_pos; look(co, tgt)
    head = Vector(B((0, face_y - 1, face_z - 3)).tolist())
    R_ = lambda x, y, z: head + Vector((x, y, z))
    area('key', R_(k.get('kx', -.85), -1.25, k.get('kz', .42)), head, k.get('key', 11.0), .8, (1.0, .93, .86))
    area('fill', R_(.95, -1.1, -.15), head, k.get('fill', 2.6), 1.2, (.72, .80, .92))
    area('rimL', R_(-.62, .42, .12), head, k.get('rim', 8.0), .10, (.22, .50, 1.0), .7)
    area('rimR', R_(.66, .36, .04), head, k.get('rim2', 11.0), .12, (.34, .72, 1.0), .6)
    area('catch', R_(-.35, -1.3, .22), head, k.get('catch', .7), .07, (.85, .92, 1.0))
    area('top', R_(.1, .35, .65), head, k.get('top', 2.0), .3, (.75, .82, 1.0))
    # city: soft discs far behind
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.010, .016, .026, 1)
    R = np.random.default_rng(21)
    emit = {}
    def em(c, s):
        if (c, s) not in emit: emit[c, s] = principled('e', (0, 0, 0), 1, Emission_Color=(*c, 1), Emission_Strength=s)
        return emit[c, s]
    def box(x, y, z, sx, sz, mat):
        V_ = np.array([(x - sx, y, z - sz), (x + sx, y, z - sz), (x + sx, y, z + sz), (x - sx, y, z + sz)], np.float32)
        mesh('b', V_, [[0, 1, 2, 3]], mat=mat, smooth_=False)
    cols = [(.15, .55, .75), (.55, .75, .9), (.9, .55, .25), (.65, .2, .55), (.2, .8, .7), (.8, .8, .85)]
    for tower in range(12):
        tx = R.uniform(-2.8, 2.8); ty = R.uniform(4.5, 10.0); c = cols[R.choice(6, p=[.34, .28, .1, .08, .12, .08])]
        ncol = int(R.integers(3, 8)); gap = R.uniform(.05, .09); top = tgt.z + R.uniform(.1, 2.6)
        for i in range(ncol):
            for row in range(44):
                if R.random() < .34: box(tx + i * gap, ty, top - row * .075, gap * .22, .013, em(c, float(R.choice([.35, .8, 2.2], p=[.55, .33, .12]))))
    for bx, bz, sx, sz, c, s in ((-1.25, .42, .36, .030, (.05, .55, .85), 3.0), (.98, .06, .42, .028, (.1, .85, .7), 2.2), (.86, -.3, .028, .38, (.1, .75, .65), 1.4), (-.9, -.5, .15, .02, (.7, .2, .5), 1.5), (-.93, -.05, .022, .62, (.25, .6, .9), .9), (1.28, .3, .018, .5, (.5, .3, .8), 1.1), (-1.5, .1, .03, .7, (.1, .7, .65), .8), (.55, -.15, .012, .55, (.9, .5, .2), .6)):
        box(bx, 4.6, tgt.z + bz, sx, sz, em(c, s))
    sc.render.engine = 'CYCLES'; sc.cycles.samples = k.get('samples', 96); sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = .012; sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 8; sc.cycles.transparent_max_bounces = 16
    sc.cycles_curves.shape = 'THICK'
    res = k.get('res', 745); sc.render.resolution_x = res; sc.render.resolution_y = round(res * 411 / 745)
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = k.get('exp', 0.0)
    if k.get('look'): sc.view_settings.look = k['look']
    sc.render.filepath = k['out']
    bpy.ops.render.render(write_still=True)

for k in variants: build(k)
