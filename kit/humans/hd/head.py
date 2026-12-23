"""My head (face path C): Blender Studio Human Base Meshes, female realistic (CC0, Dan Ulrich), made into one
fictional person. blender -b --factory-startup --python head.py -- BUNDLE.blend mara|sil OUT.blend
The body is cut at the chest; eyes become eye_L / eye_R."""
import bpy, bmesh, sys, os, math
import numpy as np
from mathutils import Vector

V = Vector
bundle, who, out = sys.argv[sys.argv.index("--") + 1:]
NAME = "GEO-body_female_realistic"
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
with bpy.data.libraries.load(bundle) as (src, dst):
    dst.objects = [n for n in src.objects if n == NAME or n.startswith(NAME + ".")]
sc = bpy.context.scene
for o in dst.objects:
    sc.collection.objects.link(o)
body = next(o for o in dst.objects if o.name == NAME)
eyes = {o.name[-1]: o for o in dst.objects if o != body}
mr = next(m for m in body.modifiers if m.type == "MULTIRES")
mr.levels = mr.render_levels = mr.sculpt_levels = mr.total_levels
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
me = bpy.data.meshes.new_from_object(body.evaluated_get(dg))
me.transform(body.matrix_world)
bpy.data.objects.remove(body)
head = bpy.data.objects.new("head", me)
sc.collection.objects.link(head)
for side, o in eyes.items():
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
    o.data.transform(o.matrix_world)
    o.matrix_world.identity()
    o.name = o.data.name = "eye_" + side

# cut below the chest and put the eyes' midpoint at (0, 0, 1.6)
cen = lambda o: sum((v.co for v in o.data.vertices), V()) / len(o.data.vertices)
mid = (cen(eyes["L"]) + cen(eyes["R"])) / 2
bm = bmesh.new()
bm.from_mesh(me)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < mid.z - .36 or abs(v.co.x - mid.x) > .26], context="VERTS")
bm.to_mesh(me)
bm.free()
shift = V((0, 0, 1.6)) - mid
for o in (head, *eyes.values()):
    o.data.transform(__import__("mathutils").Matrix.Translation(shift))
for p in me.polygons:
    p.use_smooth = True

def material(name, color, rough=.5, **inputs):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*[c ** 2.2 for c in color], 1)
    b.inputs["Roughness"].default_value = rough
    for k, v in inputs.items():
        b.inputs[k.replace("_", " ")].default_value = v
    return m

skin = material("skin_" + who, (.68, .50, .43), .5, Subsurface_Weight=1.0, Subsurface_Scale=.004)
skin.node_tree.nodes["Principled BSDF"].inputs["Subsurface Radius"].default_value = (1.0, .45, .25)
me.materials.clear()
me.materials.append(skin)
eye_m = material("eyes_" + who, (.62, .60, .58), .08)
for o in eyes.values():
    o.data.materials.clear()
    o.data.materials.append(eye_m)
    for p in o.data.polygons:
        p.use_smooth = True
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out), compress=True)
print("INFO head verts", len(me.vertices))
