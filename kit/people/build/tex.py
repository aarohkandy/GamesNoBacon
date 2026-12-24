# python tex.py <rocketbox Avatars dir> <cast.json> <mesh out dir> <tex out dir> [name ...]   (numpy + pillow)
# Stage 2 of the people build: repaints each person's Rocketbox textures: cloth dyed and typed (wool, cotton,
# oilskin, leather, tape), modern lettering and stripes painted out, faces aged, hair greyed.
# Writes <name>/{head,body}_{color,normal,orm}.png, hair.png, cap.png, knit.png ... (orm: R cloth id, G roughness).
import sys, os, glob, json
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RB, CAST, MESH, OUT = sys.argv[1:5]
CAST = json.load(open(CAST))["people"]
ONLY = sys.argv[5:]
CLOTH = {"skin": 0.0, "wool": 0.2, "cotton": 0.4, "oilskin": 0.6, "leather": 0.8, "tape": 1.0}
ROUGH = {"wool": 0.95, "cotton": 0.82, "oilskin": 0.46, "leather": 0.52, "tape": 0.3}


def tex(avatar, kind):
    hit = glob.glob(f"{RB}/*/{avatar}/Textures/*_{kind}.tga") + glob.glob(f"{RB}/*/{avatar}/Textures/*_{kind}.png")
    return Image.open(hit[0]) if hit else None


def rgb(avatar, kind, size):
    im = tex(avatar, kind)
    return None if im is None else np.asarray(im.convert("RGB").resize((size, size), Image.LANCZOS), np.float32) / 255


def save(path, a, size=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    if size and im.width != size:
        im = im.resize((size, size), Image.LANCZOS)
    im.save(path, compress_level=3)


def hex_rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255


def noise(n, cells, seed):
    g = np.random.default_rng(seed).random((cells, cells), np.float32)
    return np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC), np.float32) / 255


def dots(n, seed, places, radius, strength):
    """Soft round spots, each its own size and depth, scattered over ellipses (x, y, half width, half height, how many).
    (Thresholded noise gave dashes, all the same size.)"""
    rng = np.random.default_rng(seed)
    out = np.zeros((n, n), np.float32)
    for x, y, w, h, count in places:
        for _ in range(count):
            r = radius[0] * (radius[1] / radius[0]) ** (rng.random() ** 2.2) * n / 2048  # many small, a few large
            px, py = (x + rng.normal() * w / 2) * n, (y + rng.normal() * h / 2) * n
            m = int(r * 2) + 2
            x0, y0 = int(px) - m, int(py) - m
            if x0 < 0 or y0 < 0 or x0 + 2 * m >= n or y0 + 2 * m >= n:
                continue
            yy, xx = np.mgrid[y0:y0 + 2 * m, x0:x0 + 2 * m].astype(np.float32)
            a, b = rng.uniform(0, 2 * np.pi), rng.uniform(1, 1.35)
            u = (xx - px) * np.cos(a) + (yy - py) * np.sin(a)
            v = (yy - py) * np.cos(a) - (xx - px) * np.sin(a)
            d = np.hypot(u / b, v * b) / r * (1 + 0.08 * np.sin(np.arctan2(v, u) * 3 + a))
            blob = np.clip((1.35 - d) / 0.8, 0, 1) * rng.uniform(*strength)
            part = out[y0:y0 + 2 * m, x0:x0 + 2 * m]
            np.maximum(part, blob, out=part)
    return out


def hsv(a):
    mx, mn = a.max(2), a.min(2)
    d = mx - mn + 1e-6
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, d / (mx + 1e-6), mx


