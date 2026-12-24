"""blender -b --python render.py -- CLIP [--frames a,b,..] [--samples N] [--engine CYCLES|EEVEE] [--threads N]
Renders one clip's frames to frames/CLIP/ and writes truth/CLIP.json (true 21 hand points per frame)."""
import bpy, bmesh, sys, os, math, json, random, shutil
from mathutils import Vector, Matrix, Quaternion
from bpy_extras.object_utils import world_to_camera_view

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import clips

argv = sys.argv[sys.argv.index('--') + 1:]
opt = lambda k, d: argv[argv.index(k) + 1] if k in argv else d
NAME = argv[0]
QUICK = os.environ.get('QUICK')  # training sequences: a smaller, plainer picture, several times faster
spec, keys, actions, END = clips.build(NAME)
FPS = clips.FPS
rng = random.Random(NAME)
V = Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, 'assets', spec['body'] + '.glb'))
sc = bpy.context.scene
arm = next(o for o in sc.objects if o.type == 'ARMATURE')
arm.animation_data_clear()
for o in list(sc.objects):
    if o.name.startswith('Icosphere') or o.name.startswith('tape_'):
        bpy.data.objects.remove(o)
for pb in arm.pose.bones:
    pb.rotation_mode = 'QUATERNION'
    pb.location, pb.rotation_quaternion = (0, 0, 0), (1, 0, 0, 0)
bpy.context.view_layer.update()
meshes = [o for o in sc.objects if o.type == 'MESH']


# ---------------------------------------------------------------- skin
def mat_nodes(m):
    nt = m.node_tree
    return nt, next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')


