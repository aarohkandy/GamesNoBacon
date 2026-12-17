# Parallax shipyard

Both models are original, self-contained binary glTF files. The game needs only the GLBs. Each uses a single mesh node with twelve primitives, a shared internal surface map, and three emissive materials. The Blender source and review stills are optional.

| Asset | Span × height × length | Triangles | Placement |
| --- | --- | ---: | --- |
| [Kestrel 74](kestrel.glb) | 57.35 × 19.28 × 79.20 m | 43,250 | Long-range orbital rescue carrier in flight. Origin near the hull center. |
| [Tern 04](tern.glb) | 13.66 × 6.30 × 17.75 m | 13,712 | Dock tender with four landing pads on local Y = 0. |

## In the scene

Both assets use glTF metres, +Y up, +Z nose, identity transforms, and no bones. Use a normal GLTFLoader without a Draco or KTX decoder. Each model is static. Animate its group for flight. Give the dark canopy and nickel engine shells an environment map and a directional key light. Keep the emissive engines and navigation strips visible against darker backdrops. For a low-cost pass, reuse materials, cull the carrier behind opaque walls, and disable its dynamic shadow casts beyond the hangar.

The front carrier review places the camera at (85, 52, 80), aimed at (0, 1, −1). The stern camera is at (−84, 45, −103), aimed at (0, 1.75, −6.5). The tender camera is at (18, 11, 23), aimed at (0, 2.8, 0). Coordinates are relative to each craft in glTF space.

## Generate and verify

Run from this folder with Blender 5.1 or compatible. The generator uses the bundled Blender Python environment. Each ship runs in a separate process to keep its scene and mesh buffers independent. The import check reloads the delivered GLB into an empty Blender scene. Add `--preview` after the argument separator to refresh the small CPU reference renders.

```sh
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
"$BLENDER" -b -t 2 --factory-startup --python-exit-code 1 -P kestrel.py -P check_export.py --
"$BLENDER" -b -t 2 --factory-startup --python-exit-code 1 -P tern.py -P check_export.py -- --tender
python3 validate.py --self-test kestrel.glb
python3 validate.py --tender tern.glb
```

To review the actual binary without regenerating it, run `"$BLENDER" -b -t 2 --factory-startup --python-exit-code 1 -P check_export.py -- --preview` for Kestrel, adding `--tender` for Tern. The stills are [front](kestrel.jpg), [stern](stern.jpg), and [landed tender](tern.jpg). They use studio lights and are separate from game captures.

Optional offline code checks after installing development tools are `ruff check *.py` and `pyright --pythonpath .venv/bin/python *.py`. The type-check environment uses Python 3.13, NumPy and the `fake-bpy-module-5.1` type stubs. Pyright can report that the native Blender modules lack Python source. Use the Blender import tests above to exercise that runtime directly.
