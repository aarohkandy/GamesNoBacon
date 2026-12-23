# Cast heads from USC ICT FaceKit

The five heads of the cast (sil, mara, teo, ines, oda). Fictional people built from seeded identity coefficients plus a
hand-set shape field, never a likeness. Source: github.com/USC-ICT/ICT-FaceKit (MIT, LICENSE-ICT-FaceKit.txt; keep it
with any shipped head). Hair cards: kit/humans/hd. Skin, eyes and collars in the game: kit/skin.js, kit/collar.js.

Each person is one entry in `common.py` (`ROLES`: seeds, shape, colours).

On a render box (root = `FACE_ROOT`, scripts in `scripts/`, body GLBs in `body/`):

- `ict.py` caches the model once
- `tex.py -- <who> face|head|eye` skin and eye maps (only needed again when a shape changes)
- `export.py -- <who>` the master GLB and its spec and height maps
- `lineup.py -- <outdir> <who>...` grey front and three-quarter views, to judge shape alone

Then, with Node and the game's `node_modules` (meshoptimizer):

- `node compress.mjs ../out/ship <who>...` the shipped head (meshopt, about 3.3 MB) and `_lite` (about 16k triangles),
  maps at 1K (face) and 512 (back of head). Load with `loader.setMeshoptDecoder(MeshoptDecoder)`.

`index.html` + `page.js` + `shot.mjs` are a three.js test stage; without a GPU set `FACE_CHROME` and `FACE_GL`.

Output: kit/humans/out/head_<who>.glb (masters), kit/humans/out/ship/ (copy these to afterlight/assets/models/humans).
Bones spine_03 neck_01 head jaw eye_L eye_R, ARKit morph names, meshes include `mouth` (lining), `teeth`, `tongue`.
Heads are authored on sil's skeleton: offset them by the body's head bone (film/acting/head.js, `wearHead`).