def raster(uvfile, n):
    """Region id and height (metres) per texel of the body atlas."""
    data = json.load(open(uvfile))
    names = list(data)
    ids = np.full((n, n), -1, np.int8)
    zmap = np.zeros((n, n), np.float32)
    for r, name in enumerate(names):
        for tri_or_poly in data[name]:
            p = np.array(tri_or_poly, np.float32)
            for k in range(1, len(p) - 1):
                t = p[[0, k, k + 1]]
                x, y = t[:, 0] * n, (1 - t[:, 1]) * n
                x0, x1 = max(int(x.min()) - 2, 0), min(int(x.max()) + 3, n)
                y0, y1 = max(int(y.min()) - 2, 0), min(int(y.max()) + 3, n)
                if x1 <= x0 or y1 <= y0:
                    continue
                det = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
                if abs(det) < 1e-9:
                    continue
                gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
                a = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / det
                b = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / det
                c = 1 - a - b
                inside = (a >= -0.02) & (b >= -0.02) & (c >= -0.02)
                # a two-texel skirt round each island, written only where nothing else is
                near = (a >= -0.25) & (b >= -0.25) & (c >= -0.25) & (ids[y0:y1, x0:x1] < 0)
                m = inside | near
                ids[y0:y1, x0:x1][m] = r
                zmap[y0:y1, x0:x1][m] = (a * t[0, 2] + b * t[1, 2] + c * t[2, 2])[m]
    return names, ids, zmap


def conditions(col):
    h, s, v = hsv(col)
    # skin: warm, mid saturation, not dark. Rocketbox hands, throats and ankles all sit here.
    skin = (h > 4) & (h < 34) & (s > 0.24) & (s < 0.68) & (v > 0.42) & (col[..., 0] - col[..., 2] > 0.12)
    return {
        "any": ~skin,
        "all": np.ones_like(skin),
        "cloth": ~skin,
        "pale": (s < 0.17) & (v > 0.36),
        "blue": (h > 180) & (h < 250) & (s > 0.14) & (v > 0.2),
        "red": ((h < 12) | (h > 335)) & (s > 0.45),
        "yellow": (h > 32) & (h < 62) & (s > 0.5) & (v > 0.35),
    }, skin


