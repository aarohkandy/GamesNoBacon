# Blender side of kit/bake (bake.py runs it on the render box). dump.bin/json -> lamp.webp, sky.webp, uv.bin (gzip), bake.json.
# blender -b --factory-startup -P bake_blender.py -- <dumpdir> <outdir> <config json>
# Two lightmaps because the story switches them apart: "lamp" = warm fixed lights, "sky" = hemisphere, moon, cool fill.
# Texels hold three.js irradiance / scale, sRGB encoded. A light that casts live shadows bakes its bounce only.
import base64, gzip, json, math, os, sys, time
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

src, out, cfg = sys.argv[sys.argv.index('--') + 1:][:3]
cfg = json.loads(cfg)
os.makedirs(out, exist_ok=True)
meta = json.load(open(os.path.join(src, 'dump.json')))
raw = np.fromfile(os.path.join(src, 'dump.bin'), np.float32).reshape(-1, 9)
SIZE, SAMPLES = cfg.get('size', 2048), cfg.get('samples', 1024)
t0 = time.time()
def log(*a): print(f'[{time.time() - t0:6.1f}s]', *a, flush=True)
def to_b(p): return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)  # three (y up) -> Blender (z up)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---- geometry: one mesh, welded per source mesh so smart project finds real islands; loop order is kept ----
pos, nor, col = to_b(raw[:, :3]).astype(np.float64), to_b(raw[:, 3:6]), raw[:, 6:9]
verts, faces, loops, start, base = [], [], [], 0, 0
for m in meta['meshes']:
    n = m['count']
    unique, inverse = np.unique(np.round(pos[start:start + n] * 1e4).astype(np.int64), axis=0, return_inverse=True)
    tri = inverse.reshape(-1, 3)
    good = (tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 2] != tri[:, 0])
    verts.append(unique / 1e4)
    faces.append(tri[good] + base)
    loops.append((np.arange(n).reshape(-1, 3)[good] + start).ravel())  # Blender loop -> game vertex
    base += len(unique)
    start += n
verts, faces, loops = np.concatenate(verts), np.concatenate(faces), np.concatenate(loops)
# A sheet wound with its front against another surface (a double-sided patch on canvas) would be baked on its buried
# side: turn such faces round, loop order and all, so they are baked on the side that is seen.
tree = BVHTree.FromPolygons(verts.tolist(), faces.tolist())
corner = verts[faces]
face_normal = np.cross(corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0])
face_normal /= np.maximum(np.linalg.norm(face_normal, axis=1, keepdims=True), 1e-12)
middle = corner.mean(1, keepdims=True)
probes = np.concatenate([middle, middle + .7 * (corner - middle)], 1)
def blocked(p, d): return tree.ray_cast(Vector(p + d * 2e-4), Vector(d), .06)[0] is not None
turned = np.array([all(blocked(p, d) for p in ps) and not any(blocked(p, -d) for p in ps) for ps, d in zip(probes, face_normal)], bool)
faces, loops = faces.copy(), loops.reshape(-1, 3).copy()
faces[turned], loops[turned] = faces[turned][:, [0, 2, 1]], loops[turned][:, [0, 2, 1]]
loops = loops.ravel()
log(f'{turned.sum()} buried faces turned round')
me = bpy.data.meshes.new('set')
me.from_pydata(verts.tolist(), [], faces.tolist())
assert len(me.loops) == len(loops), 'Blender dropped faces: loop order lost'
normals = nor[loops]
normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-8)
normals[np.repeat(turned, 3)] *= -1
me.polygons.foreach_set('use_smooth', np.ones(len(faces), bool))
me.normals_split_custom_set(normals.tolist())
attr = me.color_attributes.new('albedo', 'FLOAT_COLOR', 'CORNER')
attr.data.foreach_set('color', np.c_[col[loops], np.ones(len(loops))].astype(np.float32).ravel())
ob = bpy.data.objects.new('set', me)
scene.collection.objects.link(ob)
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
log(f'mesh {len(faces)} tris')

# ---- second UV set: smart project, then texels by importance (near the players = sharp, far = small) ----
me.uv_layers.new(name='bake')
def edit(op):
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    op()
    bpy.ops.object.mode_set(mode='OBJECT')
edit(lambda: bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0))
uv = np.empty(len(loops) * 2, np.float32)
me.uv_layers[0].uv.foreach_get('vector', uv)
uv = uv.reshape(-1, 2).astype(np.float64)
vert_of_loop = faces.ravel()
_, node = np.unique(np.c_[vert_of_loop, np.round(uv * 1e5)].astype(np.int64), axis=0, return_inverse=True)
node = node.reshape(-1, 3)
label = np.arange(len(faces))
while True:  # connected components by label propagation
    low = np.full(node.max() + 1, len(faces))
    np.minimum.at(low, node.ravel(), np.repeat(label, 3))
    new = low[node].min(1)
    new = new[new]
    if (new == label).all():
        break
    label = new
