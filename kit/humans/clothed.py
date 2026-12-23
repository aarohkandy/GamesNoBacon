# exec'd by humans.py: the dressed characters
def boot_shafts(rig, base, outfit, shoes, t0, mat):
    rows = [(t0, .011), (t0 + .02, .007), (.72, .007), (.9, .006), (1.04, .01)]
    return [limb_tube("boot_shaft_" + s, [outfit, base], rig, "calf_" + s, rows, mat, reach=.13, n=16) for s in "lr"]

def coat(rig, base, outfit, shoes, tag, spec):
    """raise the outfit jacket into a coat: matching cloth on the jacket, skirt, collar, belt, buttons, boots"""
    c = spec["coat"]
    B = rig.data.bones
    nimg = None
    for n in outfit.data.materials[0].node_tree.nodes:
        if n.type == "TEX_IMAGE" and n.image.colorspace_settings.name == "Non-Color":
            nimg = n.image
    plain = cloth_mat(c["kind"] + "_" + tag, c["color"], rough=c["rough"], scale=c.get("weave", 2), seed=31)
    colour = [n.image for n in plain.node_tree.nodes if n.type == "TEX_IMAGE" and n.image.colorspace_settings.name != "Non-Color"][0]
    sheen = next(n.image for n in plain.node_tree.nodes if n.type == "TEX_IMAGE" and n.image.name.endswith("_r.jpg"))
    outfit.data.materials[0] = material(c["kind"] + "_sleeves_" + tag, colour, rough=c["rough"], normal=nimg, double=True, rough_img=sheen)
    waist = B["spine_01"].head_local.z + .06
    knee = B["calf_l"].head_local.z
    hem = knee + c["hem"]
    rig["coat"] = 0 if not rig.get("film") else .11 if c["hem"] < .2 else .08  # how far hanging arms stand out
    sk, _ = skirt("coat_skirt", [outfit, base], rig, waist + .03, hem, c["flare"], c.get("gap", .07), plain, pad=c.get("pad", .024))
    trim = cloth_mat("trim_" + tag, c.get("trim", (.07, .055, .045)), rough=.42, scale=3, seed=41)
    out = [sk]
    if c.get("belt"):
        out.append(band("coat_belt", [outfit, base], rig, waist, .05, trim, pad=c.get("pad", .024) + .004))
        out.append(new_obj("belt_buckle", *_buckle([outfit, base], waist, c.get("pad", .024) + .012), rig))
        set_mat(out[-1], material("brass_" + tag, color=(.55, .42, .2), rough=.35, metal=1.0, double=True))
        for i, w in enumerate(nearest_weights(outfit, [v.co for v in out[-1].data.vertices])):
            for b, val in w.items():
                (out[-1].vertex_groups.get(b) or out[-1].vertex_groups.new(name=b)).add([i], val, "REPLACE")
    if c.get("collar"):
        out.append(limb_tube("coat_collar", [outfit, base], rig, "neck_01", [(-.12, .016), (.12, .012), (.42, .022), (.46, .016), (.3, .006)], plain, reach=.09))
    if c.get("buttons"):
        bm = material("button_" + tag, color=c["buttons"], rough=.3, metal=.9)
        bvh = surface(outfit)[0]
        k = 0
        for x in c.get("button_x", (-.055, .055)):
            for j in range(c.get("button_n", 4)):
                z = waist + .06 + j * .085
                hit = bvh.ray_cast(V((x, -1, z)), V((0, 1, 0)))
                if hit[0] is not None:
                    out.append(button(f"button_{k}", rig, hit[0] + V((0, -.004, 0)), bm, outfit, .013))
                    k += 1
        out = out[:len(out) - k] + [_join(out[len(out) - k:], "coat_buttons")] if k else out
    boots = [n for n in shoes.data.materials][0]
    out += boot_shafts(rig, base, outfit, shoes, c.get("boot_t", .5), boots)
    return out

def _join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = objs[0].data.name = name
    return objs[0]

def _buckle(srcs, z, pad):
    y = min(float(co_of(o)[(np.abs(co_of(o)[:, 2] - z) < .03) & (np.abs(co_of(o)[:, 0]) < .05)][:, 1].min()) for o in srcs[:1]) - pad + .004
    v = []
    for sx, sz in ((.032, .03), (.02, .018)):
        v += [(-sx, y, z - sz), (sx, y, z - sz), (sx, y, z + sz), (-sx, y, z + sz)]
    return v, [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)]

