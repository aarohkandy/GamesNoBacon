# Face path A: heads from USC ICT FaceKit

Fictional people from random identity coefficients (Sil = seed 27), never a likeness. Source: github.com/USC-ICT/ICT-FaceKit (MIT, LICENSE-ICT-FaceKit.txt; keep it with any shipped head). Hair cards: kit/humans/hd.

Runs on the render box in ~/gamesnobacon/face-a (source under src/ict, scripts under scripts/):
- `ict.py` cache the model; `sheet_ids.py -- first count step outdir` clay contact sheets
- `tex.py -- sil face|head|eye` procedural skin and eye maps
- `render.py -- sil variants.json` Cycles; `export.py -- sil` GLB + spec/height maps
- `index.html` + `page.js` + `shot.mjs` the three.js frame (kit/skin.js); without a GPU set FACE_CHROME and FACE_GL

Output: kit/humans/out/head_sil.glb (bones spine_03 neck_01 head jaw eye_L eye_R, ARKit morph names + HUMANS.md aliases).
Attach: swap its skeleton's bones for the body's by name, hide the body's own head meshes (see `assemble` in page.js).
