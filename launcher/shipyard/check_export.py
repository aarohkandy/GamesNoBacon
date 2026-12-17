"""Import the actual delivery as a new Blender scene and verify glTF readability."""

import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from preview import render_views

OUT = Path(__file__).resolve().parent
STEM = "tern" if "--tender" in sys.argv else "kestrel"
bpy.ops.wm.read_factory_settings(use_empty=True)
result = bpy.ops.import_scene.gltf(filepath=str(OUT / (STEM + ".glb")))
assert "FINISHED" in result
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
assert len(meshes) == 1
carrier = meshes[0]
assert len(carrier.material_slots) == 12
assert len(carrier.data.polygons) < 80000
assert len(carrier.data.uv_layers) == 1
assert len(bpy.data.images) >= 1
if STEM == "tern":
    assert 15 < carrier.dimensions.y < 21
else:
    assert 75 < carrier.dimensions.y < 83
print("Verified actual GLB import:", carrier.dimensions[:], len(carrier.data.polygons), "faces")
if "--preview" in sys.argv:
    render_views(STEM)
