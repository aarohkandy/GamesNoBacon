# Hair grooms

`groom.py` grows hair on a head and bakes it to cards for the games; `a_head.py` turns an exported head
GLB into the input it wants. Run both on a render box, not the laptop:

    blender -b --factory-startup --python a_head.py -- ROLE head_ROLE.glb OUT.blend   # FACE_ROOT=<face pipeline>
    blender -b --factory-startup --python groom.py -- --head OUT.blend --hairline OUT.blend.hairline.json \
      --style sil|mara|teo|ines|oda --game --out DIR

## Files
- `hair_<who>.glb`: meshes `hair` (cards) and `hair_scalp` (cap under them), `userData.hdHair` set.
- `hair_<who>_far.glb`: the light level the film swaps in from 2.5 m.
- `hair_<who>_aux.png`, `_scalp_aux.png`: only blue is used (per-strand id, scales highlights). Read as linear.
- Keep the glbs and the aux maps together; `kit/skin.js` loads them by name.

## Colour
Judge it under the film's own lamps (`film.js`), never a dim preview page: a colour that looked right
in a dim close-up turned beige in the film. Judge colour under the lamps the film uses, not under a preview lamp. Values that hold up there, linear:
dark copper about .14/.030/.002, dark brown .015 to .025, grey .12, white .23. `skin.js` mutes the colour
and greys the lamps, so a red needs a little more green and less blue than it looks like it should.

## The hairline
- An `edge` layer of very short fine cards of random length lies across the first 6 mm.
- Under them is one smooth scalp shadow on the cap. Alpha noise there read as a rash.
- `loosen()` splits any lock within 13 mm of the forehead hairline into two narrow sparse ones of different
  length. Whole locks stacked there read as a slab cut from paper, with a notch at the parting.
- The far level is built from the whole locks, so it does not turn wiry.
- `skin.js` fades the first 2 cm in from the cap's open edge, so the cap has to reach well below the hairline
  (`EXTEND` in `groom.py`) or the card roots show as a cut row.
- `skin.js` counts lamps behind the head half on hair, and ties the sharp highlight to the hair's colour.

## The probe
`film.js` + `film.html` + `probe.mjs` load the real set, bake, actor and lens and light them as the film
does. A spec is `{name, who, set, light, dist, fov, tint, shader, coat}`; run it through `kit/farm.py shot`.
`lipshot.js` + `lipshot.html` is the lip-sync clip's close-up (`kit/lips/proof/live.js`), with parts of the hair
switchable: `{who, hide, noShadow, far, turn, zoom, shader}`. `PAGE=lipshot.html OVERLAY=<dir from the repo root>`
serves candidate hair to the browser only, and `SKIN=1` serves `kit/skin.js`. Nothing is written into the game.

`head.py` and `render.py` belong to the earlier head experiment (Blender Studio Human Base Meshes, CC0).
