# blender -b --factory-startup -P mesh.py -- <rocketbox Avatars dir> <cast.json> <out dir> [name ...]
# Stage 1 of the people build: assembles each person from Rocketbox parts (head, body, cap), edits them
# (strips modern gear, knit caps, scarves, hoods, age) and writes <name>_<lod>.glb with untextured materials,
# plus <name>.uv.json (UV triangles per body region) for tex.py. run.sh beside this file drives the build.
import bpy, bmesh, sys, os, glob, json, math, random
import numpy as np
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
                x = sum((mw @ f.calc_center_median()).x for f in isle) / len(isle)
                if neck - 0.32 < z < neck - 0.03 and abs(x) > 0.05:
                    bad += isle
    bmesh.ops.delete(bm, geom=list(set(bad)), context="FACES")
    done(bm, obj)


def drop_headgear(body, arm):
    """Loose pieces of the body mesh that sit entirely above the jaw: hard hats, goggles, ear defenders."""
    jaw = bone(arm, "Head").z + 0.02
    mw = body.matrix_world
    bm = edit(body)
    bad = [f for isle in islands(bm) if min((mw @ v.co).z for f in isle for v in f.verts) > jaw for f in isle]
    bmesh.ops.delete(bm, geom=bad, context="FACES")
    done(bm, body)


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


def shell(head, name, keep, push, mat, smooth=0, cuts=()):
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
    for point, normal in cuts:  # everything on the normal's side of each plane is cut away
        bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces), dist=0.0004,
                               plane_co=inv @ point, plane_no=(mw.to_3x3().transposed() @ normal).normalized(), clear_outer=True)
    for _ in range(12):
        ring = [v for v in bm.verts if v.is_boundary]
        aim = {}
        for v in ring:
            near = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
            if len(near) == 2:
                aim[v] = v.co.lerp((near[0].co + near[1].co) / 2, 0.5)
        for v, p in aim.items():
            for l in bm.verts.layers.shape.values():
                v[l] += p - v.co
            v.co = p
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
    a = Vector((0, eye.y + 0.01, front))
    tilt = Vector((0, (front - back) / 0.11, 1)).normalized()
    o = shell(head, "knit", lambda c: c.z > line(c) - 0.02, push, "knit", smooth=3, cuts=[(a, -tilt)])
    add_uv_planar(o, 3, Vector((0, eye.y + 0.07, eye.z)))
    return o, line


def scarf_mask(head, arm):
    """Wool muffler pulled up over mouth and nose."""
    eye, top, w = head_frame(head, arm)
    lo, hi = bone(arm, "Neck").z + 0.012, eye.z - 0.024
    def push(p, n):
        drape = max(0, (eye.z - 0.05 - p.z) / 0.05)
        fold = 0.004 * math.sin(p.z * 260 + p.x * 55) + 0.002 * math.sin(p.x * 190 - p.z * 90)
        return n * (0.012 + 0.008 * min(drape, 1) + fold)
    o = shell(head, "scarf", lambda c: lo - 0.02 < c.z < hi + 0.02 and c.y < eye.y + 0.13, push, "scarf", smooth=7,
              cuts=[(Vector((0, eye.y, hi)), Vector((0, 0.12, 1)).normalized()), (Vector((0, eye.y, lo)), Vector((0, 0, -1)))])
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
    # the face opening is one clean slanted cut, the hem another
    o = shell(head, "hood", lambda c: c.z > neck and not (c.y < eye.y + 0.0 and c.z < eye.z + 0.04), push, "hood", smooth=6,
              cuts=[(Vector((0, eye.y + 0.028, eye.z)), Vector((0, -1, -0.42)).normalized()), (Vector((0, eye.y, neck + 0.025)), Vector((0, 0, -1)))])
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
        if min(zs) > deye.z - 0.004:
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
    k = w / skull_w * 0.95
    wm = head.matrix_world
    inv = wm.inverted()
    o = copy(dmesh, "cap")
    bpy.data.objects.remove(dmesh)
    bpy.data.objects.remove(darm)
    for v in o.data.vertices:
        p = o.matrix_world @ v.co
        q = eye + (p - deye) * k
        v.co = inv @ q
    o.parent = head.parent
    o.matrix_parent_inverse = head.matrix_parent_inverse.copy()
    o.matrix_basis = head.matrix_basis.copy()
    for i, m in enumerate(o.data.materials):
        o.data.materials[i] = material("cap")
    o.shape_key_clear()
    for m in o.modifiers:
        if m.type == "ARMATURE":
            m.object = arm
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


