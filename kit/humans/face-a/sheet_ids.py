"""blender -b --python sheet_ids.py -- first count step outdir : grey clay 3/4 head per identity seed."""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, ict
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]
first, count, step, out = int(a[0]), int(a[1]), int(a[2]), a[3]
m = ict.Model()
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
ids, faces, _, _ = m.part('M_Face', 'M_BackHead', 'M_ScleraLeft', 'M_ScleraRight', 'M_IrisLeft', 'M_IrisRight', 'M_Teeth', 'M_GumsTongue')
def z_up(v): return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1) * .01
me = bpy.data.meshes.new('h'); me.from_pydata(z_up(m.neutral[ids]).tolist(), [], faces)
ob = bpy.data.objects.new('h', me); sc.collection.objects.link(ob)
for p in me.polygons: p.use_smooth = True
mat = bpy.data.materials.new('clay'); mat.use_nodes = True
b = mat.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.18, .18, .18, 1); b.inputs['Roughness'].default_value = .5
me.materials.append(mat)
ob.modifiers.new('s', 'SUBSURF').render_levels = 1
cam = bpy.data.cameras.new('c'); cam.lens = 85
co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
ang = math.radians(22); tgt = Vector((0, -.04, .0)); d = .80
co.location = tgt + Vector((math.sin(ang) * d, -math.cos(ang) * d, 0)); co.rotation_euler = (math.radians(90), 0, ang)
for loc, e in (((-.6, -.6, .4), 9), ((.8, -.4, .0), 1.6)):
    L = bpy.data.lights.new('l', 'AREA'); L.energy = e; L.size = .25
    o = bpy.data.objects.new('l', L); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (tgt - o.location).to_track_quat('-Z', 'Y').to_euler()
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (.03, .03, .03, 1)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True
sc.render.resolution_x = 320; sc.render.resolution_y = 400
for k in range(count):
    seed = first + k * step
    me.vertices.foreach_set('co', z_up(m.shape(ict.random_id(seed))[ids]).ravel()); me.update()
    sc.render.filepath = f'{out}/{seed:03d}.png'; bpy.ops.render.render(write_still=True)
