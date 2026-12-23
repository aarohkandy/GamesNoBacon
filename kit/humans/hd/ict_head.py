"""Face path A's Sil head (ICT-FaceKit) as a .blend groom.py can read, in path A's own render space
(metres, B() of its render.py). blender -b --factory-startup --python ict_head.py -- ~/gamesnobacon/face-a/scripts OUT.blend"""
import bpy, sys, os
import numpy as np

scripts, out = sys.argv[sys.argv.index("--") + 1:]
sys.path.insert(0, os.path.expanduser(scripts))
import common

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
m, v = common.neutral("sil")
for name, mats in (("head", common.SKIN), ("eye_L", ("M_ScleraLeft", "M_IrisLeft")), ("eye_R", ("M_ScleraRight", "M_IrisRight"))):
    ids, faces, _, _ = m.part(*mats)
    p = v[ids]
    me = bpy.data.meshes.new(name)
    me.from_pydata((np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1) * .01).tolist(), [], faces)
    for q in me.polygons:
        q.use_smooth = True
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    b = mat.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (.36, .22, .17, 1) if name == "head" else (.3, .28, .27, 1)
    b.inputs["Roughness"].default_value = .5 if name == "head" else .1
    me.materials.append(mat)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, me))
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out))