def greatcoat(body, arm, who):
    """Draw a long white coat's skirt down to the knee: the vertices whose own cloth is pale."""
    img = bpy.data.images.load(glob.glob(f"{RB}/*/{who}/Textures/*body_color.tga")[0])
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[..., :3]
    uv = body.data.uv_layers.active.data
    pale = {}
    for loop in body.data.loops:
        u, v = uv[loop.index].uv
        c = px[int(v % 1 * h) % h, int(u % 1 * w) % w]
        pale.setdefault(loop.vertex_index, []).append(float(c.min()))
    mw = body.matrix_world
    inv = mw.inverted()
    pelvis = bone(arm, "Pelvis").z
    waist = pelvis + 0.06
    bm = edit(body)
    layers = list(bm.verts.layers.shape.values())
    for v in bm.verts:
        p = mw @ v.co
        if sum(pale.get(v.index, [0])) / len(pale.get(v.index, [0])) < 0.42 or not pelvis - 0.45 < p.z < waist:
            continue
        t = (waist - p.z)
        q = Vector((p.x * (1 + 0.16 * t), p.y * (1 + 0.16 * t), waist - t * 1.75))
        d = inv @ q - v.co
        v.co += d
        for layer in layers:
            v[layer] += d
    done(bm, body)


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


def iris_uv(head, arm):
    """Where each iris sits in the head texture: the UV of the most forward eyeball vertex, and the disc's radius."""
    out = []
    uv = head.data.uv_layers.active.data
    for side in ("LEye", "REye"):
        group = head.vertex_groups.get("Bip01 " + side)
        centre = bone(arm, side)
        best, ring = None, []
        for poly in head.data.polygons:
            for li in poly.loop_indices:
                v = head.data.vertices[head.data.loops[li].vertex_index]
                p = head.matrix_world @ v.co
                if (p - centre).length > 0.019 or not any(g.group == group.index and g.weight > 0.9 for g in v.groups):
                    continue
                ring.append((p, uv[li].uv.copy()))
                if best is None or p.y < best[0].y:
                    best = (p, uv[li].uv.copy())
        if best:
            # texels per metre across the eyeball, from the vertices nearest the front
            near = sorted(ring, key=lambda r: (r[0] - best[0]).length)[1:14]
            k = [(r[1] - best[1]).length / (r[0] - best[0]).length for r in near if (r[0] - best[0]).length > 1e-4]
            k.sort()
            out.append([best[1].x, best[1].y, k[len(k) // 2] * 0.0062 if k else 0.012])
    return out


def decimate(obj, ratio):
    if obj.data.shape_keys:
        obj.shape_key_clear()
    m = obj.modifiers.new("d", "DECIMATE")
    m.ratio = ratio
    m.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=m.name)


def rest_lids(head, amount=0.13):
    """The source stares. A resting face has its lids a little way down."""
    keys = head.data.shape_keys.key_blocks
    base = [v.co.copy() for v in keys[0].data]
    for side in ("Left", "Right"):
        blink = next(k for k in keys if k.name.endswith("EyeBlink" + side))
        shift = [(b.co - a) * amount for a, b in zip(base, blink.data)]
        for k in keys:
            if k.name != blink.name:
                for i, d in enumerate(shift):
                    if d.length_squared:
                        k.data[i].co += d
    for i, v in enumerate(head.data.vertices):
        v.co = keys[0].data[i].co


def strands(head, arm, spec, head_id):
    """Loose hair over the painted scalp: thin ribbons rooted where the texture says hair, combed along the head,
    coloured by the texel they grow from. Breaks the hard hairline and the outline."""
    path = glob.glob(f"{RB}/*/{head_id}/Textures/*head_color.tga")[0]
    img = bpy.data.images.load(path)
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    eye, top, wid = head_frame(head, arm)
    style = spec.get("hair", {})
    length, count, flow = style.get("length", 0.05 if spec["sex"] == "f" else 0.022), style.get("count", 1500), style.get("flow", "back")
    if not count:
        return None
    mw = head.matrix_world
    me = head.data
    me.calc_loop_triangles()
    uvs = me.uv_layers.active.data
    is_head = [m.name == "head" for m in me.materials]

    def hairy(u, v):
        c = px[int(v % 1 * (h - 1)), int(u % 1 * (w - 1)), :3]
        lum = 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2]
        warm = c[0] - c[2]
        return (lum < 0.36 and not (lum > 0.26 and warm > 0.2)) or spec.get("grey", 0) > 0.7 and warm < 0.09 and lum > 0.36

    tris, areas, verts = [], [], [mw @ v.co for v in me.vertices]
    for t in me.loop_triangles:
        if not is_head[t.material_index]:
            continue
        p = [verts[i] for i in t.vertices]
        c = (p[0] + p[1] + p[2]) / 3
        # the scalp only: above the ears at the sides and back, above the brow in front
        if c.z < eye.z - 0.01 or (c.y < eye.y + 0.035 and c.z < eye.z + 0.045):
            continue
        uv = [uvs[i].uv for i in t.loops]
        edge = c.y < eye.y + 0.075 and c.z > eye.z + 0.045
        if not hairy(sum(u.x for u in uv) / 3, sum(u.y for u in uv) / 3):
            continue
        tris.append((p, uv, (p[1] - p[0]).cross(p[2] - p[0]).normalized()))
        areas.append((p[1] - p[0]).cross(p[2] - p[0]).length * (2.5 if edge else 1))
    if not tris:
        return None
    bvh = BVHTree.FromPolygons(verts, [t.vertices for t in me.loop_triangles])
    rng = random.Random(len(head_id) * 7 + count)
    centre = Vector((0, eye.y + 0.075, eye.z + 0.01))
    pts, faces, fuv = [], [], []
    made = 0
    for tri in rng.choices(range(len(tris)), weights=areas, k=count * 2):
        if made >= count:
            break
        p, uv, normal = tris[tri]
        a, b = rng.random(), rng.random()
        if a + b > 1:
            a, b = 1 - a, 1 - b
        root = p[0] * (1 - a - b) + p[1] * a + p[2] * b
        u = uv[0] * (1 - a - b) + uv[1] * a + uv[2] * b
        if not hairy(u.x, u.y):
            continue
        made += 1
        side = 1 if root.x > 0.012 else -1
        comb = {"back": Vector((side * 0.25, 1.0, -0.55)), "down": Vector((side * 0.3, 0.25, -1.0)),
                "side": Vector((1.0, 0.45, -0.4)), "up": Vector((side * 0.15, 0.5, 0.35))}[flow]
        L = length * rng.uniform(0.55, 1.35)
        fly = rng.random() < 0.03
        width = rng.uniform(0.00028, 0.0006)
        at, out = root.copy(), (root - centre).normalized()
        lift = 0.0006
        chain = [at + out * lift]
        for step in range(4):
            d = comb - out * comb.dot(out)
            d += Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * (0.5 if fly else 0.16)
            at = at + d.normalized() * (L / 4)
            hit, n, _, _ = bvh.find_nearest(at)
            if hit is not None and (at - hit).dot(n) < 0.012:
                at = hit
                out = (hit - centre).normalized()
            lift += rng.uniform(0.0002, 0.0014) * (2.5 if fly else 1)
            chain.append(at + out * lift)
        base = len(pts)
        for k, q in enumerate(chain):
            along = (chain[min(k + 1, 4)] - chain[max(k - 1, 0)]).normalized()
            across = along.cross(out).normalized() * width * (1 - (k / 4) ** 2 * 0.85)
            pts += [q - across, q + across]
        for k in range(4):
            i = base + k * 2
            faces.append((i, i + 1, i + 3, i + 2))
            fuv.append(u.copy())
    inv = mw.inverted()
    mesh = bpy.data.meshes.new("strand")
    mesh.from_pydata([inv @ p for p in pts], [], faces)
    layer = mesh.uv_layers.new(name=me.uv_layers.active.name)
    for poly, u in zip(mesh.polygons, fuv):
        for li in poly.loop_indices:
            layer.data[li].uv = u
    mesh.materials.append(material("strand"))
    o = copy(head, "strand")
    o.shape_key_clear()
    o.data = mesh
    o.vertex_groups.clear()
    o.vertex_groups.new(name="Bip01 Head").add(list(range(len(pts))), 1.0, "REPLACE")
    return o


def smooth_head(head):
    """One level of subdivision for the close-up head, carried through every face shape."""
    keys = head.data.shape_keys.key_blocks
    mod = head.modifiers.new("s", "SUBSURF")
    mod.levels, mod.boundary_smooth, mod.use_limit_surface = 1, "PRESERVE_CORNERS", False
    mod.uv_smooth = "PRESERVE_BOUNDARIES"
    while head.modifiers[0] != mod:  # before the skin deform
        bpy.context.view_layer.objects.active = head
        bpy.ops.object.modifier_move_up(modifier=mod.name)
    for m in head.modifiers:
        if m.type == "ARMATURE":
            m.show_viewport = False
    head.show_only_shape_key = True
    shapes, names, base = [], [k.name for k in keys], None
    for i in range(len(keys)):
        head.active_shape_key_index = i
        dg = bpy.context.evaluated_depsgraph_get()
        e = head.evaluated_get(dg)
        if i == 0:
            base = bpy.data.meshes.new_from_object(e, preserve_all_data_layers=True, depsgraph=dg)
        me = e.data
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get("co", co)
        shapes.append(co)
    o = copy(head, "face_hero")
    o.modifiers.remove(o.modifiers["s"])
    o.data = base
    if base.shape_keys:
        o.shape_key_clear()
    for i, (n, co) in enumerate(zip(names, shapes)):
        k = o.shape_key_add(name=n, from_mix=False)
        k.data.foreach_set("co", co)
        k.value = 0.0  # new keys start at 1 here, and the exporter writes that as the resting face
    o.show_only_shape_key = False
    o.active_shape_key_index = 0
    for m in o.modifiers:
        if m.type == "ARMATURE":
            m.show_viewport = True
    head.modifiers.remove(mod)
    head.show_only_shape_key = False
    for m in head.modifiers:
        if m.type == "ARMATURE":
            m.show_viewport = True
    return o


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
    drop_headgear(body, arm)
    drop(head, lambda f: kinds[f.material_index] not in ("head", "opacity"))
    head.name = "face"
    set_materials(head, kinds, {"head": "head", "opacity": "hair", "body": "body"})
    set_materials(body, bk, {"body": "body", "head": "head", "opacity": "hair", "gear": "gear"})
    if body.data.shape_keys:
        body.shape_key_clear()
    if body_id != head_id:
        seam_snap(body, head)
    if spec.get("bare"):  # goggles and visors that came on the donor's head
        eye = (bone(arm, "LEye") + bone(arm, "REye")) / 2
        bm = edit(head)
        mw = head.matrix_world
        bad = [f for isle in islands(bm) if min((mw @ v.co).z for f in isle for v in f.verts) > eye.z + 0.012 and len(isle) < 500 for f in isle]
        bmesh.ops.delete(bm, geom=bad, context="FACES")
        done(bm, head)
    if spec.get("long"):
        greatcoat(body, arm, body_id)
    age_shape(head, arm, spec.get("age", 30))
    rest_lids(head)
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
    regions = uv_regions(body)
    json.dump(regions, open(f"{OUT}/{name}.uv.json", "w"))
    json.dump(iris_uv(head, arm), open(f"{OUT}/{name}.eyes.json", "w"))
    objs = [head, body] + extras
    tris = lambda: sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)
    hair = None if spec.get("knit") or spec.get("hood") or spec.get("cap") else strands(head, arm, spec, head_id)
    fine = smooth_head(head)
    export(f"{OUT}/{name}_hero.glb", [fine] + objs[1:] + ([hair] if hair else []), arm)
    bpy.data.objects.remove(fine)
    export(f"{OUT}/{name}_near.glb", objs, arm)
    if hair:
        bpy.data.objects.remove(hair)
    print("PERSON", name, "hero tris", tris())
    # far: a handful of hundred triangles each, no morphs
    # teeth and tongue punch through a thinned face, and nobody sees into a mouth at that range
    bm = edit(head)
    mw = head.matrix_world
    eyes = (bone(arm, "LEye") + bone(arm, "REye")) / 2
    mouth = [f for isle in islands(bm) if len(isle) < 900 and all((mw @ v.co).z < eyes.z - 0.03 and (mw @ v.co).z > eyes.z - 0.115 and abs((mw @ v.co).x) < 0.05 for f in isle for v in f.verts) for f in isle]
    bmesh.ops.delete(bm, geom=mouth, context="FACES")
    done(bm, head)
    for o in objs:
        decimate(o, 0.5 if o is body else 0.42 if o is head else 0.4)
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
