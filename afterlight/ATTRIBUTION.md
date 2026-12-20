# Afterlight character assets

The four characters use graphics released under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). The [MakeHuman asset license](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md) covers the base mesh and core graphics. Their source headers credit Data Collection AB, Joel Palmius and Jonas Hauquier at the September 2020 dedication.

The head and collar in `src/passage/person-topology.js` come from the body group of [MakeHuman hm08 base.obj](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/3dobjs/base.obj). Afterlight extracts the head, preserves the UV seams and packs the mesh for its own facial proportions and animation.

The face maps in `assets/models/` use the [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) credited to `makehuman_system`. The maps retain the source texture coordinates, mask the unused body regions and use JPEG compression.

| File | Source skin |
| --- | --- |
| `face-mara.jpg` | `young_caucasian_female` |
| `face-teo.jpg` | `young_caucasian_male` with facial hair from jartur69's bearded middle-aged skin, listed under CC0 in [MakeHuman Skins 02](https://static.makehumancommunity.org/assets/assetpacks/skins02.html) |
| `face-ines.jpg` | `old_caucasian_female` |
| `face-sil.jpg` | `middleage_caucasian_female` with freckles from `toigo_light_skin_female_freckles` by MargaretToigo, listed under CC0 in [MakeHuman Skins 01](https://static.makehumancommunity.org/assets/assetpacks/skins01.html) |

Sil's freckle layer is strongest across the nose and upper cheeks. Teo's stubble follows his upper lip, jaw and chin. The original graphics are available in the [system asset archive](https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip), [Skins 01 archive](https://files.makehumancommunity.org/asset_packs/skins01/skins01_cc0.zip) and [Skins 02 archive](https://files.makehumancommunity.org/asset_packs/skins02/skins02_cc0.zip).

The shared high-detail surface map, `assets/models/face-surface.jpg`, uses pore detail from `Aksel_Skin_NRM.png` by Mindfront. [MakeHuman Skins 02](https://static.makehumancommunity.org/assets/assetpacks/skins02.html) lists `mindfront_aksel_skin` under CC0. Afterlight converts small patches of normal data into local relief, combines them with procedural pore detail, and varies roughness across the lips, nose, forehead and cheeks.