def greatcoat(rig, base, outfit, shoes, tag, spec):
    out = coat(rig, base, outfit, shoes, tag, spec)
    hw = group_weights(base, lambda n: n == "head")
    hair = ASSETS["hair"][0] if "hair" in ASSETS else None
    wool = cloth_mat("cap_wool_" + tag, spec["coat"]["color"], rough=.9, seed=51)
    out += cap(rig, co_of(base)[hw > .5], hair, spec["_eye"][2] + .018,
               wool, cloth_mat("cap_band_" + tag, spec.get("cap_band", (.2, .06, .05)), rough=.7, seed=52),
               material("cap_visor_" + tag, color=(.035, .03, .03), rough=.18, double=True),
               material("brass_" + tag, color=(.55, .42, .2), rough=.35, metal=1.0, double=True))
    return out

def workwear(rig, base, outfit, shoes, tag, spec):
    boots = shoes.data.materials[0]
    out = boot_shafts(rig, base, outfit, shoes, .6, boots)
    tape = material("tape_reflective_" + tag, color=(.62, .64, .62), rough=.28, metal=.35, double=True)
    for s in "lr":
        for part, bone, t, tg in (("arm", "upperarm_", .62, [outfit, base]), ("wrist", "lowerarm_", .66, [outfit, base]), ("shin", "calf_", .46, [outfit, base] + [o for o in out if o.name.endswith(s)])):
            out.append(limb_tube(f"tape_{part}_{s}", tg, rig, bone + s, [(t - .075, .006), (t + .075, .006)] if part != "shin" else [(t - .06, .008), (t + .06, .008)], tape, reach=.12, n=16))
    B = rig.data.bones
    z = B["spine_03"].head_local.z + .02
    out.append(band("tape_chest", [outfit, base], rig, z, .045, tape, pad=.006))
    out.append(band("tape_waist", [outfit, base], rig, B["spine_01"].head_local.z + .03, .045, tape, pad=.006))
    return out

def mara(rig, base, outfit, shoes, tag, spec):
    return coat(rig, base, outfit, shoes, tag, spec)

def sil(rig, base, outfit, shoes, tag, spec):
    out = coat(rig, base, outfit, shoes, tag, spec)
    knit = cloth_mat("knit_" + tag, (.62, .55, .43), rough=.95, scale=5, wrinkle=.3, seed=61)
    zn = rig.data.bones["neck_01"].head_local.z
    out.append(limb_tube("jumper_collar", [base], rig, "neck_01", [(-.25, .012), (.05, .007), (.36, .006), (.40, .011), (.46, .003)], knit, reach=.09))
    # the jumper shows in the coat's open front
    z = co_of(base)
    torso = (group_weights(base, ARM) < .1) & (z[:, 2] > rig.data.bones["spine_02"].head_local.z) & (z[:, 2] < zn + .02) & (z[:, 1] < 0) & (np.abs(z[:, 0]) < .1)
    if torso.any():
        out.append(shell("jumper", base, torso, .007, rig))
        set_mat(out[-1], knit)
    return out

def teo(rig, base, outfit, shoes, tag, spec):
    """boiler suit: the outfit, long sleeves shelled off the arms, leather belt, stand collar"""
    cloth = cloth_mat("collar_" + tag, spec["colors"][0], rough=.85, scale=3, wrinkle=1.4, seed=71)
    # shirt, sleeves and collar in one cloth; the outfit's white tee tinted two shades off the sleeves
    shirt = [n.image for n in outfit.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and n.image.colorspace_settings.name == "Non-Color"]
    colour, rough = [n.image for n in cloth.node_tree.nodes if n.type == "TEX_IMAGE"][0], [n.image for n in cloth.node_tree.nodes if n.type == "TEX_IMAGE" and n.image.name.endswith("_r.jpg")]
    outfit.data.materials[0] = material("jacket_suit_" + tag, colour, rough=.85, normal=shirt[0] if shirt else None, double=True, rough_img=rough[0] if rough else None)
    co = co_of(base)
    keep = group_weights(base, lambda n: n.startswith(("upperarm", "lowerarm"))) > .45
    for s in "lr":
        a = np.array(rig.data.bones["lowerarm_" + s].head_local)
        d = np.array(rig.data.bones["lowerarm_" + s].tail_local) - a
        t = (co - a) @ d / (d @ d)
        keep &= ~((t > .93) & (np.sign(co[:, 0]) == np.sign(a[0])))
    sleeves = shell("suit_sleeves", base, keep, .007, rig, smooth=2)
    set_mat(sleeves, cloth)
    delete_verts(base, keep & (group_weights(base, HAND) < .01))
    belt = material("belt_" + tag, color=(.13, .085, .055), rough=.5, double=True)
    return [sleeves, band("suit_belt", [outfit, base], rig, rig.data.bones["spine_01"].head_local.z + .05, .045, belt, pad=.008),
            limb_tube("suit_collar", [outfit, base], rig, "neck_01", [(-.34, .02), (-.1, .011), (.08, .007), (.28, .013), (.31, .007)], cloth, reach=.09)]

