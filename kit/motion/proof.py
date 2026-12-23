"""Contact sheet: 8 frames of a clip on a clothed body.
blender -b --python proof.py -- ROOT clip body.glb [view=34|front|side] [prop]
Uses the same rest-delta transfer as motion.js, so the sheet shows what the game shows.
"""
import bpy, sys, os, json, struct, math
import numpy as np
from mathutils import Vector as V, Quaternion as Q

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import retarget as R


def read_clip(path):
    j, blob = R.read_glb(path)
    def acc(i):
        a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]
        k = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[a["type"]]
        return np.frombuffer(blob, np.float32, a["count"] * k, v.get("byteOffset", 0)).reshape(a["count"], k)
    an = j["animations"][0]
    rot, pelvis, n = {}, None, 1
    for c in an["channels"]:
        s = an["samplers"][c["sampler"]]
        name = j["nodes"][c["target"]["node"]]["name"]
        o = acc(s["output"])
        if c["target"]["path"] == "rotation":
            rot[name] = [Q((q[3], q[0], q[1], q[2])) for q in o]
        else:
            pelvis = [V(t) for t in o]
        n = max(n, len(o))
    return rot, pelvis, n


def transfer(clip_path, body_path, out_path):
    src, dst = R.Rig(clip_path), R.Rig(body_path)
    rot, pelvis, n = read_clip(clip_path)
    k = dst.P["pelvis"].y / src.P["pelvis"].y
    frames = []
    for f in range(n):
        G, P = src.fk({b: q[min(f, len(q) - 1)] for b, q in rot.items()}, {"pelvis": pelvis[f]})
        W, local = {}, {}
        for b in dst.names:
            p = dst.parent[b]
            if b in rot:
                W[b] = G[b] @ src.G[b].inverted() @ dst.G[b]
                local[b] = (W[p].inverted() @ W[b]).normalized()
            else:
                local[b] = dst.q[b]
                W[b] = local[b] if p is None else W[p] @ local[b]
        fr = [local, V()]
        R.set_pelvis_world(dst, fr, dst.P["pelvis"] + (P["pelvis"] - src.P["pelvis"]) * k)
        frames.append(fr)
    # body mesh + this animation in one file for Blender
    body, blob = R.read_glb(body_path)
    tmp = out_path + ".anim"
    R.write_glb(tmp, dst, frames, {"name": "clip"})
    a, ablob = R.read_glb(tmp)
    os.remove(tmp)
    idx = {nd.get("name"): i for i, nd in enumerate(body["nodes"])}
    blob = bytearray(blob)
    while len(blob) % 4:
        blob.append(0)
    bv, ac, off = len(body["bufferViews"]), len(body["accessors"]), len(blob)
    body["bufferViews"] += [{**v, "byteOffset": v["byteOffset"] + off} for v in a["bufferViews"]]
    body["accessors"] += [{**x, "bufferView": x["bufferView"] + bv} for x in a["accessors"]]
    an = a["animations"][0]
    for s in an["samplers"]:
        s["input"] += ac; s["output"] += ac
    for c in an["channels"]:
        c["target"]["node"] = idx[a["nodes"][c["target"]["node"]]["name"]]
    body["animations"] = [an]
    blob += ablob
    body["buffers"] = [{"byteLength": len(blob)}]
    R.save_glb(out_path, body, blob)
    return n


def look(cam, pos, target):
    cam.location = pos
    cam.rotation_euler = (V(target) - V(pos)).to_track_quat("-Z", "Y").to_euler()


def render(glb, n, out, view, times=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = R.FPS
    bpy.ops.import_scene.gltf(filepath=glb)
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 12
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 3
    sc.render.resolution_x, sc.render.resolution_y = 330, 520
    sc.render.threads_mode = "FIXED"
    sc.render.threads = 16
    sc.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w"); sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (.32, .34, .38, 1)
    bg.inputs[1].default_value = .9
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN"))
    sun.data.energy = 3.2
    sun.rotation_euler = (math.radians(50), 0, math.radians(35))
    sc.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=12)
    m = bpy.data.materials.new("floor"); m.use_nodes = True
    nt = m.node_tree
    ch = nt.nodes.new("ShaderNodeTexChecker")
    ch.inputs["Scale"].default_value = 48
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(tc.outputs["Object"], ch.inputs["Vector"])
    ch.inputs["Scale"].default_value = 4
    ch.inputs["Color1"].default_value = (.16, .15, .14, 1)
    ch.inputs["Color2"].default_value = (.24, .23, .21, 1)
    nt.links.new(ch.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])
    bpy.context.object.data.materials.append(m)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 2.3
    # glTF +Z (forward) is Blender -Y
    ang = {"front": 0, "34": 40, "side": 90, "back": 180}[view]
    a = math.radians(ang)
    look(cam, (math.sin(a) * 6, -math.cos(a) * 6, 2.0), (0, 0, .95))
    tiles = []
    times = times or [round(i * (n - 1) / 8) for i in range(8)]
    for i, f in enumerate(times):
        sc.frame_set(f)
        sc.render.filepath = "%s.%d.png" % (out, i)
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(sc.render.filepath)
        px = np.empty(len(im.pixels), np.float32)
        im.pixels.foreach_get(px)
        tiles.append(px.reshape(520, 330, 4))
        bpy.data.images.remove(im)
        os.remove(sc.render.filepath)
    sheet = np.concatenate([np.concatenate(tiles[4:], 1), np.concatenate(tiles[:4], 1)], 0)
    sheet[520 - 2:520 + 2, :, :3] = 0
    im = bpy.data.images.new("s", sheet.shape[1], sheet.shape[0], alpha=True)
    im.pixels.foreach_set(sheet.ravel())
    im.filepath_raw = out
    im.file_format = "JPEG"
    im.save(quality=88)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:]
    root, clip, body = args[:3]
    view = args[3] if len(args) > 3 else "34"
    os.makedirs(root + "/sheets", exist_ok=True)
    glb = "%s/sheets/%s.glb" % (root, clip)
    n = transfer("%s/out/%s.glb" % (root, clip), "%s/%s" % (root, body), glb)
    render(glb, n, "%s/sheets/%s-%s.jpg" % (root, clip, view), view)
    os.remove(glb)
    print("SHEET", clip, view)
