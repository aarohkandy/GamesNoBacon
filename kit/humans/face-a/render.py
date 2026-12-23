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
    neutral={'eyeBlink_L': .14, 'eyeBlink_R': .19, 'eyeSquint_L': .15, 'eyeSquint_R': .10, 'browInnerUp_L': .12, 'mouthFrown_L': .08, 'mouthFrown_R': .03, 'jawOpen': .025, 'mouthPress_R': .05},
    shock={'browInnerUp_L': .75, 'browInnerUp_R': .55, 'browOuterUp_L': .35, 'browOuterUp_R': .05, 'eyeWide_L': .22, 'eyeWide_R': .34, 'jawOpen': .16, 'mouthLowerDown_L': .22, 'mouthLowerDown_R': .14, 'mouthStretch_L': .18, 'mouthStretch_R': .10, 'mouthFrown_L': .28, 'mouthFrown_R': .18, 'noseSneer_L': .08},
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

def jacket(mat):
    ys = [-10.6, -11.6, -13.0, -15.0, -17.5, -21, -27, -36]
    hw = [6.6, 7.0, 8.6, 12.0, 16.0, 19.5, 21.5, 22.5]
    hd = [6.4, 6.9, 7.6, 8.4, 9.2, 10, 10.5, 10.5]
    cz = [1.2, 1.2, .7, -.2, -.6, -1.0, -1.2, -1.2]
    N = 96
    ys2 = np.linspace(0, len(ys) - 1, 60)
    P = np.zeros((len(ys2), N, 3))
    for i, t in enumerate(ys2):
        y, a, b, c = (np.interp(t, range(len(ys)), q) for q in (ys, hw, hd, cz))
        for j in range(N):
            th = j / N * 2 * math.pi; s, co = math.sin(th), math.cos(th)
            vee = max(0, co) ** 8 * 5.0 * max(0, 1 - t / 3.5)
            fold = .22 * math.sin(th * 7 + y * .9) * math.sin(y * .55 + th * 3) + .1 * math.sin(th * 17 - y * 1.7)
            P[i, j] = (s * (a + fold), y - vee + .25 * math.sin(th * 5 + t) * min(t, 1), c + co * (b + fold) + (.9 * max(0, co) ** 8 if vee else 0))
    faces = [[i * N + j, (i + 1) * N + j, (i + 1) * N + (j + 1) % N, i * N + (j + 1) % N] for i in range(len(ys2) - 1) for j in range(N)]
    ob = mesh('jacket', B(P.reshape(-1, 3)), faces, mat=mat)
    so = ob.modifiers.new('t', 'SOLIDIFY'); so.thickness = .004; so.offset = 0
    return ob

