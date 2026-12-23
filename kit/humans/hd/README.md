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
in a dim close-up turned beige in the film. Keep albedo near real hair, linear: dark brown .02 to .04,
auburn about .08/.035/.018, grey .1 to .2, white at most .3.

## The hairline
Two layers make it: an `edge` layer of very short fine cards of random length across the first 6 mm, and
under them one smooth scalp shadow on the cap (no alpha noise, which read as a rash). `skin.js` fades the
first 2 cm in from the cap's open edge, so the cap has to reach well below the hairline (`EXTEND` in
`groom.py`) or the ramp is erased and the card roots show as a cut row. `skin.js` also counts lamps behind
the head half on hair: at full strength the blue rim dyed red hair mauve.

## The probe
`film.js` + `film.html` + `probe.mjs` load the real set, bake, actor and lens and light them as the film
does. A spec is `{name, who, set, light, dist, fov, tint, shader, coat}`; run it through `kit/farm.py shot`.

`head.py` and `render.py` belong to the earlier head experiment (Blender Studio Human Base Meshes, CC0).
