"""Path A's locked head shape (common.neutral(role), ICT cm) -> a .blend for groom.py plus A's hairline as a table.
Output space is what kit/humans/face-a/page.js expects for the groom (it adds 0, 1.5963, .0557 itself),
which is ICT (x, -z, y) / 100 in Blender's axes.
  FACE_ROOT=<face-a> blender -b --factory-startup --python a_head.py -- ROLE OUT.blend"""
import bpy, sys, os, json
import numpy as np

sys.path.insert(0, os.path.join(os.environ["FACE_ROOT"], "scripts"))
from common import neutral, hairline, brow_y

role, out = sys.argv[sys.argv.index("--") + 1:]
m, v = neutral(role)
B = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1) * .01
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
for name, mats in (("head", ("M_Face", "M_BackHead")), ("eye_L", ("M_ScleraLeft",)), ("eye_R", ("M_ScleraRight",))):
    ids, faces = m.part(*mats)[:2]
    me = bpy.data.meshes.new(name)
    me.from_pydata(B[ids].tolist(), [], faces)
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
