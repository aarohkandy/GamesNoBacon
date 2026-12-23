# blender -b --factory-startup -P mesh.py -- <rocketbox Avatars dir> <cast.json> <out dir> [name ...]
# Stage 1 of the people build: assembles each person from Rocketbox parts (head, body, cap), edits them
# (strips modern gear, knit caps, scarves, hoods, age) and writes <name>_<lod>.glb with untextured materials,
# plus <name>.uv.json (UV triangles per body region) for tex.py. See README.md beside this file.
import bpy, bmesh, sys, os, glob, json, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index("--") + 1:]
RB, CAST, OUT, only = args[0], json.load(open(args[1])), args[2], args[3:]


def avatar(name):
    hit = glob.glob(f"{RB}/*/{name}/Export/{name}_facial.fbx")
    assert hit, "no avatar " + name
    return hit[0]


def slot(material):
    s = material.name.split(".")[0].split("_", 1)[-1]
    return {"equpiment": "gear", "stetoskop": "gear", "pistol": "gear"}.get(s, s)


def load(name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=avatar(name))
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == "ARMATURE")
    mesh = max((o for o in new if o.type == "MESH"), key=lambda o: len(o.data.polygons))
    for o in new:
        if o.type == "MESH" and o is not mesh:
            bpy.data.objects.remove(o)
    arm.animation_data_clear()
    kinds = [slot(m) for m in mesh.data.materials]
    for k in reversed(list(mesh.data.shape_keys.key_blocks)[1:]) if mesh.data.shape_keys else []:
        if not k.name.startswith(("AK_", "AA_VI_")):
            mesh.shape_key_remove(k)
    return arm, mesh, kinds


def bone(arm, n):
    return arm.matrix_world @ arm.data.bones[f"Bip01 {n}"].head_local


def edit(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    bm.verts.ensure_lookup_table()
    return bm


def done(bm, obj):
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def islands(bm):
    seen, out = set(), []
    weld = {}
    for v in bm.verts:
        weld.setdefault(tuple(round(c, 4) for c in v.co), []).append(v)
    for f in bm.faces:
        if f in seen:
            continue
        stack, isle = [f], []
        seen.add(f)
        while stack:
            a = stack.pop()
            isle.append(a)
            for v in a.verts:
                for t in weld[tuple(round(c, 4) for c in v.co)]:
                    for b in t.link_faces:
                        if b not in seen:
                            seen.add(b)
                            stack.append(b)
        out.append(isle)
    return out


def drop(obj, test):
    bm = edit(obj)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if test(f)], context="FACES")
    done(bm, obj)


def copy(obj, name):
    o = obj.copy()
    o.data = obj.data.copy()
    o.name = o.data.name = name
    bpy.context.scene.collection.objects.link(o)
    return o


def material(name):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = name not in ("hair", "knit", "scarf", "hood", "cap")
    return m


def set_materials(obj, kinds, names):
    for i, k in enumerate(kinds):
        obj.data.materials[i] = material(names.get(k, k))


def strip_body(obj, arm, kinds, chest_junk):
    """Stethoscopes, holsters, radios and pinned badges go. Badges are small loose plates on the chest."""
    neck = bone(arm, "Neck").z
    mw = obj.matrix_world
    bm = edit(obj)
    bad = [f for f in bm.faces if kinds[f.material_index] == "gear"]
    if chest_junk:
        for isle in islands(bm):
            if len(isle) <= 80 and kinds[isle[0].material_index] == "body":
                z = sum((mw @ f.calc_center_median()).z for f in isle) / len(isle)
                if neck - 0.32 < z < neck - 0.03:
                    bad += isle
    bmesh.ops.delete(bm, geom=list(set(bad)), context="FACES")
    done(bm, obj)


def seam_snap(body, head):
    """A head from one avatar on another's clothes: pull the collar ring onto the donor neck."""
    bvh = BVHTree.FromPolygons([head.matrix_world @ v.co for v in head.data.vertices], [p.vertices for p in head.data.polygons])
    inv = body.matrix_world.inverted()
    bm = edit(body)
    ring = [v for v in bm.verts if v.is_boundary and (body.matrix_world @ v.co).z > 1.30]
    layers = list(bm.verts.layers.shape.values())
    for v in ring:
        p = body.matrix_world @ v.co
        hit = bvh.find_nearest(p, 0.03)
        if hit[0] is None:
            continue
        move = inv @ (hit[0] + hit[1] * 0.0015) - v.co
        v.co += move
        for l in layers:
            v[l] += move
    done(bm, body)


