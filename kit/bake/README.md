# Baked light (path-traced in Blender, read from textures on the Mac)

## Truth mode: the game beside a path-traced picture of the same scene
    python3 kit/bake/truth.py crosswind first-start          # title picture; about 1.5 min on the M3 Pro
    python3 kit/bake/truth.py afterlight <segment> --play    # press Continue, then look
    node kit/segments.mjs <game>                             # the segment names
Writes `round2/light/<game>/truth/<segment>/{game.jpg, truth.jpg, compare.jpg (game left, truth right), report.json}`;
`--out DIR` puts them elsewhere. Any camera: `--cam x,y,z:x,y,z:fov` (from:to:vertical fov, game metres).
Any moment: `--drive my.mjs` (`export default async page => { ...clicks, keys... }`). `--wait S` settles longer (8).
It hooks three.js in the running game, so no per-set loader: it exports every visible mesh, the lamps (point, spot,
shadow-casting directional, rect), glowing surfaces and the sky as drawn, and renders them with Cycles at 1920x1080,
denoised, with the game's exposure, tone curve and fog. Menus and HUD are hidden in both.
Removed as fill: hemisphere, ambient, probes and probe grids, the environment map, directional lights without shadow
(`--keep-dir` keeps them). `--strict` also removes lamps with no glowing thing within 0.8 m; `--drop RE` by name.
`report.json`: brightness of both (0-255 dark/median/bright), every lamp with `source` (metres to the nearest glowing
surface), what was removed, and `skipped`/`warnings`. READ THOSE before believing a difference: sprites, additive glows,
flames, smoke and rain drawn by custom shaders are not in the truth, and no bloom, grade or vignette is applied.
Materials painted by a patched shader get the colour the game shows from that camera; their roughness stays the plain
one, so puddles painted by a shader are missing and wet ground looks drier than in the game. Things drawn in a second
scene over the world (first-person hands, weapon) are not in the truth either. The M3 queue is shared and not first come,
first served: a picture takes about 90 s once it starts and has waited over 40 minutes for a place.

## Bake
    python3 kit/bake/bake.py afterlight wheelhouse deck quay      # any number of sets, three at a time, on a render box
    python3 kit/bake/bake.py --m3 crosswind blackwater            # the same on the M3 Pro (Cycles on Metal)
    python3 kit/bake/bake.py --m3 parallax ridge cape             # Parallax: a set is a map
    python3 kit/bake/bake.py [--m3] --check afterlight quay deck  # no render: exit 1 if the maps no longer fit
Output: `kit/bake/maps/<game>/<set>/{lamp.webp, sky.webp, ao.webp, uv.bin, bake.json}` (about 1 to 2 MB a set).
Re-run after the set's geometry or lights change. A mesh that changed or vanished is LOUD: the game prints
`console.error` `STALE BAKE <game>/<set>: n/m meshes match ...` with the mesh names and sets `set.bakeStale`; `--check`
says the same before you ship (it also lists meshes added since the bake). Copy `apply.js` again to get this in a game.
Full bakes belong on the render boxes: one wheelhouse bake took 222 s there (203 s in Blender). On a busy M3 Pro the
same bake waited 19 min for a place, then took 309 s and ran out of GPU memory, which leaves black maps; bake.py now
FAILS on that. Use `--m3` when the servers are unavailable and the M3 is quiet. Truth mode retries by itself.
Keep no more than two `--m3` sets going at once (bake.py runs up to three; five places are shared by everyone).
Lamps in a bake are lights only: glowing windows and signs light nothing in a bake (they do in truth mode).

## Hook up (Parallax: done, one bake per campaign place)
    python3 kit/bake/bake.py parallax south-quay            # a set is a place id from places.js
    cp kit/bake/maps/parallax/south-quay/{bake.json,uv.bin,lamp.webp,sky.webp,ao.webp} GamesNoBacon/parallax/public/light/south-quay/
`tactical/client/baked.js` (its own loader, not apply.js) wears them: `PLACE_BAKE` there switches a place off, `STRENGTH`
tunes it. Only turbine and flight-deck are on: the other seven looked no better than the live light. lamp.webp is the lamps' bounce only (direct light stays live), sky.webp
is how much sky a surface sees. Instanced, transparent and by-vertex-rewritten meshes stay live.

