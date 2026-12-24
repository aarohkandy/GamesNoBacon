# Path-traces what truth.mjs exported: real lamps, glowing surfaces and the sky, no fill, then the game's own
# tone curve, exposure and fog. Writes truth.jpg, compare.jpg (game left, truth right) and report.json.
#   blender -b -P truth_blender.py -- <workdir> <outdir> [--samples N] [--exposure X] [--strict] [--keep-dir] [--no-fog] [--drop RE]
import json, math, os, re, sys, time
import bpy
import numpy as np
from mathutils import Matrix, Vector

work, out, *rest = sys.argv[sys.argv.index('--') + 1:]
def opt(k, d=None): return rest[rest.index(k) + 1] if k in rest else d
S = json.load(open(os.path.join(work, 'scene.json')))
t0 = time.time()
def log(*a): print(f'[{time.time() - t0:6.1f}s]', *a, flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # three (y up) -> Blender (z up)
def mat4(e): return C @ Matrix([[e[c * 4 + r] for c in range(4)] for r in range(4)])

images = {}
def image(uid):
    if uid not in images:
        im = bpy.data.images.load(os.path.join(work, uid + '.png'))
        if not S['textures'][uid]['srgb']:
            im.colorspace_settings.name = 'Non-Color'
        images[uid] = im
    return images[uid]

materials = {}
def material(uid, vcol):
    if (uid, vcol) in materials:
        return materials[uid, vcol]
    d = S['materials'][uid]
    m = bpy.data.materials.new(d.get('name') or 'm')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    output = N('ShaderNodeOutputMaterial')
    uv = N('ShaderNodeUVMap'); uv.uv_map = 'uv'
    def tex(key):
        u = d.get(key)
        if not u:
            return None
        info = S['textures'][u]
        mp = N('ShaderNodeMapping')
        (sx, sy), (ox, oy) = info['scale'], info['offset']
        if info['flip']:
            sy, oy = -sy, 1 - oy
        mp.inputs['Scale'].default_value, mp.inputs['Location'].default_value = (sx, sy, 1), (ox, oy, 0)
        t = N('ShaderNodeTexImage'); t.image = image(u)
        L(uv.outputs[0], mp.inputs[0]); L(mp.outputs[0], t.inputs[0])
        return t
    def times(a, b):
        n = N('ShaderNodeVectorMath'); n.operation = 'MULTIPLY'
        for socket, v in zip(n.inputs[:2], (a, b)):
            if isinstance(v, (tuple, list)): socket.default_value = v[:3]
            else: L(v, socket)
        return n.outputs[0]
    def math_(op, a, b):
        n = N('ShaderNodeMath'); n.operation = op
        for socket, v in zip(n.inputs[:2], (a, b)):
            if isinstance(v, (int, float)): socket.default_value = v
            else: L(v, socket)
        return n.outputs[0]
    def channel(t, i):
        n = N('ShaderNodeSeparateColor'); L(t.outputs['Color'], n.inputs[0]); return n.outputs[i]

    colour = times(tuple(d['color']), N('ShaderNodeObjectInfo').outputs['Color'])
    base = tex('map')
    if base: colour = times(colour, base.outputs['Color'])
    if vcol and d.get('vertexColors'):
        a = N('ShaderNodeAttribute'); a.attribute_name = 'vcol'
        colour = times(colour, a.outputs['Color'])
    alpha = d['opacity']
    if d.get('patched') and S.get('albedo'):  # the colour the game's own shader gave it, projected from the camera
        if 'albedo' not in images:
            images['albedo'] = bpy.data.images.load(os.path.join(work, 'albedo.png'))
        seen = N('ShaderNodeTexImage'); seen.image, seen.extension = images['albedo'], 'EXTEND'
        L(N('ShaderNodeTexCoord').outputs['Window'], seen.inputs[0])
        pick = N('ShaderNodeMix'); pick.data_type = 'RGBA'
        L(N('ShaderNodeLightPath').outputs['Is Camera Ray'], pick.inputs['Factor'])
        L(colour, pick.inputs[6]); L(seen.outputs['Color'], pick.inputs[7])
        colour = pick.outputs[2]
    cut = d.get('transparent') or d.get('alphaTest', 0) > 0
    if cut:
        if base: alpha = math_('MULTIPLY', alpha, base.outputs['Alpha'])
        a = tex('alphaMap')
        if a: alpha = math_('MULTIPLY', alpha, channel(a, 1))
        if d.get('alphaTest', 0) > 0 and not isinstance(alpha, (int, float)):
            over = math_('GREATER_THAN', alpha, d['alphaTest'])
            alpha = over if not d.get('transparent') else math_('MULTIPLY', alpha, over)

    if d['basic']:
        e = N('ShaderNodeEmission'); L(colour, e.inputs['Color'])
        surface = e.outputs[0]
        if cut:
            mix = N('ShaderNodeMixShader')
            if isinstance(alpha, (int, float)): mix.inputs[0].default_value = alpha
            else: L(alpha, mix.inputs[0])
            L(N('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[1]); L(surface, mix.inputs[2])
            surface = mix.outputs[0]
    else:
        p = N('ShaderNodeBsdfPrincipled')
        L(colour, p.inputs['Base Color'])
        r = tex('roughMap'); k = tex('metalMap')
        if r: L(math_('MULTIPLY', d['rough'], channel(r, 1)), p.inputs['Roughness'])
        else: p.inputs['Roughness'].default_value = d['rough']
        if k: L(math_('MULTIPLY', d['metal'], channel(k, 2)), p.inputs['Metallic'])
        else: p.inputs['Metallic'].default_value = d['metal']
        if d.get('patched') and S.get('albedo'):  # its photographed colour is already a diffuse one
            for link in list(p.inputs['Metallic'].links): nt.links.remove(link)
            p.inputs['Metallic'].default_value = 0
        nm = tex('normalMap')
        if nm:
            n = N('ShaderNodeNormalMap'); n.uv_map = 'uv'
            n.inputs['Strength'].default_value = abs(d['normalScale'])
            L(nm.outputs['Color'], n.inputs['Color']); L(n.outputs[0], p.inputs['Normal'])
        if max(d['emissive']) > 0:
            e = tex('emissiveMap')
            if e: L(times(tuple(d['emissive']), e.outputs['Color']), p.inputs['Emission Color'])
            else: p.inputs['Emission Color'].default_value = (*d['emissive'], 1)
            p.inputs['Emission Strength'].default_value = 1
        if d.get('transmission'):
            p.inputs['Transmission Weight'].default_value, p.inputs['IOR'].default_value = d['transmission'], d['ior']
        if cut:
            if isinstance(alpha, (int, float)): p.inputs['Alpha'].default_value = alpha
            else: L(alpha, p.inputs['Alpha'])
        surface = p.outputs[0]

    lp = N('ShaderNodeLightPath')
    if d.get('front'):  # three does not draw the back of a one-sided face; the camera must not see it either
        mix = N('ShaderNodeMixShader')
        L(math_('MULTIPLY', N('ShaderNodeNewGeometry').outputs['Backfacing'], lp.outputs['Is Camera Ray']), mix.inputs[0])
        L(surface, mix.inputs[1]); L(N('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[2])
        surface = mix.outputs[0]
    fog = S['fog']
    if fog and '--no-fog' not in rest:  # the game's own distance haze, on what the camera sees
        z = N('ShaderNodeCameraData').outputs['View Z Depth']
        if fog['density'] is not None:
            q = math_('MULTIPLY', z, fog['density'])
            f = math_('SUBTRACT', 1, math_('POWER', math.e, math_('MULTIPLY', math_('MULTIPLY', q, q), -1)))
        else:
            f = math_('DIVIDE', math_('SUBTRACT', z, fog['near']), max(fog['far'] - fog['near'], 1e-3))
        clamp = N('ShaderNodeClamp'); L(f, clamp.inputs[0])
        haze = N('ShaderNodeEmission'); haze.inputs['Color'].default_value = (*fog['color'], 1)
        mix = N('ShaderNodeMixShader')
        L(math_('MULTIPLY', clamp.outputs[0], lp.outputs['Is Camera Ray']), mix.inputs[0])
        L(surface, mix.inputs[1]); L(haze.outputs[0], mix.inputs[2])
        surface = mix.outputs[0]
        m.cycles.emission_sampling = 'AUTO' if d['basic'] or max(d['emissive']) > 0 else 'NONE'  # haze is not a lamp
    L(surface, output.inputs['Surface'])
    materials[uid, vcol] = m
    return m

# ---- geometry: one mesh per source geometry + material list, instanced ----
meshes = {}
def mesh(key, mats):
    if (key, tuple(mats)) in meshes:
        return meshes[key, tuple(mats)]
    g = S['geometries'][key]
    raw = open(os.path.join(work, key + '.bin'), 'rb').read()
    at = 0
    def read(count, dtype=np.float32):
        nonlocal at
        a = np.frombuffer(raw, dtype, count, at); at += count * 4
        return a
    n = g['n']
    pos = read(n * 3).reshape(n, 3)
    nor = read(n * 3).reshape(n, 3) if g['normal'] else None
    uv = read(n * 2).reshape(n, 2) if g['uv'] else None
    col = read(n * 3).reshape(n, 3) if g['color'] else None
    idx = read(g['index'], np.uint32)
    tri = idx[:len(idx) // 3 * 3].reshape(-1, 3).astype(np.int64)
    slot = np.zeros(len(tri), np.int32)
    if g['groups']:
        slot[:] = -1
        for start, count, mi in g['groups']:
            slot[max(start, 0) // 3:(start + count) // 3] = mi
    else:
        slot[:] = 0
    keep = (tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 2] != tri[:, 0])
    keep &= (slot >= 0) & (slot < len(mats))
    keep &= np.array([s >= 0 and s < len(mats) and mats[s] is not None for s in slot], bool)
    tri, slot = tri[keep], slot[keep]
    me = bpy.data.meshes.new('g')
    loops = tri.ravel()
    if len(tri):
        me.vertices.add(n); me.vertices.foreach_set('co', pos.ravel())
        me.loops.add(len(loops)); me.loops.foreach_set('vertex_index', loops.astype(np.int32))
        me.polygons.add(len(tri)); me.polygons.foreach_set('loop_start', np.arange(len(tri), dtype=np.int32) * 3)
        me.update(calc_edges=True)
        used = []
        for s in np.unique(slot):
            used.append(s)
            me.materials.append(material(mats[s], col is not None))
        me.polygons.foreach_set('material_index', np.searchsorted(used, slot).astype(np.int32))
        if uv is not None:
            me.uv_layers.new(name='uv').uv.foreach_set('vector', uv[loops].ravel())
        if col is not None:
            a = me.color_attributes.new('vcol', 'FLOAT_COLOR', 'CORNER')
            a.data.foreach_set('color', np.c_[col[loops], np.ones(len(loops))].astype(np.float32).ravel())
        me.polygons.foreach_set('use_smooth', np.ones(len(tri), bool))
        if nor is not None:
            nn = nor[loops].astype(np.float64)
            nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
            me.normals_split_custom_set(nn.tolist())
    meshes[key, tuple(mats)] = me
    return me

tris = 0
for o in S['objects']:
    me = mesh(o['g'], o['m'])
    if not len(me.polygons):
        continue
    ob = bpy.data.objects.new('o', me)
    ob.matrix_world = mat4(o['matrix'])
    ob.color = (*(o['tint'] or (1, 1, 1)), 1)
    # glowing and see-through things (lamp glass, window cards) must not wall in the lamp inside them
    ds = [S['materials'][u] for u in o['m'] if u]
    if all(d.get('transparent') or max(d['emissive']) > 0 or d['basic'] and max(d['color']) > .3 for d in ds):
        ob.visible_shadow = False
    scene.collection.objects.link(ob)
    tris += len(me.polygons)
log(f'{len(scene.collection.objects)} objects, {tris} triangles')
if tris < 1000:
    sys.exit(f"Error: only {tris} triangles came out of the game, so the wrong scene was exported; skipped: {S['skipped']}")

# ---- lamps: only what the scene has; hemisphere and ambient fill are never made ----
drop, removed, lit = opt('--drop'), [], []
for l in S['lights']:
    why = None
    if l['type'] == 'DirectionalLight' and not l['shadow'] and '--keep-dir' not in rest: why = 'directional without shadow (fill)'
    elif drop and re.search(drop, l['name']): why = '--drop'
    elif '--strict' in rest and l.get('source', 0) > .8: why = 'no visible source (--strict)'
    if why:
        removed.append({**{k: l[k] for k in ('type', 'name', 'p', 'intensity')}, 'why': why})
        continue
    kind = {'PointLight': 'POINT', 'SpotLight': 'SPOT', 'DirectionalLight': 'SUN', 'RectAreaLight': 'AREA'}[l['type']]
    data = bpy.data.lights.new('l', kind)
    data.color = l['color']
    ob = bpy.data.objects.new('l', data)
    if kind == 'AREA':
        data.shape, data.size, data.size_y = 'RECTANGLE', l['width'], l['height']
        data.energy = l['intensity'] * l['width'] * l['height'] * math.pi
        ob.matrix_world = mat4(l['matrix'])
    else:
        data.energy = l['intensity'] * (1 if kind == 'SUN' else 4 * math.pi)
        ob.location = C @ Vector(l['p'])
        if l['to']:
            ob.rotation_euler = (C @ Vector(l['to']) - C @ Vector(l['p'])).to_track_quat('-Z', 'Y').to_euler()
        if kind == 'SUN': data.angle = math.radians(1)
        else: data.shadow_soft_size = .05
        if kind == 'SPOT': data.spot_size, data.spot_blend = min(2 * l['angle'], math.pi), l['penumbra']
    ob.visible_camera = False
    scene.collection.objects.link(ob)
    lit.append(l)

# ---- sky: the six faces the game drew, turned into an equirect world ----
def pixels(path):
    im = bpy.data.images.load(path)
    w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1, :, :3]  # top row first
def linear(v): return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
W, H = 2048, 1024
phi = (.5 - (np.arange(W) + .5) / W) * 2 * math.pi
th = ((np.arange(H) + .5) / H - .5) * math.pi  # row 0 = bottom
P, Th = np.meshgrid(phi, th)
d = np.stack([np.cos(Th) * np.cos(P), np.sin(Th), -np.cos(Th) * np.sin(P)], -1).astype(np.float32)  # three coords
sky = np.zeros((H, W, 3), np.float32)
best = np.full((H, W), -1.0, np.float32)
for i, e in enumerate(S['sky']['faces']):
    face = pixels(os.path.join(work, f'sky{i}.png'))
    if not S['sky']['linear']:
        face = linear(face)
    n = face.shape[0]
    right, up, fwd = np.array(e[0:3]), np.array(e[4:7]), -np.array(e[8:11])
    z = d @ fwd
    hit = z > best
    u, v = (d @ right)[hit] / z[hit], (d @ up)[hit] / z[hit]
    x = np.clip(((u + 1) / 2 * n).astype(int), 0, n - 1)
    y = np.clip(((1 - v) / 2 * n).astype(int), 0, n - 1)
    sky[hit] = face[y, x]
    best[hit] = z[hit]
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
wim = bpy.data.images.new('sky', W, H, float_buffer=True, alpha=True)
wim.pixels.foreach_set(np.dstack([sky, np.ones((H, W))]).astype(np.float32).ravel())
env = world.node_tree.nodes.new('ShaderNodeTexEnvironment'); env.image = wim
world.node_tree.links.new(env.outputs[0], world.node_tree.nodes['Background'].inputs['Color'])
sky_mean = sky[H // 2:].mean((0, 1))
log(f'sky: upper half mean radiance {np.round(sky_mean, 4).tolist()}, meshes {S["sky"]["meshes"][:6]}')

# ---- camera and render ----
cam = bpy.data.cameras.new('c')
p = S['camera']['projection']
cam.sensor_fit = 'VERTICAL'
cam.angle_y = 2 * math.atan(1 / p[5])
cam.clip_start, cam.clip_end = S['camera']['near'], S['camera']['far'] * 2
co = bpy.data.objects.new('c', cam); co.matrix_world = mat4(S['camera']['matrix'])
scene.collection.objects.link(co); scene.camera = co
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
c.samples = int(opt('--samples', 256))
c.use_adaptive_sampling, c.adaptive_threshold = True, .015
c.max_bounces, c.diffuse_bounces, c.transparent_max_bounces = 8, 4, 32
c.sample_clamp_indirect = 8
c.use_light_tree = True
c.use_denoising, c.denoiser = True, 'OPENIMAGEDENOISE'
r = scene.render
aspect = p[5] / p[0]  # a letterboxed game draws a wider or narrower picture than the window
r.resolution_x, r.resolution_y = (1920, round(1920 / aspect)) if aspect >= 16 / 9 else (round(1080 * aspect), 1080)
r.image_settings.file_format, r.image_settings.color_depth = 'OPEN_EXR', '32'
scene.view_settings.view_transform = 'Raw'
r.filepath = os.path.join(work, 'truth.exr')
bpy.ops.render.render(write_still=True)
log('rendered')

# ---- the game's tone curve ----
e = pixels(r.filepath).astype(np.float64)
exposure = float(opt('--exposure', S['exposure']))
def M(*cols): return np.array(cols).T
def aces(x):
    x = x * exposure / .6 @ M((.59719, .07600, .02840), (.35458, .90834, .13383), (.04823, .01566, .83777)).T
    x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081)
    return x @ M((1.60475, -.10208, -.00327), (-.53108, 1.10813, -.07276), (-.07367, -.00605, 1.07602)).T
def agx(x):
    x = x * exposure @ M((.6274, .0691, .0164), (.3293, .9195, .0880), (.0433, .0113, .8956)).T
    x = x @ M((.856627153315983, .137318972929847, .11189821299995), (.0951212405381588, .761241990602591, .0767994186031903), (.0482516061458583, .101439036467562, .811302368396859)).T
    x = np.clip((np.log2(np.maximum(x, 1e-10)) + 12.47393) / 16.5, 0, 1)
    x = 15.5 * x**6 - 40.14 * x**5 + 31.96 * x**4 - 6.868 * x**3 + .4298 * x**2 + .1191 * x - .00232
    x = x @ M((1.1271005818144368, -.1413297634984383, -.14132976349843826), (-.11060664309660323, 1.157823702216272, -.11060664309660294), (-.016493938717834573, -.016493938717834257, 1.2519364065950405)).T
    x = np.maximum(x, 0) ** 2.2
    return x @ M((1.6605, -.1246, -.0182), (-.5876, 1.1329, -.1006), (-.0728, -.0083, 1.1187)).T
x = np.clip(agx(e) if S['toneMapping'] == 6 else aces(e), 0, 1)
truth = np.where(x <= .0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - .055).astype(np.float32)

def save(a, name):
    h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False)
    im.pixels.foreach_set(np.dstack([a[::-1], np.ones((h, w))]).astype(np.float32).ravel())
    im.file_format, im.filepath_raw = 'JPEG', os.path.join(out, name)
    im.save(quality=93)
game = pixels(os.path.join(out, 'game.jpg'))
if np.ptp(np.percentile(game, (1, 99))) < .03:
    os.remove(os.path.join(out, 'truth.jpg')) if os.path.exists(os.path.join(out, 'truth.jpg')) else None
    sys.exit('Error: the game had not drawn its picture yet (flat screenshot); give it longer with --wait')
h, w = truth.shape[:2]
y0, x0 = (1080 - h) // 2, (1920 - w) // 2
frame = game[:1080, :1920].copy()  # the game's own bars stay around the truth
frame[y0:y0 + h, x0:x0 + w] = truth
save(frame, 'truth.jpg')
half = lambda a: a[:1080, :1920].reshape(540, 2, 960, 2, 3).mean((1, 3))
save(np.concatenate([half(game), np.ones((540, 6, 3)), half(frame)], 1), 'compare.jpg')

if truth.max() < .02:
    os.remove(os.path.join(out, 'truth.jpg')); os.remove(os.path.join(out, 'compare.jpg'))
    sys.exit('Error: the truth picture came out black: no light reached the camera or the render failed')
def stats(a):
    y = a @ np.array((.2126, .7152, .0722))
    return {k: int(round(float(np.percentile(y, q)) * 255)) for k, q in (('p05', 5), ('median', 50), ('p95', 95))}
report = {'game': stats(game[y0:y0 + h, x0:x0 + w]), 'truth': stats(truth), 'exposure': exposure, 'toneMapping': S['toneMapping'],
    'fillRemoved': [{k: l[k] for k in ('type', 'name', 'intensity', 'color')} for l in S['fill']],
    'environmentRemoved': S['environmentIntensity'] if S['hadEnvironment'] else None,
    'lightsRemoved': removed,
    'lamps': [{k: l.get(k) for k in ('type', 'name', 'p', 'intensity', 'shadow', 'source')} for l in lit],
    'lampsWithNoVisibleSource': sum(l.get('source', 0) > .8 for l in lit),
    'skyMeshes': S['sky']['meshes'], 'skipped': S['skipped'], 'warnings': S['warnings'], 'seconds': round(time.time() - t0)}
json.dump(report, open(os.path.join(out, 'report.json'), 'w'), indent=1)
log(f"brightness 0-255 (dark/median/bright): game {report['game']}  truth {report['truth']}")
log(f"{len(lit)} lamps, {report['lampsWithNoVisibleSource']} with no visible source; fill removed: {len(S['fill'])} + {len(removed)}; done")
