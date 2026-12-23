# Crosswind asset credits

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

## Interface typography

The local font files are distributed with their license notices in the fonts directory.

## Sound and music

Place beds and footsteps (`public/sound/`): USC Cinema / Sunset Editorial effects library (CC0) and radio aporee recordings (Public Domain Mark), both via archive.org.
Score (`public/score/`): original music played on VSCO 2 CE and VCSL (CC0) and University of Iowa MIS samples; accordion and reed organ from FluidR3 GM by Frank Wen (MIT, notice in `public/score/FluidR3-GM-MIT.txt`).
Guns, hits and reloads are synthesized in `client/audio.js`.

## Players

Bodies and clothes (`public/humans/`): built for this project with MPFB / MakeHuman assets (CC0).
Idle and walk (`public/humans/motion/`): from The 100STYLE Dataset - Ian Mason (https://www.ianxmason.com/100style/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); retargeted, trimmed and looped.