_, island = np.unique(label, return_inverse=True)
count = island.max() + 1
P = verts[faces]
area = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) / 2
U = uv.reshape(-1, 3, 2)
e1, e2 = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]
uv_area = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2
A = np.bincount(island, area, count)
Au = np.bincount(island, uv_area, count)
# distance from the play box (three x, floor..floor+2.2, z), in Blender axes
if meta['walk']:
    x0, x1, z0, z1 = meta['walk']
else:
    a = np.array(meta['anchors'])
    x0, x1, z0, z1 = a[:, 0].min(), a[:, 0].max(), a[:, 2].min(), a[:, 2].max()
floor = meta['floor']
lo, hi = np.array([x0 - .7, -z1 - .7, floor - .1]), np.array([x1 + .7, -z0 + .7, floor + 2.4])
# per triangle (a ring around the boat has its centre next to you and its metal far away); islands take the area mean
sample = np.concatenate([P, P.mean(1, keepdims=True)], 1)
dist = np.linalg.norm(np.maximum(0, np.maximum(lo - sample, sample - hi)), axis=2).mean(1)
tri_weight = np.clip(cfg.get('near', .8) / np.maximum(dist, 1e-3), cfg.get('far', .06), 1)
weight = np.sqrt(np.bincount(island, area * tri_weight ** 2, count) / np.maximum(A, 1e-12))
mid = np.stack([np.bincount(island, U.mean(1)[:, k], count) for k in range(2)], 1) / np.bincount(island, minlength=count)[:, None]
scale = np.sqrt(A / np.maximum(Au, 1e-12)) * weight
scale[Au < 1e-12] = 0
li = np.repeat(island, 3)
uv = (uv - mid[li]) * scale[li][:, None] + mid[li]
me.uv_layers[0].uv.foreach_set('vector', uv.astype(np.float32).ravel())
log(f'{count} islands')
def pack():
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=1.5 / SIZE, shape_method=cfg.get('shape', 'CONVEX'))
edit(pack)
me.uv_layers[0].uv.foreach_get('vector', (packed := np.empty(len(loops) * 2, np.float32)))
packed = packed.reshape(-1, 2)
V = packed.reshape(-1, 3, 2)
e1, e2 = V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]
used = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum() / 2
near = weight[island] > .9
texels = math.sqrt(np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0])[near].sum() / 2 / max(area[near].sum(), 1e-9)) * SIZE
log(f'packed: {used:.0%} of the atlas, {texels:.0f} texels/m near the players')

# ---- lights ----
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
nt = world.node_tree
bg = nt.nodes['Background']
coord = nt.nodes.new('ShaderNodeTexCoord')
sep = nt.nodes.new('ShaderNodeSeparateXYZ')
ramp = nt.nodes.new('ShaderNodeMapRange')
mix = nt.nodes.new('ShaderNodeMix')
mix.data_type = 'RGBA'
nt.links.new(coord.outputs['Generated'], sep.inputs[0])
nt.links.new(sep.outputs['Z'], ramp.inputs['Value'])
ramp.inputs['From Min'].default_value, ramp.inputs['From Max'].default_value = -1, 1
nt.links.new(ramp.outputs[0], mix.inputs['Factor'])
nt.links.new(mix.outputs[2], bg.inputs['Color'])
hemi = [l for l in meta['lights'] if l['type'] == 'HemisphereLight']
def set_world(on):
    sky = sum((np.array(l['color']) * l['intensity'] for l in hemi), np.zeros(3)) / math.pi * cfg.get('skyGain', 1)
    ground = sum((np.array(l['ground']) * l['intensity'] for l in hemi), np.zeros(3)) / math.pi * cfg.get('skyGain', 1)
    mix.inputs[6].default_value = (*(ground * on), 1)
    mix.inputs[7].default_value = (*(sky * on), 1)

# Lamp colour and brightness stay out of the lamp map: light adds up linearly per channel, so each lamp is baked as
# its ratio to the set's mean lamp colour, and apply.js multiplies by whatever colour and power the lamps have today.
own = [l for l in meta['lights'] if l.get('lamp')]
power = sum(l['intensity'] for l in own)
ref = sum(np.array(l['color']) * l['intensity'] for l in own) / power if power > 0 else np.ones(3)
ref = np.maximum(ref, .05)

