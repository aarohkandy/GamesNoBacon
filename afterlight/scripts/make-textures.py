# Makes assets/models/*.jpg from Poly Haven CC0 scans and from our own drawing (numpy).
# Run on a render server with a network connection, never on a player's Mac:
#   blender -b --factory-startup --python scripts/make-textures.py -- CACHE OUT [name ...]
# Poly Haven licence (CC0 1.0): licences/PolyHaven.txt. The target colour means and spreads below are
# what each surface needs under the game's lamps.
import json, math, os, sys, urllib.request
import bpy
import numpy as np

CACHE, OUT, *ONLY = sys.argv[sys.argv.index('--') + 1:]
AGENT = {'User-Agent': 'gamebacon-textures/1.0'}


def fetch(asset, kind='Diffuse', res='2k'):
    path = f'{CACHE}/{asset}{"" if kind == "Diffuse" else "." + kind}.jpg'
    if not os.path.exists(path):
        def get(url):
            return urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=120).read()
        files = json.loads(get('https://api.polyhaven.com/files/' + asset))
        url = files['tonemapped']['url'] if kind == 'tonemapped' else files[kind][res]['jpg']['url']
        data = get(url)
        open(path, 'wb').write(data)
    return path


def load(path):
    image = bpy.data.images.load(path)
    image.colorspace_settings.name = 'Non-Color'
    w, h = image.size
    a = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(a)
    bpy.data.images.remove(image)
    return a.reshape(h, w, 4)[::-1, :, :3] * 255


def save(a, name):
    h, w = a.shape[:2]
    image = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.ones((h, w, 4), np.float32)
    rgba[:, :, :3] = np.clip(a[::-1] / 255, 0, 1)
    image.pixels.foreach_set(rgba.ravel())
    image.file_format = 'JPEG'
    image.save(filepath=f'{OUT}/{name}.jpg', quality=90)
    print('made', name, w, h, flush=True)


def sample(a, x, y):
    """bilinear, wrapping"""
    h, w = a.shape[:2]
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    if a.ndim == 3:
        fx, fy = fx[..., None], fy[..., None]
    x0, x1, y0, y1 = x0 % w, (x0 + 1) % w, y0 % h, (y0 + 1) % h
    return (a[y0, x0] * (1 - fx) + a[y0, x1] * fx) * (1 - fy) + (a[y1, x0] * (1 - fx) + a[y1, x1] * fx) * fy


