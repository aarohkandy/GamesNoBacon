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
    area("key", (-.6, -.9, .58), 10.0, .7, (1.0, .92, .85))
    area("fill", (1.0, -.8, -.05), 1.1, 1.2, (.70, .80, 1.0))
    area("rim", (.75, .55, .22), 17.0, .22, (.42, .68, 1.0))
    area("rim2", (-.8, .65, .05), 8.0, .2, (.55, .86, .95))
    area("top", (.1, .25, .8), 2.0, .4, (.85, .9, 1.0))
    R = random.Random(12)

    def emit(col, power):
        m = bpy.data.materials.new("lamp")
        m.use_nodes = True
        nt = m.node_tree
        e = nt.nodes.new("ShaderNodeEmission")
        e.inputs["Color"].default_value = (*col, 1)
        e.inputs["Strength"].default_value = power
        nt.links.new(e.outputs[0], nt.nodes["Material Output"].inputs["Surface"])
        return m

    mats = {}

    def quad(x, y, z, w, h, col, power):
        key = (col, round(power, 1))
        if key not in mats:
            mats[key] = emit(col, round(power, 1))
        me = bpy.data.meshes.new("q")
        me.from_pydata([(-w, 0, -h), (w, 0, -h), (w, 0, h), (-w, 0, h)], [], [(0, 1, 2, 3)])
        me.materials.append(mats[key])
        o = bpy.data.objects.new("q", me)
        sc.collection.objects.link(o)
        o.location = (mid.x + x, mid.y + y, mid.z + z)

    WARM, COOL, TEAL, PINK, WHITE = (1.0, .62, .30), (.45, .65, 1.0), (.25, .85, .80), (1.0, .35, .62), (.85, .9, 1.0)
    for _ in range(22):  # tower faces with lit windows
        depth = R.uniform(4.0, 9.0)
        cx = R.uniform(-.36, .36) * depth
        top = R.uniform(-.02, .20) * depth
        wdt = R.uniform(.035, .075) * depth
        tint = R.choice([WARM, COOL, COOL, WHITE, TEAL])
        px, pz = R.uniform(.045, .09), R.uniform(.06, .12)
        for i in range(int(wdt / px)):
            for k in range(int((top + .2 * depth) / pz)):
                if R.random() < (.55 if k % 3 == 0 else .08):
                    quad(cx - wdt / 2 + i * px, depth, top - k * pz, px * R.uniform(.25, .5), pz * R.uniform(.12, .34), tint, R.choice([.12, .3, .7, 1.6]))
    for _ in range(16):  # neon tubes and signs
        depth = R.uniform(3.0, 6.5)
        x = R.choice([-1, 1]) * R.uniform(.09, .33) * depth
        if R.random() < .65:
            quad(x, depth, R.uniform(-.08, .08) * depth, .009 * R.uniform(.6, 1.6), R.uniform(.012, .06) * depth, R.choice([TEAL, TEAL, COOL, PINK]), R.uniform(2.0, 4.5))
        else:
            quad(x, depth, R.uniform(-.06, .13) * depth, R.uniform(.012, .035) * depth, .012, R.choice([TEAL, COOL, WARM]), R.uniform(1.6, 3.5))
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
    cam.dof.aperture_fstop = 7.0 if night else 4.0
    sc.render.filepath = os.path.abspath(f"{args.out}_{view}.png")
    bpy.ops.render.render(write_still=True)
