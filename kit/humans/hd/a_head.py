"""Path A's exported head (kit/humans/out/head_<role>.glb) -> a .blend for groom.py plus A's hairline as a table.
The geometry is the exported one because its back of head is coarser than the source shape, and a scalp cap built on
the source sinks under it. Output space is what face-a/page.js expects for the groom (it adds 0, 1.5963, .0557).
  FACE_ROOT=<face-a> blender -b --factory-startup --python a_head.py -- ROLE head_<role>.glb OUT.blend"""
import bpy, sys, os, json
import numpy as np
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.join(os.environ["FACE_ROOT"], "scripts"))
from common import neutral, hairline, brow_y

role, src, out = sys.argv[sys.argv.index("--") + 1:]
m, v = neutral(role)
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

# the hairline A's textures follow, restated as groom.py sees it: elevation from the cranium centre by azimuth,
# in metres scaled to a 63 mm eye distance, origin between the eyes
eyes = [v[m.part(k)[0]].mean(0) for k in ("M_ScleraLeft", "M_ScleraRight")]
mid, scale = (eyes[0] + eyes[1]) / 2, np.linalg.norm(eyes[0] - eyes[1]) * .01 / .063
ids = m.part("M_Face", "M_BackHead")[0]
P = v[ids]
q = (P - mid) * .01 / scale - (0, .025, -.078)
az = np.degrees(np.abs(np.arctan2(q[:, 0], q[:, 2])))
el = np.degrees(np.arcsin(np.clip(q[:, 1] / (np.linalg.norm(q, axis=1) + 1e-9), -1, 1)))
h = hairline(P, brow_y(v))
table = []
for a in (0, 12, 25, 34, 43, 52, 60, 70, 78, 86, 94, 106, 122, 136, 150, 165, 180):
    for tol in (.3, .7, 1.4):  # the mesh is coarse by the ears
        near = (np.abs(az - a) < 6) & (np.abs(h) < tol) & (np.abs(P[:, 0]) < 8.8)
        if near.sum():
            table.append((a, round(float(np.median(el[near])), 1)))
            break
json.dump(table, open(out + ".hairline.json", "w"))
print("INFO hairline", role, table)
