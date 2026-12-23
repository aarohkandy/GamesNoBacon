"""Path A's exported head (kit/humans/out/head_<who>.glb, already on the body) -> a .blend groom.py can read,
moved back to the space kit/humans/face-a/page.js expects (it adds 0, 1.5963, .0557 itself).
  blender -b --factory-startup --python a_head.py -- head_<who>.glb OUT.blend"""
import bpy, sys, os
from mathutils import Vector, Matrix

src, out = sys.argv[sys.argv.index("--") + 1:]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(src))
for o in bpy.data.objects:
    if o.type == "MESH" and o.data.shape_keys:
        for k in o.data.shape_keys.key_blocks[1:]:
            k.value = 0
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
back = Matrix.Translation(-Vector((0, -.0557, 1.5963)))  # glTF (x, y, z) is Blender (x, -z, y)
keep = {}
for o in list(bpy.data.objects):
    name = {"head": "head", "eye_L_mesh": "eye_L", "eye_R_mesh": "eye_R"}.get(o.name) if o.type == "MESH" else None
    if name:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        me.transform(back @ o.matrix_world)
        keep[name] = me
assert len(keep) == 3, ("missing head or eyes", [o.name for o in bpy.data.objects])
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
for name, me in keep.items():
    bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, me))
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out))
