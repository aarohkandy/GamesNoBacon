# Afterlight credits and licences

## People (`../kit/people`)
Characters and movement: Microsoft Rocketbox avatar library, MIT, Copyright (c) Microsoft Corporation
(`../kit/people/LICENSE-rocketbox.txt`, `assets/clips/LICENSE-rocketbox.txt`). Basis Universal transcoder,
Binomial LLC, Apache 2.0 (its JavaScript was changed, see `../kit/people/assets/basis/LICENSE.txt`). Some clips: "The data used in this project was obtained from mocap.cs.cmu.edu.
The database was created with funding from NSF EIA-0196217." (BVH conversion by B. Hahne).

## Textures and props (`assets/textures/`, `assets/models/sets/`)
CC0 scans and models from Poly Haven (https://polyhaven.com).

## Music (`assets/audio/score/`)
Original score played on VSCO 2 CE, VCSL (CC0) and University of Iowa MIS samples.

## Ambience and footsteps (`src/space/`)
CC0 and public-domain recordings; sources and licence texts in `src/space/licences/`.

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

The newspaper, posters, lantern tag, gate board and clock dials are drawn by the game's own code. The family photograph (assets/art/family-quay.jpg) is one render made for the game: the woman is the cast's own body; the two children, the quay and the ship are modelled by the render script. The opening picture of Mara (assets/art/mara-opening.jpg) is a still the game rendered of her on the boat's deck (round2 render script, the cast's own body and the game's own lantern and set). The handwriting on private papers is drawn stroke by stroke by src/film/lettering.js; it uses no font.

Mara's hand in the picture is cut from the shared cast (`../kit/people`, Microsoft Rocketbox, MIT).