def pencil(rig, base, spec):
    """red carpenter's pencil behind her right ear (-X), point forward and down"""
    _, ey, ez = spec["_eye"]
    bvhs = [surface(o)[0] for o in [base] + ([ASSETS["hair"][0]] if "hair" in ASSETS else [])]
    def side(y, z):
        hits = [h.ray_cast(V((-.3, y, z)), V((1, 0, 0)))[0] for h in bvhs]
        return min(p.x for p in hits if p is not None) - .004
    # back end rests above and behind the ear, the point runs to the temple
    ya, za, yb, zb = ey + .115, ez + .032, ey + .02, ez + .018
    a = V((side(ya, za) - .002, ya, za))
    b = V((side(yb, zb), yb, zb))
    ax = (b - a).normalized()
    u = ax.orthogonal().normalized()
    w = ax.cross(u)
    def rod(name, p0, p1, r0, r1, mat):
        v, f = [], []
        for p, r in ((p0, r0), (p1, r1)):
            for i in range(6):
                t = i / 6 * 2 * math.pi
                v.append(p + (u * math.cos(t) * 1.45 + w * math.sin(t)) * r)
        for i in range(6):
            f.append((i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i))
        f += [tuple(range(5, -1, -1)), tuple(range(6, 12))]
        o = new_obj(name, v, f, rig, weights=[{"head": 1.0}] * 12)
        for p in o.data.polygons:
            p.use_smooth = False
        set_mat(o, mat)
        return o
    red = material("pencil_red", color=(.72, .07, .05), rough=.35, double=True)
    wood = material("pencil_wood", color=(.74, .56, .36), rough=.7, double=True)
    lead = material("pencil_lead", color=(.12, .12, .13), rough=.4, metal=.5, double=True)
    tip = a + (b - a) * .86
    return [rod("pencil_body", a, tip, .0036, .0036, red), rod("pencil_wood", tip, tip + ax * .014, .0036, .0012, wood), rod("pencil_lead", tip + ax * .014, tip + ax * .019, .0012, .0002, lead)]

def oda(rig, base, outfit, shoes, tag, spec):
    return coat(rig, base, outfit, shoes, tag, spec) + pencil(rig, base, spec)

WOOL = M(kind="wool", color=(.20, .22, .24), rough=.92, hem=-.14, flare=.1, belt=True, buttons=(.55, .42, .2), collar=.05, boot_t=.45)
CLOSE = M(film=True, budget=30000, teeth_tris=99999, outfit_tris=9000, hair_tris=7000, eye_tris=1100, shoe_tris=1200, lashes="eyelashes02")