def paint_body(name, spec, body_id, d):
    n = 2048
    col = rgb(body_id, "body_color", n)
    names, ids, zmap = raster(f"{MESH}/{name}.uv.json", n)
    conds, skin = conditions(col)
    lum = col @ np.array([0.3, 0.55, 0.15], np.float32)
    cloth = np.full((n, n), CLOTH["cotton"], np.float32)
    rough = np.full((n, n), ROUGH["cotton"], np.float32)
    region = lambda r: ids == names.index(r) if r in names else np.zeros((n, n), bool)

    def typ(mask, kind):
        cloth[mask] = CLOTH[kind]
        rough[mask] = ROUGH.get(kind, 0.55)

    for r, kind in spec.get("cloth", {}).items():
        typ(region(r), kind)
    out = col.copy()
    taken = np.zeros((n, n), bool)
    for op in spec.get("dye", []):
        mask = conds[op["if"]] & np.logical_or.reduce([region(r) for r in op["on"]]) & ~taken
        if "zmax" in op:
            mask &= zmap < op["zmax"]
        if mask.sum() < 500:
            continue
        taken |= mask
        ref = np.median(lum[mask])
        # keep the folds and seams of the scanned cloth; a dyed white loses some contrast, so put it back
        ratio = np.clip(lum / max(ref, 0.04), 0.25, 2.2)
        if ref > 0.55:
            ratio = np.clip(1 + (ratio - 1) * 1.7, 0.2, 2.0)
        new = hex_rgb(op["color"])[None, None] * ratio[..., None]
        out[mask] = new[mask]
        typ(mask, op["cloth"])
    typ(skin & (region("hands") | region("top") | region("legs") | region("arms")), "skin")
    rough[cloth == 0] = 0.55
    # wear: broad uneven fading, grime low down, darker cuffs and hems
    worn = noise(n, 24, 7) * 0.6 + noise(n, 96, 8) * 0.4
    cloth_mask = cloth > 0
    out = np.where(cloth_mask[..., None], out * (0.86 + 0.28 * worn[..., None]), out)
    mud = np.clip((0.55 - zmap) / 0.5, 0, 1) * np.clip((noise(n, 140, 9) - 0.35) * 2.2, 0, 1) * cloth_mask * (ids >= 0)
    out = out * (1 - 0.45 * mud[..., None]) + np.array([0.16, 0.13, 0.1], np.float32) * (0.45 * mud[..., None])
    rough = np.clip(rough + (noise(n, 64, 10) - 0.5) * 0.16 * cloth_mask, 0, 1)
    # worn clothes: a stitch line just inside every hem, cuff and seam, grime along the very edge, knees and
    # elbows rubbed pale
    deep = [ids >= 0]  # the outline of each cut piece; single odd pixels inside a piece must not grow
    for _ in range(12):
        m = deep[-1]
        deep.append(m & np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))
    stitch = deep[8] & ~deep[11]
    rim = (deep[0] & ~deep[7]) * np.clip(noise(n, 110, 12) * 1.6 - 0.2, 0, 1)
    out = out * (1 - (0.3 * stitch + 0.28 * rim) * cloth_mask)[..., None]
    rub = np.maximum(region("legs") * np.clip(1 - np.abs(zmap - 0.5) / 0.09, 0, 1),
                     region("arms") * np.clip(1 - np.abs(zmap - 1.12) / 0.09, 0, 1))
    rub = rub * np.clip(noise(n, 70, 13) * 2 - 0.5, 0, 1) * cloth_mask
    out = out + (1 - out) * (0.13 * rub)[..., None]
    if spec.get("tape"):
        legs, arms, top = region("legs"), region("arms"), region("top")
        band = (legs & (zmap > 0.34) & (zmap < 0.385)) | (arms & (zmap > 1.17) & (zmap < 1.205)) | (top & (zmap > 1.13) & (zmap < 1.165))
        scuff = np.clip(0.75 + 0.5 * noise(n, 180, 11), 0, 1)
        out[band] = (np.array([0.62, 0.64, 0.62], np.float32) * scuff[..., None])[band]
        typ(band, "tape")
    out[ids < 0] = col[ids < 0] * 0.3
    save(f"{d}/body_color.png", out)
    nm = rgb(body_id, "body_normal", 1024)
    save(f"{d}/body_normal.png", nm)
    orm = np.stack([cloth, rough, np.zeros_like(rough)], 2)
    Image.fromarray((orm * 255 + 0.5).astype(np.uint8)).resize((1024, 1024), Image.NEAREST).save(f"{d}/body_orm.png")


# ---- faces. All Rocketbox heads share one UV layout: eyes at v .28, nose .35, mouth .414 (from the top).
def strokes(n, lines, width, soft, seed):
    """Creases as blurred polylines, each with its own wobble so the two sides never match."""
    im = Image.new("L", (n, n), 0)
    dr = ImageDraw.Draw(im)
    rng = np.random.default_rng(seed)
    for pts, weight in lines:
        p = np.array(pts, np.float32)
        t = np.linspace(0, 1, 24)
        k = np.linspace(0, 1, len(p))
        x = np.interp(t, k, p[:, 0]) + rng.normal(0, 0.0012, 24)
        y = np.interp(t, k, p[:, 1]) + rng.normal(0, 0.0012, 24)
        w = weight * rng.uniform(0.75, 1.15)
        for i in range(23):
            fade = np.sin(np.pi * (i + 0.5) / 23) ** 0.6
            dr.line([(x[i] * n, y[i] * n), (x[i + 1] * n, y[i + 1] * n)], fill=int(255 * min(1, w * fade)), width=max(1, int(width * n)))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(soft * n)), np.float32) / 255