def head_frame(head, arm):
    """Landmarks in world space: eye centre, crown, half width, nose tip z."""
    eye = (bone(arm, "LEye") + bone(arm, "REye")) / 2
    pts = [head.matrix_world @ v.co for v in head.data.vertices]
    top = max(p.z for p in pts if abs(p.x) < 0.04)
    side = [abs(p.x) for p in pts if eye.z - 0.02 < p.z < eye.z + 0.03]
    return eye, top, max(side)


def shell(head, name, keep, push, mat, smooth=0):
    """A close garment (knit cap, scarf, hood) lifted off the head's own surface, so it fits and moves with it."""
    o = copy(head, name)
    mw, inv = o.matrix_world, o.matrix_world.inverted()
    kinds = [m.name for m in o.data.materials]
    bm = edit(o)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if kinds[f.material_index] != "head" or
                               not keep(mw @ f.calc_center_median())], context="FACES")
    # one surface only: the mouth bag, teeth and eyeballs are separate islands or point inwards
    big = max(islands(bm), key=len)
    keepf = set(big)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keepf], context="FACES")
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bm.normal_update()
    layers = list(bm.verts.layers.shape.values())
    for _ in range(smooth):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    world = inv.to_3x3()
    moves = []
    for v in bm.verts:
        p = mw @ v.co
        n = (mw.to_3x3() @ v.normal).normalized()
        moves.append((v, world @ push(p, n)))
    for v, m in moves:
        v.co += m
        for l in layers:
            v[l] += m
    for f in bm.faces:
        f.material_index = 0
    done(bm, o)
    o.data.materials.clear()
    o.data.materials.append(material(mat))
    return o


def add_uv_planar(o, scale, centre):
    """Cylindrical UVs round the head for woven and knitted cloth."""
    uv = o.data.uv_layers.active
    mw = o.matrix_world
    for poly in o.data.polygons:
        for li in poly.loop_indices:
            p = mw @ o.data.vertices[o.data.loops[li].vertex_index].co - centre
            uv.data[li].uv = (math.atan2(p.x, -p.y) / math.tau * scale + 0.5, p.z * scale * 3.2)


def watch_cap(head, arm):
    eye, top, w = head_frame(head, arm)
    front, back = eye.z + 0.048, eye.z - 0.012
    def line(p):  # brim height falls from the brow to the nape
        t = min(max((p.y - (eye.y + 0.01)) / 0.11, 0), 1)
        return front + (back - front) * t
    def push(p, n):
        h = p.z - line(p)
        fold = 0.0075 if h < 0.032 else 0.0035  # turned-up brim
        slouch = max(0, (p.z - (top - 0.06)) / 0.06)
        return n * (0.006 + fold) + Vector((0, 0.012 * slouch, 0.012 * slouch))
    o = shell(head, "knit", lambda c: c.z > line(c), push, "knit", smooth=3)
    add_uv_planar(o, 3, Vector((0, eye.y + 0.07, eye.z)))
    return o, line


def scarf_mask(head, arm):
    """Wool muffler pulled up over mouth and nose."""
    eye, top, w = head_frame(head, arm)
    lo, hi = bone(arm, "Neck").z + 0.015, eye.z - 0.022
    def push(p, n):
        drape = max(0, (eye.z - 0.05 - p.z) / 0.05)
        fold = 0.0035 * math.sin(p.z * 310 + p.x * 40)
        return n * (0.009 + 0.006 * min(drape, 1) + fold)
    o = shell(head, "scarf", lambda c: lo < c.z < hi and c.y < eye.y + 0.11, push, "scarf", smooth=2)
    add_uv_planar(o, 4, Vector((0, eye.y + 0.07, eye.z)))
    return o


def hood(head, arm):
    eye, top, w = head_frame(head, arm)
    neck = bone(arm, "Neck").z
    def keep(c):
        face = c.y < eye.y + 0.035 and c.z < eye.z + 0.055
        return c.z > neck + 0.02 and not face
    def push(p, n):
        front = max(0, 1 - (p.y - eye.y) / 0.07)
        back = max(0, min((p.y - eye.y - 0.05) / 0.08, 1))
        return n * (0.022 + 0.012 * back) + Vector((0, -0.018 * front, 0.014 * back * (p.z > eye.z)))
    o = shell(head, "hood", keep, push, "hood", smooth=6)
    add_uv_planar(o, 3, Vector((0, eye.y + 0.07, eye.z)))
    return o