def build(k):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    vv = m.shape(ict.random_id(ROLES[role]['seed']), EXPR[k.get('expr', 'neutral')])
    for mats, mat, levels in ((('M_Face',), skin('face', k), 3), (('M_BackHead',), skin('head', k), 2)):
        ids, faces, uvs, _ = m.part(*mats)
        ob = mesh(mats[0], B(vv[ids]), faces, uvs, mat)
        md = ob.modifiers.new('s', 'SUBSURF'); md.levels = levels; md.render_levels = levels; md.uv_smooth = 'PRESERVE_BOUNDARIES'
    teeth = principled('teeth', (.42, .36, .27), .22, Subsurface_Weight=.5, Subsurface_Scale=.002)
    gums = principled('gums', (.20, .055, .06), .32, Subsurface_Weight=.5, Subsurface_Scale=.003)
    wet = principled('wet', (.8, .8, .8), .03, Alpha=.10)
    for name, mat in (('M_Teeth', teeth), ('M_GumsTongue', gums), ('M_LacrimalFluid', wet)):
        ids, faces, uvs, _ = m.part(name)
        ob = mesh(name, B(vv[ids]), faces, None, mat)
        md = ob.modifiers.new('s', 'SUBSURF'); md.render_levels = 1
    face_y, face_z = float(v[LM[36:48], 1].mean()), float(v[LM[30], 2])
    sm, im = eye_materials()
    tgt = Vector(B((0, face_y - k.get('drop', 5.0), face_z - 3.0)).tolist())
    dist = k.get('dist', 1.62); yaw = math.radians(k.get('yaw', 9)); pitch = math.radians(k.get('pitch', 1.5))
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
    hb = nt.nodes.new('ShaderNodeBsdfHairPrincipled'); hb.parametrization = 'MELANIN'
    hb.inputs['Melanin'].default_value = k.get('melanin', .72); hb.inputs['Melanin Redness'].default_value = k.get('redness', .92)
    hb.inputs['Roughness'].default_value = k.get('hrough', .24); hb.inputs['Radial Roughness'].default_value = .45; hb.inputs['Random Roughness'].default_value = .2; hb.inputs['Random Color'].default_value = .35
    nt.links.new(hb.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    bm, nt, _ = material('brow'); nt.nodes.remove(nt.nodes['Principled BSDF'])
    bb = nt.nodes.new('ShaderNodeBsdfHairPrincipled'); bb.parametrization = 'MELANIN'
    bb.inputs['Melanin'].default_value = .70; bb.inputs['Melanin Redness'].default_value = .75; bb.inputs['Roughness'].default_value = .35; bb.inputs['Random Color'].default_value = .4
    nt.links.new(bb.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    lm_ = principled('lash', (.028, .016, .012), .35)
    if not k.get('nohair'):
        curves('hair', strands.hair(m, vv, count=k.get('hairs', 42000), length=k.get('hlen', 1.0)), .0048, .0008, hm)
    curves('brows', strands.brows(m, vv), .0046, .0008, bm)
    curves('lashes', strands.lashes(m, vv), .0062, .0010, lm_)
    cloth = principled('cloth', (.012, .015, .022), .62, Sheen_Weight=.25, Sheen_Roughness=.4)
    nt = cloth.node_tree; nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 420; bu = nt.nodes.new('ShaderNodeBump')
    bu.inputs['Distance'].default_value = .0012; nt.links.new(nz.outputs['Fac'], bu.inputs['Height']); nt.links.new(bu.outputs['Normal'], nt.nodes['Principled BSDF'].inputs['Normal'])
    jacket(cloth)
    cam = bpy.data.cameras.new('c'); cam.lens = 85; cam.sensor_width = 36
    cam.dof.use_dof = True; cam.dof.aperture_fstop = k.get('fstop', 2.2)
    cam.dof.focus_distance = (Vector(B((0, face_y, float(v[LM[39], 2]) + .6)).tolist()) - cam_pos).length
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.location = cam_pos; look(co, tgt)
    head = Vector(B((0, face_y - 1, face_z - 3)).tolist())
    R_ = lambda x, y, z: head + Vector((x, y, z))
    area('key', R_(k.get('kx', -.55), -1.25, k.get('kz', .42)), head, k.get('key', 9.0), .8, (1.0, .93, .86))
    area('fill', R_(.95, -1.1, -.15), head, k.get('fill', 2.0), 1.2, (.72, .80, .92))
    area('rimL', R_(-.62, .42, .12), head, k.get('rim', 7.0), .10, (.32, .58, 1.0), .7)
    area('rimR', R_(.66, .36, .04), head, k.get('rim2', 9.0), .12, (.50, .78, 1.0), .6)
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
    for tower in range(11):
        tx = R.uniform(-2.6, 2.6); ty = R.uniform(4.0, 9.0); c = cols[R.choice(6, p=[.3, .25, .15, .08, .12, .1])]
        wide = R.uniform(.12, .38)
        for _ in range(int(R.uniform(25, 70))):
            box(tx + int(R.integers(-4, 5)) * wide / 4, ty, tgt.z + R.uniform(-1.5, 1.7), .012, .008, em(c, float(R.choice([.6, 1.5, 4.0]))))
    for bx, bz, sx, sz, c, s in ((-1.25, .42, .36, .030, (.05, .55, .85), 3.0), (.98, .06, .42, .028, (.1, .85, .7), 2.2), (.86, -.3, .028, .38, (.1, .75, .65), 1.4), (-.9, -.5, .15, .02, (.7, .2, .5), 1.5)):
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
