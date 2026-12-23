"""Mocap (100STYLE BVH, CMU ASF/AMC) -> small GLB clips on the kit/humans skeleton.
blender -b --python retarget.py -- ROOT [clip ...]     ROOT holds src/ rig.glb out/
Clips are listed in clips.py. Everything here is Y-up, faces +Z, left = +X (glTF space).
"""
import sys, os, json, struct, math
from mathutils import Vector as V, Quaternion as Q, Matrix

FPS = 30
I = Q((1, 0, 0, 0))
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))


# ------------------------------------------------------------------ target rig
def read_glb(path):
    d = open(path, "rb").read()
    n = struct.unpack_from("<I", d, 12)[0]
    return json.loads(d[20:20 + n]), d[28 + n:]


class Rig:
    def __init__(s, path):
        j, _ = read_glb(path)
        nodes = j["nodes"]
        keep = set(j["skins"][0]["joints"]) if "skins" in j else set(range(len(nodes)))  # clip files have no skin
        parent = {c: i for i, nd in enumerate(nodes) for c in nd.get("children", [])}
        for k in list(keep):
            while k in parent:
                k = parent[k]
                keep.add(k)
        order = []
        def walk(i):
            if i in keep:
                order.append(i)
                for c in nodes[i].get("children", []):
                    walk(c)
        for r in j["scenes"][0]["nodes"]:
            walk(r)
        s.names = [nodes[i]["name"] for i in order]
        s.parent = {nodes[i]["name"]: (nodes[parent[i]]["name"] if i in parent else None) for i in order}
        s.t, s.q = {}, {}
        for i in order:
            nd = nodes[i]
            q = nd.get("rotation", [0, 0, 0, 1])
            s.t[nd["name"]] = V(nd.get("translation", [0, 0, 0]))
            s.q[nd["name"]] = Q((q[3], q[0], q[1], q[2])).normalized()
        s.G, s.P = s.fk(s.q, {})

    def fk(s, local, trans):
        G, P = {}, {}
        for n in s.names:
            p = s.parent[n]
            q, t = local.get(n, s.q[n]), trans.get(n, s.t[n])
            if p is None:
                G[n], P[n] = q.copy(), t.copy()
            else:
                G[n] = G[p] @ q
                P[n] = P[p] + G[p] @ t
        return G, P


# ------------------------------------------------------------------ sources
# a Source gives per frame: global rotation delta from the source rest pose and joint positions (metres)
class Source:
    pass


def pitch(G, j, hip):
    f = G[hip] @ Z
    u = Q(Y, -math.atan2(f.x, f.z)) @ G[j] @ Y
    return math.atan2(u.z, u.y)


def bvh(path, start, stop, upright=None):
    """upright: per-joint pitch of the actor's neutral stance, removed so it maps onto the rig's own posture"""
    tok = open(path).read().split()
    i, names, par, off, chans, stack = 0, [], {}, {}, [], []
    while tok[i] != "MOTION":
        t = tok[i]
        if t in ("ROOT", "JOINT"):
            name = tok[i + 1]; par[name] = stack[-1] if stack else None; names.append(name); stack.append(name); i += 3
        elif t == "End":
            name = stack[-1] + "_end"; par[name] = stack[-1]; names.append(name); stack.append(name); i += 3
        elif t == "OFFSET":
            off[stack[-1]] = V([float(x) for x in tok[i + 1:i + 4]]) * .01; i += 4
        elif t == "CHANNELS":
            n = int(tok[i + 1]); chans.append((stack[-1], tok[i + 2:i + 2 + n])); i += 2 + n
        elif t == "}":
            stack.pop(); i += 1
        else:
            i += 1
    nf = int(tok[i + 2]); dt = float(tok[i + 5]); i += 6
    width = sum(len(c) for _, c in chans)
    step = max(1, round(1 / dt / FPS))
    s = Source()
    s.G, s.P = [], []
    axes = {"X": X, "Y": Y, "Z": Z}
    for f in range(start, min(stop, nf), step):
        vals = tok[i + f * width:i + (f + 1) * width]
        k, local, root = 0, {}, V()
        for name, cs in chans:
            q = I.copy()
            for c in cs:
                v = float(vals[k]); k += 1
                if c.endswith("position"):
                    root["XYZ".index(c[0])] = v * .01
                else:
                    q = q @ Q(axes[c[0]], math.radians(v))
            local[name] = q
        G, P = {}, {}
        for n in names:
            p = par[n]
            if p is None:
                G[n], P[n] = local[n], root
            else:
                G[n] = G[p] @ local.get(n, I)
                P[n] = P[p] + G[p] @ off[n]
        for n, c in (upright or {}).items():
            G[n] = G[n] @ Q(X, -c)
        s.G.append(G); s.P.append(P)
    d = lambda j: off[j].normalized()  # rest direction pointing INTO joint j from its parent
    M = {"pelvis": "Hips", "spine_01": "Chest", "spine_02": "Chest3", "spine_03": "Chest4", "neck_01": "Neck", "head": "Head"}
    D, J = {}, {"hip": "Hips"}
    for S, L in (("l", "Left"), ("r", "Right")):
        M.update({"clavicle_" + S: L + "Collar", "upperarm_" + S: L + "Shoulder", "lowerarm_" + S: L + "Elbow", "hand_" + S: L + "Wrist",
                  "thigh_" + S: L + "Hip", "calf_" + S: L + "Knee", "foot_" + S: L + "Ankle", "ball_" + S: L + "Toe"})
        D.update({"upperarm_" + S: d(L + "Elbow"), "lowerarm_" + S: d(L + "Wrist"), "hand_" + S: d(L + "Wrist_end"),
                  "thigh_" + S: d(L + "Knee"), "calf_" + S: d(L + "Ankle")})
        J.update({"ankle_" + S: L + "Ankle", "toe_" + S: L + "Toe"})
    s.map, s.dirs, s.j = M, D, J
    s.leg = off["LeftKnee"].length + off["LeftAnkle"].length
    return s