def peaked_cap(donor, head, arm):
    """The constable's cap, lifted off its own head and fitted to another."""
    darm, dmesh, dkinds = load(donor)
    deye, dtop, dw = head_frame(dmesh, darm)
    mw = dmesh.matrix_world
    bm = edit(dmesh)
    keep = []
    for isle in islands(bm):
        if dkinds[isle[0].material_index] != "head":
            continue
        zs = [(mw @ v.co).z for f in isle for v in f.verts]
        if min(zs) > deye.z + 0.02:
            keep += isle
    assert keep, "no separate cap on " + donor
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in set(keep)], context="FACES")
    done(bm, dmesh)
    # the skull under the donor cap, to size the new one
    _, full, fk = load(donor)
    fpts = [full.matrix_world @ v.co for v in full.data.vertices]
    skull_w = max(abs(p.x) for p in fpts if deye.z - 0.02 < p.z < deye.z + 0.03)
    bpy.data.objects.remove(full)
    eye, top, w = head_frame(head, arm)
    k = w / skull_w * 1.0
    wm = head.matrix_world
    inv = wm.inverted()
    o = copy(dmesh, "cap")
    bpy.data.objects.remove(dmesh)
    bpy.data.objects.remove(darm)
    for v in o.data.vertices:
        p = o.matrix_world @ v.co
        q = eye + (p - deye) * k
        v.co = inv @ q
    o.matrix_world = wm
    o.parent = head.parent
    o.matrix_parent_inverse = head.matrix_parent_inverse
    for i, m in enumerate(o.data.materials):
        o.data.materials[i] = material("cap")
    o.shape_key_clear()
    o.vertex_groups.clear()
    o.vertex_groups.new(name="Bip01 Head").add(list(range(len(o.data.vertices))), 1.0, "REPLACE")
    low = min((o.matrix_world @ v.co).z for v in o.data.vertices)
    return o, lambda p: max(low + 0.012, eye.z + 0.055)


def tuck_hair(head, arm, line):
    """Flatten whatever stands above a hat's brim so hair does not poke through it."""
    eye, top, w = head_frame(head, arm)
    centre = Vector((0, eye.y + 0.075, eye.z + 0.01))
    mw, inv = head.matrix_world, head.matrix_world.inverted()
    bm = edit(head)
    layers = list(bm.verts.layers.shape.values())
    hair = [i for i, m in enumerate(head.data.materials) if m.name == "hair"]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in hair and
                               (mw @ f.calc_center_median()).z > line(mw @ f.calc_center_median()) - 0.005], context="FACES")
    for v in bm.verts:
        p = mw @ v.co
        h = p.z - line(p)
        if h < -0.004:
            continue
        t = min((h + 0.004) / 0.012, 1)
        d = p - centre
        limit = 0.094 + 0.012 * max(0, d.normalized().z)
        if d.length > limit * 0.985:
            move = inv @ (centre + d * (1 - t * (1 - limit * 0.955 / d.length))) - v.co
            v.co += move
            for l in layers:
                v[l] += move
    done(bm, head)


def age_shape(head, arm, years):
    """Light shape change: cheeks hollow, jaw line sags, lids and mouth corners drop."""
    a = min(max((years - 38) / 40, 0), 1)
    if not a:
        return
    eye, top, w = head_frame(head, arm)
    mw, inv = head.matrix_world, head.matrix_world.inverted()
    mouth_z = bone(arm, "MUpperLip").z - 0.008
    def bump(p, x, z, r):
        d = math.hypot(abs(p.x) - x, p.z - z)
        return max(0, 1 - (d / r) ** 2) ** 2
    bm = edit(head)
    layers = list(bm.verts.layers.shape.values())
    for v in bm.verts:
        p = mw @ v.co
        if p.y > eye.y + 0.075 or p.z > eye.z + 0.06:
            continue
        m = Vector()
        out = Vector((math.copysign(1, p.x), 0, 0))
        m += Vector((0, 0, -0.0065)) * bump(p, 0.038, mouth_z - 0.02, 0.032)   # jowl
        m += out * -0.0035 * bump(p, 0.048, mouth_z + 0.022, 0.026)            # hollow cheek
        m += Vector((0, 0.002, -0.0022)) * bump(p, 0.030, eye.z + 0.012, 0.016)  # heavy lid
        m += Vector((0, 0, -0.0028)) * bump(p, 0.024, mouth_z, 0.012)          # mouth corner
        m += Vector((0, 0.0022, 0)) * bump(p, 0.014, mouth_z + 0.002, 0.014)   # thinner lips
        m += Vector((0, 0.0028, 0)) * bump(p, 0.031, eye.z - 0.018, 0.014)     # under-eye hollow
        move = inv.to_3x3() @ (m * a)
        v.co += move
        for l in layers:
            v[l] += move
    done(bm, head)


