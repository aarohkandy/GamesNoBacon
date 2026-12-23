# The same frames without the Mac's GPU: Blender on render-2 reads the curves and sets the head's shape keys.
# blender -b --python blender.py -- head.glb data_dir out_dir
import base64, json, math, os, sys
import bpy
from mathutils import Vector

glb, data, out = sys.argv[sys.argv.index('--') + 1:]
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
scene = bpy.context.scene
for o in scene.objects:
    if o.type == 'ARMATURE':
        o.animation_data_clear()
        o.data.pose_position = 'REST'
meshes = [o for o in scene.objects if o.type == 'MESH']
eyes = [o for o in meshes if 'eye' in o.name.lower() and not any(k in o.name.lower() for k in ('lash', 'brow'))]
bpy.context.view_layer.update()
pts = [o.matrix_world @ Vector(c) for o in eyes for c in o.bound_box]
mid = sum(pts, Vector()) / len(pts)

STANDS = {'blinkL': ['eyeBlinkLeft'], 'blinkR': ['eyeBlinkRight'], 'mouthPucker': ['mouthPucker', 'mouthFunnel'],
          'mouthWide': ['mouthStretchLeft', 'mouthStretchRight', 'mouthSmileLeft', 'mouthSmileRight'],
          'browUp': ['browInnerUp', 'browOuterUpLeft']}

def pose(now):
    for o in meshes:
        if not o.data.shape_keys:
            continue
        keys = o.data.shape_keys.key_blocks
        for k in keys[1:]:
            src = [s for s in STANDS.get(k.name, [k.name]) if s == k.name or s not in keys]
            k.value = max([now.get(s, 0) for s in src] or [0])

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)
cam.data.angle = math.radians(16)
cam.data.sensor_fit = 'VERTICAL'
target = mid + Vector((0, .02, -.038))
dist = .17 / 2 / math.tan(math.radians(8))
cam.location = target + Vector((math.sin(.2) * dist, -math.cos(.2) * dist, 0))
cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
scene.camera = cam
for power, pos, colour in ((3.2, (-.5, -.6, .25), (1, .82, .62)), (.9, (.7, -.5, 0), (.62, .74, 1)), (2.2, (.45, .35, .3), (.7, .8, 1))):
    l = bpy.data.lights.new('l', 'AREA')
    l.energy, l.color, l.size = power, colour, .4
    o = bpy.data.objects.new('l', l)
    scene.collection.objects.link(o)
    o.location = target + Vector(pos)
    o.rotation_euler = (target - o.location).to_track_quat('-Z', 'Y').to_euler()
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (.012, .016, .022, 1)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.use_persistent_data = True
scene.render.resolution_x, scene.render.resolution_y = 300, 334
scene.render.image_settings.file_format = 'JPEG'
scene.view_settings.view_transform = 'AgX'

LINES = [('0e9ffc878ae63cdb', 'quiet, to herself'), ('11b4afcf3b930d20', 'wry, warm'), ('f397457067a95f28', 'flat disbelief'),
         ('125e95890f07eb3f', 'stunned, low'), ('2e6400e828eebd98', 'shouted across water')]
index = []
for n, (line, note) in enumerate(LINES):
    d = json.load(open(f'{data}/{line}.json'))
    ch = {k: base64.b64decode(v) for k, v in d['ch'].items()}
    size = len(next(iter(ch.values())))
    peak = lambda k: max(range(size), key=lambda i: ch.get(k, bytes(size))[i]) / d['fps']
    mbp = d['mbp'][::max(1, len(d['mbp']) // 3)][:3]
    times = [(max(0, d['onset'] - .2), 'before')] + [((s + e) / 2, f'{p} "{w}"') for s, e, p, w in mbp] + \
            [(peak('jawOpen'), 'widest'), (peak('mouthPucker'), 'round'), (peak('mouthStretchLeft'), 'spread')]
    row = []
    for i, (t, label) in enumerate(times):
        f = min(size - 1, round(t * d['fps']))
        now = {k: v[f] / 255 for k, v in ch.items()}
        pose(now)
        scene.render.filepath = f'{out}/{n}-{i}.jpg'
        bpy.ops.render.render(write_still=True)
        row.append({'file': f'{n}-{i}.jpg', 'label': f'{label}  {t:.2f}s',
                    'num': f"jaw {now.get('jawOpen', 0):.2f}  close {now.get('mouthClose', 0):.2f}"})
    index.append({'title': note, 'frames': row})
    json.dump(index, open(f'{out}/index.json', 'w'))
    print('STRIP', note, flush=True)
