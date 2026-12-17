#!/usr/bin/env python3
"""Validate the exported Parallax rescue-carrier GLB without third-party modules.

Usage:
    python3 validate.py rescue_carrier.glb
    python3 validate.py --self-test

The project convention is metres, +Y up, and +Z forward.  The validator decodes
every POSITION accessor used by the default scene instead of trusting accessor
metadata, so non-finite vertices and stale min/max values are caught.
"""

from __future__ import annotations

import argparse
import json
import math
import struct
import sys
import tempfile
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

GLB_MAGIC = 0x46546C67
JSON_CHUNK = 0x4E4F534A
BIN_CHUNK = 0x004E4942
IDENTITY_MATRIX = (
    1.0,
    0.0,
    0.0,
    0.0,
    0.0,
    1.0,
    0.0,
    0.0,
    0.0,
    0.0,
    1.0,
    0.0,
    0.0,
    0.0,
    0.0,
    1.0,
)
COMPONENTS = {
    5120: ("b", 1),
    5121: ("B", 1),
    5122: ("h", 2),
    5123: ("H", 2),
    5125: ("I", 4),
    5126: ("f", 4),
}
TYPE_WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


class ValidationFailure(Exception):
    pass


@dataclass
class Report:
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    vertex_count: int = 0
    triangle_count: int = 0
    draw_calls: int = 0
    mesh_nodes: int = 0
    bounds_min: list[float] = field(default_factory=lambda: [math.inf] * 3)
    bounds_max: list[float] = field(default_factory=lambda: [-math.inf] * 3)
    emissive_materials: set[int] = field(default_factory=set)

    def error(self, message: str) -> None:
        self.errors.append(message)

    def warn(self, message: str) -> None:
        self.warnings.append(message)

    @property
    def dimensions(self) -> tuple[float, float, float]:
        x, y, z = (self.bounds_max[i] - self.bounds_min[i] for i in range(3))
        return x, y, z