lamps, baked_points = [], []
for l in meta['lights']:
    kind = {'PointLight': 'POINT', 'SpotLight': 'SPOT', 'DirectionalLight': 'SUN'}.get(l['type'])
    if not kind or l['intensity'] <= 0:
        continue
    r, g, b = l['color']
    group = l.get('group') or ('lamp' if l.get('lamp') or (kind != 'SUN' and r > b) else 'sky')
    data = bpy.data.lights.new('l', kind)
    data.color = tuple(np.array((r, g, b)) / ref) if group == 'lamp' else (r, g, b)
    gain = cfg.get(group + 'Gain' if group == 'lamp' else 'moonGain', 1)
    data.energy = l['intensity'] * gain * (1 if kind == 'SUN' else 4 * math.pi)
    o = bpy.data.objects.new('l', data)
    o.location = to_b(np.array(l['p'])).tolist()
    if l['to']:
        o.rotation_euler = Vector(to_b(np.array(l['to']) - np.array(l['p'])).tolist()).to_track_quat('-Z', 'Y').to_euler()
    if kind == 'SPOT':
        data.spot_size, data.spot_blend = 2 * l['angle'], l['penumbra']
    if kind != 'SUN':
        data.shadow_soft_size = cfg.get('lampRadius', .05)
    else:
        data.angle = math.radians(3)
    o.visible_camera = False
    scene.collection.objects.link(o)
    lamps.append((o, group, l['shadow']))
    if not l['shadow'] and kind != 'SUN':
        baked_points.append(l['p'])

