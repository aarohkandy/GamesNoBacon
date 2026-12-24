# Renders assets/models/tower-skyline.jpg: the flooded lower town at night, seen from the tower's window.
# Our own geometry throughout; no image is read.   blender -b --factory-startup --python scripts/make-skyline.py -- OUT
import math, random, sys
import bpy
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1] + '/tower-skyline.jpg'
R = random.Random(29)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, colour, rough=.7, emit=None, strength=0.0, haze=True, metal=0.0, bump=0.0, scale=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    out = N('ShaderNodeOutputMaterial')
    b = N('ShaderNodeBsdfPrincipled')
    b.inputs['Base Color'].default_value = (*colour, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = strength
    geo = N('ShaderNodeNewGeometry')
    noise = N('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = scale
    noise.inputs['Detail'].default_value = 7
    L(geo.outputs['Position'], noise.inputs['Vector'])
    if bump:
        bu = N('ShaderNodeBump')
        bu.inputs['Strength'].default_value = bump
        bu.inputs['Distance'].default_value = .5
        L(noise.outputs['Fac'], bu.inputs['Height'])
        L(bu.outputs[0], b.inputs['Normal'])
    elif not emit:
        r = N('ShaderNodeMapRange')
        r.inputs[1].default_value, r.inputs[2].default_value = .35, .68
        r.inputs[3].default_value, r.inputs[4].default_value = .45, 1.5
        L(noise.outputs['Fac'], r.inputs[0])
        mul = N('ShaderNodeMix')
        mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
        mul.inputs[0].default_value = 1
        mul.inputs[6].default_value = (*colour, 1)
        L(r.outputs[0], mul.inputs[7])
        L(mul.outputs[2], b.inputs['Base Color'])
    shader = b.outputs[0]
    if haze:
        cam = N('ShaderNodeCameraData')
        d = N('ShaderNodeMapRange')
        d.inputs[1].default_value, d.inputs[2].default_value = 40, 420
        d.inputs[3].default_value, d.inputs[4].default_value = 0, .7
        L(cam.outputs['View Distance'], d.inputs[0])
        air = N('ShaderNodeEmission')
        air.inputs['Color'].default_value = (.045, .085, .11, 1)
        mix = N('ShaderNodeMixShader')
        L(d.outputs[0], mix.inputs[0])
        L(shader, mix.inputs[1])
        L(air.outputs[0], mix.inputs[2])
        shader = mix.outputs[0]
    L(shader, out.inputs['Surface'])
    return m


STONE = [material('stone%d' % i, c, scale=.5) for i, c in enumerate([(.12, .095, .07), (.075, .06, .05), (.1, .055, .035), (.07, .075, .08)])]
SLATE = material('slate', (.045, .06, .08), rough=.25, scale=1.4)
SNOWLESS = material('lead', (.16, .19, .22), rough=.3, scale=2)
TRIM = material('trim', (.2, .17, .13), rough=.6)
IRON = material('iron', (.012, .016, .02), rough=.45)
DARK = material('pane', (.004, .007, .01), rough=.08)
LIT = [material('lit%d' % i, (0, 0, 0), emit=c, strength=s) for i, (c, s) in
       enumerate([((1, .36, .055), 2.6), ((1, .48, .11), 1.7), ((.95, .27, .03), 1.3), ((1, .6, .2), .8)])]
LAMP = material('lamp', (0, 0, 0), emit=(1, .4, .07), strength=2.6)
WATER = material('water', (.006, .016, .022), rough=.09, bump=.55, scale=.55, haze=False)


def mesh(verts, faces, mat):
    me = bpy.data.meshes.new('m')
    me.from_pydata(verts, [], faces)
    me.update()
    me.materials.append(mat)
    o = bpy.data.objects.new('m', me)
    scene.collection.objects.link(o)
    return o


def box(x, y, z, w, d, h, mat):
    v = [(x + i * w / 2, y + j * d / 2, z + k * h) for k in (0, 1) for j in (-1, 1) for i in (-1, 1)]
    mesh(v, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], mat)


def spire(x, y, z, r, h, mat, n=8):
    v = [(x + math.cos(i * math.tau / n) * r, y + math.sin(i * math.tau / n) * r, z) for i in range(n)] + [(x, y, z + h)]
    mesh(v, [(i, (i + 1) % n, n) for i in range(n)], mat)


def lantern(x, y, z, power):
    box(x, y, -.2, .12, .12, z + .2, IRON)
    box(x, y, z, .34, .34, .46, LAMP)
    spire(x, y, z + .46, .32, .3, IRON, 4)
    light = bpy.data.lights.new('l', 'POINT')
    light.color, light.energy, light.shadow_soft_size = (1, .42, .1), power * 2.2, .3
    o = bpy.data.objects.new('l', light)
    o.location = (x, y, z + .25)
    scene.collection.objects.link(o)


def windows(cx, cy, w, h, face, chance):
    """rows of windows on the face of a house: face is (axis, sign, offset)"""
    axis, sign, off = face
    cols = max(1, int(w / 1.5))
    for row in range(int((h - 1.6) / 2.1)):
        z = 1.5 + row * 2.1
        for c in range(cols):
            u = -w / 2 + (c + .5) * w / cols
            mat = R.choices(LIT, (3, 4, 2, 1))[0] if R.random() < chance else DARK
            for dz, hh, out, m, ww in ((0, 1.15, .04, mat, .62), (-.12, .12, .14, TRIM, .86), (1.15, .14, .1, TRIM, .8),
                                       (0, 1.15, .07, IRON, .05), (.55, .06, .07, IRON, .62)):
                if axis == 'x':
                    box(cx + sign * (off + out / 2), cy + u, z + dz, out, ww, hh, m)
                else:
                    box(cx + u, cy + sign * (off + out / 2), z + dz, ww, out, hh, m)


def house(x, y, w, d, h, along, chance, side=0):
    """w across x, d along y; along = the ridge runs along y"""
    wall = R.choice(STONE)
    box(x, y, -2, w, d, h + 2, wall)
    box(x, y, h - .25, w + .35, d + .35, .28, TRIM)
    rise = (w if along else d) * R.uniform(.26, .4)
    a, b = w / 2 + .25, d / 2 + .25
    if along:
        v = [(x - a, y - b, h), (x + a, y - b, h), (x, y - b, h + rise), (x - a, y + b, h), (x + a, y + b, h), (x, y + b, h + rise)]
    else:
        v = [(x - a, y - b, h), (x - a, y + b, h), (x - a, y, h + rise), (x + a, y - b, h), (x + a, y + b, h), (x + a, y, h + rise)]
    mesh(v, [(0, 3, 5, 2), (1, 2, 5, 4)], R.choice((SLATE, SLATE, SNOWLESS)))
    mesh(v, [(0, 2, 1), (3, 4, 5)], wall)
    for _ in range(R.randint(1, 4)):
        px, py = x + R.uniform(-w / 3, w / 3), y + R.uniform(-d / 3, d / 3)
        box(px, py, h + rise * .35, .55, .75, rise * .9, R.choice(STONE))
        box(px, py, h + rise * 1.25, .7, .9, .14, TRIM)
        box(px, py, h + rise * 1.25 + .14, .2, .2, .4, IRON)
    windows(x, y, w, h, ('y', -1, d / 2), chance)
    if side:
        windows(x, y, d, h, ('x', side, w / 2), chance)


# the flooded street: two ranks of houses running away from the window, water between
for sign in (-1, 1):
    y = 34.0
    while y < 150:
        d = R.uniform(6, 11)
        w = R.uniform(7, 10)
        x = sign * (19 + w / 2 + max(0, y - 90) * .12 + R.uniform(-.8, .8))
        house(x, y + d / 2, w, d, R.uniform(8, 13.5), R.random() < .7, .46, -sign)
        if R.random() < .75:
            lantern(x - sign * (w / 2 + 1.1), y + R.uniform(1, d), 3.1, 650)
        house(x + sign * R.uniform(9, 13), y + d / 2, R.uniform(7, 11), d, R.uniform(10, 17), False, .28)
        for k in range(2):
            lantern(sign * (17.2 + max(0, y - 90) * .12), y + k * d / 2, 1.3, 380)
        y += d + R.uniform(.2, 1.4)
# the iron bridge
for i in range(41):
    u = -1 + i / 20
    x, top = u * 25, 2.6 + 5.2 * (1 - u * u)
    box(x, 112, 2.4, 1.35, 4.2, .55, IRON)
    box(x, 110, top, 1.4, .35, .38, IRON)
    if i % 3 == 0:
        box(x, 110, 2.6, .24, .24, top - 2.6, IRON)
    if i % 8 == 4:
        lantern(x, 109.6, 3.6, 260)
for x in (-12, 12):
    box(x, 112, -2, 2.6, 5, 4.5, STONE[0])
# the town beyond, climbing to the churches; then cranes and masts
for y, n, low, high in ((150, 26, 5, 11), (182, 30, 6, 13), (222, 34, 7, 16), (275, 40, 8, 19), (340, 46, 9, 22)):
    x = -y * 1.05
    while x < y * 1.05:
        w = R.uniform(7, 14)
        channel = abs(x + w / 2) < 17 and y < 200
        if not channel:
            h = R.uniform(low, high) + max(0, y - 180) * .025
            house(x + w / 2, y + R.uniform(-9, 9), w, R.uniform(8, 14), h, R.random() < .4, .55)
            if R.random() < .3:
                lantern(x, y - 11, h + 1.5 if R.random() < .5 else 2.6, 2600)
        x += w + R.uniform(.3, 2.5)
for x, y, h in ((-66, 190, 44), (38, 260, 40), (-8, 330, 52), (120, 300, 46), (-150, 290, 38)):
    box(x, y, 0, 8, 8, h * .62, STONE[1])
    for dz in (h * .28, h * .45):
        box(x, y - 4.1, dz, 2.2, .2, 4, LIT[2])
    spire(x, y, h * .62, 6, h * .55, SLATE)
    for dx in (-4, 4):
        spire(x + dx, y - 4, h * .55, 1.1, 8, SLATE, 4)
for x, y in ((58, 205), (82, 232), (101, 215), (-112, 240)):
    box(x, y, 0, .9, .9, 34, IRON)
    box(x + 9, y, 33.4, 24, .6, .7, IRON)
    box(x - 2.6, y, 34, .7, .7, 5, IRON)

mesh([(-900, -20, 0), (900, -20, 0), (900, 900, 0), (-900, 900, 0)], [(0, 1, 2, 3)], WATER)

world = bpy.data.worlds.new('sky')
scene.world = world
world.use_nodes = True
nt = world.node_tree
nt.nodes.clear()
N, L = nt.nodes.new, nt.links.new
co = N('ShaderNodeTexCoord')
mp = N('ShaderNodeMapping')
mp.inputs['Scale'].default_value = (1.4, 1.4, 5.5)
L(co.outputs['Generated'], mp.inputs['Vector'])
cn = N('ShaderNodeTexNoise')
cn.inputs['Scale'].default_value = 1.7
cn.inputs['Detail'].default_value = 13
cn.inputs['Roughness'].default_value = .6
cn.inputs['Distortion'].default_value = .5
L(mp.outputs[0], cn.inputs['Vector'])
ramp = N('ShaderNodeValToRGB')
e = ramp.color_ramp.elements
e[0].position, e[0].color = .36, (.006, .014, .024, 1)
e[1].position, e[1].color = .72, (.2, .34, .42, 1)
ramp.color_ramp.elements.new(.52).color = (.03, .065, .095, 1)
L(cn.outputs['Fac'], ramp.inputs[0])
sep = N('ShaderNodeSeparateXYZ')
L(co.outputs['Generated'], sep.inputs[0])
low = N('ShaderNodeMapRange')
low.inputs[1].default_value, low.inputs[2].default_value = 0, .13
L(sep.outputs['Z'], low.inputs[0])
mix = N('ShaderNodeMix')
mix.data_type = 'RGBA'
L(low.outputs[0], mix.inputs[0])
mix.inputs[6].default_value = (.07, .13, .16, 1)
L(ramp.outputs[0], mix.inputs[7])
bg = N('ShaderNodeBackground')
L(mix.outputs[2], bg.inputs['Color'])
bg.inputs['Strength'].default_value = 1.25
out = N('ShaderNodeOutputWorld')
L(bg.outputs[0], out.inputs[0])

moon = bpy.data.objects.new('moon', bpy.data.lights.new('moon', 'SUN'))
moon.data.energy, moon.data.color, moon.data.angle = 1.1, (.45, .66, .92), math.radians(3)
moon.rotation_mode = 'QUATERNION'
moon.rotation_quaternion = Vector((-.5, -.55, .65)).to_track_quat('Z', 'Y')
scene.collection.objects.link(moon)

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.location = (0, 0, 17)
cam.rotation_euler = (math.pi / 2, 0, 0)
cam.data.sensor_width, cam.data.lens, cam.data.shift_y = 36, 27, -.008
scene.collection.objects.link(cam)
scene.camera = cam
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 96
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 1774, 887
scene.view_settings.view_transform = 'Standard'
scene.view_settings.exposure = .45
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 92
scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
