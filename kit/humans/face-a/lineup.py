"""blender -b --python lineup.py -- outdir role... : plain grey heads (front, three-quarter), no skin or hair."""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from common import *
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
out, roles = a[0], a[1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
def clay(name, g):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (g, g, g, 1); b.inputs['Roughness'].default_value = .55
    return m
skin, white, iris = clay('clay', .22), clay('ball', .28), clay('iris', .09)
cam = bpy.data.cameras.new('c'); cam.lens = 135
co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
tgt = Vector((0, -.04, .000))
for loc, e, size in (((-.7, -.6, .45), 10, .22), ((.8, -.5, -.05), 1.6, .5), ((.5, .6, .35), 6, .15)):
    L = bpy.data.lights.new('l', 'AREA'); L.energy = e; L.size = size
    o = bpy.data.objects.new('l', L); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (tgt - o.location).to_track_quat('-Z', 'Y').to_euler()
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (.045, .045, .045, 1)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True
sc.render.resolution_x = 440; sc.render.resolution_y = 540
for role in roles:
    m, v = neutral(role)
    obs = []
    for mats, mat in ((SKIN, skin), (('M_ScleraLeft', 'M_ScleraRight'), white), (('M_IrisLeft', 'M_IrisRight'), iris)):
        ids, faces, _, _ = m.part(*mats)
        P = v[ids]; me = bpy.data.meshes.new('h'); me.from_pydata((np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1) * .01).tolist(), [], faces)
        for p in me.polygons: p.use_smooth = True
        me.materials.append(mat); ob = bpy.data.objects.new('h', me); sc.collection.objects.link(ob); obs.append(ob)
        md = ob.modifiers.new('s', 'SUBSURF'); md.levels = md.render_levels = 2
    for tag, deg in (('f', 0), ('q', 38)):
        ang = math.radians(deg); d = 1.62
        co.location = tgt + Vector((math.sin(ang) * d, -math.cos(ang) * d, 0)); co.rotation_euler = (math.radians(90), 0, ang)
        sc.render.filepath = f'{out}/{role}_{tag}.png'; bpy.ops.render.render(write_still=True)
    for ob in obs: bpy.data.objects.remove(ob)
