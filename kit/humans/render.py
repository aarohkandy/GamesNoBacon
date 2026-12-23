"""Proof renders: blender -b --python render.py -- OUTDIR glb...  (front, 3/4, face, walk, aim)"""
import bpy, sys, os, math
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
out, glbs = args[0], args[1:]
views = os.environ.get("VIEWS", "front,three,face,walk").split(",")

for glb in glbs:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"  # runs on the render box, which has no GPU
    sc.cycles.samples = 32
    sc.render.resolution_x, sc.render.resolution_y = 640, 900
    sc.render.film_transparent = False
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.09, .1, .12, 1)
    for d, e, col in (((-.6, -1, .7), 3.0, (1, .93, .84)), ((.9, -.4, .3), 1.0, (.75, .83, 1)), ((.3, .9, .6), 2.5, (.8, .87, 1))):
        l = bpy.data.lights.new("s", "SUN")
        l.energy, l.color = e, col
        o = bpy.data.objects.new("s", l)
        sc.collection.objects.link(o)
        o.rotation_euler = Vector(d).to_track_quat("Z", "Y").to_euler()
    cam = bpy.data.cameras.new("c")
    c = bpy.data.objects.new("c", cam)
    sc.collection.objects.link(c)
    sc.camera = c
    arm = next(o for o in sc.objects if o.type == "ARMATURE")
    name = os.path.basename(glb)[:-4]
    tracks = {}
    ad = arm.animation_data
    if ad:
        for t in ad.nla_tracks:
            tracks[t.name.split(".")[0]] = t.strips[0]
            t.mute = True
        ad.action = None

    def shot(tag, target, dist, az, lens=70, res=(640, 900), elev=0.0):
        cam.lens = lens
        sc.render.resolution_x, sc.render.resolution_y = res
        d = Vector((math.sin(az), -math.cos(az), elev))
        c.location = Vector(target) + d.normalized() * dist
        c.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
        sc.render.filepath = os.path.join(out, f"{name}_{tag}.png")
        bpy.ops.render.render(write_still=True)

    def pose(clip, frac):
        for pb in arm.pose.bones:
            pb.location = (0, 0, 0)
            pb.rotation_quaternion = (1, 0, 0, 0)
        if clip in tracks:
            st = tracks[clip]
            ad.action = st.action
            if hasattr(st, "action_slot") and st.action_slot:
                ad.action_slot = st.action_slot
            a, b = st.action.frame_range
            sc.frame_set(int(a + (b - a) * frac))

    if name.startswith("arms"):
        c.data.clip_start = .02
        cam.lens = 24
        sc.render.resolution_x, sc.render.resolution_y = 1280, 720
        c.location = (0, 0, 0)
        c.rotation_euler = Vector((0, 1, .28)).to_track_quat("Z", "Y").to_euler()
        sc.render.filepath = os.path.join(out, f"{name}_fp.png")
        bpy.ops.render.render(write_still=True)
        shot("top", (0, -.4, -.3), 1.0, .6, 50, (1280, 720), .8)
        continue
    zs = [(o.matrix_world @ v.co).z for o in sc.objects if o.type == "MESH" for v in o.data.vertices]
    h = max(zs)
    eye = next((o for o in sc.objects if o.name.startswith(("head_eye_L", "eye_L"))), None)
    ez = sum((eye.matrix_world @ v.co).z for v in eye.data.vertices) / len(eye.data.vertices) if eye else h - .1
    pose("idle", 0)
    if "front" in views: shot("front", (0, 0, h / 2), h * 2.1, 0)
    if "three" in views: shot("three", (0, 0, h / 2), h * 2.1, .75)
    if "back" in views: shot("back", (0, 0, h / 2), h * 2.1, 2.55)
    if "face" in views: shot("face", (0, 0, ez - .02), .95, .3, 100, (700, 700))
    if "walk" in views:
        pose("walk", .12)
        shot("walk", (0, 0, h / 2), h * 2.1, 1.35)
    if "run" in views:
        pose("run", .1)
        shot("run", (0, 0, h / 2), h * 2.1, 1.35)
    if "aim" in views:
        pose("aim", 0)
        shot("aim", (0, 0, h / 2), h * 2.1, .5)
    for clip, az in (("idle", .6), ("sit", 1.1), ("hold", .6), ("bowed", 1.1), ("rail", 1.1), ("kneel", 1.0)):
        if clip in views:
            pose(clip, 0)
            shot(clip, (0, 0, h * .46), h * 2.0, az)
    if "morph" in views:
        pose("idle", 0)
        def setm(vals):
            for o in sc.objects:
                if o.type == "MESH" and o.data.shape_keys:
                    for k in o.data.shape_keys.key_blocks[1:]:
                        k.value = vals.get(k.name, 0)
        for tag, vals in (("blink", {"blinkL": 1, "blinkR": 1}), ("talk", {"jawOpen": .7, "browUp": .6}), ("smile", {"smile": 1, "mouthWide": .3})):
            setm(vals)
            shot(tag, (0, 0, ez - .03), .8, 0, 100, (500, 500))
        setm({})
