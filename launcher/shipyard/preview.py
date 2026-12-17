"""Small CPU review of the source mesh, using meter-scale camera and studio lights."""

from pathlib import Path
from typing import Any, cast

import bpy
from mathutils import Vector as V

OUT = Path(__file__).resolve().parent


def render_views(stem):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 5
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 1
    scene.cycles.glossy_bounces = 2
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 840
    scene.render.resolution_y = 500
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 93
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.35
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 2
    world = bpy.data.worlds.new("Low orbit")
    scene.world = world
    world.use_nodes = True
    if world.node_tree is None:
        raise RuntimeError("Missing world shader graph")
    bg = cast(Any, world.node_tree.nodes["Background"])
    bg.inputs["Color"].default_value = (0.039, 0.069, 0.123, 1)
    bg.inputs["Strength"].default_value = 0.45

    def light(name, at, power, color, width, aim=(0, 0, 1)):
        l = cast(bpy.types.AreaLight, bpy.data.lights.new(name, "AREA"))
        l.energy = power
        l.shape = "DISK"
        l.size = width
        l.color = color
        item = bpy.data.objects.new(name, l)
        scene.collection.objects.link(item)
        item.location = at
        item.rotation_euler = (V(aim) - item.location).to_track_quat("-Z", "Y").to_euler()

    light("Station reflector", (-45, -35, 74), 129000, (1, 0.85, 0.69), 55)
    light("Earthshine", (55, -30, 5), 39800, (0.46, 0.71, 1), 45)
    light("Bay doors", (5, 55, 52), 159000, (0.48, 0.74, 1), 42)
    light("Dock glow", (-44, 21, -10), 32000, (1, 0.25, 0.095), 30)
    d = bpy.data.cameras.new("Review")
    cam = bpy.data.objects.new("Review", d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    d.lens = 55
    d.clip_end = 500

    def capture(name, at, target, lens=55):
        cam.location = at
        d.lens = lens
        cam.rotation_euler = (V(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(OUT / (name + ".jpg"))
        bpy.ops.render.render(write_still=True)

    if stem == "tern":
        capture("tern", (18, -23, 11), (0, 0, 2.8), 52)
    else:
        capture("kestrel", (85, -80, 52), (0, 1, 1), 51)
        capture("stern", (-84, 103, 45), (0, 6.5, 1.75), 56)