# ---- bake ----
mat = bpy.data.materials.new('m')
mat.use_nodes = True
nodes = mat.node_tree.nodes
nodes.clear()
vc = nodes.new('ShaderNodeAttribute')
vc.attribute_name = 'albedo'
bsdf = nodes.new('ShaderNodeBsdfDiffuse')
output = nodes.new('ShaderNodeOutputMaterial')
target = nodes.new('ShaderNodeTexImage')
mat.node_tree.links.new(vc.outputs['Color'], bsdf.inputs['Color'])
mat.node_tree.links.new(bsdf.outputs[0], output.inputs['Surface'])
img = bpy.data.images.new('bake', SIZE, SIZE, float_buffer=True, alpha=True)
target.image = img
nodes.active = target
me.materials.append(mat)
scene.render.engine = 'CYCLES'
c = scene.cycles
prefs = bpy.context.preferences.addons['cycles'].preferences
for kind in ('METAL', 'OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = kind
    except TypeError:
        continue
    prefs.get_devices()
    for dev in prefs.devices:
        dev.use = dev.type == kind
    if any(dev.use for dev in prefs.devices):
        c.device = 'GPU'
        break
log('device ' + (f'GPU {prefs.compute_device_type}' if c.device == 'GPU' else 'CPU'))
c.samples, c.use_adaptive_sampling, c.adaptive_threshold = SAMPLES, True, .01
c.max_bounces, c.diffuse_bounces = 8, 6
c.sample_clamp_indirect = 10
c.use_light_tree = True

def bake(lights, sky, passes):
    for o, _, _ in lamps:
        o.hide_render = o not in lights
    set_world(1 if sky else 0)
    if not lights and not sky:
        return np.zeros((SIZE, SIZE, 3), np.float32)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes, margin=4, margin_type='EXTEND', use_clear=True)
    a = np.empty(SIZE * SIZE * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(SIZE, SIZE, 4)[..., :3] * math.pi  # Cycles light pass is E/pi

# OpenImageDenoise through the compositor, in an empty scene of its own
dn = bpy.data.scenes.new('dn')
dn.render.engine = 'CYCLES'
dn.cycles.samples = 1
dn.render.resolution_x = dn.render.resolution_y = SIZE
dn.render.image_settings.file_format = 'OPEN_EXR'
dn.render.image_settings.color_depth = '32'
dn.view_settings.view_transform = 'Raw'
cam = bpy.data.objects.new('dncam', bpy.data.cameras.new('dncam'))
dn.collection.objects.link(cam)
dn.camera = cam
tree = bpy.data.node_groups.new('c', 'CompositorNodeTree')
dn.compositing_node_group = tree
feed = tree.nodes.new('CompositorNodeImage')
noise = bpy.data.images.new('noisy', SIZE, SIZE, float_buffer=True, alpha=True)
feed.image = noise
den = tree.nodes.new('CompositorNodeDenoise')
tree.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
sink = tree.nodes.new('NodeGroupOutput')
tree.links.new(feed.outputs['Image'], den.inputs['Image'])
tree.links.new(den.outputs['Image'], sink.inputs[0])

def denoise(e):
    peak = max(float(np.percentile(e.max(2), 99.5)), 1e-4)
    noise.pixels.foreach_set(np.dstack([e / peak, np.ones((SIZE, SIZE))]).astype(np.float32).ravel())
    noise.update()
    dn.render.filepath = os.path.join(src, 'dn.exr')
    bpy.ops.render.render(write_still=True, scene='dn')
    r = bpy.data.images.load(os.path.join(src, 'dn.exr'))
    a = np.empty(SIZE * SIZE * 4, np.float32)
    r.pixels.foreach_get(a)
    bpy.data.images.remove(r)
    return np.maximum(a.reshape(SIZE, SIZE, 4)[..., :3] * peak, 0)

if cfg.get('aoOnly'):
    e_lamp = e_sky = None  # the game keeps its own light: occlusion is all it reads
else:
    direct = [o for o, g, s in lamps if g == 'lamp' and not s]
    bounce = [o for o, g, s in lamps if g == 'lamp' and s]
    e_lamp = bake(direct, False, {'DIRECT', 'INDIRECT'})
    log('lamps')
    e_lamp += bake(bounce, False, {'INDIRECT'})
    assert not (direct or bounce) or e_lamp.max() > 0, f'{len(direct + bounce)} lamps but a black lamp map: the render failed'
    log('key bounce')
    e_sky = bake([o for o, g, s in lamps if g == 'sky' and not s], True, {'DIRECT', 'INDIRECT'})
    extra = [o for o, g, s in lamps if g == 'sky' and s]
    if extra:
        e_sky += bake(extra, False, {'INDIRECT'})
    log('sky')

# how open each texel is (0..1): shapes the run-time "fill" so dark corners keep their form
world.light_settings.distance = cfg.get('aoDistance', 1.2)
c.samples = 256
for o, _, _ in lamps:
    o.hide_render = True
bpy.ops.object.bake(type='AO', margin=4, margin_type='EXTEND', use_clear=True)
ao = np.empty(SIZE * SIZE * 4, np.float32)
img.pixels.foreach_get(ao)
ao = ao.reshape(SIZE, SIZE, 4)[..., :3]
c.samples = SAMPLES
log('occlusion')

# A face lying flush on another (a patch on canvas, trim on a wall) lets no ray out and bakes black: a visible
# hole. Such texels take their neighbours' light; a whole face of them takes the typical value.
dead = ao[..., 0] < .04

def heal(e, rest):
    e, ok = e.copy(), ~dead
    for _ in range(8):
        total, n = np.zeros_like(e), np.zeros((SIZE, SIZE), np.float32)
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            beside = np.roll(ok, step, axis)
            total += np.roll(e, step, axis) * beside[..., None]
            n += beside
        grow = ~ok & (n > 0)
        e[grow] = total[grow] / n[grow][:, None]
        ok = ok | grow
    e[~ok] = rest
    return e

if e_lamp is not None:
    e_lamp, e_sky = (heal(e, np.median(e[~dead], axis=0)) for e in (e_lamp, e_sky))
ao = heal(ao, 1)
for rows in (slice(0, 8), slice(-8, None)):  # white corners: what a mesh without a bakeUv attribute reads
    ao[rows, :8] = ao[rows, -8:] = 1

def srgb(x): return np.where(x <= .0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - .055)
scales = {}
for name, e in (('lamp', e_lamp), ('sky', e_sky), ('ao', ao)):
    if e is None:
        continue
    e = denoise(e)
    lit = e.max(2)
    peak = float(np.percentile(lit[lit > 1e-6], cfg.get('clip', 99.6))) if name != 'ao' and (lit > 1e-6).any() else 1
    scales[name] = round(peak, 5)
    enc = srgb(np.clip(e / peak, 0, 1))
    enc += (np.random.default_rng(1).random(enc.shape) - .5) / 255  # dither: no banding in the dark
    o = bpy.data.images.new(name, SIZE, SIZE, alpha=False)
    o.pixels.foreach_set(np.dstack([np.clip(enc, 0, 1), np.ones((SIZE, SIZE))]).astype(np.float32).ravel())
    if name == 'ao' and cfg.get('aoSize'):
        o.scale(cfg['aoSize'], cfg['aoSize'])  # occlusion is soft: half size saves megabytes and load time
    o.file_format = 'WEBP'
    o.filepath_raw = os.path.join(out, name + '.webp')
    o.save(quality=90)
    log(f'{name}: peak irradiance {peak:.3f}, {os.path.getsize(o.filepath_raw) // 1024} KB')

# ---- uv for the game, one entry per game vertex, delta coded uint16 ----
full = np.zeros((len(raw), 2), np.float32)
full[loops] = packed
q = np.round(np.clip(full, 0, 1) * 65535).astype(np.int64)
start, parts = 0, []
for m in meta['meshes']:
    seg = q[start:start + m['count']]
    parts.append((np.diff(seg, axis=0, prepend=0) % 65536).astype(np.uint16))
    start += m['count']
with open(os.path.join(out, 'uv.bin'), 'wb') as f:
    f.write(gzip.compress(np.concatenate(parts).tobytes(), 9))

# ---- probes for people: radiance seen from a coarse grid, as three.js SH9, one set per group ----
if cfg.get('probes', True) is False:  # the game lights people itself (Crosswind: storm.json)
    json.dump({'set': meta['set'], 'game': meta['game'], 'size': SIZE, 'scale': scales, 'meshes': meta['meshes'],
               'lights': baked_points, 'config': cfg, 'ref': {'color': ref.tolist(), 'power': power}, 'probes': None},
              open(os.path.join(out, 'bake.json'), 'w'), separators=(',', ':'))
    log('done')
    raise SystemExit(0)
step = cfg.get('probeStep', 1.0)
nx = max(2, int(round((x1 - x0) / step)) + 1)
nz = max(2, int(round((z1 - z0) / step)) + 1)
ys = [floor + h for h in cfg.get('probeHeights', [.45, 1.15, 1.85])]
xs, zs = np.linspace(x0, x1, nx), np.linspace(z0, z1, nz)
W, H = 32, 16
camera = bpy.data.objects.new('probe', bpy.data.cameras.new('probe'))
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.type = 'PANO'
camera.data.panorama_type = 'EQUIRECTANGULAR'
camera.data.clip_start = .01
camera.rotation_euler = (math.pi / 2, 0, 0)  # camera axes are then exactly three.js world axes
r = scene.render
r.resolution_x, r.resolution_y = W, H
r.image_settings.file_format = 'OPEN_EXR'
r.image_settings.color_depth = '32'
r.use_persistent_data = True
scene.view_settings.view_transform = 'Raw'
c.samples, c.use_adaptive_sampling, c.use_denoising = cfg.get('probeSamples', 96), False, False
phi = ((np.arange(H) + .5) / H - .5) * math.pi  # row 0 = bottom
theta = ((np.arange(W) + .5) / W - .5) * 2 * math.pi
T, F = np.meshgrid(theta, phi)
d = np.stack([np.sin(T) * np.cos(F), np.sin(F), -np.cos(T) * np.cos(F)], -1)
x, y, z = d[..., 0], d[..., 1], d[..., 2]
basis = np.stack([np.full_like(x, .282095), .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y,
                  1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)], -1)
