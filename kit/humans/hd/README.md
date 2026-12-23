# Hair (and face path C)

`groom.py` grows a strand groom on any head mesh and bakes it to hair cards. Run it on the box:

    blender -b --factory-startup --python groom.py -- --head HEAD.{glb,obj,ply,blend} --style mara|sil --out DIR
    # no eye meshes? add --eyes "x,y,z x,y,z"  (left then right, Blender Z-up)

## Using the files (out/ = my head, out/a/ = ICT head, out/b/ = scan head)
- `hair_<style>.glb`: meshes `hair` + `hair_scalp`, materials `hair_<style>` and `hair_<style>_scalp`,
  in the SAME coordinate space as the head it was fitted to. No transform needed: add it to the scene,
  then `headBone.attach(gltf.scene)` if the head moves.
- MASK alpha, two sided; use `alphaToCoverage` with MSAA. UV V axis = root to tip. Colour is final
  (natural tone x AO x root-to-tip), do not recolour. `userData.hdHair` is set on both materials.
- Real-time shader (skin.js): groom with `--game` (many thin cards, lighter auburn, hair-coloured scalp so no
  parting shows bare). Leave the material colour at 1.0; no gain needed. Copy the glb AND its `_aux` pngs together.
- `_aux.png`: R = AO, G = root-to-tip, B = per-strand id. `_flow.png`: RG = strand direction in UV space.
- Cycles: append `hair_strands` (curves) and `hair_scalp` from `hair_<style>_strands.blend`
  (on render-1, `~/gamesnobacon/heads/out{,/a,/b}/`; too big to keep here).

`head.py` builds my head from Blender Studio's Human Base Meshes v1.4.1 (CC0; "Body Female - Realistic"
by Dan Ulrich). Licence text is beside the download on render-1.