REGIONS = {"Hand": "hands", "Finger": "hands", "Foot": "shoes", "Toe": "shoes", "Thigh": "legs", "Calf": "legs", "Pelvis": "hips",
           "Forearm": "arms", "UpperArm": "arms", "Clavicle": "top", "Spine": "top", "Neck": "top", "Head": "top"}


def uv_regions(obj):
    """UV triangles of the body by the limb that moves them, for tex.py's masks."""
    names = [g.name for g in obj.vertex_groups]
    out = {}
    uv = obj.data.uv_layers.active.data
    zs = [obj.matrix_world @ v.co for v in obj.data.vertices]
    for poly in obj.data.polygons:
        tally = {}
        for vi in poly.vertices:
            for g in obj.data.vertices[vi].groups:
                n = names[g.group]
                r = next((v for k, v in REGIONS.items() if k in n), "top")
                tally[r] = tally.get(r, 0) + g.weight
        r = max(tally, key=tally.get)
        z = sum(zs[v].z for v in poly.vertices) / len(poly.vertices)
        if r == "shoes" and z > 0.16:
            r = "legs"
        out.setdefault(r, []).append([[round(uv[li].uv.x, 4), round(uv[li].uv.y, 4), round(zs[obj.data.loops[li].vertex_index].z, 3)]
                                      for li in poly.loop_indices])
    return out


def decimate(obj, ratio):
    if obj.data.shape_keys:
        obj.shape_key_clear()
    m = obj.modifiers.new("d", "DECIMATE")
    m.ratio = ratio
    m.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=m.name)


def export(path, objs, arm):
    for o in bpy.context.scene.objects:
        o.select_set(o in objs or o is arm)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_animations=False,
                              export_morph_normal=False, export_image_format="NONE", export_tangents=False)


def build(name, spec):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    head_id, body_id = spec["head"], spec.get("body", spec["head"])
    arm, mesh, kinds = load(head_id)
    head = mesh
    if body_id == head_id:
        body = copy(mesh, "body")
    else:
        arm2, body, bkinds = load(body_id)
        world = body.matrix_world.copy()
        body.parent = arm
        body.matrix_world = world
        for m in body.modifiers:
            if m.type == "ARMATURE":
                m.object = arm
        bpy.data.objects.remove(arm2)
        body.name = "body"
    bk = [slot(m) for m in body.data.materials]
    drop(body, lambda f: bk[f.material_index] in ("head", "opacity"))
    strip_body(body, arm, bk, spec.get("strip", False))
    drop(head, lambda f: kinds[f.material_index] not in ("head", "opacity"))
    head.name = "face"
    set_materials(head, kinds, {"head": "head", "opacity": "hair", "body": "body"})
    set_materials(body, bk, {"body": "body", "head": "head", "opacity": "hair", "gear": "gear"})
    if body.data.shape_keys:
        body.shape_key_clear()
    if body_id != head_id:
        seam_snap(body, head)
    age_shape(head, arm, spec.get("age", 30))
    extras = []
    line = None
    if spec.get("cap"):
        cap, line = peaked_cap(spec["cap"], head, arm)
        extras.append(cap)
    if spec.get("knit"):
        knit, line = watch_cap(head, arm)
        extras.append(knit)
    if spec.get("scarf"):
        extras.append(scarf_mask(head, arm))
    if spec.get("hood"):
        extras.append(hood(head, arm))
        eye = (bone(arm, "LEye") + bone(arm, "REye")) / 2
        line = line or (lambda p: eye.z + 0.05 if p.y < eye.y + 0.04 else eye.z - 0.09)
    if line:
        tuck_hair(head, arm, line)
    if not head.data.polygons:
        raise RuntimeError("empty head")
    json.dump(uv_regions(body), open(f"{OUT}/{name}.uv.json", "w"))
    objs = [head, body] + extras
    tris = lambda: sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)
    export(f"{OUT}/{name}_hero.glb", objs, arm)
    export(f"{OUT}/{name}_near.glb", objs, arm)
    print("PERSON", name, "hero tris", tris())
    # far: a handful of hundred triangles each, no morphs
    for o in objs:
        decimate(o, 0.22 if o is body else 0.16 if o is head else 0.3)
    export(f"{OUT}/{name}_far.glb", objs, arm)
    print("PERSON", name, "far tris", tris())


os.makedirs(OUT, exist_ok=True)
for name, spec in CAST["people"].items():
    if only and name not in only:
        continue
    try:
        build(name, spec)
    except Exception as e:
        import traceback
        traceback.print_exc()
        print("FAILED", name, e)
