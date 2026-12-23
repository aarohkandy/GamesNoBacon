# Baked light (path-traced on the render boxes, read from textures on the Mac)

## Bake
    python3 kit/bake/bake.py afterlight wheelhouse deck quay      # any number of sets, run in parallel
Output: `kit/bake/maps/<game>/<set>/{lamp.webp, sky.webp, ao.webp, uv.bin, bake.json}` (about 1 to 2 MB a set).
Re-run after the set's geometry or lights change: a mesh whose vertex count differs keeps its live light and warns.

## Hook up (set owner, Afterlight: sets/index.js)
    cp kit/bake/apply.js  GamesNoBacon/afterlight/src/film/sets/baked.js
    cp -R kit/bake/maps/afterlight/. GamesNoBacon/afterlight/assets/bake/
In `sets/index.js`:

    import { applyBake } from './baked.js';
    // last line of createSet, just before `return set`:
    await applyBake(set, new URL('../../../assets/bake/' + name + '/', import.meta.url).href, renderer);

Nothing else. A set with no maps keeps its live lighting. It wraps `set.update`, `set.light` and `set.dispose`.

## What is baked, what stays live
- Baked: fixed lamps and fills with no shadow map (direct + bounce, soft shadows), hemisphere (as sky through the windows),
  moon; and the bounce of the shadow-casting key lights.
- Live: the shadow-casting lights' direct light, every light's specular, any light the film adds (key, rim, hand lantern).
- Baked lamps still light people. The lamp map holds no lamp colour or power: it is tinted every frame from
  `set.practicals[].light`, so flicker, lamps out and recolouring or dimming the lamps need no rebake.
  Rebake only when a light or wall moves.
- `light('first'|'day')` turns the bake off (only night is baked).
- People: one THREE.LightProbe, read from a path-traced grid at what the camera looks at.

## Strength, per set
`kit/bake/sets.json`: `skyGain`, `moonGain`, `lampGain` (in the bake), `lamp`, `sky`, `people`, `env`, `fill` (run time).
`fill` is the light-balance knob: cool irradiance [r,g,b] shaped by a path-traced occlusion map (`set.bake.fill.set(1,1,2)`).
Live in the console: `set.bake.gain.sky = 1.5`. `set.bake.night(false)` compares against the old light.

## Check
    cd GamesNoBacon/afterlight && python3 ../../kit/farm.py shot afterlight --no-build -- node ../../kit/bake/view.mjs afterlight wheelhouse <outdir>
Cameras per set: `kit/bake/views.json`. Frame time on the Mac: add `--perf`, run through `kit/slot.py perf`.
