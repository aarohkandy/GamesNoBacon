
## Textures (Rain District)
CC0 scans from Poly Haven (https://polyhaven.com), 1k JPG diffuse, normal and roughness, in `public/textures/`:
`cobble` = cobblestone_floor_08, `brick` = brick_wall_006, `concrete` is drawn for this game
(no scan),
`planks` = brown_planks_03, `plaster` = peeling_painted_wall (recoloured, run marks added),
`iron` (painted, welded steel plate) is composed from metal_plate_02 and rusty_metal_04; `cobble_r`
carries the cobblestone_floor_08 height in red and its roughness in green; `brick` is recoloured with soot.
`hessian` = hessian_230 (colormass, Rico Cilliers; stains added), `shutter` = rusty_painted_metal (Amal Kumar),
both 512 px.

## Props (Rain District)
CC0 scanned models from Poly Haven, textures resized to 512 px, in `public/props/`:
Barrel_01 (Jorge Camacho), wooden_crate_02 (James Ray Cock, Jurita Burger), wooden_bucket_01
(James Ray Cock), lifebuoy (Hank Kaamura), old_tyre (MP), planter_pot_clay (Amal Kumar),
painted_wooden_bench (Kirill Sannikov), vintage_suitcase (Maximilian Schuster),
painted_wooden_chair_01 (Kuutti Siitonen), barrel_stove (MP).
wooden_lantern_01 (Poly Haven, CC0 1.0: https://polyhaven.com/license), copied from
`../afterlight/assets/models/sets/` and packed into one 512 px .glb.

## Body movement (night crew)
Walk and stance in `public/motion/` are cut and retargeted from "The 100STYLE Dataset - Ian Mason"
(https://www.ianxmason.com/100style/), CC BY 4.0.

## Story ambience, footsteps and music
`public/audio/space/` (played by `tactical/client/kit/space.js`): footsteps, cloth, breath, creaks, drips,
water, wind, bell buoy and most rain from the USC Cinema / Sunset Editorial effects library, CC0, via
archive.org (collection `usc-sound-effect-archive`). Gutter from Wikimedia Commons `Gutter.ogg` by aldor,
public domain. Furnace, motor, steam, shudder, fog horn, waves and flags from the same USC library
(every source file, its address and SHA-1: `public/audio/space/sources.json`). Rain on a tin shed (Duane Null), on a glass roof (Piotrek Zyla) and single drops (those two
and maciej janasik), radio aporee on archive.org, Public Domain Mark.

`public/audio/score/parallax/` (played by `tactical/client/kit/score.js`): original score played on
VSCO 2 CE, VCSL (CC0) and University of Iowa MIS samples.
Voices cut from VocalSet by Wilkins, Seetharaman, Wahl and Pardo (CC BY 4.0), edited:
single sustained notes cut out, retuned, looped, filtered and mixed with other instruments.
https://zenodo.org/records/1193957 · https://creativecommons.org/licenses/by/4.0/

`tactical/client/throw-gate-weights.js` (the small judge of camera throws): trained on hand points measured
from the IPN Hand dataset by Benitez-Garcia, Olivares-Mercado, Sanchez-Perez and Yanai (CC BY 4.0), and on
our own rendered hands. None of the videos is shipped.
https://gibranbenitez.github.io/IPN_Hand/ · https://creativecommons.org/licenses/by/4.0/

`src/light-net-weights.js` (the second pair of eyes: finds a fist or an open hand in the camera picture):
trained on the same IPN Hand videos (01 to 04; CC BY 4.0, hands labelled by MediaPipe) and on our own rendered
hands on MPFB bodies (CC0). The videos are not shipped. The net and its code are ours.

## Effects (the throw, the gather, the arrival, what falls, lamps, the hand radio)
`public/audio/fx/` (played by `tactical/client/sound.js`): cut from recordings of the USC Cinema / Sunset
Editorial effects library, CC0 1.0, via archive.org (collection `usc-sound-effect-archive`): flashbulb,
electrical discharge, gas flame and jets, flare, match, handbell, thumps, cloth, tarp, water, iron pipes, metal,
body falls and radio static. Trimmed, filtered, layered and levelled. Every source file, its address and its
SHA-1 are in `public/audio/fx/sources.json`; licence text in `public/audio/fx/CC0-1.0.txt`.

## People
Every person is from the shared cast in `../kit/people`: Microsoft Rocketbox avatar library and animations,
MIT, Copyright (c) Microsoft Corporation. Some motion is from mocap.cs.cmu.edu (database created with funding
from NSF EIA-0196217; BVH conversion by B. Hahne, via github.com/una-dinosauria/cmu-mocap). Textures are read
with the Basis Universal transcoder, Binomial LLC, Apache 2.0, changed for this project as noted in
`../kit/people/assets/basis/LICENSE.txt`. Licence texts are beside the files.

## Voices
`public/audio/voices/` and `scripts/voice/refs/`: every voice is synthetic and invented, described in words.
No real person was recorded, named, cloned or imitated. Made with Qwen3-TTS 1.7B VoiceDesign and Base
(https://huggingface.co/Qwen, Apache 2.0); recurring characters are held by copying their own designed take.
Takes were chosen with faster-whisper small.en (MIT), DistillMOS (MIT) and the Chatterbox voice encoder (MIT).
Render again with `node scripts/voice/render.mjs`.