def resize(a, w, h):
    k = int(max(1, min(a.shape[1] // w, a.shape[0] // h)))
    if k > 1:  # average first, so shrinking does not alias
        hh, ww = a.shape[0] // k * k, a.shape[1] // k * k
        a = a[:hh, :ww].reshape(hh // k, k, ww // k, k, -1).mean((1, 3))
    x = (np.arange(w) + .5) * a.shape[1] / w - .5
    y = (np.arange(h) + .5) * a.shape[0] / h - .5
    return sample(a, *np.meshgrid(x, y))


def match(a, mean, std):
    mean, std = np.array(mean, np.float32), np.array(std, np.float32)
    for _ in range(3):
        a = np.clip((a - a.mean((0, 1))) * (std / (a.std((0, 1)) + 1e-5)) + mean, 0, 255)
    return a


def lum(a):
    return a @ np.array((.3, .59, .11), np.float32)


def ramp(t, stops):
    at = [s[0] for s in stops]
    return np.stack([np.interp(t, at, [s[1][c] for s in stops]) for c in range(3)], -1).astype(np.float32)


def noise(w, h, cx, cy, seed):
    """tiling value noise with cx by cy cells, 0..1"""
    grid = np.random.default_rng(seed).random((cy, cx)).astype(np.float32)
    x, y = np.meshgrid(np.arange(w) * cx / w, np.arange(h) * cy / h)
    return sample(grid, x, y)


def fbm(w, h, cx, cy, seed, octaves=5):
    return sum(noise(w, h, cx << i, cy << i, seed + i) * .5 ** i for i in range(octaves)) / (2 - .5 ** (octaves - 1))


def scan(asset, w, h, turn=False, tiles=(1, 1), res='2k'):
    a = load(fetch(asset, res=res))
    if turn:
        a = np.rot90(a)
    tw, th = w // tiles[0], h // tiles[1]
    side = max(tw, th)
    a = resize(a, side, side)[:th, :tw]
    return np.tile(a, (tiles[1], tiles[0], 1))


def grime(a, streak, seed, colour):
    h, w = a.shape[:2]
    s = np.clip((fbm(w, h, 24, 2, seed) - .52) * 4, 0, 1) * (.4 + .6 * fbm(w, h, 5, 5, seed + 9))
    return a + (np.array(colour, np.float32) - a) * (s * streak)[..., None]


def flecks(a, share, seed, colour):
    h, w = a.shape[:2]
    n = fbm(w, h, w // 14, h // 14, seed, 3) * .8 + fbm(w, h, 6, 6, seed + 5) * .2
    cut = np.quantile(n, 1 - share)
    m = np.clip((n - cut) * 22, 0, 1)[..., None]
    return a * (1 - m) + np.array(colour, np.float32) * m


def brass():
    g = lum(scan('rust_coarse_01', 512, 512))
    g = (g - g.mean()) / g.std()
    cloud = fbm(512, 512, 5, 5, 3, 6)
    grit = fbm(512, 512, 90, 90, 9, 3)
    t = (cloud - cloud.mean()) / cloud.std() * .8 + g * .42 + (grit - grit.mean()) / grit.std() * .7
    a = ramp(t, [(-2.6, (80, 80, 56)), (-1, (112, 80, 34)), (.2, (146, 108, 46)), (2.6, (220, 182, 94))])
    return match(a, (141, 106, 51), (27, 22, 16))


def painted(size, mean, std, seed, rust, bare):
    """old marine paint: a mottled coat, scratches, chips down to primer and rust"""
    a = match(scan('painted_plaster_wall', size, size), mean, [v * .7 for v in std])
    a += ((fbm(size, size, 4, 4, seed) - .5) * 26)[..., None]
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    R = np.random.default_rng(seed)
    for _ in range(70):
        px, py, angle = R.random() * size, R.random() * size, R.normal(-.35, .25)
        u = (x - px) * math.cos(angle) + (y - py) * math.sin(angle)
        v = (y - py) * math.cos(angle) - (x - px) * math.sin(angle)
        line = np.exp(-(v / .8) ** 2) * np.clip(1 - np.abs(u) / R.uniform(12, size / 7), 0, 1)
        a += (line * R.uniform(8, 34))[..., None]
    a = flecks(a, rust * 1.6, seed + 1, bare)
    return flecks(a, rust, seed + 1, (92, 52, 30))


def steel():
    a = painted(616, (91, 114, 98), (15, 17, 21), 17, .025, (132, 140, 116))
    corrosion = lum(scan('rusty_metal_02', 616, 616))
    streak = np.clip((fbm(616, 616, 30, 3, 23) - .5) * 3.2, 0, 1) * np.clip((corrosion.mean() - corrosion) / 30 + .45, 0, 1)
    a += (np.array((126, 74, 40), np.float32) - a) * (streak * .8)[..., None]
    y, x = np.mgrid[0:616, 0:616].astype(np.float32)
    for seam in (12, 217, 422):
        d = x - seam
        a *= 1 - .5 * np.exp(-(d / 2.2) ** 2)[..., None]
        a += 26 * np.exp(-((d - 4) / 1.8) ** 2)[..., None]
        for ry in range(30, 616, 111):
            for rx in (seam - 13, seam + 17):
                r = np.hypot((x - rx) % 616, y - ry)
                dome = np.clip(6.5 - r, 0, 1)[..., None]
                lit = np.clip(((rx - x) + (ry - y)) / 7, -1, 1)[..., None]
                a *= 1 - .42 * np.exp(-((np.hypot((x - rx - 2) % 616, y - ry - 3) - 6) / 3) ** 2)[..., None]
                a = a * (1 - dome) + dome * (np.array((96, 92, 74)) + lit * 48)
    return a


def deck():
    wood = np.rot90(load(fetch('dark_wood')))
    y, x = np.mgrid[0:1024, 0:1024].astype(np.float32)
    R = np.random.default_rng(11)
    a = np.zeros((1024, 1024, 3), np.float32)
    edges = np.linspace(0, 1024, 8).astype(int)
    for left, right in zip(edges[:-1], edges[1:]):
        part = (x >= left) & (x < right)
        board = sample(wood, x[part] * 1.6 + R.random() * 2048, y[part] * 1.0 + R.random() * 2048)
        g = (lum(board) - lum(wood).mean()) / lum(wood).std()
        grey = R.uniform(0, 1)
        tone = np.array((90, 66, 54), np.float32) * (1 - grey) + np.array((96, 82, 74), np.float32) * grey
        a[part] = tone * R.uniform(.82, 1.14) + g[:, None] * np.array((15, 13, 12), np.float32)
        d = np.minimum(x - left, right - x)
        a *= 1 - .65 * np.where(part, np.exp(-(d / 2.6) ** 2), 0)[..., None]
        a += np.where(part, np.exp(-((x - left - 6) / 2.5) ** 2) * 16, 0)[..., None]
    return match(a, (90, 66, 54), (21, 19, 18))


def lime():
    a = match(scan('plastered_wall_04', 616, 616), (126, 139, 139), (15, 16, 17))
    brick = match(scan('brick_wall_006', 616, 616), (112, 92, 76), (30, 27, 25))
    n = fbm(616, 616, 5, 5, 31, 6)
    hole = np.clip((n - np.quantile(n, .9)) * 40, 0, 1)
    lip = np.clip((n - np.quantile(n, .86)) * 40, 0, 1) - hole
    a = a * (1 - lip[..., None] * .22)
    a = a * (1 - hole[..., None]) + brick * hole[..., None]
    a = grime(a, .7, 37, (74, 84, 66))
    return match(a, (123, 136, 136), (22, 25, 28))


def bronze():
    a = match(scan('rust_coarse_01', 1254, 1254), (87, 74, 50), (13, 13, 11))
    cloud = fbm(1254, 1254, 6, 6, 43, 6)
    a += ((cloud - cloud.mean()) * 70)[..., None] * np.array((1, .72, .35), np.float32)
    patina = np.clip((fbm(1254, 1254, 8, 8, 47, 6) - .52) * 4, 0, 1)[..., None] * .55
    a = a * (1 - patina) + np.array((70, 94, 74), np.float32) * patina
    a += ((fbm(1254, 1254, 210, 210, 53, 3) - .5) * 75)[..., None]
    return match(a, (87, 74, 50), (17, 17, 15))


def squall():
    sky = load(fetch('kloofendal_overcast_puresky', 'tonemapped'))
    sh, sw = sky.shape[:2]
    sky = resize(sky, 4096, 2048)
    w, h = 2172, 724
    u, v = np.meshgrid((np.arange(w) + .5) / w, 1 - (np.arange(h) + .5) / h)
    # the game reads this as st = (.386 + yaw * .298, .099 + pitch * 1.04)
    yaw, pitch = (u - .386) / .298, np.abs((v - .099) / 1.04) + .015
    a = sample(sky, (.62 + yaw / (2 * math.pi)) * 4096, np.clip((.5 - pitch * 1.15 / math.pi) * 2048, 0, 1022))
    t = lum(a) / 255
    billow = fbm(w, h, 6, 7, 21, 6)
    wisp = fbm(w, h, 14, 26, 41, 5)
    t = (t - t.mean()) / t.std() + (billow - billow.mean()) / billow.std() * .9 + (wisp - wisp.mean()) * 2
    a = ramp(t, [(-3, (8, 17, 27)), (-1, (22, 39, 55)), (.3, (39, 61, 78)), (1.6, (68, 96, 114)), (3.4, (150, 172, 182))])
    return match(a, (39, 60, 76), (20, 25, 30))


def inside(x, y, points):
    hit = np.zeros(x.shape, bool)
    for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1]):
        if y0 != y1:
            hit ^= ((y0 > y) != (y1 > y)) & (x < (x1 - x0) * (y - y0) / (y1 - y0) + x0)
    return hit


def blur(a, r):
    for axis in (0, 1):
        pad = [(r + 1, r) if i == axis else (0, 0) for i in range(2)]
        c = np.cumsum(np.pad(a, pad, 'edge'), axis=axis, dtype=np.float64)
        n = a.shape[axis]
        a = ((np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis) - np.take(c, range(n), axis)) / (2 * r + 1)).astype(np.float32)
    return a


def doors():
    """The Office of Works: a cast bronze relief of a lighthouse over the walled city and the sea."""
    W, H = 1086, 1448
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    z = np.zeros((H, W), np.float32)

    def put(mask, level):
        z[mask] = level if np.isscalar(level) else level[mask]

    def box(x0, y0, x1, y1, level):
        put((x >= x0) & (x < x1) & (y >= y0) & (y < y1), level)

    cx, cy = 543, 285
    a, r = np.arctan2(y - cy, x - cx), np.hypot(x - cx, y - cy)
    ray = (a * 46 / (2 * math.pi)) % 1
    long = (np.floor(a * 46 / (2 * math.pi)) % 2)
    z[:] = 4 + np.clip(1 - np.abs(ray - .5) * 2.2, 0, 1) * (9 + 5 * long)
    for radius, level in ((152, 20), (136, 9), (118, 24), (102, 11)):
        put(r < radius, level + 2 * np.cos(a * 72) if radius == 136 else level)
    put((r < 96), 12 + 9 * np.clip(1 - np.abs((a * 28 / (2 * math.pi)) % 1 - .5) * 2.4, 0, 1))
    # the lighthouse: finial, cap, lantern room, gallery, tapering shaft with bands
    put(inside(x, y, [(cx, 150), (cx + 9, 196), (cx - 9, 196)]), 30)
    put(np.hypot((x - cx) / 58, (y - 222) / 30) < 1, 36 - ((x - cx) / 14) ** 2)
    box(cx - 50, 228, cx + 50, 330, 26)
    for k in range(-2, 3):
        box(cx + k * 20 - 4, 228, cx + k * 20 + 4, 330, 38)
    for top, half, level in ((326, 78, 40), (346, 66, 30), (362, 56, 36)):
        box(cx - half, top, cx + half, top + 18, level)
    shaft = 34 + (y - 380) * .055
    put(inside(x, y, [(cx - 44, 380), (cx + 44, 380), (cx + 84, 900), (cx - 84, 900)]), 36 - ((x - cx) / 17) ** 2 * .7)
    for k, top in enumerate(range(440, 880, 88)):
        half = 46 + (top - 380) * .077 + 7
        box(cx - half, top, cx + half, top + 13, 42)
        put((np.hypot((x - cx) / 11, (y - top - 46) / 19) < 1), 16)
    del shaft
    # the city, stepped blocks either side and a gate at the foot of the light
    R = np.random.default_rng(5)
    for row, (base, low, high, level) in enumerate(((960, 130, 300, 15), (1010, 70, 200, 23), (1062, 40, 120, 31))):
        left = 74
        while left < W - 80:
            wide = int(R.integers(48, 104))
            tall = int(R.integers(low, high) * (1.25 - abs(left + wide / 2 - cx) / 900))
            right = min(left + wide, W - 74)
            for step, inset in enumerate((0, 10, 22)):
                box(left + inset, base - tall - step * 16, right - inset, base, level + step * 2.5)
            if R.random() < .35:
                mid = (left + right) / 2
                put(inside(x, y, [(mid, base - tall - 96), (mid + 9, base - tall - 30), (mid - 9, base - tall - 30)]), level + 7)
            for wy in range(base - tall + 14, base - 18, 26):
                for wx in range(left + 10, right - 12, 17):
                    box(wx, wy, wx + 7, wy + 15, level - 8)
            left += wide + int(R.integers(2, 9))
    box(cx - 128, 850, cx + 128, 1070, 38)
    for k, half in enumerate((142, 108, 72)):
        box(cx - half, 850 - k * 34, cx + half, 884 - k * 34, 40 + k * 3)
    for radius, level in ((86, 48), (70, 28), (52, 14)):
        put((np.hypot(x - cx, y - 990) < radius) & (y <= 990), level)
        box(cx - radius, 990, cx + radius, 1070, level)
    for k in range(-2, 3):
        box(cx + k * 18 - 3, 940, cx + k * 18 + 3, 1070, 24)
    for top, level in ((1062, 40), (1076, 24), (1090, 36)):
        box(56, top, W - 56, top + 14, level)
    # the sea: rows of rolling crests, each in front of the last
    for row in range(5):
        base = 1150 + row * 70
        phase = (x + row * 103 + 34 * np.sin(y / 57)) / 262
        t = phase % 1
        crest = base - 70 * np.sin(math.pi * t ** 1.8) ** 2 - 8 * np.sin(phase * 5 * math.pi)
        sea = y > crest
        lines = np.cos((y - crest) * 2 * math.pi / 19)
        put(sea, 16 + row * 5 + 5 * lines * np.exp(-(y - crest) / 60) + 9 * np.exp(-(y - crest) / 8))
        curl = np.hypot(x - (np.floor(phase) + .62) * 262 + row * 103, y - base + 30)
        swirl = np.arctan2(y - base + 30, x - (np.floor(phase) + .62) * 262 + row * 103)
        put((curl < 40) & sea, 24 + row * 5 + 9 * np.cos(curl * 2 * math.pi / 26 - swirl))
    # the frame: stepped mouldings and corner blocks, and the meeting line of the two leaves
    edge = np.minimum(np.minimum(x, W - 1 - x), np.minimum(y, H - 1 - y))
    for width, level in ((58, 34), (46, 46), (30, 24), (18, 40), (5, 8)):
        put(edge < width, level)
    for px, py, sx, sy in ((0, 0, 1, 1), (W, 0, -1, 1), (0, H, 1, -1), (W, H, -1, -1)):
        u, v = (x - px) * sx, (y - py) * sy
        for reach, level in ((150, 30), (118, 40), (86, 50)):
            put(((u < reach) & (v < reach * .42)) | ((v < reach) & (u < reach * .42)), level)
    z[np.abs(x - 543) < 3] -= 14
    z = blur(blur(z, 2), 1) + (fbm(W, H, 180, 240, 61, 3) - .5) * 1.6
    gy, gx = np.gradient(z)
    nx, ny, nz = -gx * .55, -gy * .55, np.ones_like(z)
    size = np.sqrt(nx * nx + ny * ny + nz * nz)
    light = np.array((-.45, -.6, .66), np.float32)
    light /= np.linalg.norm(light)
    lambert = np.clip((nx * light[0] + ny * light[1] + nz * light[2]) / size, 0, 1)
    spec = lambert ** 14
    cavity = np.clip((z - blur(z, 9)) / 9, -1, 1)
    age = fbm(W, H, 7, 9, 71, 6)
    shade = lambert * 1.25 + cavity * .42 + z / 130 + (age - .5) * .7
    t = (shade - shade.mean()) / shade.std() + spec * 1.6
    a = ramp(t, [(-2.6, (20, 16, 12)), (-1, (66, 48, 30)), (0, (108, 80, 50)), (1.2, (164, 124, 78)), (2.8, (240, 208, 146))])
    verdigris = np.clip((fbm(W, H, 14, 18, 81, 6) - .5) * 4 - cavity, 0, 1)[..., None] * .5
    a = a * (1 - verdigris) + np.array((66, 90, 70), np.float32) * verdigris
    grain = load(fetch('rusty_metal_02'))
    g = lum(resize(grain, 1448, 1448)[:, :W])
    a *= (1 + (g - g.mean()) / 255 * .7)[..., None]
    return match(a, (112, 85, 57), (46, 35, 25))


MAKE = {
    'boat-brass': brass,
    'boat-console': lambda: match(painted(768, (18, 62, 55), (20, 15, 12), 5, .012, (122, 128, 104)), (18, 62, 55), (24, 17, 14)),
    'boat-deck': deck,
    'boat-enamel': lambda: flecks(match(scan('white_rough_plaster', 1024, 1024), (204, 198, 184), (13, 13, 14)), .008, 7, (118, 92, 62)),
    'boat-lacquer': lambda: match(scan('wood_table_001', 768, 768, turn=True), (106, 43, 13), (18, 12, 9)),
    'cabin-oak': lambda: match(scan('wood_table_001', 1672, 941, turn=True), (76, 34, 14), (22, 14, 9)),
    'cabin-paint': lambda: match(scan('painted_plaster_wall', 1536, 768, tiles=(2, 1)), (49, 82, 74), (6, 5, 5)),
    'city-brick': lambda: match(scan('brick_wall_006', 616, 616), (97, 74, 59), (32, 28, 25)),
    'city-lime': lime,
    'city-stone': lambda: match(scan('sandstone_blocks_05', 616, 616), (152, 136, 107), (30, 27, 25)),
    'city-steel': steel,
    'city-squall': squall,
    'plant-concrete': lambda: match(grime(match(scan('concrete_wall_008', 1024, 1024), (139, 132, 111), (15, 15, 16)), .65, 13, (84, 80, 56)), (135, 128, 108), (18, 18, 19)),
    'plant-iron': lambda: match(scan('rust_coarse_01', 1024, 1024), (89, 91, 88), (10, 10, 11)),
    'vault-bronze': bronze,
    'vault-doors': doors,
    'vault-slate': lambda: match(scan('rock_face_03', 1254, 1254), (94, 93, 88), (16, 15, 15)),
}

os.makedirs(CACHE, exist_ok=True)
os.makedirs(OUT, exist_ok=True)
for name, make in MAKE.items():
    if not ONLY or name in ONLY:
        save(make(), name)
