# python pack.py <mesh out> <tex out> <final dir> <gltfpack> [name ...]
# Stage 3: puts each level's textures into its GLB and packs it (meshopt geometry, KTX2 textures).
import sys, os, json, struct, subprocess, io
from multiprocessing import Pool
from PIL import Image

MESH, TEX, FINAL, GLTFPACK = sys.argv[1:5]
ONLY = sys.argv[5:]
# longest side per level and map; None leaves the map out
SIZE = {
    "hero": {"head_color": 2048, "head_normal": 1024, "head_orm": 512, "body_color": 2048, "body_normal": 1024, "body_orm": 1024, "hair": 1024, "cap": 512, "cloth": 256},
    "near": {"head_color": 1024, "head_normal": 512, "head_orm": 256, "body_color": 1024, "body_normal": 1024, "body_orm": 512, "hair": 512, "cap": 256, "cloth": 256},
    "far": {"head_color": 256, "head_normal": None, "head_orm": None, "body_color": 512, "body_normal": None, "body_orm": None, "hair": 256, "cap": 128, "cloth": 64},
}


def read_glb(path):
    b = open(path, "rb").read()
    n = struct.unpack_from("<I", b, 12)[0]
    j = json.loads(b[20:20 + n])
    blob = b[28 + n:]
    return j, bytearray(blob)


def write_glb(path, j, blob):
    while len(blob) % 4:
        blob.append(0)
    j["buffers"] = [{"byteLength": len(blob)}]
    t = json.dumps(j, separators=(",", ":")).encode()
    t += b" " * (-len(t) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(t) + len(blob)))
        f.write(struct.pack("<II", len(t), 0x4E4F534A) + t)
        f.write(struct.pack("<II", len(blob), 0x004E4942) + bytes(blob))


def one(job):
    name, lod = job
    size = SIZE[lod]
    j, blob = read_glb(f"{MESH}/{name}_{lod}.glb")
    j["images"], j["textures"] = [], []
    j["samplers"] = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]
    made = {}

    def texture(key, side):
        if not side:
            return None
        p = f"{TEX}/{name}/{key}.png"
        if not os.path.exists(p):
            return None
        if key not in made:
            im = Image.open(p)
            if max(im.size) > side:
                im = im.resize((side, side), Image.LANCZOS)
            out = io.BytesIO()
            im.save(out, "PNG", compress_level=1)
            data = out.getvalue()
            while len(blob) % 4:
                blob.append(0)
            j["bufferViews"].append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data)})
            blob.extend(data)
            j["images"].append({"bufferView": len(j["bufferViews"]) - 1, "mimeType": "image/png", "name": key})
            j["textures"].append({"sampler": 0, "source": len(j["images"]) - 1})
            made[key] = len(j["textures"]) - 1
        return {"index": made[key]}

    for m in j["materials"]:
        k = m["name"]
        pbr = {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 1}
        for drop in ("extensions", "normalTexture", "emissiveTexture", "occlusionTexture", "alphaMode", "alphaCutoff"):
            m.pop(drop, None)
        maps = {
            "head": ("head_color", "head_normal", "head_orm"),
            "body": ("body_color", "body_normal", "body_orm"),
            "hair": ("hair", None, None),
            "strand": ("head_color", None, None),
            "cap": ("cap", None, None),
            "knit": ("knit", "knit_normal", None),
            "scarf": ("scarf", "scarf_normal", None),
            "hood": ("hood", "hood_normal", None),
        }.get(k, (None, None, None))
        sz = lambda key: size.get(key.replace("_normal", "") if key.split("_")[0] in ("knit", "scarf", "hood") else key, size["cloth"])
        col, nrm, orm = maps
        if col:
            t = texture(col, sz(col))
            if t:
                pbr["baseColorTexture"] = t
        if nrm:
            t = texture(nrm, None if lod == "far" else sz(nrm))
            if t:
                m["normalTexture"] = t
        if orm and size[orm]:
            t = texture(orm, size[orm])
            if t:
                pbr["metallicRoughnessTexture"] = t
        else:
            pbr["roughnessFactor"] = {"hair": 0.55, "strand": 0.55, "cap": 0.6}.get(k, 0.9)
        if k == "strand":
            m["doubleSided"] = True
        if k == "hair":
            m["alphaMode"], m["alphaCutoff"], m["doubleSided"] = "MASK", 0.35, True
        m["pbrMetallicRoughness"] = pbr
    j.pop("extensionsUsed", None)
    j.pop("extensionsRequired", None)
    tmp = f"{MESH}/{name}_{lod}.textured.glb"
    write_glb(tmp, j, blob)
    out = f"{FINAL}/{name}_{lod}.glb"
    cmd = [GLTFPACK, "-i", tmp, "-o", out, "-cc", "-kn", "-km", "-ke", "-vp", "15", "-vt", "14", "-vn", "10",
           "-tc", "-tq", "color", "10" if lod == "hero" else "8", "-tu", "normal,attrib", "-tj", "4"]
    r = subprocess.run(cmd, capture_output=True, text=True)
    os.remove(tmp)
    if r.returncode:
        return f"FAILED {name} {lod}: {r.stderr[-400:]} {r.stdout[-400:]}"
    return f"PACK {name} {lod} {os.path.getsize(out) / 1e6:.2f} MB"


if __name__ == "__main__":
    os.makedirs(FINAL, exist_ok=True)
    jobs = [(f[:-len("_hero.glb")], lod) for f in sorted(os.listdir(MESH)) if f.endswith("_hero.glb") for lod in SIZE]
    jobs = [j for j in jobs if not ONLY or j[0] in ONLY]
    with Pool(16) as p:
        for line in p.imap_unordered(one, jobs):
            print(line, flush=True)