SPECS.update({
    "coat_male": M(macro=MALE, skin="middleage_caucasian_male", hair="short02", hair_color=(.16, .11, .07), outfit="male_elegantsuit01", colors=((.2, .22, .24), (.12, .12, .13)), eyes="grey", coat=WOOL, garments=greatcoat),
    "coat_female": M(macro=FEMALE, skin="middleage_caucasian_female", hair="braid01", hair_color=(.14, .09, .06), outfit="male_elegantsuit01", colors=((.2, .22, .24), (.12, .12, .13)), eyes="brownlight", coat=WOOL, garments=greatcoat),
    "work_male": M(macro=MALE, skin="middleage_caucasian_male", hair="short04", outfit="male_casualsuit05", colors=((.11, .12, .14), (.09, .09, .1)), boot_color=(.06, .05, .045), garments=workwear),
    "work_female": M(macro=FEMALE, skin="young_caucasian_female", hair="ponytail01", outfit="male_casualsuit05", colors=((.11, .12, .14), (.09, .09, .1)), boot_color=(.06, .05, .045), garments=workwear),
    "mara": M(macro=M(gender=0.0, age=.6, muscle=.5, weight=.42, height=.55, cupsize=.45, proportions=.8, race=M(caucasian=.85, asian=.15, african=0.0)),
              skin="young_caucasian_female", skin_rough=.46, hair="bob02", hair_color=(.05, .042, .04), hair_rough=.36, hair_lift=.0012, part_hair=True, eyes="grey",
              outfit="male_casualsuit05", colors=((.5, .38, .08), (.08, .085, .1)), boot_color=(.05, .04, .035),
              coat=M(kind="oilskin", color=(.66, .47, .11), collar=.05, rough=.63, weave=3, hem=.01, flare=.035, belt=True, buttons=(.1, .08, .05), button_x=(.03,), trim=(.36, .25, .07), boot_t=.55),
              garments=mara, **CLOSE),
    "sil": M(macro=M(gender=0.0, age=.61, muscle=.58, weight=.52, height=.6, cupsize=.45, proportions=.6, race=M(caucasian=1.0, asian=0.0, african=0.0)),
             skin="young_caucasian_female2", freckles=True, skin_rough=.55, hair="short02", hair_color=(.21, .10, .065), eyes="green",
             outfit="male_casualsuit05", colors=((.1, .17, .12), (.09, .085, .08)), boot_color=(.13, .08, .045),
             coat=M(kind="waxed", color=(.11, .19, .13), rough=.68, hem=.17, flare=.05, gap=.2, buttons=(.3, .22, .1), button_x=(.085,), trim=(.2, .13, .07), boot_t=.55),
             garments=sil, **CLOSE),
})
CAST = M(caucasian=.85, asian=.15, african=0.0)  # Mara and Teo share it
SPECS.update({
    "teo": M(macro=M(gender=1.0, age=.52, muscle=.56, weight=.45, height=.6, proportions=.75, race=CAST),
             skin="young_caucasian_male", skin_rough=.5, hair="short04", hair_color=(.05, .042, .04), hair_rough=.4, eyes="grey", brows="eyebrow001",
             outfit="male_worksuit01", colors=((.5, .07, .05), (.46, .065, .048)), boot_color=(.06, .045, .035), cloth_rough=.82,
             garments=teo, **dict(CLOSE, lashes="eyelashes01")),
    "ines": M(macro=M(gender=0.0, age=.76, muscle=.42, weight=.45, height=.58, cupsize=.45, proportions=.6, race=M(caucasian=1.0, asian=0.0, african=0.0)),
              skin="middleage_caucasian_female", skin_rough=.55, hair="ponytail01", hair_color=(.52, .52, .53), hair_rough=.42, hair_lift=.0015, eyes="bluegreen",
              outfit="male_elegantsuit01", colors=((.07, .09, .16), (.06, .065, .085)), boot_color=(.035, .03, .03),
              coat=M(kind="wool", color=(.075, .11, .22), rough=.9, hem=-.05, flare=.03, collar=.05, buttons=(.5, .4, .24), button_x=(-.05, .05), boot_t=.6),
              garments=mara, **dict(CLOSE, budget=29400, teeth_tris=2600)),
    "oda": M(macro=M(gender=0.0, age=.63, muscle=.6, weight=.48, height=.55, cupsize=.45, proportions=.6, race=CAST),
             skin="middleage_caucasian_female", skin_rough=.52, hair="ponytail01", hair_color=(.09, .062, .045), eyes="grey",
             outfit="male_casualsuit05", colors=((.17, .2, .23), (.13, .12, .1)), boot_color=(.1, .065, .04),
             coat=M(kind="canvas", color=(.24, .23, .17), collar=.05, rough=.85, weave=3, hem=.34, flare=.012, gap=.16, belt=True, trim=(.13, .09, .06), buttons=(.28, .2, .12), button_x=(.075,), button_n=3, boot_t=.55),
             garments=oda, **CLOSE),
    "spare": M(macro=M(gender=1.0, age=.68, muscle=.5, weight=.62, height=.52, proportions=.45, race=M(caucasian=.9, asian=0.0, african=.1)),
               skin="middleage_caucasian_male", skin_rough=.56, hair="short01", hair_color=(.16, .14, .13), eyes="brown",
               outfit="male_casualsuit05", colors=((.16, .15, .14), (.085, .08, .075)), boot_color=(.05, .035, .025),
               coat=M(kind="drill", color=(.17, .14, .11), rough=.82, hem=.26, flare=.02, collar=.05, buttons=(.2, .16, .1), button_x=(.02,), boot_t=.55),
               garments=mara, **dict(CLOSE, lashes="eyelashes01")),
})