def cmu(asf, amc, start, stop):
    """start/stop in seconds"""
    lines = [l.split() for l in open(asf, errors="replace").read().splitlines() if l.strip()]
    bones, par, sec, cur, root_order = {}, {}, "", None, []
    unit = 0.45
    for w in lines:
        if w[0].startswith(":"):
            sec = w[0]; continue
        if sec == ":units" and w[0] == "length":
            unit = float(w[1])
        elif sec == ":root" and w[0] == "order":
            root_order = w[1:]
        elif sec == ":bonedata":
            if w[0] == "begin": cur = {"dof": []}
            elif w[0] == "name": bones[w[1]] = cur
            elif w[0] == "direction": cur["dir"] = V([float(x) for x in w[1:4]]).normalized()
            elif w[0] == "length": cur["len"] = float(w[1])
            elif w[0] == "axis": cur["axis"] = [float(x) for x in w[1:4]]
            elif w[0] == "dof": cur["dof"] = w[1:]
        elif sec == ":hierarchy" and w[0] not in ("begin", "end"):
            for c in w[1:]:
                par[c] = w[0]
    k = 1 / unit * .0254
    axes = {"x": X, "y": Y, "z": Z}
    def euler(pairs):  # applied in listed order: x first
        q = I.copy()
        for a, v in pairs:
            q = Q(axes[a], math.radians(v)) @ q
        return q
    for b in bones.values():
        b["C"] = euler(zip("xyz", b["axis"]))
    order = ["root"]
    while len(order) < len(bones) + 1:
        order += [c for c, p in par.items() if p in order and c not in order]
    frames, fr = [], None
    for l in open(amc, errors="replace"):
        w = l.split()
        if not w or w[0][0] in "#:": continue
        if len(w) == 1 and w[0].isdigit():
            fr = {}; frames.append(fr)
        else:
            fr[w[0]] = [float(x) for x in w[1:]]
    s = Source()
    s.G, s.P = [], []
    step = 4  # CMU is 120 fps
    for f in range(int(start * 120), min(int(stop * 120), len(frames)), step):
        fr = frames[f]
        rv = dict(zip([o.lower() for o in root_order], fr["root"]))
        G = {"root": euler([(o[1].lower(), rv[o.lower()]) for o in root_order if o.lower().startswith("r")])}
        P = {"root": V((rv["tx"], rv["ty"], rv["tz"])) * k}
        E = {"root": P["root"]}
        for n in order[1:]:
            b, p = bones[n], par[n]
            vals = fr.get(n, [])
            m = euler([(d[1], v) for d, v in zip(b["dof"], vals)])
            G[n] = G[p] @ (b["C"] @ m @ b["C"].inverted())
            P[n] = E[p]
            E[n] = P[n] + G[n] @ (b["dir"] * b["len"] * k)
        for n in ("lfoot", "rfoot", "ltoes", "rtoes"):
            P[n + "_end"] = E[n]
        s.G.append(G); s.P.append(P)
    M = {"pelvis": "root", "spine_01": "lowerback", "spine_02": "upperback", "spine_03": "thorax", "neck_01": "upperneck", "head": "head"}
    D, J = {}, {"hip": "root"}
    for S in "lr":
        M.update({"clavicle_" + S: S + "clavicle", "upperarm_" + S: S + "humerus", "lowerarm_" + S: S + "radius", "hand_" + S: S + "hand",
                  "thigh_" + S: S + "femur", "calf_" + S: S + "tibia", "foot_" + S: S + "foot", "ball_" + S: S + "toes"})
        D.update({"upperarm_" + S: bones[S + "humerus"]["dir"], "lowerarm_" + S: bones[S + "radius"]["dir"], "hand_" + S: bones[S + "hand"]["dir"],
                  "thigh_" + S: bones[S + "femur"]["dir"], "calf_" + S: bones[S + "tibia"]["dir"]})
        J.update({"ankle_" + S: S + "foot", "toe_" + S: S + "toes"})
    s.map, s.dirs, s.j = M, D, J
    s.leg = (bones["lfemur"]["len"] + bones["ltibia"]["len"]) * k
    return s


