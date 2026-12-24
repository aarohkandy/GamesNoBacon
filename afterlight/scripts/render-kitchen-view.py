# The view from her kitchen window: wet-slate roofs, brick chimneys, far town in haze. Rendered from her
# own eye so it sits behind the panes as a flat card with true perspective.
#   python3 kit/farm.py bake scripts/render-kitchen-view.py   (our geometry; textures: assets/textures, Poly Haven CC0)
import bpy, bmesh, math, os, random, sys
from mathutils import Vector

ROOT = os.environ.get('ROOT') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEX = ROOT + '/assets/textures/'
OUT = ROOT + '/assets/art/kitchen-view.jpg'
R = random.Random(11)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

HAZE = (.93, .80, .62)

def material(name, colour=(.5, .5, .5), tex=None, scale=1.0, rough=.8, tint=(1, 1, 1), spec=.25, haze=True, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = nt.nodes.new
    out = N('ShaderNodeOutputMaterial')
    b = N('ShaderNodeBsdfPrincipled')
    b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = spec
    base = b.inputs['Base Color']
    geo = N('ShaderNodeNewGeometry')
    if tex:
        co = N('ShaderNodeTexCoord')
        mp = N('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (scale, scale, scale)
        nt.links.new(co.outputs['Object'], mp.inputs['Vector'])
        img = N('ShaderNodeTexImage')
        img.image = bpy.data.images.load(TEX + tex, check_existing=True)
        img.projection = 'BOX'
        img.projection_blend = .15
        nt.links.new(mp.outputs['Vector'], img.inputs['Vector'])
        mul = N('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'
        mul.inputs[0].default_value = 1
        nt.links.new(img.outputs['Color'], mul.inputs[6])
        mul.inputs[7].default_value = (*tint, 1)
        col = mul.outputs[2]
    else:
        rgb = N('ShaderNodeRGB'); rgb.outputs[0].default_value = (*colour, 1)
        col = rgb.outputs[0]
    # weather: large soft stains, darker streaks
    noise = N('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = .9; noise.inputs['Detail'].default_value = 8
    stretch = N('ShaderNodeMapping'); stretch.inputs['Scale'].default_value = (2.2, 2.2, .45)
    nt.links.new(geo.outputs['Position'], stretch.inputs['Vector'])
    nt.links.new(stretch.outputs['Vector'], noise.inputs['Vector'])
    ramp = N('ShaderNodeMapRange'); ramp.inputs[1].default_value = .35; ramp.inputs[2].default_value = .7
    ramp.inputs[3].default_value = .55; ramp.inputs[4].default_value = 1.2
    nt.links.new(noise.outputs['Fac'], ramp.inputs[0])
    w = N('ShaderNodeMix'); w.data_type = 'RGBA'; w.blend_type = 'MULTIPLY'; w.inputs[0].default_value = 1
    nt.links.new(col, w.inputs[6])
    nt.links.new(ramp.outputs[0], w.inputs[7])
    nt.links.new(w.outputs[2], base)
    shader = b.outputs[0]
    if haze:
        cam = N('ShaderNodeCameraData')
        d = N('ShaderNodeMapRange'); d.inputs[1].default_value = 12; d.inputs[2].default_value = 150
        d.inputs[3].default_value = 0; d.inputs[4].default_value = .96
        nt.links.new(cam.outputs['View Distance'], d.inputs[0])
        pw = N('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = .75
        nt.links.new(d.outputs[0], pw.inputs[0])
        air = N('ShaderNodeEmission'); air.inputs['Color'].default_value = (*HAZE, 1); air.inputs['Strength'].default_value = .95
        mix = N('ShaderNodeMixShader')
        nt.links.new(pw.outputs[0], mix.inputs[0])
        nt.links.new(shader, mix.inputs[1])
        nt.links.new(air.outputs[0], mix.inputs[2])
        shader = mix.outputs[0]
    nt.links.new(shader, out.inputs['Surface'])
    return m

BRICKS = [material('brick%d' % i, tex='brick_wall_006_diff.jpg', scale=.55, tint=t, rough=.9) for i, t in
          enumerate([(1, .85, .75), (.75, .6, .55), (1.15, 1.05, .9), (.9, .7, .6)])]
LIMES = [material('lime%d' % i, tex='plastered_wall_04_diff.jpg', scale=.4, tint=t, rough=.92) for i, t in
         enumerate([(1.3, 1.15, .95), (.9, .95, .9), (1.35, .95, .7)])]
SLATES = [material('slate%d' % i, tex='roof_slates_02_diff.jpg', scale=.9, tint=(v * .95, v, v * 1.08), rough=.42 + .06 * i, spec=.5)
          for i, v in enumerate([.55, .7, .85, 1.0])]
TILES = [material('tile%d' % i, c, rough=.7) for i, c in enumerate([(.23, .08, .05), (.3, .12, .06), (.17, .07, .05)])]
POT = material('pot', (.36, .13, .07), rough=.85)
LEAD = material('lead', (.11, .12, .13), rough=.5)
IRON = material('iron', (.03, .028, .026), rough=.6)
FRAME = material('frame', (.55, .52, .44), rough=.6)
GLASS = material('glass', (.015, .02, .025), rough=.07, spec=1.0)
LINEN = [material('linen%d' % i, c, rough=.9) for i, c in enumerate([(.7, .66, .55), (.35, .08, .06), (.12, .2, .3)])]

def mesh(name, verts, faces, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o

def box(c, s, mat, rz=0.0, jitter=0.0):
    hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2
    ca, sa = math.cos(rz), math.sin(rz)
    vs = []
    for dz in (-hz, hz):
        for dy in (-hy, hy):
            for dx in (-hx, hx):
                x, y = dx + R.uniform(-jitter, jitter), dy + R.uniform(-jitter, jitter)
                vs.append((c[0] + x * ca - y * sa, c[1] + x * sa + y * ca, c[2] + dz + R.uniform(-jitter, jitter)))
    f = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    return mesh('box', vs, f, mat)

def cyl(c, r1, r2, h, mat, n=12):
    vs, fs = [], []
    for k, (r, z) in enumerate(((r1, 0), (r2, h))):
        for i in range(n):
            a = i / n * math.tau
            vs.append((c[0] + math.cos(a) * r, c[1] + math.sin(a) * r, c[2] + z))
    for i in range(n):
        j = (i + 1) % n
        fs.append((i, j, n + j, n + i))
    return mesh('cyl', vs, fs, mat)

class Frame:
    """local: u along the ridge, v across (negative = the side nearer the eye), w up"""
    def __init__(self, x, y, rz): self.x, self.y, self.c, self.s, self.rz = x, y, math.cos(rz), math.sin(rz), rz
    def p(self, u, v, w): return (self.x + u * self.c - v * self.s, self.y + u * self.s + v * self.c, w)

def window(F, u, v, w, ww, wh, side):
    face = v + side * .02
    box(F.p(u, face - side * .03, w), (ww, .05, wh), GLASS, F.rz)
    for du in (-ww / 2, 0, ww / 2):
        box(F.p(u + du, face + side * .015, w), (.035, .05, wh), FRAME, F.rz)
    for dw in (-wh / 2, wh * .08, wh / 2):
        box(F.p(u, face + side * .02, w + dw), (ww + .03, .05, .04), FRAME, F.rz)
    box(F.p(u, face + side * .06, w - wh / 2 - .05), (ww + .18, .17, .07), LIMES[0], F.rz, .006)
    box(F.p(u, face + side * .04, w + wh / 2 + .08), (ww + .16, .1, .11), BRICKS[1], F.rz, .006)
    if R.random() < .5:  # a blind or curtain half drawn
        box(F.p(u + R.uniform(-.1, .1), face - side * .0, w + wh * .2), (ww * R.uniform(.4, .9), .01, wh * R.uniform(.25, .55)), LINEN[0], F.rz)

def slope(F, L, v0, w0, v1, w1, detail, mats, sag):
    """one roof slope from eaves (v0,w0) to ridge (v1,w1)"""
    def at(u, t, lift=0.0):
        droop = sag * math.sin(math.pi * (u / L + .5)) * t
        return F.p(u, v0 + (v1 - v0) * t, w0 + (w1 - w0) * t - droop + lift)
    nu = 10
    vs = [at(-L / 2 + L * i / nu, t) for t in (0, .5, 1) for i in range(nu + 1)]
    fs = [(a * (nu + 1) + i, a * (nu + 1) + i + 1, (a + 1) * (nu + 1) + i + 1, (a + 1) * (nu + 1) + i) for a in range(2) for i in range(nu)]
    mesh('roof', vs, fs, mats[1])
    if not detail:
        return
    length = math.hypot(v1 - v0, w1 - w0)
    rows = int(length / .17)
    buckets = [([], []) for _ in mats]
    for r in range(rows):
        t = r / rows
        u = -L / 2 + (.11 if r % 2 else 0)
        while u < L / 2 - .05:
            wd = min(R.uniform(.17, .26), L / 2 - u)
            if R.random() > .012:  # a few slates have slipped away
                slip = R.uniform(-.02, .012) if R.random() < .93 else -.07
                t0, t1 = t + slip / length, t + (1.45 / rows) + slip / length
                k = R.choices(range(len(mats)), [3, 4, 3, 1][:len(mats)])[0]
                V, Fc = buckets[k]
                n = len(V)
                lift = .026 + R.uniform(0, .012)
                V += [at(u + .006, t0, lift), at(u + wd - .006, t0, lift + R.uniform(-.006, .006)), at(u + wd - .006, min(t1, 1), .006), at(u + .006, min(t1, 1), .006),
                      at(u + .006, t0, .004), at(u + wd - .006, t0, .004)]
                Fc += [(n, n + 1, n + 2, n + 3), (n + 4, n + 5, n + 1, n)]
            u += wd
    for (V, Fc), m in zip(buckets, mats):
        if V:
            mesh('slates', V, Fc, m)

def chimney(F, u, v, w, detail):
    wd, dp, h = R.uniform(.6, 1.05), R.uniform(.34, .46), R.uniform(.9, 1.45)
    b = R.choice(BRICKS)
    box(F.p(u, v, w + h / 2 - .2), (wd, dp, h), b, F.rz, .012)
    top = w + h - .2
    box(F.p(u, v, top + .03), (wd + .1, dp + .1, .07), BRICKS[1], F.rz, .008)
    box(F.p(u, v, top + .11), (wd + .04, dp + .04, .08), LEAD, F.rz, .008)
    n = R.randint(1, 3)
    for i in range(n):
        pu = u + (i - (n - 1) / 2) * min(.28, wd / n)
        ph = R.uniform(.2, .42)
        p = F.p(pu, v, top + .15)
        cyl(p, .085, .062, ph, POT)
        cyl((p[0], p[1], p[2] + ph), .08, .08, .035, POT)
    if detail and R.random() < .6:  # an aerial of sorts: a weather vane or wire stay
        p = F.p(u + wd / 2, v, top)
        cyl(p, .012, .012, R.uniform(.5, 1.1), IRON, 6)

def house(x, y, rz, L, D, eaves, rise, detail=False, mats=None, wall=None, base=-8.0):
    F = Frame(x, y, rz)
    wall = wall or R.choice(BRICKS + BRICKS + LIMES)
    mats = mats or (SLATES if R.random() < .75 else TILES + TILES[:1])
    box(F.p(0, 0, (base + eaves) / 2), (L, D, eaves - base), wall, rz)
    ridge = eaves + rise
    for side in (-1, 1):
        slope(F, L + .16, side * (D / 2 + .22), eaves - .06, 0, ridge, detail and side < 0 or detail, mats, R.uniform(.02, .11))
    # gables
    for e in (-L / 2, L / 2):
        mesh('gable', [F.p(e, -D / 2, eaves), F.p(e, D / 2, eaves), F.p(e, 0, ridge - .05)], [(0, 1, 2)], wall)
        for side in (-1, 1):
            a, b = Vector(F.p(e, side * (D / 2 + .2), eaves - .02)), Vector(F.p(e, 0, ridge + .06))
            o = cyl((0, 0, 0), .045, .045, (b - a).length, LEAD, 6)
            o.location = a
            o.rotation_mode = 'QUATERNION'
            o.rotation_quaternion = (b - a).to_track_quat('Z', 'Y')
    # ridge tiles, uneven
    u = -L / 2
    while u < L / 2:
        box(F.p(u + .17, 0, ridge + .015 - .06 * math.sin(math.pi * (u / L + .5))), (.33, .19, .09), TILES[2], rz, .014)
        u += .35
    for side in (-1, 1):
        box(F.p(0, side * (D / 2 + .24), eaves - .1), (L + .2, .1, .08), IRON, rz)
    cyl(F.p(L / 2 - .12, -D / 2 - .07, base), .045, .045, eaves - base - .1, IRON, 8)
    for i in range(R.randint(1, 3)):
        u = R.uniform(-L / 2 + .5, L / 2 - .5)
        chimney(F, u if i else (L / 2 - .45) * R.choice((-1, 1)), R.uniform(-.15, .35), ridge - .15, detail)
    n = max(1, int(L / 1.35))
    for row in range(4):
        w = eaves - .75 - row * 1.5
        for i in range(n):
            u = -L / 2 + (i + .5) * L / n + R.uniform(-.05, .05)
            window(F, u, -D / 2, w, .62, .85, -1)
    if R.random() < .55 and rise > 1.0:  # a dormer
        u = R.uniform(-L / 3, L / 3)
        t = .42
        v, w = -(D / 2 + .22) * (1 - t), eaves + rise * t
        box(F.p(u, v + .05, w + .2), (.85, .6, .62), wall, rz)
        window(F, u, v - .26, w + .2, .55, .45, -1)
        for s in (-1, 1):
            mesh('dr', [F.p(u + s * .55, v - .38, w + .46), F.p(u, v - .38, w + .78), F.p(u, v + .7, w + .78), F.p(u + s * .55, v + .7, w + .46)], [(0, 1, 2, 3)], SLATES[1])

# --- the town. Eye at (.1,-.72,1.55) looking +Y; her kitchen is upstairs, the street about 7 m down.
house(-4.6, 10.6, .1, 6.2, 4.4, -2.0, 1.75, True, SLATES, BRICKS[0])
house(2.9, 12.2, -.16, 5.8, 4.6, -2.3, 1.9, True, TILES + TILES[:1], LIMES[0])
house(9.6, 10.0, 1.42, 6.0, 4.0, -1.2, 1.6, True, SLATES, BRICKS[2])
house(-12.0, 14.0, 1.6, 7.0, 4.6, -.9, 1.8, True)
house(-1.8, 17.5, 1.5, 6.4, 4.0, -1.8, 1.9, True, SLATES, LIMES[1])
for y, eaves, n in ((23, -2.1, 8), (30, -2.0, 9), (39, -2.6, 11), (50, -2.4, 13), (64, -3.0, 15), (82, -3.0, 18)):
    x = -y * .95
    for i in range(n * 2):
        L = R.uniform(3.4, 7.5)
        rz = R.uniform(-.2, .2) + (math.pi / 2 if R.random() < .3 else 0)
        house(x + L / 2, y + R.uniform(-2.5, 2.5), rz, L, R.uniform(3.6, 5), eaves + R.uniform(-1.1, 1.3), R.uniform(1.1, 2.2), False)
        x += L + R.uniform(.1, 1.6)
        if x > y * .95:
            break
# the clock tower, off to the right of centre
for c, s, m in (((2.6, 58, -1), (3.0, 3.0, 11), LIMES[0]), ((2.6, 58, 4.7), (3.4, 3.4, .35), LEAD), ((2.6, 58, 5.8), (2.4, 2.4, 2.0), BRICKS[2])):
    box(c, s, m)
cyl((2.6, 58, 6.8), 2.0, .03, 3.2, SLATES[1], 8)
o = cyl((0, 0, 0), .85, .85, .1, FRAME, 24); o.location = (2.6, 56.4, 3.3); o.rotation_euler.x = math.pi / 2
for a, ln in ((.35, .6), (2.3, .45)):
    box((2.6 + math.sin(a) * ln / 2, 56.27, 3.3 + math.cos(a) * ln / 2), (.08 + abs(math.sin(a)) * ln * .6, .04, .08 + abs(math.cos(a)) * ln * .6), IRON)
# washing strung across the yard, and a few gulls
def line(a, b, sag, cloths):
    pts = [Vector(a).lerp(Vector(b), i / 16) - Vector((0, 0, sag * math.sin(math.pi * i / 16))) for i in range(17)]
    for p, q in zip(pts, pts[1:]):
        o = cyl((0, 0, 0), .008, .008, (q - p).length, IRON, 4)
        o.location = p; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (q - p).to_track_quat('Z', 'Y')
    for i in cloths:
        p, q = pts[i], pts[i + 2]
        V, F, nx, nz = [], [], 8, 8
        h = R.uniform(.45, .9)
        ph = R.uniform(0, 6)
        for k in range(nz + 1):
            for j in range(nx + 1):
                c = p.lerp(q, j / nx)
                t = k / nz
                V.append((c.x, c.y + .07 * math.sin(j * 1.9 + ph) * t + .1 * t * t, c.z - h * t - (.05 * math.sin(j * .9 + ph) * t)))
        F = [(k * (nx + 1) + j, k * (nx + 1) + j + 1, (k + 1) * (nx + 1) + j + 1, (k + 1) * (nx + 1) + j) for k in range(nz) for j in range(nx)]
        mesh('cloth', V, F, R.choice(LINEN[:1] * 3 + LINEN[1:]))
line((-4.0, 8.0, .45), (2.2, 9.3, .25), .28, (2, 5, 9, 12))
for _ in range(9):
    x, y, z = R.uniform(-12, 9), R.uniform(26, 45), R.uniform(3.5, 8)
    s = R.uniform(.22, .34); a = R.uniform(.15, .45)
    mesh('gull', [(x - s, y, z + s * a), (x, y, z), (x + s, y, z + s * a * R.uniform(.5, 1.3)), (x, y, z - .05)], [(0, 1, 3), (1, 2, 3)], FRAME)
# the far hill and the ground
hill = [(-160, 150, -12)]
for i in range(81):
    x = -160 + i * 4
    hill.append((x, 150, 1.5 + 7.5 * math.exp(-((x + 45) / 42) ** 2) + 3.5 * math.exp(-((x - 70) / 30) ** 2) + R.uniform(-.35, .35)))
hill.append((160, 150, -12))
mesh('hill', hill, [tuple(range(len(hill)))], material('hill', (.05, .075, .05)))
mesh('ground', [(-200, 6, -8), (200, 6, -8), (200, 160, -8), (-200, 160, -8)], [(0, 1, 2, 3)], material('water', (.05, .07, .08), rough=.12, spec=.8))

world = bpy.data.worlds.new('sky'); scene.world = world; world.use_nodes = True
nt = world.node_tree; nt.nodes.clear()
N = nt.nodes.new
co = N('ShaderNodeTexCoord')
sep = N('ShaderNodeSeparateXYZ'); nt.links.new(co.outputs['Generated'], sep.inputs[0])
ramp = N('ShaderNodeValToRGB')
e = ramp.color_ramp.elements
e[0].position, e[0].color = 0, (*HAZE, 1)
e[1].position, e[1].color = .09, (1.0, .9, .72, 1)
ramp.color_ramp.elements.new(.3).color = (.56, .66, .78, 1)
nt.links.new(sep.outputs['Z'], ramp.inputs[0])
mp = N('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.2, 1.2, 6)
nt.links.new(co.outputs['Generated'], mp.inputs['Vector'])
cn = N('ShaderNodeTexNoise'); cn.inputs['Scale'].default_value = 2.2; cn.inputs['Detail'].default_value = 12; cn.inputs['Roughness'].default_value = .62
nt.links.new(mp.outputs[0], cn.inputs['Vector'])
cr = N('ShaderNodeMapRange'); cr.inputs[1].default_value = .48; cr.inputs[2].default_value = .68
nt.links.new(cn.outputs['Fac'], cr.inputs[0])
mix = N('ShaderNodeMix'); mix.data_type = 'RGBA'
nt.links.new(cr.outputs[0], mix.inputs[0])
nt.links.new(ramp.outputs[0], mix.inputs[6])
mix.inputs[7].default_value = (1.12, 1.02, .88, 1)
bg = N('ShaderNodeBackground')
nt.links.new(mix.outputs[2], bg.inputs['Color'])
bg.inputs['Strength'].default_value = .95
out = N('ShaderNodeOutputWorld'); nt.links.new(bg.outputs[0], out.inputs[0])

sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 4.6; sun.data.color = (1, .76, .5); sun.data.angle = math.radians(1.2)
sun.rotation_mode = 'QUATERNION'
sun.rotation_quaternion = Vector((-.75, -.05, .5)).to_track_quat('Z', 'Y')
scene.collection.objects.link(sun)

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.location = (.1, -.72, 1.55)
cam.rotation_euler = (math.pi / 2, 0, 0)
cam.data.sensor_width = 36
cam.data.lens = 36 * 3.82 / 4.2
cam.data.shift_x = (-.3 - .1) / 4.2
cam.data.shift_y = (1.7 - 1.55) / 4.2
cam.data.dof.use_dof = True
cam.data.dof.focus_distance = 16
cam.data.dof.aperture_fstop = 1.4
scene.collection.objects.link(cam)
scene.camera = cam

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 96
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 1536, 1024
scene.view_settings.view_transform = 'Standard'
scene.view_settings.look = 'None'
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 90
os.makedirs(os.path.dirname(OUT), exist_ok=True)
scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