def face_lines():
    fine, deep = [], []
    for s in (-1, 1):
        u = lambda x: 0.5 + s * x
        for dy, ln in ((-0.008, 0.030), (0.0, 0.036), (0.009, 0.030)):  # crow's feet
            fine.append(([(u(0.108), 0.281 + dy * 0.4), (u(0.108 + ln), 0.281 + dy * 2)], 0.7))
        fine.append(([(u(0.045), 0.298), (u(0.075), 0.308), (u(0.110), 0.297)], 0.8))  # bags
        fine.append(([(u(0.055), 0.310), (u(0.085), 0.320), (u(0.115), 0.306)], 0.45))
        deep.append(([(u(0.035), 0.352), (u(0.058), 0.385), (u(0.063), 0.425)], 0.75))  # nose to mouth
        deep.append(([(u(0.055), 0.428), (u(0.062), 0.455), (u(0.058), 0.478)], 0.55))  # mouth to chin
        fine.append(([(u(0.012), 0.222), (u(0.014), 0.250), (u(0.020), 0.262)], 0.75))  # frown
        for x in (0.008, 0.022, 0.036):
            fine.append(([(u(x), 0.392), (u(x * 1.15), 0.404)], 0.35))
    for y, w in ((0.175, 0.55), (0.200, 0.8), (0.226, 0.7)):  # forehead
        fine.append(([(0.40, y + 0.008), (0.445, y - 0.002), (0.5, y + 0.004), (0.56, y - 0.003), (0.60, y + 0.009)], w))
    for y in (0.555, 0.60):  # neck
        deep.append(([(0.36, y - 0.012), (0.44, y + 0.006), (0.56, y + 0.008), (0.64, y - 0.01)], 0.6))
    return fine, deep


