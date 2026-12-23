"""Cycles proof frames: blender -b FILE.blend --python render.py -- --out PREFIX [--hair hair_x.glb|_strands.blend]
    [--views front,three,profile] [--samples 96] [--size 800,1000] [--span .40] [--drop .035] [--look studio|night] [--threads 16]
FILE.blend is the head scene (head.py writes it): eyes are objects named eye*, facing -Y."""
import bpy, sys, os, math, argparse, random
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
ap.add_argument("--look", default="studio")
ap.add_argument("--exposure", type=float, default=0.0)
ap.add_argument("--threads", type=int, default=16)
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
sc = bpy.context.scene

eyes = [o for o in sc.objects if o.name.lower().startswith("eye") and o.type == "MESH"]
pts = [o.matrix_world @ (sum((v.co for v in o.data.vertices), V()) / len(o.data.vertices)) for o in eyes]
mid = sum(pts, V()) / len(pts)

if args.hair.endswith(".glb"):
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.hair))
elif args.hair:
    with bpy.data.libraries.load(os.path.abspath(args.hair)) as (src, dst):
        dst.objects = [n for n in src.objects if n in ("hair_strands", "hair_scalp")]
    for o in dst.objects:
        sc.collection.objects.link(o)

for o in [o for o in sc.objects if o.type in ("CAMERA", "LIGHT")]:
    bpy.data.objects.remove(o)
w = bpy.data.worlds.new("w")
sc.world = w
w.use_nodes = True
night = args.look == "night"
w.node_tree.nodes["Background"].inputs[0].default_value = (.008, .012, .019, 1) if night else (.012, .016, .022, 1)

def area(name, pos, power, size, color):
    l = bpy.data.lights.new(name, "AREA")
    l.energy, l.size, l.color = power, size, color
    o = bpy.data.objects.new(name, l)
    sc.collection.objects.link(o)
    o.location = mid + V(pos)
    o.rotation_euler = V(pos).to_track_quat("Z", "Y").to_euler()

if night:  # broad weak front light, cool rims off the city, dark sides that keep detail
    area("key", (-.55, -1.0, .38), 9.5, .7, (1.0, .92, .84))
    area("fill", (1.0, -.8, -.05), 1.6, 1.2, (.70, .80, 1.0))
    area("rim", (.75, .55, .22), 11.0, .22, (.45, .70, 1.0))
    area("rim2", (-.8, .65, .05), 4.5, .2, (.62, .86, .92))
    area("top", (.1, .25, .8), 2.0, .4, (.85, .9, 1.0))
    R = random.Random(12)
    mats = []
    for col, power in (((1.0, .55, .22), 5.0), ((.55, .75, 1.0), 4.0), ((1.0, .85, .66), 3.0), ((.45, .9, .8), 2.0)):
        m = bpy.data.materials.new("lamp")
        m.use_nodes = True
        nt = m.node_tree
        e = nt.nodes.new("ShaderNodeEmission")
        e.inputs["Color"].default_value = (*col, 1)
        e.inputs["Strength"].default_value = power
        nt.links.new(e.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
        mats.append(m)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1)
    proto = bpy.context.object
    for i in range(130):
        o = proto.copy()
        o.data = proto.data.copy()
        sc.collection.objects.link(o)
        depth = R.uniform(2.5, 7.0)
        x = R.uniform(-.34, .34) * depth
        if abs(x) < .07 * depth and R.random() < .6:
            x += math.copysign(.13 * depth, x)
        o.location = (mid.x + x, mid.y + depth, mid.z + R.uniform(-.17, .15) * depth)
        o.scale = [R.uniform(.004, .016)] * 3
        o.data.materials.clear()
        o.data.materials.append(R.choice(mats))
    bpy.data.objects.remove(proto)
else:
    area("key", (-.75, -1.0, .45), 13.0, .9, (1.0, .93, .86))
    area("fill", (1.1, -.7, .0), 3.4, 1.2, (.72, .82, 1.0))
    area("rim", (.8, .65, .35), 9.0, .35, (.55, .72, 1.0))
    area("rim2", (-.9, .7, .1), 3.0, .3, (.7, .85, 1.0))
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
sc.view_settings.exposure = args.exposure
sc.cycles_curves.shape = "THICK"

target = mid + V((0, .02, -args.drop))
dist = args.span * cam.lens / cam.sensor_height
AZ = {"front": .05, "three": .62, "profile": 1.55, "three2": -.42, "back": 2.6, "hero": .17}
for view in args.views.split(","):
    a = AZ[view]
    d = V((math.sin(a), -math.cos(a), .02)).normalized()
    c.location = target + d * dist
    c.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    cam.dof.use_dof = True
    cam.dof.focus_distance = (c.location - (mid + V((0, -.012, 0)))).length
    cam.dof.aperture_fstop = 2.2 if night else 4.0
    sc.render.filepath = os.path.abspath(f"{args.out}_{view}.png")
    bpy.ops.render.render(write_still=True)
