"""Pack named shipyard geometry and surface data into glTF 2."""

import bpy
import numpy as np

from kit import ARGS, OUT, face_ids, faces, materials, uvs, verts, work
from pack import finish
from preview import render_views


def deliver(STEM, LABEL):
    mesh = bpy.data.meshes.new(LABEL + " • unified flight mesh")
    mesh.from_pydata(verts, [], faces)
    for m in materials:
        mesh.materials.append(m)
    mesh.polygons.foreach_set("material_index", np.array(face_ids, dtype=np.int32))
    uv = mesh.uv_layers.new(name="Surface UV")
    uv.data.foreach_set("uv", np.array(uvs, dtype=np.float32).ravel())
    mesh.update()
    ob = bpy.data.objects.new(LABEL + " / Orbital Rescue", mesh)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    print(
        LABEL,
        len(verts),
        "vertices",
        sum(len(f) - 2 for f in faces),
        "triangles",
        len(materials),
        "materials",
        flush=True,
    )
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / (STEM + ".glb")),
        export_format="GLB",
        use_selection=True,
        export_materials="EXPORT",
        export_texcoords=True,
        export_normals=True,
        export_yup=True,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )
    finish(OUT / (STEM + ".glb"), {m.name: tuple(m.diffuse_color)[:3] for m in materials})
    if "--preview" in ARGS:
        render_views(STEM)
    work.cleanup()