def paint_head(name, spec, head_id, d):
    n = 2048
    col = rgb(head_id, "head_color", n)
    nm = rgb(head_id, "head_normal", n)
    sp = rgb(head_id, "head_specular", n)
    years = spec.get("age", 30)
    a = min(max((years - 36) / 40, 0), 1)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
    face = np.clip(1.6 - np.hypot((xx - 0.5) / 0.15, (yy - 0.34) / 0.19) * 1.2, 0, 1)
    h, s, v = hsv(col)
    skin = ((h < 40) | (h > 345)) & (s > 0.18) & (s < 0.72) & (v > 0.45)
    skinf = blur(skin.astype(np.float32), 2)
    fine, deep = face_lines()
    crease = (strokes(n, fine, 0.0016, 0.0016, len(name)) * 0.75 + strokes(n, deep, 0.0032, 0.0034, len(name) + 1)) * skinf
    crease *= a ** 0.8 * 0.8
    col = col * (1 - crease[..., None] * np.array([0.22, 0.30, 0.32], np.float32))
    mott = noise(n, 90, 21) - 0.5
    col *= 1 + (mott * (0.07 + 0.12 * a) * skinf)[..., None]
    if a > 0.2:  # liver spots (forehead, temples, cheekbones) and broken veins
        k = lambda c: max(1, int(c * a))
        spots = dots(n, len(name) * 7 + years, [(0.5, 0.205, 0.13, 0.045, k(34)), (0.5, 0.31, 0.02, 0.035, k(4))],
                     (3, 16), (0.45, 1.0))
        # beside the eyes only a few small faint ones, or they read as a stuck-on patch
        spots = np.maximum(spots, dots(n, len(name) * 13 + years, [
            (0.365, 0.262, 0.028, 0.04, k(4)), (0.635, 0.262, 0.028, 0.04, k(4)),
            (0.392, 0.325, 0.036, 0.028, k(5)), (0.608, 0.325, 0.036, 0.028, k(5))], (3, 8), (0.3, 0.7))) * skinf * a
        col = col * (1 - 0.28 * spots[..., None] * np.array([0.5, 0.9, 1.1], np.float32))
        red = np.clip((noise(n, 40, 23) - 0.5) * 2, 0, 1) * skinf * a * face
        col[..., 1] *= 1 - 0.06 * red
        col[..., 2] *= 1 - 0.05 * red
    if spec.get("freckle"):
        fr = dots(n, len(name) * 11, [(0.5, 0.322, 0.035, 0.035, 160), (0.425, 0.33, 0.05, 0.035, 260),
                  (0.575, 0.33, 0.05, 0.035, 260), (0.5, 0.215, 0.1, 0.04, 90)], (1.6, 5.5), (0.35, 1.0)) * skinf * spec["freckle"]
        col = col * (1 - fr[..., None] * np.array([0.12, 0.28, 0.36], np.float32))
    # skin goes a little duller and less pink than the source: dull first, wet second
    lum = col @ np.array([0.3, 0.55, 0.15], np.float32)
    col = col + (lum[..., None] - col) * ((0.17 + 0.12 * a) * skinf)[..., None]
    # lips and lids age pale
    lips = np.clip(1 - np.hypot((xx - 0.5) / 0.055, (yy - 0.418) / 0.02), 0, 1) * 2
    col += (lum[..., None] * np.array([1.05, 0.97, 0.94], np.float32) - col) * (np.clip(lips, 0, 1) * a * 0.55)[..., None]
    g = spec.get("grey", 0)
    if g:  # hair and brows: dark or brown, outside lids, lips and mouth interior
        lum = col @ np.array([0.3, 0.55, 0.15], np.float32)
        hair = ((v < 0.5) & (lum < 0.38)).astype(np.float32)
        hair *= ((yy < 0.62) & ~((yy > 0.56) & (xx < 0.3))).astype(np.float32)  # mouth bag, eyeballs sit lower
        hair[(np.hypot((xx - 0.5) / 0.11, (yy - 0.28) / 0.022) < 1) | (np.hypot((xx - 0.5) / 0.06, (yy - 0.415) / 0.03) < 1)] = 0
        hair = blur(hair, 3)
        strands = np.clip((noise(n, 300, 31) - 0.5) * 0.9 + (noise(n, 60, 32) - 0.5) * 0.9 + g, 0, 1)
        grey = np.clip(lum * 1.5 + 0.22, 0, 0.82)[..., None] * np.array([1.0, 0.98, 0.95], np.float32)
        col += (grey - col) * (hair * strands)[..., None]
    # hairline: no hair ends on a ruled edge
    hm = blur(((v < 0.5) & (yy < 0.27)).astype(np.float32), 14)
    edge = np.clip(1 - np.abs(hm - 0.45) * 2.4, 0, 1) * ((yy < 0.27) & (np.abs(xx - 0.5) < 0.22))
    soft = np.stack([blur(col[..., i], 11) for i in range(3)], 2)
    col = col + (soft - col) * (edge * 0.85)[..., None]
    if spec.get("hairTint"):
        dark = blur(((v < 0.55) & (yy < 0.62) & (face < 0.2)).astype(np.float32), 4)
        col *= 1 - dark[..., None] * (1 - np.array(spec["hairTint"], np.float32))
    # irises: the source eyes are nearly all pale; each person gets their own, darker, with a dark rim
    for u, w, r in json.load(open(f"{MESH}/{name}.eyes.json")):
        d2 = np.hypot(xx - u, yy - (1 - w)) / r
        iris = np.clip((1.12 - d2) * 6, 0, 1)
        lumi = col @ np.array([0.3, 0.55, 0.15], np.float32)
        tint = hex_rgb(spec.get("eyes", "#6b4a2e")) * np.clip(lumi / 0.36, 0.25, 1.6)[..., None]
        tint *= (1 - 0.55 * np.clip((d2 - 0.72) * 3.5, 0, 1))[..., None]
        col += (tint - col) * iris[..., None]
    save(f"{d}/head_color.png", col)
    # creases into the normal map: slope of the height field, added to the tangent normal
    height = blur(crease, 1.5) if a > 0 else crease
    gy, gx = np.gradient(height)
    k = 11.0
    nm[..., 0] = np.clip(nm[..., 0] + gx * k, 0, 1)
    nm[..., 1] = np.clip(nm[..., 1] - gy * k, 0, 1)
    save(f"{d}/head_normal.png", nm, 1024)
    spec_l = sp[..., 0] if sp is not None else np.full((n, n), 0.3, np.float32)
    rough = np.clip(0.66 - (spec_l - 0.3) * 0.55 + (noise(n, 150, 25) - 0.5) * 0.12, 0.36, 0.85)
    rough = rough - np.clip(lips, 0, 1) * 0.2
    # R marks skin (1 - cloth id is not used on heads): where light may bleed
    orm = np.stack([skinf, rough, np.zeros_like(rough)], 2)
    save(f"{d}/head_orm.png", orm, 1024)