def parse_glb(path: Path) -> tuple[dict[str, Any], bytes]:
    data = path.read_bytes()
    if len(data) < 20:
        raise ValidationFailure("file is too short to be a GLB 2 container")
    magic, version, declared_length = struct.unpack_from("<III", data, 0)
    if magic != GLB_MAGIC:
        raise ValidationFailure("invalid GLB magic (expected b'glTF')")
    if version != 2:
        raise ValidationFailure(f"unsupported GLB version {version}; expected 2")
    if declared_length != len(data):
        raise ValidationFailure(f"header length {declared_length} does not match file length {len(data)}")

    offset = 12
    chunks: list[tuple[int, bytes]] = []
    while offset < len(data):
        if offset + 8 > len(data):
            raise ValidationFailure("truncated GLB chunk header")
        length, kind = struct.unpack_from("<II", data, offset)
        offset += 8
        if length % 4:
            raise ValidationFailure(f"chunk length {length} is not 4-byte aligned")
        if offset + length > len(data):
            raise ValidationFailure("GLB chunk extends beyond declared file length")
        chunks.append((kind, data[offset : offset + length]))
        offset += length

    if not chunks or chunks[0][0] != JSON_CHUNK:
        raise ValidationFailure("first GLB chunk is not JSON")
    if sum(1 for kind, _ in chunks if kind == JSON_CHUNK) != 1:
        raise ValidationFailure("GLB must contain exactly one JSON chunk")
    try:
        document = json.loads(chunks[0][1].decode("utf-8").rstrip(" \t\r\n\0"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValidationFailure(f"invalid JSON chunk: {exc}") from exc
    binary_chunks = [payload for kind, payload in chunks if kind == BIN_CHUNK]
    if len(binary_chunks) != 1:
        raise ValidationFailure("GLB must contain exactly one BIN chunk")
    return document, binary_chunks[0]


def _sequence_is(value: Sequence[float] | None, expected: Sequence[float], tolerance: float = 1e-6) -> bool:
    return (
        value is not None
        and len(value) == len(expected)
        and all(abs(float(a) - float(b)) <= tolerance for a, b in zip(value, expected))
    )


def node_transform_is_identity(node: dict[str, Any]) -> bool:
    if "matrix" in node and not _sequence_is(node["matrix"], IDENTITY_MATRIX):
        return False
    if "translation" in node and not _sequence_is(node["translation"], (0, 0, 0)):
        return False
    if "rotation" in node and not _sequence_is(node["rotation"], (0, 0, 0, 1)):
        return False
    return not ("scale" in node and not _sequence_is(node["scale"], (1, 1, 1)))


def _buffer_view(document: dict[str, Any], binary: bytes, index: int) -> dict[str, Any]:
    try:
        view = document["bufferViews"][index]
    except (KeyError, IndexError, TypeError) as exc:
        raise ValidationFailure(f"invalid bufferView index {index}") from exc
    if int(view.get("buffer", 0)) != 0:
        raise ValidationFailure("external or secondary buffers are not supported in this GLB")
    start = int(view.get("byteOffset", 0))
    length = int(view.get("byteLength", 0))
    if start < 0 or length < 0 or start + length > len(binary):
        raise ValidationFailure(f"bufferView {index} lies outside BIN chunk")
    return view


def decode_accessor(document: dict[str, Any], binary: bytes, index: int) -> list[tuple[float, ...]]:
    try:
        accessor = document["accessors"][index]
    except (KeyError, IndexError, TypeError) as exc:
        raise ValidationFailure(f"invalid accessor index {index}") from exc
    if "sparse" in accessor:
        raise ValidationFailure(f"accessor {index} uses unsupported sparse storage")
    if "bufferView" not in accessor:
        raise ValidationFailure(f"accessor {index} has no bufferView")
    component_type = int(accessor.get("componentType", -1))
    accessor_type = accessor.get("type")
    if component_type not in COMPONENTS or accessor_type not in TYPE_WIDTH:
        raise ValidationFailure(f"accessor {index} has unsupported component/type {component_type}/{accessor_type}")
    fmt, component_size = COMPONENTS[component_type]
    width = TYPE_WIDTH[accessor_type]
    packed_size = component_size * width
    view_index = int(accessor["bufferView"])
    view = _buffer_view(document, binary, view_index)
    stride = int(view.get("byteStride", packed_size))
    if stride < packed_size or stride % component_size:
        raise ValidationFailure(f"accessor {index} has invalid byteStride {stride}")
    count = int(accessor.get("count", -1))
    if count < 0:
        raise ValidationFailure(f"accessor {index} has invalid count {count}")
    start = int(view.get("byteOffset", 0)) + int(accessor.get("byteOffset", 0))
    if count and start + (count - 1) * stride + packed_size > (
        int(view.get("byteOffset", 0)) + int(view["byteLength"])
    ):
        raise ValidationFailure(f"accessor {index} exceeds its bufferView")
    return [
        tuple(float(v) for v in struct.unpack_from("<" + fmt * width, binary, start + item * stride))
        for item in range(count)
    ]


def _scene_nodes(document: dict[str, Any]) -> Iterable[int]:
    scenes = document.get("scenes") or []
    if not scenes:
        raise ValidationFailure("document has no scenes")
    scene_index = int(document.get("scene", 0))
    if scene_index < 0 or scene_index >= len(scenes):
        raise ValidationFailure(f"default scene index {scene_index} is invalid")
    nodes = document.get("nodes") or []
    visited: set[int] = set()
    active: set[int] = set()

    def walk(index: int) -> Iterable[int]:
        if index in active:
            raise ValidationFailure(f"cycle detected at node {index}")
        if index in visited:
            return
        if index < 0 or index >= len(nodes):
            raise ValidationFailure(f"invalid node index {index}")
        visited.add(index)
        active.add(index)
        yield index
        for child in nodes[index].get("children", []):
            yield from walk(int(child))
        active.remove(index)

    for root in scenes[scene_index].get("nodes", []):
        yield from walk(int(root))


def validate_document(document: dict[str, Any], binary: bytes, *, tender: bool = False) -> Report:
    report = Report()
    asset = document.get("asset") or {}
    if str(asset.get("version")) != "2.0":
        report.error("asset.version must be '2.0'")
    buffers = document.get("buffers") or []
    if len(buffers) != 1 or "uri" in buffers[0]:
        report.error("export must use one embedded GLB buffer")
    elif int(buffers[0].get("byteLength", -1)) > len(binary):
        report.error("declared buffer byteLength exceeds BIN chunk")

    extras = asset.get("extras") or {}
    if extras.get("frontAxis") != "+Z" or extras.get("upAxis") != "+Y":
        report.warn("asset.extras should declare frontAxis='+Z' and upAxis='+Y'")

    materials = document.get("materials") or []
    for index, material in enumerate(materials):
        factor = material.get("emissiveFactor", (0, 0, 0))
        extension = (material.get("extensions") or {}).get("KHR_materials_emissive_strength", {})
        strength = float(extension.get("emissiveStrength", 1.0))
        if len(factor) == 3 and strength > 0 and any(float(v) > 1e-4 for v in factor):
            report.emissive_materials.add(index)

    nodes = document.get("nodes") or []
    meshes = document.get("meshes") or []
    try:
        visible_nodes = list(_scene_nodes(document))
    except ValidationFailure as exc:
        report.error(str(exc))
        visible_nodes = []
    for node_index in visible_nodes:
        node = nodes[node_index]
        if "mesh" not in node:
            continue
        report.mesh_nodes += 1
        if not node_transform_is_identity(node):
            report.error(f"visible mesh node {node_index} has a non-identity transform")
        mesh_index = int(node["mesh"])
        if mesh_index < 0 or mesh_index >= len(meshes):
            report.error(f"node {node_index} references invalid mesh {mesh_index}")
            continue
        for primitive_index, primitive in enumerate(meshes[mesh_index].get("primitives", [])):
            label = f"mesh {mesh_index} primitive {primitive_index}"
            report.draw_calls += 1
            mode = int(primitive.get("mode", 4))
            if mode != 4:
                report.error(f"{label} uses mode {mode}; only TRIANGLES (4) is allowed")
            position_accessor = (primitive.get("attributes") or {}).get("POSITION")
            if position_accessor is None:
                report.error(f"{label} has no POSITION attribute")
                continue
            try:
                positions = decode_accessor(document, binary, int(position_accessor))
            except ValidationFailure as exc:
                report.error(f"{label}: {exc}")
                continue
            if any(len(position) != 3 for position in positions):
                report.error(f"{label} POSITION accessor is not VEC3")
                continue
            bad = [position for position in positions if not all(math.isfinite(v) for v in position)]
            if bad:
                report.error(f"{label} contains {len(bad)} non-finite vertices")
                continue
            report.vertex_count += len(positions)
            for position in positions:
                for axis in range(3):
                    report.bounds_min[axis] = min(report.bounds_min[axis], position[axis])
                    report.bounds_max[axis] = max(report.bounds_max[axis], position[axis])
            try:
                if "indices" in primitive:
                    indices = decode_accessor(document, binary, int(primitive["indices"]))
                    if any(len(index) != 1 for index in indices):
                        report.error(f"{label} index accessor is not SCALAR")
                        continue
                    raw_indices = [int(index[0]) for index in indices]
                    if raw_indices and (min(raw_indices) < 0 or max(raw_indices) >= len(positions)):
                        report.error(f"{label} contains an out-of-range vertex index")
                    if len(raw_indices) % 3:
                        report.error(f"{label} index count is not divisible by three")
                    report.triangle_count += len(raw_indices) // 3
                else:
                    if len(positions) % 3:
                        report.error(f"{label} non-indexed vertex count is not divisible by three")
                    report.triangle_count += len(positions) // 3
            except ValidationFailure as exc:
                report.error(f"{label}: {exc}")
            material = primitive.get("material")
            if material is not None and not (0 <= int(material) < len(materials)):
                report.error(f"{label} references invalid material {material}")

    if report.mesh_nodes == 0:
        report.error("default scene contains no visible mesh nodes")
    if report.draw_calls > 16:
        report.error(f"draw-call budget exceeded: {report.draw_calls} primitives > 16")
    if report.triangle_count >= 100_000:
        report.error(f"triangle budget exceeded: {report.triangle_count:,} >= 100,000")
    if not report.emissive_materials:
        report.error("no emissive material found for thrusters or work lights")
    if report.vertex_count:
        x, y, z = report.dimensions
        limits = (
            (("span X", x, 11, 16), ("height Y", y, 5, 8), ("length Z", z, 15, 21))
            if tender
            else (("span X", x, 28, 70), ("height Y", y, 8, 38), ("length Z", z, 70, 90))
        )
        if tender and abs(report.bounds_min[1]) > 0.001:
            report.error("the landing pads do not sit at local ground level")
        for label, value, low, high in limits:
            if not low <= value <= high:
                report.error(f"{label} is {value:.2f} m; expected {low}–{high} m")
    return report


def validate_file(path: Path, *, tender: bool = False) -> Report:
    document, binary = parse_glb(path)
    return validate_document(document, binary, tender=tender)


def _make_fixture(*, bad_length: bool = False) -> bytes:
    positions = [(-20.0, -5.0, -40.0), (20.0, -5.0, -40.0), (0.0, 5.0, 40.0)]
    binary = b"".join(struct.pack("<3f", *position) for position in positions)
    document = {
        "asset": {"version": "2.0", "extras": {"frontAxis": "+Z", "upAxis": "+Y"}},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}, "material": 0}]}],
        "materials": [{"emissiveFactor": [0.2, 0.5, 1.0]}],
        "accessors": [{"bufferView": 0, "componentType": 5126, "count": 3, "type": "VEC3"}],
        "bufferViews": [{"buffer": 0, "byteLength": len(binary)}],
        "buffers": [{"byteLength": len(binary)}],
    }
    json_data = json.dumps(document, separators=(",", ":")).encode()
    json_data += b" " * (-len(json_data) % 4)
    binary += b"\0" * (-len(binary) % 4)
    payload = (
        struct.pack("<II", len(json_data), JSON_CHUNK)
        + json_data
        + struct.pack("<II", len(binary), BIN_CHUNK)
        + binary
    )
    length = 12 + len(payload) + (4 if bad_length else 0)
    return struct.pack("<III", GLB_MAGIC, 2, length) + payload