for m in bpy.data.materials:
    if not m.name.startswith('skin_'):
        continue
    nt, b = mat_nodes(m)
    link = b.inputs['Base Color'].links[0] if b.inputs['Base Color'].links else None
    if link:
        src = link.from_socket
        coord = nt.nodes.new('ShaderNodeTexCoord')
        mottle = nt.nodes.new('ShaderNodeTexNoise')
        mottle.inputs['Scale'].default_value = 34
        mottle.inputs['Detail'].default_value = 6
        nt.links.new(coord.outputs['Object'], mottle.inputs['Vector'])
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = .35, .68
        ramp.color_ramp.elements[0].color = (1.06, .86, .84, 1)
        ramp.color_ramp.elements[1].color = (.97, 1.0, .98, 1)
        nt.links.new(mottle.outputs['Fac'], ramp.inputs['Fac'])
        mul = nt.nodes.new('ShaderNodeMix')
        mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
        mul.inputs['Factor'].default_value = 1
        nt.links.new(src, mul.inputs['A'])
        nt.links.new(ramp.outputs['Color'], mul.inputs['B'])
        out = mul.outputs['Result']
        if spec['skin'] == 'dark':
            tone = nt.nodes.new('ShaderNodeMix')
            tone.data_type, tone.blend_type = 'RGBA', 'MULTIPLY'
            tone.inputs['Factor'].default_value = 1
            nt.links.new(out, tone.inputs['A'])
            tone.inputs['B'].default_value = (.24, .15, .11, 1)
            out = tone.outputs['Result']
        nt.links.new(out, b.inputs['Base Color'])
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .35
        bump.inputs['Distance'].default_value = .0015
        pore = nt.nodes.new('ShaderNodeTexNoise')
        pore.inputs['Scale'].default_value = 420
        nt.links.new(coord.outputs['Object'], pore.inputs['Vector'])
        nt.links.new(pore.outputs['Fac'], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = .46
    b.inputs['Subsurface Weight'].default_value = .6
    b.inputs['Subsurface Scale'].default_value = .006
    b.inputs['Subsurface Radius'].default_value = (1.0, .45, .25)

for o in meshes:
    if o.name == 'body' or o.name.startswith('outfit'):
        # glTF splits vertices along UV seams; weld them or subdivision tears the skin open there
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
        bm.to_mesh(o.data)
        bm.free()
        cn = o.data.attributes.get('custom_normal')
        if cn:
            o.data.attributes.remove(cn)
    for p in o.data.polygons:
        p.use_smooth = True
    if o.name == 'body' or o.name.startswith('outfit'):
        sub = o.modifiers.new('sub', 'SUBSURF')
        sub.levels = sub.render_levels = (1 if o.name == 'body' else 0) if QUICK else 2 if o.name == 'body' else 1

if spec['sleeves']:
    sleeve = bpy.data.materials.new('sleeve')
    sleeve.use_nodes = True
    nt, b = mat_nodes(sleeve)
    b.inputs['Base Color'].default_value = (*rng.choice(((.015, .025, .05), (.05, .04, .03), (.12, .12, .13))), 1)
    b.inputs['Roughness'].default_value = .85
    body = next(o for o in meshes if o.name == 'body')
    names = {g.index: g.name for g in body.vertex_groups}
    arm_vert = {v.index for v in body.data.vertices if v.groups and names[max(v.groups, key=lambda g: g.weight).group].startswith(('lowerarm', 'upperarm'))}
    body.data.materials.append(sleeve)
    push = [(v, v.normal.copy()) for v in body.data.vertices if v.index in arm_vert]
    for p in body.data.polygons:
        if all(i in arm_vert for i in p.vertices):
            p.material_index = len(body.data.materials) - 1
    for v, n in push:
        v.co += n * .009

# ---------------------------------------------------------------- rig
bones = arm.data.bones
rest = {b.name: b.matrix_local.copy() for b in bones}
head_of = {b.name: b.head_local.copy() for b in bones}
body = next(o for o in meshes if o.name == 'body')
group = {g.index: g.name for g in body.vertex_groups}
TIP = {}
FINGERS = ('thumb', 'index', 'middle', 'ring', 'pinky')
for s in 'rl':
    for f in FINGERS:
        last, prev = f'{f}_03_{s}', f'{f}_02_{s}'
        d = (head_of[last] - head_of[prev]).normalized()
        vs = [v.co for v in body.data.vertices if v.groups and group[max(v.groups, key=lambda g: g.weight).group] == last]
        if not vs:
            vs = [v.co for v in body.data.vertices for g in v.groups if group[g.group] == last and g.weight > .1]
        far = max(vs, key=lambda c: (c - head_of[last]).dot(d))
        reach = (far - head_of[last]).dot(d) * .92      # landmark sits in the pad, just inside the skin
        TIP[last] = rest[last].inverted() @ (head_of[last] + d * reach)


def frame_of(f, n):
    f = V(f).normalized()
    n = V(n)
    n = (n - f * n.dot(f)).normalized()
    return Matrix((f, n, f.cross(n))).transposed()


HANDREST = {}
for s in 'rl':
    f0 = (head_of[f'middle_01_{s}'] - head_of[f'hand_{s}']).normalized()
    lat = head_of[f'index_01_{s}'] - head_of[f'pinky_01_{s}']
    n0 = lat.cross(f0).normalized()
    if (head_of[f'thumb_03_{s}'] - head_of[f'hand_{s}']).dot(n0) < 0:
        n0 = -n0
    HANDREST[s] = (f0, n0, lat.normalized())


def pose_bone(name, q, head):
    """Put bone `name` at `head` with armature-space rotation q applied to its rest orientation."""
    m = (q.to_matrix() @ rest[name].to_3x3()).to_4x4()
    m.translation = head
    arm.pose.bones[name].matrix = m
    bpy.context.view_layer.update()


def child_head(parent, child):
    pb = arm.pose.bones[parent]
    return pb.matrix @ (rest[parent].inverted() @ head_of[child])


def solve_arm(s, st):
    side = 1 if s == 'l' else -1
    up, low, hand = f'upperarm_{s}', f'lowerarm_{s}', f'hand_{s}'
    S = child_head(f'clavicle_{s}', up)
    a = (head_of[low] - head_of[up]).length
    b = (head_of[hand] - head_of[low]).length
    W = V(st['pos'])
    to = W - S
    d = min(max(to.length, abs(a - b) + .01), a + b - .002)
    u = to.normalized()
    W = S + u * d
    pole = V((side * .9, .25, -1.0))
    pole = (pole - u * pole.dot(u)).normalized()
    ca = max(-1, min(1, (a * a + d * d - b * b) / (2 * a * d)))
    E = S + u * (a * ca) + pole * (a * math.sqrt(1 - ca * ca))
    q1 = (head_of[low] - head_of[up]).rotation_difference(E - S)
    fore = q1 @ (head_of[hand] - head_of[low])
    q2 = fore.rotation_difference(W - E) @ q1
    f0, n0, _ = HANDREST[s]
    f, n = V(st['point']).normalized(), V(st['palm'])
    qh = (frame_of(f, n) @ frame_of(f0, n0).inverted()).to_quaternion()
    # carry half of the wrist twist down the forearm so the skin does not wring
    axis = (W - E).normalized()
    rel = qh @ q2.inverted()
    proj = axis * V((rel.x, rel.y, rel.z)).dot(axis)
    twist = Quaternion((rel.w, proj.x, proj.y, proj.z))
    if twist.magnitude > 1e-6:
        twist.normalize()
        if twist.w < 0:
            twist.negate()
        q2 = Quaternion((1, 0, 0, 0)).slerp(twist, .6) @ q2
    pose_bone(up, q1, S)
    pose_bone(low, q2, child_head(up, low))
    pose_bone(hand, qh, child_head(low, hand))
    return qh


def solve_fingers(s, st, qh):
    f0, n0, lat = HANDREST[s]
    curl, spread = st['curl'], st['spread']
    for i, name in enumerate(FINGERS):
        parent = f'hand_{s}'
        q = qh.copy()
        chain = [f'{name}_0{k}_{s}' for k in (1, 2, 3)]
        # pinky side curls a little more than the index, like a real hand
        c = max(0.0, min(1.05, curl * (1 + .05 * (i - 2) * (1 - curl))))
        for k, bone in enumerate(chain):
            d0 = ((head_of[chain[k + 1]] - head_of[bone]) if k < 2 else (rest[bone] @ TIP[bone] - head_of[bone])).normalized()
            if name == 'thumb':
                # fist: thumb lies across the front of the fingers; open: it swings out
                if k == 0:
                    toward = (n0 * .6 - lat * .8).normalized()
                    bend = math.radians(34) * c - math.radians(12) * (1 - curl) * spread
                else:
                    toward = (n0 * .35 - lat).normalized()
                    bend = math.radians(38 if k == 1 else 55) * c
            else:
                toward = n0
                bend = math.radians((88, 108, 74)[k]) * c
            axis = d0.cross(toward).normalized()
            q = q @ Quaternion(axis, bend)
            if k == 0 and name != 'thumb':
                fan = math.radians((0, 7, 1, -5, -11)[i]) * spread * (1 - curl)
                q = q @ Quaternion(n0, fan if s == 'r' else -fan)
            pose_bone(bone, q, child_head(parent, bone))
            parent = bone


def solve_torso(t, lean):
    for bone, amp, phase, axis in (('spine_02', .010, 0, (1, 0, 0)), ('neck_01', .03, 1.7, (0, 0, 1)),
                                   ('head', .045, 3.1, (0, 1, 0))):
        q = Quaternion(axis, amp * math.sin(t * 1.3 + phase) + amp * .6 * math.sin(t * 2.9 + phase * 2))
        parent = bones[bone].parent.name
        pose_bone(bone, q, child_head(parent, bone))


# ---------------------------------------------------------------- camera
W, H = spec['size']
cam = bpy.data.cameras.new('cam')
cam.sensor_width, cam.sensor_fit = 36, 'HORIZONTAL'
fov = math.radians((64 if W / H < 1.5 else 72) + rng.uniform(-3, 3))
if spec.get('fov'):
    fov = math.radians(spec['fov'])
cam.angle = fov
cam.clip_start = .05
co = bpy.data.objects.new('cam', cam)
sc.collection.objects.link(co)
co.location = (rng.uniform(-.03, .03), (-.87 if W / H < 1.5 else -.84) - spec.get('back', 0), 1.53 + rng.uniform(-.03, .02))
aim = V((rng.uniform(-.02, .02), 0, 1.665)) - co.location
co.rotation_euler = aim.to_track_quat('-Z', 'Y').to_euler()
sc.camera = co
sc.render.resolution_x, sc.render.resolution_y = (W * 5 // 6, H * 5 // 6) if QUICK else (W, H)
sc.render.resolution_percentage = 100


# ---------------------------------------------------------------- room
def material(name, color, rough=.7, tex=None, scale=1.0, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt, b = mat_nodes(m)
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*color, 1)
        b.inputs['Emission Strength'].default_value = emit
    path = os.path.join(HERE, 'assets', 'tex', tex) if tex else None
    if path and os.path.exists(path):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(path)
        t.projection = 'BOX'
        mp = nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (scale,) * 3
        c = nt.nodes.new('ShaderNodeTexCoord')
        nt.links.new(c.outputs['Object'], mp.inputs['Vector'])
        nt.links.new(mp.outputs['Vector'], t.inputs['Vector'])
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    return m


def box(loc, size, mat, rz=0.0, bevel=.006):
    me = bpy.data.meshes.new('box')
    x, y, z = (s / 2 for s in size)
    vs = [(sx * x, sy * y, sz * z) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    fs = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me.from_pydata(vs, [], fs)
    me.materials.append(mat)
    o = bpy.data.objects.new('box', me)
    o.location, o.rotation_euler = loc, (0, 0, rz)
    sc.collection.objects.link(o)
    if bevel:
        o.modifiers.new('b', 'BEVEL').width = bevel
    return o


clutter = spec['clutter']
wall_tex = 'plaster_d.jpg' if clutter == 1 else 'brick_d.jpg'
wall = material('wall', (.55, .52, .47), .9, wall_tex, .8)
wood = material('wood', (.22, .13, .07), .55, 'planks_d.jpg', 1.4)
box((0, 1.05, 1.5), (4.5, .05, 3.0), wall, bevel=0)
box((-2.0, 0, 1.5), (.05, 3.0, 3.0), wall, bevel=0)
box((2.0, 0, 1.5), (.05, 3.0, 3.0), wall, bevel=0)
box((0, -.43, 1.045), (1.5, .55, .04), wood)                                   # desk
box((0, .22, 1.35), (.5, .07, .75), material('chair', (.05, .05, .06), .8))    # chair back
cloth = [material(f'c{i}', c, .75) for i, c in enumerate(((.25, .04, .03), (.03, .09, .18), (.06, .14, .07),
         (.45, .32, .09), (.5, .48, .42), (.02, .02, .02), (.2, .1, .28)))]
for shelf_x, shelf_z in ((-.85, 1.55), (.9, 1.85), (-.8, 2.05), (.95, 1.35)):
    box((shelf_x, .9, shelf_z), (.8, .24, .03), wood)
    x = shelf_x - .36
    while x < shelf_x + .34:
        w, h = rng.uniform(.025, .07), rng.uniform(.14, .27)
        if rng.random() < .82:
            box((x + w / 2, .9, shelf_z + .015 + h / 2), (w * .9, rng.uniform(.13, .2), h), rng.choice(cloth))
        x += w
if clutter > 1:
    for i in range(26):                                                        # picture frames, bags, boxes
        s = (rng.uniform(.08, .32), rng.uniform(.03, .14), rng.uniform(.08, .32))
        box((rng.uniform(-1.4, 1.4), rng.uniform(.55, .98), rng.uniform(1.1, 2.4)), s, rng.choice(cloth),
            rng.uniform(-.5, .5), .012)
box((rng.choice((-1, 1)) * .62, -.25, 1.15), (.09, .09, .17), rng.choice(cloth), bevel=.02)   # a mug on the desk


# ---------------------------------------------------------------- light
def area(loc, target, size, power, color):
    l = bpy.data.lights.new('a', 'AREA')
    l.size, l.energy, l.color = size, power, color
    o = bpy.data.objects.new('a', l)
    o.location = loc
    o.rotation_euler = (V(target) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(o)
    return o


world = bpy.data.worlds.new('w')
sc.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
chest = (0, -.2, 1.55)
light = spec['light']
if light == 'bright':
    bg.inputs[0].default_value = (.55, .57, .6, 1)
    bg.inputs[1].default_value = .55
    area((-.5, -1.1, 2.4), chest, 1.0, 22, (1, .97, .93))
    area((1.2, -.2, 2.2), chest, .8, 8, (.9, .93, 1))
    area((0, .4, 2.7), (0, .8, 1.6), 1.2, 14, (1, .95, .9))
elif light == 'lamp':
    bg.inputs[0].default_value = (.12, .11, .11, 1)
    bg.inputs[1].default_value = .5
    side = rng.choice((-1, 1))
    area((side * .95, -.45, 1.9), chest, .18, 20, (1, .72, .42))
    area((-side * 1.4, .8, 2.2), (0, .8, 1.5), .3, 4, (1, .8, .6))
elif light == 'screen':
    bg.inputs[0].default_value = (.03, .033, .045, 1)
    bg.inputs[1].default_value = .6
    area((0, -.98, 1.42), chest, .34, 4.0, (.62, .76, 1))
    area((1.5, .7, 1.9), (0, .9, 1.4), .25, 1.2, (1, .7, .4))
elif light == 'dim':
    bg.inputs[0].default_value = (.035, .035, .04, 1)
    bg.inputs[1].default_value = .6
    area((rng.choice((-1, 1)) * 1.1, -.5, 2.1), chest, .3, 3.2, (1, .76, .5))
    area((.2, -1.0, 1.4), chest, .4, .7, (.6, .72, 1))
elif light == 'window':
    bg.inputs[0].default_value = (.2, .2, .22, 1)
    bg.inputs[1].default_value = .5
    frame = material('frame', (.3, .29, .27), .6)
    box((-.15, 1.01, 1.85), (1.15, .02, 1.05), material('sky', (.75, .86, 1.0), 1, emit=5.0), bevel=0)
    for x in (-.74, -.15, .44):
        box((x, .99, 1.85), (.045, .03, 1.1), frame)
    for z in (1.31, 1.86, 2.39):
        box((-.15, .99, z), (1.22, .03, .045), frame)
    area((-.15, .9, 2.0), chest, .9, 24, (.85, .9, 1))
    area((.3, -1.2, 2.3), chest, 1.0, 6, (1, .93, .85))

# ---------------------------------------------------------------- animate
N = int(round(END * FPS))
truth = []
lean = rng.uniform(-1, 1)
KEYED = ['spine_02', 'neck_01', 'head'] + [f'{b}_{s}' for s in 'rl' for b in ('upperarm', 'lowerarm', 'hand')] + \
    [f'{f}_0{k}_{s}' for s in 'rl' for f in FINGERS for k in (1, 2, 3)]
tremor = {s: (rng.uniform(0, 6), rng.uniform(0, 6)) for s in 'rl'}
def pose_key(i):
    return [clips.sample(keys[side], max(0, i) / FPS) for side in ('right', 'left')]


moving = [any(pose_key(i + d) != pose_key(i) for d in (-1, 1)) for i in range(N)]
phase = 0.0
for i in range(N):
    t = i / FPS
    phase += moving[i] / FPS
    sc.frame_set(i)
    solve_torso(phase, lean)
    for side in ('right', 'left'):
        s = side[0]
        st = dict(clips.sample(keys[side], t))
        solve_fingers(s, st, solve_arm(s, st))
    for name in KEYED:
        pb = arm.pose.bones[name]
        pb.keyframe_insert('rotation_quaternion', frame=i)
        pb.keyframe_insert('location', frame=i)
    hands = {}
    for side in ('right', 'left'):
        s = side[0]
        P = arm.pose.bones
        pts = [P[f'hand_{s}'].head.copy()]
        for f in FINGERS:
            pts += [P[f'{f}_0{k}_{s}'].head.copy() for k in (1, 2, 3)]
            pts.append(P[f'{f}_03_{s}'].matrix @ TIP[f'{f}_03_{s}'])
        cam_pts = [world_to_camera_view(sc, co, arm.matrix_world @ p) for p in pts]
        xy = [[round(c.x, 4), round(1 - c.y, 4)] for c in cam_pts]
        # size of the frame at this depth, for openness in 3D
        inside = sum(0 <= x <= 1 and 0 <= y <= 1 for x, y in xy)
        w0 = pts[0]
        ratio = sum((pts[tip] - w0).length / (pts[mcp] - w0).length for tip, mcp in ((8, 5), (12, 9), (16, 13), (20, 17))) / 4
        palm = [sum(xy[j][k] for j in (0, 5, 9, 13, 17)) / 5 for k in (0, 1)]
        hands[side] = dict(lm=xy, palm=[round(v, 4) for v in palm], inside=inside, o=round(ratio, 3))
    truth.append(hands)

os.makedirs(os.path.join(HERE, 'truth'), exist_ok=True)
json.dump(dict(spec, fps=FPS, frames=truth, actions=[{k: (round(v, 4) if isinstance(v, float) else v) for k, v in a.items()} for a in actions]),
          open(os.path.join(HERE, 'truth', NAME + '.json'), 'w'), separators=(',', ':'))

# ---------------------------------------------------------------- render
engine = opt('--engine', 'CYCLES')
if engine == 'CYCLES':
    sc.render.engine = 'CYCLES'
    cy = sc.cycles
    cy.device = 'CPU'
    cy.samples = int(opt('--samples', 12))
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = .08
    cy.use_denoising = True
    cy.denoiser = 'OPENIMAGEDENOISE'
    cy.max_bounces = 3
    cy.diffuse_bounces = 2
    cy.glossy_bounces = 1
    cy.transparent_max_bounces = 16
    cy.sample_clamp_indirect = 4
else:
    sc.render.engine = 'BLENDER_EEVEE'
    sc.eevee.taa_render_samples = int(opt('--samples', 32))
sc.render.use_motion_blur = True
sc.render.motion_blur_shutter = {'bright': .4, 'window': .45, 'lamp': .65, 'screen': .9, 'dim': .9}[light]
sc.render.use_persistent_data = True
threads = int(opt('--threads', 0))
if threads:
    sc.render.threads_mode, sc.render.threads = 'FIXED', threads
sc.view_settings.view_transform = 'Standard'
sc.view_settings.exposure = 0
sc.render.image_settings.file_format = 'PNG'
out = os.path.join(HERE, 'frames', NAME)
os.makedirs(out, exist_ok=True)
sc.frame_start, sc.frame_end = 0, N - 1
SCREEN = float(os.environ.get('SCREEN', 0))    # nits of the player's screen white: the game lights the hands
if SCREEN:
    # frame 0 without it first: post.py needs to know how much less the camera has to turn itself up
    sc.frame_set(0)
    sc.render.filepath = os.path.join(out, 'unlit.png')
    bpy.ops.render.render(write_still=True)
    # a 13 inch screen's warm border (255, 214, 166; 23 mm of 286 x 179) half a metre from the hands: 15 lux at
    # 300 nits, taking the lamp room as 60 lux and the dim one as 10
    glare = area((0, -.80, 1.42), (0, -.30, 1.50), .286, 1.24 * SCREEN / 300, (1, .67, .38))
    glare.data.shape, glare.data.size_y = 'RECTANGLE', .179
sel = opt('--frames', None)
still = None
for i in ([int(x) for x in sel.split(',')] if sel else range(N)):
    path = os.path.join(out, f'{i:04d}.png')
    if not sel and os.path.exists(path):
        continue
    if not moving[i] and still and still[1] == pose_key(i):
        shutil.copyfile(still[0], path)      # nothing moved: same picture (noise is added later)
        continue
    sc.frame_set(i)
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    still = (path, pose_key(i)) if not moving[i] else None
print('DONE', NAME, N)