solid = np.cos(F) * (math.pi / H) * (2 * math.pi / W)
probes = np.zeros((len(ys), nz, nx, 2, 9, 3), np.float32)
for g, (lights, sky) in enumerate(((direct + bounce, False), ([o for o, gr, _ in lamps if gr == 'sky'], True))):
    for o, _, _ in lamps:
        o.hide_render = o not in lights
    set_world(1 if sky else 0)
    for iy, py in enumerate(ys):
        for iz, pz in enumerate(zs):
            for ix, px in enumerate(xs):
                camera.location = (px, -pz, py)
                r.filepath = os.path.join(src, 'probe.exr')
                bpy.ops.render.render(write_still=True)
                im = bpy.data.images.load(os.path.join(src, 'probe.exr'))
                a = np.empty(W * H * 4, np.float32)
                im.pixels.foreach_get(a)
                bpy.data.images.remove(im)
                L = np.minimum(a.reshape(H, W, 4)[..., :3], 20)
                probes[iy, iz, ix, g] = np.einsum('hwc,hwk,hw->kc', L, basis, solid)
    log(f'probes {("lamp", "sky")[g]}: {probes[..., g, 0, :].mean() * .886227:.4f} mean irradiance')

json.dump({
    'set': meta['set'], 'game': meta['game'], 'size': SIZE, 'scale': scales,
    'meshes': meta['meshes'], 'lights': baked_points, 'config': cfg, 'ref': {'color': ref.tolist(), 'power': power},
    'probes': {'min': [x0, ys[0], z0], 'max': [x1, ys[-1], z1], 'res': [nx, len(ys), nz],
               'sh': base64.b64encode(probes.tobytes()).decode()},
}, open(os.path.join(out, 'bake.json'), 'w'), separators=(',', ':'))
log('done')