# ------------------------------------------------------------------ retarget
CHILD = {"upperarm": "lowerarm", "lowerarm": "hand", "hand": "middle_01", "thigh": "calf", "calf": "foot"}


def retarget(rig, src):
    """-> list of (local rotations dict, pelvis translation) on the rig, and the scale used"""
    align = {}
    for b, d in src.dirs.items():
        base, side = b.rsplit("_", 1)
        c = CHILD[base] + "_" + side
        align[b] = (rig.P[c] - rig.P[b]).normalized().rotation_difference(d)
    leg = (rig.P["calf_l"] - rig.P["thigh_l"]).length + (rig.P["foot_l"] - rig.P["calf_l"]).length
    k = leg / src.leg
    ankle_h = rig.P["foot_l"].y
    ys = sorted(min(P[src.j["ankle_l"]].y, P[src.j["ankle_r"]].y) for P in src.P)
    ground = ys[len(ys) // 20]
    frames = []
    hip_off = rig.P["pelvis"] - (rig.P["thigh_l"] + rig.P["thigh_r"]) / 2
    for G, P in zip(src.G, src.P):
        W, local = {}, {}
        for n in rig.names:
            p = rig.parent[n]
            sj = src.map.get(n)
            if sj is not None:
                W[n] = G[sj] @ align.get(n, I) @ rig.G[n]
                local[n] = (W[p].inverted() @ W[n]).normalized()
            else:
                local[n] = rig.q[n]
                W[n] = local[n] if p is None else W[p] @ local[n]
        h = P[src.j["hip"]]
        hips = V((h.x * k, ankle_h + (h.y - ground) * k, h.z * k))
        pelvis = hips + G[src.map["pelvis"]] @ hip_off
        par = rig.parent["pelvis"]
        frames.append([local, rig.G[par].inverted() @ (pelvis - rig.P[par])])
    return frames, k


def world(rig, fr):
    return rig.fk(fr[0], {"pelvis": fr[1]})


def set_pelvis_world(rig, fr, p):
    par = rig.parent["pelvis"]
    fr[1] = rig.G[par].inverted() @ (p - rig.P[par])


# ------------------------------------------------------------------ editing
def normalise(rig, frames, face=True, ref=None):
    """face +Z (mean hip heading) and start above the origin. ref: a standing frame of the same take,
    so sit/kneel clips cut from it share one origin (where the person stood)"""
    fwd, rest = V(), rig.G["pelvis"].inverted()
    for fr in ([ref] if ref else frames):
        G, _ = world(rig, fr)
        v = (G["pelvis"] @ rest) @ Z
        v.y = 0
        fwd += v.normalized()
    yaw = Q(Y, -math.atan2(fwd.x, fwd.z)) if face else I
    par = rig.parent["pelvis"]
    origin = None
    if ref:
        P = world(rig, ref)[1]
        origin = V((P["pelvis"].x, 0, P["pelvis"].z))
        origin = yaw.inverted() @ (yaw @ origin)
    for fr in frames:
        G, P = world(rig, fr)
        if origin is None:
            origin = V((P["pelvis"].x, 0, P["pelvis"].z))
        W = yaw @ G["pelvis"]
        fr[0]["pelvis"] = (G[par].inverted() @ W).normalized()
        set_pelvis_world(rig, fr, yaw @ (P["pelvis"] - origin))


def smooth(frames, r=1):
    """light temporal filter against marker jitter"""
    src = [dict(f[0]) for f in frames]
    n = len(frames)
    for i in range(n):
        for b in src[i]:
            a, c = src[max(0, i - r)][b].copy(), src[min(n - 1, i + r)][b].copy()
            a.make_compatible(src[i][b]); c.make_compatible(src[i][b])
            q = Q([a[k] * .25 + src[i][b][k] * .5 + c[k] * .25 for k in range(4)])
            frames[i][0][b] = q.normalized()


def feature(rig, fr):
    _, P = world(rig, fr)
    o = P["pelvis"]
    pts = [P[n] - o for n in ("foot_l", "foot_r", "hand_l", "hand_r", "head", "calf_l", "calf_r")]
    return pts, o


def find_cycle(rig, frames, lo, hi, direction=None, moving=True):
    """best (i, j): pose and velocity at j match i; for locomotion, straight travel along `direction`"""
    F = [feature(rig, f) for f in frames]
    n = len(F)
    head = []
    for fr in frames:
        G, _ = world(rig, fr)
        v = (G["pelvis"] @ rig.G["pelvis"].inverted()) @ Z
        head.append(math.atan2(v.x, v.z))
    wrap = lambda a: (a + math.pi) % (2 * math.pi) - math.pi
    best = (1e9, 0, lo)
    for i in range(0, n - lo - 2):
        for j in range(i + lo, min(n - 1, i + hi + 1)):
            cost = 0
            for di in (0, 1):
                cost += sum((a - b).length for a, b in zip(F[i + di][0], F[j + di][0]))
            cost += 3 * abs(F[i][1].y - F[j][1].y)
            if cost >= best[0]:
                continue
            cost += .8 * abs(wrap(head[j] - head[i]))
            if moving:
                v = F[j][1] - F[i][1]
                v.y = 0
                mid = F[(i + j) // 2][1] - F[i][1]
                mid.y = 0
                cost += 3 * (mid - v * ((i + j) // 2 - i) / (j - i)).length  # travel must be a straight line
                if v.length / ((j - i) / FPS) < .25:
                    continue
                if direction:
                    local = Q(Y, -head[i]) @ v.normalized()
                    cost += 2.5 * (1 - local.dot(V(direction)))
            if cost < best[0]:
                best = (cost, i, j)
    return best


def make_loop(rig, frames, moving, anchored=False):
    """drift-correct so last frame == first; strips constant travel. returns velocity (m/s)"""
    n = len(frames) - 1
    P = [world(rig, f)[1]["pelvis"] for f in frames]
    vel = V((P[n].x - P[0].x, 0, P[n].z - P[0].z)) if moving else V()
    for b in frames[0][0]:
        a, z = frames[0][0][b].copy(), frames[n][0][b].copy()
        z.make_compatible(a)
        d = a @ z.inverted()
        if d.w < 0:
            d.negate()
        for t in range(n + 1):
            frames[t][0][b] = (I.slerp(d, t / n) @ frames[t][0][b]).normalized()
    fix = P[0] - (P[n] - vel)
    for t in range(n + 1):
        p = P[t] - vel * (t / n) + fix * (t / n)
        still = not moving and not anchored
        set_pelvis_world(rig, frames[t], V((p.x - (P[0].x if still else 0), p.y, p.z - (P[0].z if still else 0))))
    if moving:  # centre the body over the origin
        P = [world(rig, f)[1]["pelvis"] for f in frames]
        c = sum(P, V()) / len(P)
        for t in range(n + 1):
            set_pelvis_world(rig, frames[t], P[t] - V((c.x, 0, c.z)))
    return vel / (n / FPS)


def two_bone(rig, fr, upper, lower, end, target):
    """move `end` to target keeping the bend plane; keeps end's world rotation"""
    G, P = world(rig, fr)
    a, b, c = P[upper], P[lower], P[end]
    l1, l2 = (b - a).length, (c - b).length
    d = max(abs(l1 - l2) + 1e-3, min((target - a).length, (l1 + l2) * .999))
    axis = (b - a).cross(c - b)
    if axis.length < 1e-5:
        axis = G[upper] @ X
    axis.normalize()
    cur = (a - b).angle(c - b)
    want = math.acos(max(-1, min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2))))
    bend = Q(axis, cur - want)
    c2 = b + bend @ (c - b)
    swing = (c2 - a).rotation_difference(target - a)
    Wu = swing @ G[upper]
    Wl = swing @ bend @ G[lower]
    fr[0][upper] = (G[rig.parent[upper]].inverted() @ Wu).normalized()
    fr[0][lower] = (Wu.inverted() @ Wl).normalized()
    fr[0][end] = (Wl.inverted() @ G[end]).normalized()


def plant_feet(rig, frames, travel, loop, speed, speed_max=.3, height=.07):
    """find planted frames per foot, pin them (planted feet move at exactly -vel in place). returns contact mask"""
    n = len(frames) - (1 if loop else 0)
    rest_a, rest_b = rig.P["foot_l"].y, rig.P["ball_l"].y
    W = [world(rig, f)[1] for f in frames[:n]]
    masks = {}
    for S in "lr":
        A = [w["foot_" + S].copy() for w in W]
        B = [w["ball_" + S].copy() for w in W]
        def ball(t):  # world position with travel restored, t may run past the clip
            return B[t % n] + travel(t)
        low = [min(A[t].y - rest_a, B[t].y - rest_b) for t in range(n)]
        floor = sorted(low)[n // 20]
        contact = []
        for t in range(n):
            a, b = (t - 1, t + 1) if loop else (max(0, t - 1), min(n - 1, t + 1))
            dv = ball(b) - ball(a)
            dv.y = 0
            v = dv.length / max(1, b - a) * FPS
            contact.append(v < speed_max + .25 * speed and low[t] - floor < height)
        for t in range(n):  # close one-frame holes
            if not contact[t] and contact[(t - 1) % n] and contact[(t + 1) % n]:
                contact[t] = True
        spans, seen = [], [False] * n
        starts = [t for t in range(n) if contact[t] and not (contact[(t - 1) % n] and (loop or t > 0))] or ([0] if all(contact) else [])
        for s0 in starts:
            span = [s0]
            while len(span) < n and contact[(span[-1] + 1) % n] and (loop or span[-1] + 1 < n):
                span.append(span[-1] + 1)
            if len(span) >= 3:
                spans.append(span)
        offs = [V() for _ in range(n)]
        weight = [0.0] * n
        for span in spans:
            c = sum((ball(t) for t in span), V()) / len(span)
            def off(t):
                o = c - ball(t)
                o.y = -min(A[t % n].y - rest_a, B[t % n].y - rest_b)  # sole exactly on the floor
                return o
            for t in span:
                offs[t % n] = off(t); weight[t % n] = 1.0
            R = 4
            for e, step in ((span[0], -1), (span[-1], 1)):
                base = off(e)
                for r in range(1, R + 1):
                    u = e + step * r
                    if not loop and not 0 <= u < n:
                        break
                    w = 1 - r / (R + 1)
                    w = w * w * (3 - 2 * w)
                    if w > weight[u % n]:
                        offs[u % n] = base * w; weight[u % n] = w
        for t in range(n):
            low_t = min(A[t].y + offs[t].y - rest_a, B[t].y + offs[t].y - rest_b)
            if low_t < 0:
                offs[t].y -= low_t
            if offs[t].length > 1e-4:
                two_bone(rig, frames[t], "thigh_" + S, "calf_" + S, "foot_" + S, A[t] + offs[t])
        masks[S] = [weight[t] == 1.0 for t in range(n)]
    if loop:
        frames[n] = [dict(frames[0][0]), frames[0][1].copy()]
    return masks


def reach_guard(rig, frames):
    """lower the pelvis where a planted leg would have to over-extend"""
    pass


FINGERS = ("index", "middle", "ring", "pinky")


def fingers(rig, frames, left, right):
    """curl 0 = the rig's open rest, 1 = fist; flexion is local +X on these bones"""
    for S, c in (("l", left), ("r", right)):
        for fr in frames:
            for k, f in enumerate(FINGERS):
                for i, a in enumerate((55, 70, 45)):
                    b = "%s_%02d_%s" % (f, i + 1, S)
                    fr[0][b] = rig.q[b] @ Q(X, math.radians(a * c * (1 + .08 * k)))
            for i, a in enumerate((8, 25, 40)):
                b = "thumb_%02d_%s" % (i + 1, S)
                fr[0][b] = rig.q[b] @ Q(X, math.radians(a * c))


def clear_arms(rig, frames, radius):
    """swing an upper arm out if elbow or wrist goes inside the torso (a coat is thicker than a mocap suit)"""
    worst = 0
    for S, side in (("l", 1), ("r", -1)):
        push = []
        for fr in frames:
            G, P = world(rig, fr)
            a, b = P["pelvis"] - V((0, .3, 0)), P["spine_03"] + (P["neck_01"] - P["spine_03"]) * .5
            need = 0.0
            tip = P["hand_" + S] + (P["middle_01_" + S] - P["hand_" + S]) * .7
            for p, rad in ((P["lowerarm_" + S], radius), (P["hand_" + S], radius + .04), (tip, radius + .04)):
                t = max(0, min(1, (p - a).dot(b - a) / (b - a).length_squared))
                if 0 < t:
                    c = a + (b - a) * t
                    lat = G["spine_03"] @ rig.G["spine_03"].inverted() @ (X * side)
                    d = p - c
                    front = d - lat * d.dot(lat)
                    if front.length < rad:  # only what is beside the body, not held in front of it
                        short = math.sqrt(rad ** 2 - front.length ** 2) - d.dot(lat)
                        if d.dot(lat) > -.05 and short > 0:
                            need = max(need, short / max(.2, (p - P["upperarm_" + S]).length))
            push.append(min(need, .5))
        n = len(push)
        sm = [max(push[max(0, i - 3):i + 4]) for i in range(n)]
        sm = [sum(sm[max(0, i - 3):i + 4]) / len(sm[max(0, i - 3):i + 4]) for i in range(n)]
        for fr, ang in zip(frames, sm):
            if ang < .002:
                continue
            G, P = world(rig, fr)
            fwd = G["spine_03"] @ rig.G["spine_03"].inverted() @ Z
            W = Q(fwd, ang * side) @ G["upperarm_" + S]
            fr[0]["upperarm_" + S] = (G["clavicle_" + S].inverted() @ W).normalized()
        worst = max(worst, max(sm))
    return worst


# ------------------------------------------------------------------ output
def write_glb(path, rig, frames, extras):
    idx = {n: i for i, n in enumerate(rig.names)}
    nodes = []
    for n in rig.names:
        q = rig.q[n]
        nd = {"name": n, "translation": list(rig.t[n]), "rotation": [q.x, q.y, q.z, q.w]}
        kids = [idx[c] for c in rig.names if rig.parent[c] == n]
        if kids:
            nd["children"] = kids
        nodes.append(nd)
    blob, views, acc = bytearray(), [], []
    def add(floats, typ, count, mm=None):
        while len(blob) % 4:
            blob.append(0)
        data = struct.pack("<%df" % len(floats), *floats)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data)})
        blob.extend(data)
        a = {"bufferView": len(views) - 1, "componentType": 5126, "count": count, "type": typ}
        if mm:
            a["min"], a["max"] = mm
        acc.append(a)
        return len(acc) - 1
    n = len(frames)
    times = [i / FPS for i in range(n)]
    ti = add(times, "SCALAR", n, ([0.0], [struct.unpack("<f", struct.pack("<f", times[-1]))[0]]))
    one = add([0.0], "SCALAR", 1, ([0.0], [0.0]))
    samplers, channels = [], []
    def channel(node, path_, inp, out):
        samplers.append({"input": inp, "output": out, "interpolation": "LINEAR"})
        channels.append({"sampler": len(samplers) - 1, "target": {"node": idx[node], "path": path_}})
    for b in rig.names:
        if b in ("Root", "Human.rig") or b.startswith("eye_"):
            continue
        qs, prev = [], None
        for fr in frames:
            q = fr[0][b].copy()
            if prev:
                q.make_compatible(prev)
            prev = q
            qs.append(q)
        if all(q.rotation_difference(qs[0]).angle < .002 for q in qs):
            q = qs[0]
            channel(b, "rotation", one, add([q.x, q.y, q.z, q.w], "VEC4", 1))
        else:
            channel(b, "rotation", ti, add([c for q in qs for c in (q.x, q.y, q.z, q.w)], "VEC4", n))
    channel("pelvis", "translation", ti, add([c for fr in frames for c in fr[1]], "VEC3", n))
    j = {"asset": {"version": "2.0", "generator": "kit/motion", "extras": extras}, "scene": 0,
         "scenes": [{"nodes": [idx[x] for x in rig.names if rig.parent[x] is None]}], "nodes": nodes,
         "animations": [{"name": extras["name"], "samplers": samplers, "channels": channels}],
         "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}
    save_glb(path, j, blob)


def save_glb(path, j, blob):
    js = json.dumps(j, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    blob = bytes(blob) + b"\0" * (-len(blob) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(blob)))
        f.write(struct.pack("<I4s", len(js), b"JSON") + js)
        f.write(struct.pack("<I4s", len(blob), b"BIN\0") + blob)


# ------------------------------------------------------------------ build
_up = {}


def upright(root, cuts):
    if not _up:
        a = int(cuts["Neutral"]["ID_START"])
        src = bvh(root + "/src/x100/100STYLE/Neutral/Neutral_ID.bvh", a, a + 600)
        for j in ("Hips", "Chest", "Chest2", "Chest3", "Chest4", "Neck", "Head"):
            _up[j] = sum(pitch(G, j, "Hips") for G in src.G) / len(src.G)
        print("UPRIGHT", {k: round(math.degrees(v), 1) for k, v in _up.items()})
    return _up


def build(rig, root, name, c):
    if "bvh" in c:
        style, kind = c["bvh"]
        import csv
        cuts = {r["STYLE_NAME"]: r for r in csv.DictReader(open(root + "/src/x100/100STYLE/Frame_Cuts.csv"))}
        a, b = int(cuts[style][kind + "_START"]), int(cuts[style][kind + "_STOP"])
        if "sec" in c:
            a, b = a + int(c["sec"][0] * 60), a + int(c["sec"][1] * 60)
        src = bvh("%s/src/x100/100STYLE/%s/%s_%s.bvh" % (root, style, style, kind), a, b, upright(root, cuts))
    else:
        trial, t0, t1 = c["cmu"]
        sub = trial.split("_")[0]
        base = "%s/src/cmu/all_asfamc/subjects/%s/" % (root, sub)
        src = cmu(base + sub + ".asf", base + trial + ".amc", t0, t1)
    frames, k = retarget(rig, src)
    smooth(frames)
    loop, moving = c.get("loop", False), c.get("move") is not None
    info = {"name": name, "loop": loop}
    if c.get("stop"):
        P = [world(rig, f)[1]["pelvis"] for f in frames]
        sp = [math.hypot(P[min(i + 3, len(P) - 1)].x - P[max(i - 3, 0)].x, P[min(i + 3, len(P) - 1)].z - P[max(i - 3, 0)].z) * FPS / 6 for i in range(len(P))]
        n0 = int(c["stop"] * FPS)
        i = max(range(len(P) - n0), key=lambda i: sum(sp[i:i + 10]) / 10 - 4 * max(sp[i + n0 - 12:i + n0])
                - 2 * (abs((P[i + n0 // 3] - P[i]).normalized().dot((P[i + n0 * 2 // 3] - P[i + n0 // 3]).normalized()) - 1)))
        info["cut"] = [i, i + n0]
        frames = frames[i:i + n0 + 1]
    if loop:
        lo, hi = (int(x * FPS) for x in c["len"])
        cost, i, j = find_cycle(rig, frames, lo, hi, c.get("move"), moving)
        info["cost"] = round(cost, 2)
        info["cut"] = [i, j]
        frames = frames[i:j + 1]
    ref = None
    if "ref" in c:
        trial, sec = c["cmu"][0], c["ref"]
        sub = trial.split("_")[0]
        base = "%s/src/cmu/all_asfamc/subjects/%s/" % (root, sub)
        ref = retarget(rig, cmu(base + sub + ".asf", base + trial + ".amc", sec, sec + .1))[0][0]
    normalise(rig, frames, c.get("face", True), ref)
    info["speed"], info["dir"] = 0, [0, 0, 1]
    vel = V()
    if loop:
        vel = make_loop(rig, frames, moving, ref is not None)
        if moving:
            # travel exactly along the axis; the chest keeps facing where it did
            want = V(c["move"])
            a = math.atan2(want.x, want.z) - math.atan2(vel.x, vel.z)
            a = (a + math.pi) % (2 * math.pi) - math.pi
            yaw = Q(Y, a)
            par = rig.parent["pelvis"]
            for fr in frames:
                G, P = world(rig, fr)
                p = yaw @ P["pelvis"]
                spine = [G[b] for b in ("spine_01", "spine_02", "spine_03")]
                Wp = yaw @ G["pelvis"]
                fr[0]["pelvis"] = (G[par].inverted() @ Wp).normalized()
                set_pelvis_world(rig, fr, p)
                up = Wp
                for k, b in enumerate(("spine_01", "spine_02", "spine_03")):
                    W = Q(Y, a * (1 - (k + 1) / 3)) @ spine[k]
                    fr[0][b] = (up.inverted() @ W).normalized()
                    up = W
            vel = yaw @ vel
            info["speed"] = round(vel.length, 3)
            info["dir"] = [round(x, 3) for x in vel.normalized()]
    if "cmu" in c and c.get("plant", True):  # lowest foot on the floor (capture drifts a few cm)
        lift = []
        for fr in frames:
            P = world(rig, fr)[1]
            lift.append(min(min(P["foot_" + S].y - rig.P["foot_l"].y, P["ball_" + S].y - rig.P["ball_l"].y) for S in "lr"))
        for i, fr in enumerate(frames):
            near = lift[max(0, i - 4):i + 5]
            set_pelvis_world(rig, fr, world(rig, fr)[1]["pelvis"] - V((0, sum(near) / len(near), 0)))
    if c.get("stand_ground"):  # falls land on a mat: put the standing start on the floor, keep the lying end
        y = [world(rig, fr)[1]["pelvis"].y for fr in frames]
        P = world(rig, frames[0])[1]
        lift = min(P["foot_" + S].y for S in "lr") - rig.P["foot_l"].y
        for i, fr in enumerate(frames):
            w = max(0.0, min(1.0, (y[i] - y[-1]) / (y[0] - y[-1])))
            set_pelvis_world(rig, fr, world(rig, fr)[1]["pelvis"] - V((0, lift * w, 0)))
    path = None
    if c.get("stop"):  # one shot with travel: play in place, the path goes in the extras
        P = [world(rig, f)[1]["pelvis"] for f in frames]
        path = [V((p.x - P[0].x, 0, p.z - P[0].z)) for p in P]
        for fr, p, o in zip(frames, P, path):
            set_pelvis_world(rig, fr, p - o)
        info["travel"] = [round(o.z, 3) for o in path]
        info["speed"] = round((path[9] - path[0]).length / (9 / FPS), 2)
    if c.get("level"):  # eyes on the way ahead, not on the floor
        down = []
        for fr in frames:
            G, _ = world(rig, fr)
            f = (G["head"] @ rig.G["head"].inverted()) @ Z
            down.append(math.atan2(-f.y, math.hypot(f.x, f.z)))
        a = sum(down) / len(down) - c.get("level_to", .08)
        for fr in frames:
            for b, share in (("neck_01", .4), ("head", .6)):
                G, _ = world(rig, fr)
                axis = (G[b] @ rig.G[b].inverted()) @ X
                axis.y = 0
                W = Q(axis.normalized(), -a * share) @ G[b]
                fr[0][b] = (G[rig.parent[b]].inverted() @ W).normalized()
    if c.get("arms") is not None:  # keep only part of the arm gesture, the rest hangs as in neutral standing
        hang = retarget(rig, bvh(root + "/src/x100/100STYLE/Neutral/Neutral_ID.bvh", 700, 702, upright(root, None)))[0][0][0]
        for fr in frames:
            for b in fr[0]:
                if b.startswith(("clavicle", "upperarm", "lowerarm", "hand")):
                    fr[0][b] = hang[b].slerp(fr[0][b], c["arms"]).normalized()
    if "arms_from" in c:  # arms held as in a captured moment, the rest of the body from this clip
        trial, sec = c["arms_from"]
        sub = trial.split("_")[0]
        base = "%s/src/cmu/all_asfamc/subjects/%s/" % (root, sub)
        pose = retarget(rig, cmu(base + sub + ".asf", base + trial + ".amc", sec, sec + .1))[0][0][0]
        for fr in frames:
            for b in fr[0]:
                if b.startswith(("clavicle", "upperarm", "lowerarm", "hand")):
                    fr[0][b] = fr[0][b].slerp(pose[b], .92).normalized()
            fr[0]["spine_02"] = fr[0]["spine_02"] @ Q(X, -.06)
    fingers(rig, frames, *c.get("curl", (.28, .28)))
    if c.get("torso", .21):
        info["arm_push_deg"] = round(math.degrees(clear_arms(rig, frames, c.get("torso", .21))), 1)
    if "sway" in c:  # the captured idles barely move: add a slow weight shift and breathing (plant_feet keeps feet still)
        shift, roll, breath = c["sway"]  # metres, degrees of hip tilt, degrees of chest rise
        n = len(frames) - 1
        breaths = max(1, round(n / FPS * .27))
        for i, fr in enumerate(frames):
            w = math.tanh(2.5 * math.sin(2 * math.pi * i / n)) / math.tanh(2.5)
            air = math.radians(breath) * math.sin(2 * math.pi * breaths * i / n)
            G, P = world(rig, fr)
            hips = Q(Z, math.radians(roll) * w) @ G["pelvis"]
            fr[0]["pelvis"] = (G[rig.parent["pelvis"]].inverted() @ hips).normalized()
            for b in ("thigh_l", "thigh_r"):  # legs keep their direction, only the hip joints move
                fr[0][b] = (hips.inverted() @ G[b]).normalized()
            fr[0]["spine_01"] = (hips.inverted() @ Q(Z, -math.radians(roll) * .25 * w) @ G["spine_01"]).normalized()
            fr[0]["spine_03"] = fr[0]["spine_03"] @ Q(X, -air)
            fr[0]["neck_01"] = fr[0]["neck_01"] @ Q(X, air * .7)
            for b, side in (("clavicle_l", 1), ("clavicle_r", -1)):
                G2 = world(rig, fr)[0]
                fr[0][b] = (G2[rig.parent[b]].inverted() @ Q(Z, side * air * .8) @ G2[b]).normalized()
            set_pelvis_world(rig, fr, P["pelvis"] + V((shift * w, -.006 - .004 * abs(w), 0)))
    for side, target in c.get("ik", {}).items():
        for fr in frames:
            two_bone(rig, fr, "upperarm_" + side, "lowerarm_" + side, "hand_" + side, V(target))
    if c.get("plant", True):
        travel = (lambda t: path[t]) if path else (lambda t: vel * (t / FPS))
        masks = plant_feet(rig, frames, travel, loop, vel.length)
        # residual slide of planted frames, cm per frame
        W = [world(rig, f)[1] for f in frames]
        worst, total = 0, 0
        for S, m in masks.items():
            for t in range(len(m) - 1):
                if m[t] and m[t + 1]:
                    d = W[t + 1]["ball_" + S] - W[t]["ball_" + S] + travel(t + 1) - travel(t)
                    d.y = 0
                    worst = max(worst, d.length)
            total += sum(m)
        info["slide_cm"] = round(worst * 100, 2)
        info["planted"] = round(total / max(1, 2 * len(frames)), 2)
    info["duration"] = round((len(frames) - 1) / FPS, 3)
    write_glb("%s/out/%s.glb" % (root, name), rig, frames, info)
    return info


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:]
    root = args[0]
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from clips import CLIPS
    rig = Rig(root + "/rig.glb")
    os.makedirs(root + "/out", exist_ok=True)
    for name, c in CLIPS.items():
        if len(args) > 1 and name not in args[1:]:
            continue
        try:
            info = build(rig, root, name, c)
            print("CLIP", json.dumps(info), flush=True)
            json.dump(info, open("%s/out/%s.json" % (root, name), "w"))
        except Exception as e:
            import traceback; traceback.print_exc()
            print("FAIL", name, e, flush=True)