def self_test() -> None:
    with tempfile.TemporaryDirectory(prefix="shipyard-validator-") as directory:
        good = Path(directory) / "good.glb"
        good.write_bytes(_make_fixture())
        report = validate_file(good)
        assert report.errors == [], report.errors
        assert report.triangle_count == 1
        assert report.draw_calls == 1
        assert report.dimensions == (40.0, 10.0, 80.0)
        document, binary = parse_glb(good)
        document["nodes"][0]["translation"] = [1, 0, 0]
        moved = validate_document(document, binary)
        assert any("non-identity transform" in error for error in moved.errors)

        document, binary = parse_glb(good)
        document["materials"][0]["emissiveFactor"] = [0, 0, 0]
        dark = validate_document(document, binary)
        assert any("no emissive material" in error for error in dark.errors)

        document, binary = parse_glb(good)
        primitive = document["meshes"][0]["primitives"][0]
        document["meshes"][0]["primitives"] = [dict(primitive) for _ in range(17)]
        overdrawn = validate_document(document, binary)
        assert any("draw-call budget" in error for error in overdrawn.errors)

        corrupt = Path(directory) / "bad-length.glb"
        corrupt.write_bytes(_make_fixture(bad_length=True))
        try:
            validate_file(corrupt)
        except ValidationFailure as exc:
            assert "header length" in str(exc)
        else:
            raise AssertionError("corrupt header length was accepted")
    print("self-test: 11 assertions passed")


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("glb", nargs="?", type=Path, help="GLB file to validate")
    parser.add_argument("--self-test", action="store_true", help="run internal fixture tests")
    parser.add_argument("--tender", action="store_true", help="use landed tender bounds")
    args = parser.parse_args(argv)
    if args.self_test:
        self_test()
        if args.glb is None:
            return 0
    if args.glb is None:
        parser.error("a GLB path is required unless --self-test is used")
    try:
        report = validate_file(args.glb, tender=args.tender)
    except (OSError, ValidationFailure) as exc:
        print(f"FAIL {args.glb}: {exc}", file=sys.stderr)
        return 1
    if report.vertex_count:
        x, y, z = report.dimensions
        print(
            f"geometry: {report.mesh_nodes} mesh node(s), {report.draw_calls} draw call(s), "
            f"{report.vertex_count:,} vertices, {report.triangle_count:,} triangles"
        )
        print(f"bounds: X {x:.2f} m × Y {y:.2f} m × Z {z:.2f} m")
    print(f"emission: {len(report.emissive_materials)} material(s)")
    for warning in report.warnings:
        print(f"WARN {warning}")
    for error in report.errors:
        print(f"ERROR {error}", file=sys.stderr)
    if report.errors:
        print(f"FAIL: {len(report.errors)} validation error(s)", file=sys.stderr)
        return 1
    print("PASS: GLB meets shipyard integration budgets")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