def paint_hair(spec, head_id, d):
    im = tex(head_id, "opacity_color")
    if im is None:
        return
    a = np.asarray(im.convert("RGBA").resize((1024, 1024), Image.LANCZOS), np.float32) / 255
    g = spec.get("grey", 0)
    if g:
        lum = a[..., :3] @ np.array([0.3, 0.55, 0.15], np.float32)
        grey = np.clip(lum * 1.4 + 0.2, 0, 0.85)[..., None] * np.array([1.0, 0.98, 0.95], np.float32)
        strands = np.clip((noise(1024, 300, 33) - 0.5) * 2 + g * 1.5 - 0.4, 0, 1)
        a[..., :3] += (grey - a[..., :3]) * (strands * min(1, g * 1.1))[..., None]
    if spec.get("hairTint"):
        a[..., :3] *= np.array(spec["hairTint"], np.float32)
    save(f"{d}/hair.png", a)


def paint_cap(avatar, d):
    """The constable's cap with its lettering and chequers painted out: a plain company cap."""
    c = rgb(avatar, "head_color", 1024)
    h, s, v = hsv(c)
    yy, xx = np.mgrid[0:1024, 0:1024] / 1024
    face = (xx > 0.18) & (xx < 0.82) & (yy < 0.62)
    pale = (v > 0.16) & (s < 0.3) & ~face
    c[pale] *= 0.14
    save(f"{d}/cap.png", c, 512)


def knit(colour, kind, d):
    """Tiling rib knit, coarse weave or waxed canvas for caps, scarves and hoods."""
    n = 256
    y, x = np.mgrid[0:n, 0:n] / n * np.pi * 2
    if kind == "knit":
        h = 0.6 * np.abs(np.sin(x * 16)) + 0.4 * np.abs(np.sin(y * 34 + np.sign(np.sin(x * 16)) * x * 16))
    elif kind == "scarf":
        h = 0.5 * np.sin(x * 48) * np.sin(y * 48) + 0.5 + 0.2 * np.sin((x + y) * 24)
    else:
        h = noise(n, 24, 5) * 0.7 + noise(n, 128, 6) * 0.3
    h = (h - h.min()) / (h.max() - h.min())
    col = hex_rgb(colour)[None, None] * (0.7 + 0.45 * h + (noise(n, 64, 4) - 0.5) * 0.35)[..., None]
    save(f"{d}/{kind}.png", col)
    gy, gx = np.gradient(h)
    k = 2.6 if kind != "hood" else 1.2
    nrm = np.stack([0.5 - gx * k, 0.5 + gy * k, np.ones_like(h)], 2)
    save(f"{d}/{kind}_normal.png", nrm)


def one(name):
    spec = CAST[name]
    d = f"{OUT}/{name}"
    os.makedirs(d, exist_ok=True)
    head_id, body_id = spec["head"], spec.get("body", spec["head"])
    paint_body(name, spec, body_id, d)
    paint_head(name, spec, head_id, d)
    paint_hair(spec, head_id, d)
    if spec.get("cap"):
        paint_cap(spec["cap"], d)
    for k in ("knit", "scarf", "hood"):
        if spec.get(k):
            knit(spec[k], k, d)
    return name


if __name__ == "__main__":
    names = [n for n in CAST if not ONLY or n in ONLY]
    with Pool(min(16, len(names))) as p:
        for n in p.imap_unordered(one, names):
            print("TEX", n, flush=True)
