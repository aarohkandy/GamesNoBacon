"""Cycles proof frames: blender -b FILE.blend --python render.py -- --hair hair_x.glb|hair_x_strands.blend
    --out PREFIX [--views front,three,profile] [--samples 96] [--size 800,1000] [--span .40] [--threads 16]
FILE.blend is the head scene (head.py writes it): eyes are objects named eye*, facing -Y."""
import bpy, sys, os, math, argparse
from mathutils import Vector

V = Vector
ap = argparse.ArgumentParser()
ap.add_argument("--hair", default="")
ap.add_argument("--out", required=True)
ap.add_argument("--views", default="front,three,profile")
ap.add_argument("--samples", type=int, default=96)
ap.add_argument("--size", default="800,1000")
ap.add_argument("--span", type=float, default=.40)
ap.add_argument("--drop", type=float, default=.035)
ap.add_argument("--threads", type=int, default=16)
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
sc = bpy.context.scene

eyes = [o for o in sc.objects if o.name.lower().startswith("eye") and o.type == "MESH"]
pts = [sum((o.matrix_world @ v.co for v in o.data.vertices), V()) / len(o.data.vertices) for o in eyes]
mid = sum(pts, V()) / len(pts)

if args.hair.endswith(".glb"):
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.hair))
elif args.hair:
    with bpy.data.libraries.load(os.path.abspath(args.hair)) as (src, dst):
        dst.objects = [n for n in src.objects if n == "hair_strands" or n == "hair_scalp"]
    for o in dst.objects:
        sc.collection.objects.link(o)

for o in [o for o in sc.objects if o.type in ("CAMERA", "LIGHT")]:
    bpy.data.objects.remove(o)
w = bpy.data.worlds.new("w")
sc.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (.012, .016, .022, 1)

def area(name, pos, power, size, color):
    l = bpy.data.lights.new(name, "AREA")
    l.energy, l.size, l.color = power, size, color
    o = bpy.data.objects.new(name, l)
    sc.collection.objects.link(o)
    o.location = mid + V(pos)
    o.rotation_euler = V(pos).to_track_quat("Z", "Y").to_euler()

# broad weak key from front-left, cool rims from behind, almost nothing from below
area("key", (-.75, -1.0, .45), 11.0, .9, (1.0, .93, .86))
area("fill", (1.1, -.7, .0), 2.6, 1.2, (.72, .82, 1.0))
area("rim", (.8, .65, .35), 9.0, .35, (.55, .72, 1.0))
area("rim2", (-.9, .7, .1), 5.0, .3, (.7, .85, 1.0))
area("top", (.0, .2, .9), 3.0, .5, (.9, .93, 1.0))

cam = bpy.data.cameras.new("c")
c = bpy.data.objects.new("c", cam)
sc.collection.objects.link(c)
sc.camera = c
cam.lens = 85
cam.sensor_fit = "VERTICAL"
cam.sensor_height = 24
W, H = map(int, args.size.split(","))
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = args.samples
sc.cycles.use_denoising = True
sc.cycles.transparent_max_bounces = 48
sc.render.threads_mode = "FIXED"
sc.render.threads = args.threads
sc.view_settings.view_transform = "AgX"
sc.cycles_curves.shape = "THICK"

target = mid + V((0, .045, -args.drop))
dist = args.span * cam.lens / cam.sensor_height
AZ = {"front": .05, "three": .62, "profile": 1.55, "three2": -.62, "back": 2.6}
for view in args.views.split(","):
    a = AZ[view]
    d = V((math.sin(a), -math.cos(a), .03)).normalized()
    c.location = target + d * dist
    c.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    cam.dof.use_dof = True
    cam.dof.focus_distance = (c.location - (mid + V((0, -.02, 0)))).length
    cam.dof.aperture_fstop = 4.0
    sc.render.filepath = os.path.abspath(f"{args.out}_{view}.png")
    bpy.ops.render.render(write_still=True)
