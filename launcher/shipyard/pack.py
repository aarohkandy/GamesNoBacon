"""Share one grunge texture among all tinted metals in the exported GLB."""

import json
import struct


def align(payload, padding=b"\x00"):
    return payload + padding * ((-len(payload)) % 4)


def finish(path, colors):
    src = path.read_bytes()
    json_len = struct.unpack_from("<I", src, 12)[0]
    root = json.loads(src[20 : 20 + json_len])
    start = 20 + json_len
    bin_len = struct.unpack_from("<I", src, start)[0]
    buffers = memoryview(src)[start + 8 : start + 8 + bin_len]
    root["asset"]["extras"] = {"frontAxis": "+Z", "upAxis": "+Y", "unit": "m", "service": "civil orbital rescue"}
    # The lightest paint carries the common procedural wear. Reference the
    # same pixels using each material's linear tint in the glTF PBR graph.
    former = root["images"]
    ref = next(i for i in former if i["name"].startswith("01 "))
    base = colors[ref["name"]]
    textures = root["textures"]
    tex = next(t for t in textures if t["source"] == former.index(ref))
    tex["source"] = 0
    for mat in root["materials"]:
        pbr = mat["pbrMetallicRoughness"]
        if "baseColorTexture" not in pbr:
            continue
        color = colors[mat["name"]]
        pbr["baseColorTexture"]["index"] = 0
        pbr["baseColorFactor"] = [min(1.0, round(c / b, 6)) for c, b in zip(color, base)] + [1]
    root["images"] = [ref]
    root["textures"] = [tex]
    remove = {img["bufferView"] for img in former if img != ref}
    indices = {}
    views = []
    binary = bytearray()
    for i, v in enumerate(root["bufferViews"]):
        if i in remove:
            continue
        indices[i] = len(views)
        offset = v.get("byteOffset", 0)
        data = buffers[offset : offset + v["byteLength"]]
        v["byteOffset"] = len(binary)
        binary.extend(align(bytes(data)))
        views.append(v)
    root["bufferViews"] = views
    for obj in root["accessors"] + root["images"]:
        if "bufferView" in obj:
            obj["bufferView"] = indices[obj["bufferView"]]
    root["buffers"][0]["byteLength"] = len(binary)
    js = align(json.dumps(root, separators=(",", ":")).encode(), b" ")
    payload = (
        struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(binary))
        + struct.pack("<I4s", len(js), b"JSON")
        + js
        + struct.pack("<I4s", len(binary), b"BIN\0")
        + binary
    )
    path.write_bytes(payload)
