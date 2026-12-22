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
    outfit.data.materials[0] = material(c["kind"] + "_sleeves_" + tag, colour, rough=c["rough"], normal=nimg, double=True)
    waist = B["spine_01"].head_local.z + .06
    knee = B["calf_l"].head_local.z
    hem = knee + c["hem"]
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
        out.append(limb_tube("coat_collar", [outfit, base], rig, "neck_01", [(-.12, .016), (.12, .012), (.42, .022)], plain, reach=.09))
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

WOOL = M(kind="wool", color=(.20, .22, .24), rough=.92, hem=-.14, flare=.1, belt=True, buttons=(.55, .42, .2), collar=.05, boot_t=.45)
CLOSE = M(budget=30000, teeth_tris=99999, outfit_tris=9000, hair_tris=7000, eye_tris=1100, shoe_tris=1200, lashes="eyelashes02")

SPECS.update({
    "coat_male": M(macro=MALE, skin="middleage_caucasian_male", hair="short02", hair_color=(.16, .11, .07), outfit="male_elegantsuit01", colors=((.2, .22, .24), (.12, .12, .13)), eyes="grey", coat=WOOL, garments=greatcoat),
    "coat_female": M(macro=FEMALE, skin="middleage_caucasian_female", hair="braid01", hair_color=(.14, .09, .06), outfit="male_elegantsuit01", colors=((.2, .22, .24), (.12, .12, .13)), eyes="brownlight", coat=WOOL, garments=greatcoat),
    "work_male": M(macro=MALE, skin="middleage_caucasian_male", hair="short04", outfit="male_casualsuit05", colors=((.11, .12, .14), (.09, .09, .1)), boot_color=(.06, .05, .045), garments=workwear),
    "work_female": M(macro=FEMALE, skin="young_caucasian_female", hair="ponytail01", outfit="male_casualsuit05", colors=((.11, .12, .14), (.09, .09, .1)), boot_color=(.06, .05, .045), garments=workwear),
    "mara": M(macro=M(gender=0.0, age=.6, muscle=.5, weight=.42, height=.55, cupsize=.45, proportions=.8, race=M(caucasian=.85, asian=.15, african=0.0)),
              skin="young_caucasian_female", skin_rough=.46, hair="bob02", hair_color=(.05, .042, .04), hair_rough=.36, hair_lift=.0012, part_hair=True, eyes="grey",
              outfit="male_casualsuit05", colors=((.5, .38, .08), (.08, .085, .1)), boot_color=(.05, .04, .035),
              coat=M(kind="oilskin", color=(.66, .47, .11), rough=.34, weave=3, hem=.01, flare=.035, belt=True, buttons=(.1, .08, .05), button_x=(.03,), trim=(.36, .25, .07), boot_t=.55),
              garments=mara, **CLOSE),
    "sil": M(macro=M(gender=0.0, age=.61, muscle=.58, weight=.52, height=.6, cupsize=.45, proportions=.6, race=M(caucasian=1.0, asian=0.0, african=0.0)),
             skin="young_caucasian_female2", freckles=True, skin_rough=.55, hair="short02", hair_color=(.50, .17, .06), eyes="green",
             outfit="male_casualsuit05", colors=((.1, .17, .12), (.09, .085, .08)), boot_color=(.13, .08, .045),
             coat=M(kind="waxed", color=(.11, .19, .13), rough=.45, hem=.17, flare=.05, gap=.2, buttons=(.3, .22, .1), button_x=(.085,), trim=(.2, .13, .07), boot_t=.55),
             garments=sil, **CLOSE),
})
