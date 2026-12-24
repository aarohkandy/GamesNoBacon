# The ward's sleepers: a real body laid on a mattress, a blanket dropped over it by cloth simulation,
# a dented pillow and a head with shut eyes. Four of them; baths.js lays them in the seven beds.
#   python3 kit/farm.py bake scripts/render-sleepers.py  -> assets/models/sets/sleepers/sleepers.glb
# Inputs: MakeHuman system assets and face units (both CC0), unpacked under downloads/mpfb (not in the repo).
# Bed-local, Blender: head towards +Y, mattress top at z = .60 (in three: head towards -z, top at y = .60).
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix, noise
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

GB = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = GB + '/afterlight/assets/models/sets/sleepers/sleepers.glb'
TOP = .60
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
scene = bpy.context.scene

def link(o):
    scene.collection.objects.link(o)
    return o

def apply_modifiers(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
    o.modifiers.clear()
    o.data = me

def turn(arm, name, axis, angle):
    pb = arm.pose.bones.get(name)
    if not pb:
        print('NOBONE', name); return
    bpy.context.view_layer.update()
    head = pb.head.copy()
    local = arm.matrix_world.to_3x3().inverted() @ Vector(axis)
    pb.matrix = Matrix.Translation(head) @ Matrix.Rotation(angle, 4, local) @ Matrix.Translation(-head) @ pb.matrix
    bpy.context.view_layer.update()

DL = os.environ.get('MPFB_DATA') or os.path.join(os.path.dirname(GB), 'downloads', 'mpfb')
SYS = DL + '/system/x'
FU = DL + '/faceunits/x/targets/faceunits'

def read_target(path, n):
    d = {}
    for line in open(path):
        p = line.split()
        if len(p) == 4 and p[0].isdigit() and int(p[0]) < n:
            x, y, z = map(float, p[1:])
            d[int(p[0])] = Vector((x * .1, -z * .1, y * .1))
    return d

def textured(name, path, size, rough, alpha=False, tint=(1, 1, 1)):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    img = bpy.data.images.load(path, check_existing=True)
    if img.size[0] > size:
        img.scale(size, size)
        img.pack()
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = img
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if alpha:
        nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    return m

def png(folder):
    return next(os.path.join(folder, f) for f in sorted(os.listdir(folder)) if f.endswith('.png') and 'diffuse' in f) if any('diffuse' in f for f in os.listdir(folder)) \
        else next(os.path.join(folder, f) for f in sorted(os.listdir(folder)) if f.endswith('.png'))

def person(spec, side, roll_to, seed):
    sex, age, skin, hair, brow = spec
    R = random.Random(seed)
    macro = TargetService.get_default_macro_info_dict()
    macro.update({'gender': 0.0 if sex == 'female' else 1.0, 'age': age, 'weight': R.uniform(.35, .6), 'muscle': R.uniform(.35, .55),
                  'race': {'caucasian': .8, 'african': .1, 'asian': .1}})
    base = HumanService.create_human(macro_detail_dict=macro, feet_on_ground=True)
    TargetService.bake_targets(base)
    rig = HumanService.add_builtin_rig(base, 'game_engine')
    n_base = len(base.data.vertices)
    extra = {}
    for kind, folder, name, atype in (('hair', 'hair', hair, 'Hair'), ('brows', 'eyebrows', brow, 'Eyebrows')):
        o = HumanService.add_mhclo_asset(os.path.join(SYS, folder, name, name + '.mhclo'), base, asset_type=atype, subdiv_levels=0, set_up_rigging=True)
        extra[kind] = o
    # shut eyes, lips barely parted
    for unit in ('eyeBlinkLeft', 'eyeBlinkRight'):
        delta = read_target(os.path.join(FU, unit + '.target'), n_base)
        keys = base.data.shape_keys
        for i, d in delta.items():
            base.data.vertices[i].co += d
            if keys:
                for kb in keys.key_blocks:
                    kb.data[i].co += d
    base.data.update()
    body_group = base.vertex_groups['body'].index
    keep = [any(g.group == body_group and g.weight > .5 for g in v.groups) for v in base.data.vertices]
    head_ids = {g.index for g in base.vertex_groups if g.name in ('head', 'neck_01')}
    is_head = [sum(g.weight for g in v.groups if g.group in head_ids) > .45 for v in base.data.vertices]
    for md in list(base.modifiers):
        if md.type != 'ARMATURE':
            base.modifiers.remove(md)
    for o in extra.values():
        for md in list(o.modifiers):
            if md.type != 'ARMATURE':
                o.modifiers.remove(md)
    arm = rig
    for s, k in (('l', 1), ('r', -1)):
        bend = (.36 + k * .12) if side else (.2 if k > 0 else .03)
        turn(arm, f'thigh_{s}', (1, 0, 0), -bend)
        turn(arm, f'calf_{s}', (1, 0, 0), bend * (1.7 if side else 1.9))
        turn(arm, f'foot_{s}', (1, 0, 0), .5)
        if side:
            aim(arm, f'upperarm_{s}', f'lowerarm_{s}', (k * .02, -.3, -.95))
            aim(arm, f'lowerarm_{s}', f'hand_{s}', (-k * .2, -.9, .1))
        else:
            aim(arm, f'upperarm_{s}', f'lowerarm_{s}', (k * .14, .02, -1))
            aim(arm, f'lowerarm_{s}', f'hand_{s}', (-k * (.1 if k > 0 else .45), -.2, -1))
    turn(arm, 'neck_01', (1, 0, 0), .22 if side else .1)
    turn(arm, 'head', (0, 0, 1), R.uniform(-.2, .2) if side else roll_to * .65)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    def baked_mesh(o):
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
        me.transform(o.matrix_world)
        return me
    full = baked_mesh(base)
    assert len(full.vertices) == n_base
    def part(name, want):
        bm = bmesh.new(); bm.from_mesh(full); bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[v for v, i in zip(bm.verts, range(n_base)) if not want(i)], context='VERTS')
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
        me.materials.clear()
        return me
    baked = {'head_skin': part('head_skin', lambda i: keep[i] and is_head[i]), 'body': part('body', lambda i: keep[i] and not is_head[i]),
             'head_hair': baked_mesh(extra['hair']), 'head_brows': baked_mesh(extra['brows'])}
    for k in ('head_hair', 'head_brows', 'head_skin'):
        baked[k].materials.clear()
    baked['head_skin'].materials.append(textured(f'skin{seed}', png(os.path.join(SYS, 'skins', skin)), 512, .65))
    baked['head_hair'].materials.append(textured(f'hair{seed}', png(os.path.join(SYS, 'hair', hair)), 512, .7, True))
    baked['head_brows'].materials.append(textured(f'brow{seed}', png(os.path.join(SYS, 'eyebrows', brow)), 256, .8, True))
    for me in baked.values():
        for p in me.polygons:
            p.material_index = 0
    hand_ids = {g.index for g in base.vertex_groups if g.name.startswith(('hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))}
    flags = [float(sum(g.weight for g in v.groups if g.group in hand_ids) > .5) for i, v in enumerate(base.data.vertices) if keep[i] and not is_head[i]]
    baked['body'].attributes.new('hand', 'FLOAT', 'POINT').data.foreach_set('value', flags)
    for o in [base, rig, *extra.values()]:
        bpy.data.objects.remove(o)
    head_names = ['head_skin', 'head_hair', 'head_brows']
    # lay it down: head to +Y, front up; a side sleeper rolls onto one shoulder, the head sinking with it
    H = max(v.co.z for me in baked.values() for v in me.vertices)
    s = (1.62 + R.uniform(-.05, .05)) / H if sex == 'female' else (1.72 + R.uniform(-.04, .04)) / H
    lay = Matrix.Rotation(-math.pi / 2, 4, 'X')
    for me in baked.values():
        me.transform(Matrix.Scale(s, 4))
        me.transform(lay)
        if side:
            me.transform(Matrix.Rotation(roll_to * 1.38, 4, 'Y'))
    head_names = [n for n in baked if n.startswith('head_')]
    hv = [v.co for v in baked['head_skin'].vertices]
    hc = sum(hv, Vector()) / len(hv)
    body_z = sorted(v.co.z for n, me in baked.items() if not n.startswith('head_') for v in me.vertices)
    drop = TOP - .025 - body_z[len(body_z) // 50]
    move = Matrix.Translation((-hc.x + R.uniform(-.04, .04), .70 - hc.y, drop))
    for me in baked.values():
        me.transform(move)
    # the head rests on the pillow, not through it
    low = min(v.co.z for v in baked['head_skin'].vertices if v.co.y > .66)
    lift = max(0, TOP + .045 - low)
    for n in head_names:
        baked[n].transform(Matrix.Translation((0, 0, lift)))
    return baked, head_names, hc.z + drop + lift

def aim(arm, name, child, direction):
    """turn a bone until it points from its joint to the next one along `direction` (standing, facing -Y)"""
    bpy.context.view_layer.update()
    pb = arm.pose.bones[name]
    head = pb.head.copy()
    have = (arm.pose.bones[child].head - head).normalized()
    want = (arm.matrix_world.to_3x3().inverted() @ Vector(direction)).normalized()
    pb.matrix = Matrix.Translation(head) @ have.rotation_difference(want).to_matrix().to_4x4() @ Matrix.Translation(-head) @ pb.matrix
    bpy.context.view_layer.update()

def box_object(name, sx, sy, z0, z1, bevel=.05):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(sx, sy, z1 - z0), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, 0, (z0 + z1) / 2), verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=3, affect='EDGES')
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return link(bpy.data.objects.new(name, me))

def colliding(o):
    o.modifiers.new('c', 'COLLISION')
    o.collision.thickness_outer = .012
    o.collision.cloth_friction = 40
    o.collision.damping = .8

def grid(name, w, y0, y1, nx, ny, z, seed, rumple):
    R = random.Random(seed)
    verts, faces, uvs = [], [], []
    px = R.uniform(0, 30)
    for j in range(ny + 1):
        for i in range(nx + 1):
            u, v = i / nx, j / ny
            x, y = (u - .5) * w, y0 + (y1 - y0) * v
            n = noise.noise((x * 5 + px, y * 5, seed))
            n2 = noise.noise((x * 13, y * 9 + px, seed * 2))
            verts.append((x + rumple * .05 * n2, y + rumple * .06 * n, z + rumple * (.07 * n + .025 * n2)))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    lay = me.uv_layers.new(name='UVMap')
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            lay.data[li].uv = ((vi % (nx + 1)) / nx * 4, (vi // (nx + 1)) / ny * 5)
    return link(bpy.data.objects.new(name, me))

def pillow(seed, head_x, dent):
    R = random.Random(seed)
    o = grid(f'pillow', .6, .50, .92, 30, 22, 0, seed, 0)
    top = o.data
    n = 31
    for k, v in enumerate(top.vertices):
        u, w = (k % n) / 30, (k // n) / 22
        edge = max(0.0, 1 - abs(2 * u - 1) ** 3.2) ** .5 * max(0.0, 1 - abs(2 * w - 1) ** 3.2) ** .5
        x, y = v.co.x, v.co.y
        d = math.hypot((x - head_x) * 1.2, y - .70)
        a = math.atan2(y - .70, x - head_x)
        crease = .013 * math.sin(a * 9 + noise.noise((x * 6, y * 6, seed)) * 4) * math.exp(-((d - .17) / .08) ** 2)
        h = .125 * edge * (1 - dent * math.exp(-(d / .13) ** 2)) + edge * (crease + .014 * noise.noise((x * 9, y * 9, seed * 3)))
        v.co.z = TOP - .012 + h
        # pinched corners, a sagging side
        v.co.x *= 1 - .07 * (1 - abs(2 * w - 1)) + R.uniform(-.004, .004)
        v.co.y += .012 * noise.noise((x * 4, y * 4, seed))
    return o

def cloth_material():
    material = bpy.data.materials.get('cloth')
    if material:
        return material
    material = bpy.data.materials.new('cloth')
    material.use_nodes = True
    nt = material.node_tree
    col = nt.nodes.new('ShaderNodeVertexColor'); col.layer_name = 'Col'
    nt.links.new(col.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    material.use_fake_user = True
    return material

def paint(o, tone_of):
    """ambient occlusion baked into the vertices, then the cloth's own colour over it"""
    me = o.data
    me.materials.clear(); me.materials.append(cloth_material())
    attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = attr
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    attr = me.color_attributes['Col']
    for i, v in enumerate(me.vertices):
        ao = attr.data[i].color[0]
        tone = tone_of(i, v.co)
        k = .3 + .7 * ao
        attr.data[i].color = (tone[0] * k, tone[1] * k, tone[2] * k, 1)

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 64
world = bpy.data.worlds.new('w'); scene.world = world
world.light_settings.distance = .25

VARIANTS = [(('female', .8, 'old_caucasian_female', 'long01', 'eyebrow001'), False, 1), (('male', .55, 'young_caucasian_male', 'short02', 'eyebrow006'), True, 1),
            (('female', .5, 'young_caucasian_female', 'bob01', 'eyebrow002'), True, -1), (('male', .85, 'old_caucasian_male', 'short04', 'eyebrow009'), False, -1)]
keep = []
for n, (spec, side, roll) in enumerate(VARIANTS):
    sex = spec[0]
    baked, head_names, head_z = person(spec, side, roll, 5 + n)
    body = []
    for name, me in baked.items():
        if not name.startswith('head_'):
            o = link(bpy.data.objects.new(f'body{n}', me)); colliding(o); body.append(o)
    hv = [v.co for v in baked['head_skin'].vertices]
    hx = sum(p.x for p in hv) / len(hv)
    mattress = box_object('mattress', .86, 1.92, .38, TOP - .02); colliding(mattress)
    pil = pillow(40 + n, hx, .5)
    # a nightshirt over the shoulders and chest
    bm = bmesh.new(); bm.from_mesh(baked['body'])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < .18], context='VERTS')
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * (.012 + .006 * noise.noise(v.co * 28))
    me = bpy.data.meshes.new('shirt'); bm.to_mesh(me); bm.free()
    shirt = link(bpy.data.objects.new('shirt', me))
    # the blanket: from the shoulders past the foot of the bed
    top_edge = .6 - (.02 if side else 0) - .012 * n
    blanket = grid('blanket', 1.22, -1.04, top_edge, 62, 78, TOP + .36, 7 + n, .7)
    mod = blanket.modifiers.new('cloth', 'CLOTH')
    s = mod.settings
    s.quality = 8; s.mass = .35; s.air_damping = 2.5
    s.tension_stiffness = 18; s.compression_stiffness = 12; s.shear_stiffness = 8; s.bending_stiffness = 3.5
    mod.collision_settings.use_collision = True
    mod.collision_settings.distance_min = .008
    mod.collision_settings.use_self_collision = True
    mod.collision_settings.self_distance_min = .006
    mod.point_cache.frame_start = 1
    mod.point_cache.frame_end = 90
    scene.frame_start, scene.frame_end = 1, 90
    for f in range(1, 91):
        scene.frame_set(f)
    apply_modifiers(blanket)
    for o in body + [mattress]:
        o.modifiers.clear()
    head_objs = []
    for name in head_names:
        if name in ('head_skin', 'head_hair', 'head_brows'):
            o = link(bpy.data.objects.new(f'v{n}_{name}', baked[name])); head_objs.append(o)
            want = {'head_skin': 3000, 'head_hair': 3600, 'head_brows': 200}[name]
            tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
            if tris > want * 1.2:
                d = o.modifiers.new('d', 'DECIMATE'); d.ratio = want / tris
                apply_modifiers(o)
    # smooth the drape a touch, give the edge thickness, thin the mesh
    sm = blanket.modifiers.new('s', 'SMOOTH'); sm.factor = .5; sm.iterations = 2
    apply_modifiers(blanket)
    band = [v.index for v in blanket.data.vertices if v.index // 63 >= 68]
    bandset = set(band)
    for i in band:  # the sheet turned down over it
        v = blanket.data.vertices[i]
        v.co.z += .012 + .004 * math.sin(v.co.x * 40)
    so = blanket.modifiers.new('t', 'SOLIDIFY'); so.thickness = .014; so.offset = 0
    apply_modifiers(blanket)
    count = len(blanket.data.vertices) // 2
    def tone(i, co, bandset=bandset, count=count, n=n):
        if (i % count) in bandset:
            return (.55, .52, .44)
        worn = 1 + .12 * noise.noise((co.x * 5, co.y * 5, n)) + .06 * noise.noise((co.x * 23, co.y * 23, n))
        stripe = .72 if -.62 < co.y < -.56 or -.52 < co.y < -.50 else 1
        return (worn * stripe, worn * stripe, worn * stripe)
    for o in body:
        o.hide_render = False
    paint(blanket, tone)
    cloth_tone = [(.2, .24, .32), (.3, .22, .15), (.42, .36, .28), (.14, .18, .16)][n]
    hands = [d.value for d in shirt.data.attributes['hand'].data]
    paint(shirt, lambda i, co: (.5, .29, .2) if hands[i] > .5 else cloth_tone)
    shirt.name = f'v{n}_shirt'
    paint(pil, lambda i, co: (.5 + .05 * noise.noise((co.x * 9, co.y * 9, 1)), .47, .40))
    d = blanket.modifiers.new('d', 'DECIMATE'); d.ratio = .34
    apply_modifiers(blanket)
    for o in (blanket, pil, shirt):
        for p in o.data.polygons:
            p.use_smooth = True
    blanket.name, pil.name = f'v{n}_blanket', f'v{n}_pillow'
    for o in body + [mattress]:
        bpy.data.objects.remove(o)
    keep += [blanket, pil, shirt] + head_objs
    for o in keep:
        o.hide_render = True   # so the next one's occlusion is its own
    print('VARIANT', n, sex, side, 'head z', round(head_z, 3), 'tris', sum(len(p.vertices) - 2 for p in blanket.data.polygons))

for img in bpy.data.images:
    if img.size[0] > 512:
        img.scale(512, max(1, int(512 * img.size[1] / img.size[0])))
        img.pack()
for o in keep:
    o.hide_render = False
os.makedirs(os.path.dirname(OUT), exist_ok=True)
for o in bpy.data.objects:
    o.select_set(o in keep)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_animations=False,
                          export_morph=False, export_skins=False, export_vertex_color='ACTIVE', export_image_format='AUTO', export_yup=True)
print('SIZE', os.path.getsize(OUT))

# a proof picture from above the foot of the beds
for n in range(4):
    for o in keep:
        if o.name.startswith(f'v{n}_'):
            o.location.x = (n - 1.5) * 1.45
    box_object(f'm{n}', .86, 1.92, .38, TOP - .02).location.x = (n - 1.5) * 1.45
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (.12, .13, .15, 1)
sun = link(bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')))
sun.data.energy = 2.5; sun.rotation_euler = (.5, .6, 0)
cam = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam')))
cam.location = (1.8, -3.6, 3.4)
cam.rotation_euler = (Vector((0, 0, .5)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.lens = 40
scene.camera = cam
scene.render.resolution_x, scene.render.resolution_y = 1600, 900
scene.cycles.use_denoising = True
scene.render.image_settings.file_format = 'JPEG'
scene.render.filepath = GB + '/afterlight/assets/models/sets/sleepers/proof.jpg'
bpy.ops.render.render(write_still=True)
