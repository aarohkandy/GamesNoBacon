# Afterlight credits and licences

## People (`../kit/people`)
Characters and movement: Microsoft Rocketbox avatar library, MIT, Copyright (c) Microsoft Corporation
(`../kit/people/LICENSE-rocketbox.txt`, `assets/clips/LICENSE-rocketbox.txt`). Basis Universal transcoder,
Binomial LLC, Apache 2.0 (its JavaScript was changed, see `../kit/people/assets/basis/LICENSE.txt`). Some clips: "The data used in this project was obtained from mocap.cs.cmu.edu.
The database was created with funding from NSF EIA-0196217." (BVH conversion by B. Hahne).

## Textures and props (`assets/textures/`, `assets/models/sets/`)
CC0 scans and models from Poly Haven (https://polyhaven.com; licence in `licences/PolyHaven.txt`). The exception is
`assets/models/sets/sleepers/` (below). Checked against Poly Haven's published MD5s on 24 December 2026: the 30
files of brick_wall_006, cobblestone_floor_08, dark_wood, hessian_230, plastered_wall_04, roof_slates_02,
rustic_stone_wall_02, rusty_metal_02, rusty_painted_metal and weathered_brown_planks in `assets/textures/` are
byte-identical to the 1k originals. In `assets/models/sets/` every model's `.bin` mesh is byte-identical to the
original of the same name (textures too for Barrel_01, hanging_industrial_lamp, industrial_wall_lamp, lifebuoy,
old_tyre, planter_pot_clay, seadogs_compass, vintage_radio_transceiver, wooden_bucket_01 and wooden_crate_02;
the others' textures are resized).

`assets/models/sets/sleepers/sleepers.glb`: made by `scripts/render-sleepers.py` from MakeHuman system assets and
face units (both CC0).

## Surfaces and pictures made for this game (`assets/models/*.jpg`)
`scripts/make-textures.py` makes these from Poly Haven CC0 scans (recoloured, and in places combined with our own
drawing): boat-brass (rust_coarse_01), boat-console (painted_plaster_wall), boat-deck (dark_wood), boat-enamel
(white_rough_plaster), boat-lacquer and cabin-oak (wood_table_001), cabin-paint (painted_plaster_wall), city-brick
(brick_wall_006), city-lime (plastered_wall_04, brick_wall_006), city-stone (sandstone_blocks_05), city-steel
(painted_plaster_wall, rusty_metal_02), city-squall (the sky kloofendal_overcast_puresky), plant-concrete
(concrete_wall_008), plant-iron and vault-bronze (rust_coarse_01), vault-slate (rock_face_03), and vault-doors (our
own relief, drawn by the script; grain from rusty_metal_02). `scripts/make-skyline.py` renders tower-skyline from
geometry written in the script, with no image input.

## Music (`assets/audio/score/`)
Original score played on VSCO 2 CE, VCSL (CC0) and University of Iowa MIS samples.

## Ambience and footsteps (`src/space/`)
CC0 and public-domain recordings; sources and licence texts in `src/space/licences/`.

## Sound effects (`assets/audio/field/`, `foley/`, `voyage/`)
Synthesized from noise and tones by the `render*.py` script beside the files, which names each file it writes and
reads no recording (scripts and files entered the repository in the same first commit).

The ten files in `assets/audio/score/` are byte-identical to `../kit/score/afterlight/`, written by
`../kit/score/src/afterlight.py`.

## Voices (`assets/voices/`)
Invented synthetic voices; no real person recorded or cloned. Maya1 (Maya Research, Apache 2.0, with SNAC, MIT)
and Qwen3-TTS (Qwen team, Apache 2.0). Details in `scripts/voice-sources.md`.

## Code and type
three.js (MIT, `assets/vendor/three/LICENSE.txt`). Bodoni Moda, Fraunces, Manrope and IBM Plex Mono
(SIL Open Font License, texts in `assets/fonts/`).

## Places and objects added for the opening

All from [Poly Haven](https://polyhaven.com), CC0 1.0 (public domain), downloaded at 1k; textures resized to 512 px.

- Models in `assets/models/sets/`: wooden_lantern_01, vintage_suitcase, wicker_basket_01,
  painted_wooden_table, painted_wooden_chair_01, painted_wooden_shelves, brass_pot_01, pot_enamel_01, wooden_cutting_board,
  standing_picture_frame_01, barrel_stove, jug_01, wooden_bowl_01, wooden_spoon, food_apple_01, tea_set_01,
  yellow_onion, wine_bottles_01, vintage_oil_lamp, wall_clock, brass_pan_01, ceramic_pot, painted_wooden_bench,
  rubber_boots, potted_plant_04, book_encyclopedia_set_01, painted_wooden_stool.
- `assets/models/sets/fronts/fronts.glb` (three house fronts) and `assets/textures/city-colour.jpg`, `city-mask.jpg`
  (the far city, rendered from them) are assembled from Poly Haven's modular_urban_apartments_facade and
  modular_factory_facade, CC0 1.0.

Other pictures: `assets/art/title-quay.webp` is the game's own quay, a 1280x720 render-server capture of the title with the menu
hidden, scaled to 1920x1080 (`scripts/title-still.mjs` captures the same view);
`assets/art/loading.jpg` is a frame of the running game written by the `plate` step of `tests/screen.mjs` (added in
the same commit as the picture); `assets/art/kitchen-view.jpg` is rendered by `scripts/render-kitchen-view.py` (a
re-render on 24 December matched it pixel for pixel); `preview.jpg` is the live title view captured from the running
game (`../launcher/public/art/README.md`); `assets/art/open-walk.webp` is the first walk's opening frame, captured from the running game at 1920x1080 with the words hidden. `assets/beacon.svg` is written by `scripts/make-icon.py`. The baked light
in `assets/bake/` is computed from the game's own sets by `../kit/bake/bake.py`.

The newspaper, posters, lantern tag, gate board and clock dials are drawn by the game's own code. The family photograph (assets/art/family-quay.jpg) is one render made for the game: the woman is the cast's own body; the two children, the quay and the ship are modelled by the render script. The opening picture of Mara (assets/art/mara-opening.jpg) is a still the game rendered of her on the boat's deck (round2 render script, the cast's own body and the game's own lantern and set). The handwriting on private papers is drawn stroke by stroke by src/film/lettering.js; it uses no font.

Mara's hand in the picture is cut from the shared cast (`../kit/people`, Microsoft Rocketbox, MIT).