## Hook up (Afterlight: already done, film.js calls applyBake for every set)
    cp kit/bake/apply.js GamesNoBacon/afterlight/src/film/baked.js
    cp -R kit/bake/maps/afterlight/<set> GamesNoBacon/afterlight/assets/bake/
A set with no maps keeps its live lighting. A set where any mesh no longer matches also stays wholly live, with a warning.
Only wheelhouse, quay and deck are switched on. vault, office, ward, memory, sump, heights and tower have `aoOnly`
entries in sets.json and can be baked, but their picture hardly changes, so film.js does not load them. market is not baked.

## Hook up (Crosswind, Blackwater: done, in storm-scene.js)
    cp kit/bake/apply.js GamesNoBacon/crosswind/client/baked.js
    mkdir -p GamesNoBacon/crosswind/public/light/blackwater
    cp kit/bake/maps/crosswind/blackwater/{bake.json,uv.bin,ao.webp} GamesNoBacon/crosswind/public/light/blackwater/

    import { applyBake, loadBake } from './baked.js'
    // early, so the files arrive while the street is built
    const bakeFiles = new URLSearchParams(location.search).has('bake') && loadBake('/light/blackwater/')
    // after materialsReady(), before the first render or compile
    if (bakeFiles) await applyBake({ group: scene, inPlace: true }, '/light/blackwater/', renderer, bakeFiles)

`inPlace` patches the scene's own materials, so no extra shader program is compiled. Leave it off where materials are
shared between scenes (Afterlight).

OFF by default: p95 frame time on a busy Mac was about 32 ms with it and 26 ms without. Its maps are left out of
`public/`, so nothing is downloaded; to try it, copy them there (above) and add `?bake` to the address. `config.aoOnly` in bake.json: the game
keeps all its own light; the path-traced occlusion only darkens indirect light (its own sampler and `bakeUv` attribute,
on top of any `aoMap` the material already has), so nothing is added,
nothing is counted twice and the fusebox blackout needs no code. Not in the bake, because a match changes them:
everything `city-changes.js` builds (chandlery walls and boards, burnt passage, paraffin drum, crane crates and slings,
flood water, fusebox and dock lamp), plus the tram, rail signals and fires.

## What is baked, what stays live
- Baked: fixed lamps and fills with no shadow map (direct + bounce, soft shadows), hemisphere (as sky through the windows),
  moon; and the bounce of the shadow-casting key lights.
- Live: the shadow-casting lights' direct light, every light's specular, any light the film adds (key, rim, hand lantern).
- Baked lamps still light people. The lamp map holds no lamp colour or power: it is tinted every frame from
  `set.practicals[].light`, so flicker, lamps out and recolouring or dimming the lamps need no rebake.
  Rebake only when a light or wall moves.
- `light('first'|'day')` turns the bake off (only night is baked).
- People: one THREE.LightProbe, read from a path-traced grid at what the camera looks at.
- A double-sided sheet wound towards the surface under it (the patch on the lorry canvas) is turned round before baking.

## Wet ground
`shadeOnly` (material name regex) + `shade` (0..1): those meshes keep live light and reflections and are only darkened
by the baked occlusion. `keepEnv: true` keeps the set's own reflection capture. Used on the quay.

## Strength, per set
`kit/bake/sets.json`: `skyGain`, `moonGain`, `lampGain` (in the bake), `lamp`, `sky`, `people`, `env`, `fill` (run time).
`fill` is the light-balance knob: cool irradiance [r,g,b] shaped by a path-traced occlusion map (`set.bake.fill.set(1,1,2)`).
Live in the console: `set.bake.gain.sky = 1.5`. `set.bake.night(false)` compares against the old light.

## Check
    python3 kit/bake/bake.py --views <dir under /private/tmp> afterlight wheelhouse     # before/after stills with the bake (Afterlight)
Quick test: add `--cfg '{"size":1024,"samples":96,"probeSamples":24}'` (about 90 s).
Cameras per set: `kit/bake/views.json`. Frame time on the Mac: add `--perf`, run through `kit/slot.py perf`.
