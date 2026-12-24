# Crosswind asset credits

The Credits screen in the game (`index.html`) is the short, plain version of this file: add new credits to both.


## Blackwater surface scans

Poly Haven makes its texture assets available under [Creative Commons CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Its [asset license](https://polyhaven.com/license) permits local distribution and modification. The original photographs and scans remain credited to their creators below.

| Material | Poly Haven source | Artist | Tile width |
| --- | --- | --- | ---: |
| asphalt | [Worn Asphalt](https://polyhaven.com/a/worn_asphalt) | Amal Kumar | 2.00 m |
| plaster | [Worn Cracked Plaster](https://polyhaven.com/a/worn_cracked_plaster) | Amal Kumar | 1.80 m |
| stone | [Stone Brick Wall 001](https://polyhaven.com/a/stone_brick_wall_001) | Dimitrios Savva, Rico Cilliers | 2.50 m |
| rust | [Rusty Metal 04](https://polyhaven.com/a/rusty_metal_04) | Amal Kumar | 2.00 m |
| cobbles | [Cobblestone Floor 08](https://polyhaven.com/a/cobblestone_floor_08) | Rob Tuytel | 2.00 m |
| brick | [Worn Brick Wall](https://polyhaven.com/a/worn_brick_wall) | Amal Kumar | 2.00 m |
| concrete | [Cracked Concrete 02](https://polyhaven.com/a/cracked_concrete_02) | Charlotte Baglioni | 2.23 m |
| masonry | [Rough Plaster Brick](https://polyhaven.com/a/rough_plaster_brick) | Rob Tuytel | 1.50 m |
| timber | [Weathered Brown Planks](https://polyhaven.com/a/weathered_brown_planks) | Dimitrios Savva, Rico Cilliers | 1.80 m |
| slate | [Roof Slates 03](https://polyhaven.com/a/roof_slates_03) | Rob Tuytel | 3.00 m |

The game bundles the 1024 × 1024 diffuse, OpenGL normal and combined ambient occlusion, roughness and metalness textures. Source JPEGs were checked against the MD5 values published by Poly Haven and recompressed as 4:4:4 JPEGs where smaller. Each packed map stores ambient occlusion in red, roughness in green and metalness in blue. All textures load from the local game server.

The surfaces that go by their Poly Haven names (`client/materials.js`), also CC0, converted from Poly Haven's 1k or 2k JPEGs: colour and OpenGL normal at 1024, packed occlusion and roughness at 512. The two painted scans keep their wear in grey so the game can give the paint its colour. `cobbles-orm.jpg` also holds the setts' height in its blue channel.

| Material | Poly Haven source | Artist | Tile width |
| --- | --- | --- | ---: |
| brick_wall_10 | [Brick Wall 10](https://polyhaven.com/a/brick_wall_10) | Dimitrios Savva | 1.90 m |
| large_sandstone_blocks | [Large Sandstone Blocks](https://polyhaven.com/a/large_sandstone_blocks) | Rob Tuytel | 3.00 m |
| painted_plaster_wall | [Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall) | Amal Kumar | 2.00 m |
| concrete_pavement | [Concrete Pavement](https://polyhaven.com/a/concrete_pavement) | Charlotte Baglioni | 1.80 m |
| brown_planks_03 | [Brown Planks 03](https://polyhaven.com/a/brown_planks_03) | Rob Tuytel | 1.00 m |
| distressed_painted_planks | [Distressed Painted Planks](https://polyhaven.com/a/distressed_painted_planks) | Rob Tuytel | 1.60 m |
| green_metal_rust | [Green Metal Rust](https://polyhaven.com/a/green_metal_rust) | Rob Tuytel | 1.00 m |
| hessian_230 | [Hessian 230](https://polyhaven.com/a/hessian_230) | colormass, Rico Cilliers | 0.27 m |

## Files the project made from credited sources

`public/materials/brick_pale-color.jpg` is our own colour map made from the colour map of [Brick Wall 10](https://polyhaven.com/a/brick_wall_10) (CC0, Dimitrios Savva, above), washed to grey (`client/materials.js`).
`client/wire-set.jpg` is our own render of the game's wire set (`client/wire-set.js`), made from the CC0 models in `public/fp/wire.glb` (Vintage Radio Transceiver, Mateusz Sadek, above).
`public/dress/cover/cover.glb` is our own Blender export of the CC0 models Wooden Military Crate, Cement Bag, Old Military Crate, Wooden Crate 01 and Wooden Crate 02 (all above, 1k textures), each scaled to a unit box.

## The screens

`client/skin/` (printed paper, enamel glaze, brass, and the chipped rim with its screws) is composed from the Poly Haven CC0 scans listed in this file: Painted Plaster Wall (Amal Kumar), Hessian 230 (colormass, Rico Cilliers), Cracked Concrete 02 (Charlotte Baglioni) and Rusty Metal 04 (Amal Kumar). The loading screen's planks are Dark Wood (Dario Barresi, Dimitrios Savva, Rico Cilliers).

## Blackwater set dressing

Poly Haven CC0 assets used in `public/dress`, fetched from the Poly Haven API with published MD5 values checked, then resized (512 px for props, 1024 px for surfaces and the bust).

| Asset | Poly Haven source | Artist |
| --- | --- | --- |
| painted_plaster_wall | [Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall) | Amal Kumar |
| dark_wood | [Dark Wood](https://polyhaven.com/a/dark_wood) | Dario Barresi, Dimitrios Savva, Rico Cilliers |
| herringbone_parquet | [Herringbone Parquet](https://polyhaven.com/a/herringbone_parquet) | Jenelle van Heerden, Sergej Majboroda |
| hessian_230 | [Hessian 230](https://polyhaven.com/a/hessian_230) | colormass, Rico Cilliers |
| painted_wooden_chair_01 | [Painted Wooden Chair 01](https://polyhaven.com/a/painted_wooden_chair_01) | Kuutti Siitonen |
| wooden_table_02 | [Wooden Table 02](https://polyhaven.com/a/wooden_table_02) | Serhii Khromov |
| bar_chair_round_01 | [Bar Chair Round 01](https://polyhaven.com/a/bar_chair_round_01) | Dairon Sanchez |
| barrel_stove | [Barrel Stove](https://polyhaven.com/a/barrel_stove) | MP |
| wine_barrel_01 | [Wine Barrel 01](https://polyhaven.com/a/wine_barrel_01) | James Ray Cock |
| marble_bust_01 | [Marble Bust 01](https://polyhaven.com/a/marble_bust_01) | Rico Cilliers |
| ceramic_vase_01 | [Ceramic Vase 01](https://polyhaven.com/a/ceramic_vase_01) | James Ray Cock |
| painted_wooden_bench | [Painted Wooden Bench](https://polyhaven.com/a/painted_wooden_bench) | Kirill Sannikov |
| vintage_suitcase | [Vintage Suitcase](https://polyhaven.com/a/vintage_suitcase) | Maximilian Schuster |
| wooden_bucket_01 | [Wooden Bucket 01](https://polyhaven.com/a/wooden_bucket_01) | James Ray Cock |

Strike handbills and port photographs are drawn by `client/dress-posters.js`; they are original.

## First-person arms

`public/fp/arms-*.glb`: hands and sleeves cut from two Microsoft Rocketbox avatars (Male_Adult_03 and Pilot_Male_02), [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT licence (`../kit/people/LICENSE-rocketbox.txt`). Modified: arms only, clothes recoloured, skin repainted with a roughness map and finer normals, sleeves rewoven in a herringbone drawn by our own script.

## Guns, vehicles, cargo and the wire set

[Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/) models, obtained through the Objaverse dataset. Modified: rescaled, parts separated or joined, decimated, textures resized.

| In the game | Model | Author |
| --- | --- | --- |
| Gust (`public/fp/guns.glb`) | [Thompson submachine gun](https://sketchfab.com/3d-models/914b7507bfc0400192f68a0b32183e02) | Kirhl |
| Vector | [M1 Carbine](https://sketchfab.com/3d-models/d9edbccc56fe4b6db765ebc494dc2ceb) | roelandvermeulen |
| Coach gun | [Double Barrel Shotgun](https://sketchfab.com/3d-models/04741a40f2224cffafc343b0236d5bbe) | Pepego |
| Tram (`public/dress/street/street.glb`) | [Falkenried A - old tram](https://sketchfab.com/3d-models/543c7d2661b5408ea0c371ec713a21df) | RafalTlalka |
| Lorries | [Opel Blitz Truck](https://sketchfab.com/3d-models/9fedd4afac6d400884b90a95451a4835) | lokeig |
| Saloon cars (`public/dress/car/car.glb`, licence text beside it) | [1936 Cord 812 Look-alike 3D model](https://sketchfab.com/3d-models/9820520a86a9429db1b7c18efa3e2430) | robinmikart |

`public/fp/guns-world.glb`, the guns other players hold, is cut from the five guns of `guns.glb` (the three above and the two Poly Haven ones below): joined, decimated to two levels of detail and baked to one shared texture.

Changed from the original (CC BY): the destination boards in the tram texture were repainted to read SOUTH PIER, the two blank platform hoods were painted as tarred canvas, and the outer shell draws as a cut-out instead of blended.

Changed from the original (CC BY): the saloon was refitted to the game's car box, its side pipes and lettering removed, the body decimated with a second distant version, and its materials baked to one new colour and one occlusion/roughness/metal texture. Burnt and rain-wet finishes are made in the game.

Poly Haven CC0 models (rescaled, decimated, textures resized; the cement sack is re-skinned in hessian and the radio's green paint repainted as walnut):

| Asset | Artist |
| --- | --- |
| [Service Pistol](https://polyhaven.com/a/service_pistol) (Harbour Pistol) | Mateusz Sadek |
| [Bolt Action Rifle 7.62](https://polyhaven.com/a/bolt_action_rifle_7_62) | Mateusz Sadek |
| [Vintage Radio Transceiver](https://polyhaven.com/a/vintage_radio_transceiver) (wire set, key and aerial foot, `public/fp/wire.glb`) | Mateusz Sadek |
| [Wooden Crate 01](https://polyhaven.com/a/wooden_crate_01) | James Ray Cock |
| [Wooden Crate 02](https://polyhaven.com/a/wooden_crate_02) | James Ray Cock, Jurita Burger |
| [Wooden Military Crate](https://polyhaven.com/a/wooden_military_crate) | Prabhjinder Singh |
| [Old Military Crate](https://polyhaven.com/a/old_military_crate) | Jack Mavar |
| [Cement Bag](https://polyhaven.com/a/cement_bag) (sandbags) | PierreB3D |

## Interface typography

The local font files are distributed with their license notices in the fonts directory.

## Sound and music

Place beds and footsteps (`public/sound/`): USC Cinema / Sunset Editorial effects library (CC0) and radio aporee recordings (Public Domain Mark), both via archive.org, and one Wikimedia Commons gutter recording (public domain). File-by-file sources: `public/sound/LICENCES-place-and-steps.txt`.
Score (`public/score/`): original music played on VSCO 2 CE and VCSL (CC0) and University of Iowa MIS samples; accordion and reed organ from FluidR3 GM by Frank Wen (MIT, notice in `public/score/FluidR3-GM-MIT.txt`).
`public/score/night_tuesday.m4a`, `night_wednesday.m4a`, `night_sunday.m4a`: our own pieces from the other two games (Afterlight's "Works" and "The Quince", and the strings of Parallax's theme), played on the same sample libraries, cut and filtered by `client/score/night-songs.py`.
Guns, hits, reloads, bodies, the city and the records are recordings (below). Thunder and the small room echo are made by code in `client/audio*.js`; so are the layers laid over a recorded shot (`client/shot-sound.js`): the crack, the push, the echoes off the walls round the listener, the tail down the street, the ring of a spent case and the knock of a hit. They are original synthesis, with no third-party source.

## Voices

`public/voice/`: speech made with VoxCPM2 (OpenBMB, Apache 2.0) from reference voices designed by the same model from written descriptions. No real person is recorded, referenced or cloned. Each file was transcribed back with Whisper large-v3 and matches the words listed for it in `public/voice/lines.json`.

## City sounds and period records

`public/sound/city_*.m4a`: cuts from the USC School of Cinematic Arts / Sunset Editorial sound effects library, [CC0](public/sound/CC0-1.0.txt), via archive.org.
`public/score/record_*.m4a`: public-domain records, transfers from the Great 78 Project on archive.org: Peter Wyper, melodeon (Regal, 1915); Wingates Temperance Prize Band, "Punchinello" (Regal, 1915); John McCormack, "Keep the Home-Fires Burning" (Victrola, 1917).
File-by-file sources: `public/sound/LICENCES-city-and-records.txt`.

## Recorded guns, impacts, bodies and voices

`public/sound/{gun,impact,hit,body,kit,voice,casing,ricochet,nearmiss}_*.m4a`: The Free Firearm Sound Effects Library by Still North Media and the USC School of Cinematic Arts / Sunset Editorial sound effects library, both [CC0](public/sound/CC0-1.0.txt), via archive.org. Several guns and sounds are stand-ins (for example, there is no Thompson or M1 carbine recording); file-by-file sources and notes: `public/sound/LICENCES-guns.txt`.

## Players

Characters (`../kit/people/`): Microsoft Rocketbox avatar library, [MIT](../kit/people/LICENSE-rocketbox.txt), Copyright (c) Microsoft Corporation; dressed and re-coloured for this project. Basis Universal texture transcoder, Binomial LLC, Apache 2.0.
Character motion: Microsoft Rocketbox avatar animations (MIT), and motion capture from mocap.cs.cmu.edu. The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. Licence texts are in `../kit/people/assets/clips/`.

## Press photographs

`public/press/*.webp`, the pictures on the newspaper page, are our own ray-traced renders of the game's scenes, so the assets above appear in them. The onlookers are the Microsoft Rocketbox people listed under Players.

## Software

| Library | Version | Used for | Licence and copyright |
| --- | --- | --- | --- |
| [three.js](https://threejs.org/), with its add-ons | 0.187.0 | all drawing | MIT, Copyright © 2010-2026 three.js authors |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) decoder (ships inside three.js) | 1.1 | unpacking the players' meshes | MIT, Copyright (c) 2016-2026 Arseny Kapoulkine |
| [KTX-Parse](https://github.com/donmccurdy/KTX-Parse) (ships inside three.js) | as in three.js 0.187.0 | reading the players' textures | MIT, Copyright (c) 2020 Don McCurdy |
| [zstddec](https://github.com/donmccurdy/zstddec-wasm) (ships inside three.js) | as in three.js 0.187.0 | unpacking textures | wrapper MIT, Don McCurdy; [Zstandard](https://github.com/facebook/zstd) decoder BSD 3-Clause, below |
| [ws](https://github.com/websockets/ws) | 8.23.3 | the LAN game server | MIT, Copyright (c) 2011 Einar Otto Stangvik, 2013 Arnout Kazemier and contributors, 2016 Luigi Pinca and contributors |
| [vite](https://vite.dev/) | 8.4.4 | building the game at start | MIT, Copyright (c) 2019-present, VoidZero Inc. and Vite contributors |

The Basis Universal transcoder, also carried by three.js, is credited under Players.

### MIT licence

For each library marked MIT above, with its copyright line:

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

### Zstandard (BSD 3-Clause)

Copyright (c) Meta Platforms, Inc. and affiliates. All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

- Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

- Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

- Neither the name Facebook, nor Meta, nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
