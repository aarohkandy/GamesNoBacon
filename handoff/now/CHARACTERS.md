# The people in all three games (state of Dec 24, 2026)

## Read this first

- The people are not good enough. They read as waxwork or mannequins. Outside judges named this in all three games. No game passed gate line 3 ("a face at talking distance and a body at 5 m hold up while moving").
- Those last full verdicts (Dec 24, 08:16 to 09:06) ran on builds slightly older than the final ones: Crosswind `57b4462a`, Parallax `0a5479fc`, Afterlight `e66c941a`.
- The owner's words: nothing "plastic or clay or ai generated", "triple a quality".
- First job of the next round: **one person, one shot, beside the target** (section 6). Do not dress or re-head a whole cast before it passes.
- The owner has sent two target frames from Detroit: Become Human. They stay off the repo (owner's Mac: downloads/ref/). Never copy them in and never copy that person's likeness. Without them, ask the owner.
- The bar for faces (owner's Mac: FACE-BAR.md): same crop and size beside the target, in colour and grey, and a stranger must hesitate about which one is from a released game.

## 1. The target, part by part

| Part | What the target does | What ours does |
|---|---|---|
| Bone | Brow ridge, narrow nose bridge, temples, firm jaw with an edge. The two sides differ. | Smooth, rounded, faceted head. Soft jaw. |
| Eyes | Sit deep. Upper lid covers the top of the iris. Lids have thickness and a wet line. White is shaded, not white. One or two tiny glints. They look at something. | Flat discs, dark lid rim, little wetness. At play distance they are two dots. |
| Skin | Dull first, wet second. Muted colour. Pores and fine lines break up highlights. Tone differs across forehead, nose, lips and chin. | One even pink-orange tone and one even shine. Painted freckles look stamped. |
| Stubble and hair | Cropped hair and stubble made of single dots and strands. Soft hairline. Scalp shows. | A painted cap or flat cards. No stubble you can see at frame size. |
| Clothes | Many materials in one jacket: patterned shell, woven panels, leather strap, metal zips, a label, coloured piping. Real seams, thickness, wear, snow lying on shoulders. | One or two dyed cloths per body. Folds and seams mostly painted. Sleeves like tubes. No wear where it would be. |
| Light | Soft weak key. Cool hard rim from the signs behind. The dark side is deep but keeps detail. Middle brightness, much atmosphere. | Flat or one colour. People lit unlike their place. Dark sides go black, or everything is warm and even. |
| Lens | Longer portrait lens, low camera, eyes sharp, background large soft light, fine grain. | Afterlight close-ups already use a narrow 17 degree view. Backgrounds are often sharp and flat. Play views are wide, so people are small. |
| Acting | Still, but loaded: chin up, lips pressed, brow a little tense, weight in the shoulders. | Arms hang or hands clasp. Blank face or a grimace. Even spacing, facing the camera. |

The newer frame shows that clothes and rim light carry as much as the face. The earlier one shows that brows, parted lips and wet eyes carry the feeling.

Small frames from the clips of the final builds (owner's Mac: demos/final/*.mp4, not full-size live play): Afterlight's Teo is a smooth head with hair like straw on a red tube top. Parallax's ending pair read as shiny game dolls under flat warm light. Crosswind's men are small, and the soldier in the balloon has almost no readable face.

## 2. What we have

**Source.** Every person in the three games comes from Microsoft Rocketbox: bodies, faces, clothes and many captured clips. MIT, text in `kit/people/LICENSE-rocketbox.txt`. Some motion is CMU mocap (free to use, credit line in each game's `ATTRIBUTION.md`). Recolour, ageing and cloth texture are our scripts.

**Exceptions, both against our own rule of "no MakeHuman person left".** Both are CC0.

- Afterlight's sleepers, `afterlight/assets/models/sets/sleepers/sleepers.glb`, loaded by `src/film/sets/baths.js`.
- Parallax's first-person arms and hands, `parallax/public/models/arms_bare.glb`, on screen all game. `tactical/client/models.js` line 1 says they come from `kit/humans`, the older MakeHuman kit (`humans.py`). `parallax/ATTRIBUTION.md` has no line for them.

Crosswind's first-person arms are cut from Rocketbox (`crosswind/public/fp/`).

**The shared kit, `kit/people`** (assets 147 MB in all, a hero GLB 3 to 4.5 MB):

- `people.js`: `preload(names, {lod})`, then `createPerson(name, {lod})`. `lod` is `hero`, `near` or `far`. Each person has `update, play, act, feel, look, say, reach, hold, hit, fall, dispose`.
- `cast.json`: who is who. mara, sil, teo, ines, oda, old_man, company_1-4, striker_1-4, crew_1-4, townsfolk_1-6. All adults.
- `acting.js` (clips, look-at, foot lock, hands on props), `face.js` (feelings, mouth curves), `eyes.js`, `materials.js` (skin, cloth, hair shaders), `headwear.js` (Mara's cap), `mouth.js` (a stand-in, see section 4).
- `build/`: `mesh.py`, `tex.py`, `pack.py`. `run.sh` needs a remote build box with Blender and a Rocketbox checkout. `take.sh` takes in a finished delivery.
- Triangles stored in the GLB files (counted Dec 24): hero 12k to 42k, near 5k to 11k, far 3k to 5k.
- Cost on an M3 Pro at 1920x1080 (Dec 23): a hero close-up about 2.5 ms, ten near people about 4 ms. Not measured for people alone on the MacBook Air.

**Who uses what.**

| Game | Level of detail | Entry points |
|---|---|---|
| Crosswind | near and far only | `crosswind/client/avatars.js`, `worker-kit.js` |
| Parallax | near and far, hero in a few close-ups | `parallax/tactical/client/crew-body.js`, `close-up.js`, `lamp-set.js` |
| Afterlight | hero for the six named leads, else near or far | `afterlight/src/film/cast.js` (line 37), `sets/crowd.js` |

Also: `kit/lips` turns voice takes into mouth curves (Afterlight plays them through `src/film/kit/lips.js`; built with CMUdict and pocketsphinx, BSD-2). `kit/skin.js` gives Afterlight its close-up light (`createLookLight`). `kit/motion` holds 100STYLE (CC BY 4.0, credit needed) and CMU clips for the older skeleton. Parallax also uses 100STYLE walks and stances (`public/motion/`, credited).

## 3. What was tried

Scores are from judges on still frames against the target. Notes are on the owner's Mac under round2/real/ and round2/build/reports/.

| Tried | Result | Kept or dropped, and why |
|---|---|---|
| Our own MakeHuman and ICT people (round 1) | Rejected by the owner on sight. | Dropped. |
| Rocketbox | About 4.5 of 10 against the target, ours then about 2. | **Kept.** Good cloth and hands, weak hair, eyes, skin. Low triangle count. |
| VALID avatar library (MIT) | 3 of 10, doll skin, plastic hair. | Dropped. |
| ICT-FaceKit head shape plus a public head scan's skin | Face 7, frame 6 in a test render. | Never put on a body or into a game. Hair flat, far too heavy. |
| Google GNM head and hands grafted on (Apache 2.0) | Better skull in clay, barely different in the game. 3.2 of 10. | Head swap rejected: old skin, eyes and hair stayed. |
| New eyes, lids, lashes, brows | Blink and gaze read better. | **Kept**, hero level only. |
| Stronger feelings (Rocketbox face shapes move 1.5 to 6 times less than standard ARKit ones) | Feelings can be told apart. 3.5 of 10. | **Kept.** Old man still looks sour. |
| Audio-driven face tracks (NVIDIA model) | 413 tracks made. | Not copied in: NVIDIA Open Model License, the owner decides. |
| Skin repainted with an image model (Z-Image, Apache 2.0) plus scan pores (CC BY 3.0) | Lead: old man yes, Mara modest. | Staging only. Not in `kit/people`. |
| New teeth and mouth | Winner judged 4.5 of 10, the live one 2. Not good enough for a held open mouth. | **Never merged.** `mouth.js` is still the stand-in. Files: owner's Mac, round2/real/mouth/ship/. |
| Strand hair, two rounds | Mara looked like a wig, old man 2 to 5 of 10. Runtime got cheap (about 1.3 ms). | Dropped. Cap instead (old man too). |
| Mara's oilskin cap | Cap 6, hair under it 3. | **Kept** (`headwear.js`), wired into Afterlight only. Caps for other people were built but not wired in. |
| Mara's coat: simulated cloth, then a finished version | Simulation best of three at 4.5 of 10, none passed. No judge score found for the finished one. | **Not merged.** Owner's Mac: round2/real/wardrobe/mara/ (`install.sh`). Watch size: judged version 11.7 MB, finished hero 6.4 MB (today 4.2). |
| Side light, one lamp count, lamps on faces | Judges preferred the new light in 4 of 12 pairs, no difference in 5. | Kept. |
| Pre-rendered film of the same heads | 9 s clip. 86 to 122 server hours per 10 minutes of 1080p. | Dropped: still failed the three-second test (black mouth, waxy skin). |

**Licences decide what may go in this public repo.**

- Confirmed by a licence text we saved: Rocketbox MIT, VALID MIT, ICT-FaceKit MIT, GNM Apache 2.0, the Lee Perry-Smith scan CC BY 3.0 (credit, say what changed), Poly Haven CC0, 100STYLE CC BY 4.0.
- Reallusion (Character Creator): the content must not be extractable by users. A public repo with loose GLB files breaks that.
- Renderpeople free scans: no passing on (read through a summary tool, not confirmed). Digital Emily: research only, no redistribution.
- MetaHuman: see option B. **Public repo use is not confirmed.** The GitHub sample heads (Ada, Taro) are Unreal-only. Do not use them.

## 4. Why they still look stiff and waxy

"Seen" means visible in frames or read in the code. "Guess" means a likely cause nobody has isolated.

| Cause | Status | Where |
|---|---|---|
| Heads are low-poly and smooth, little bone | Seen (clay renders) | the Rocketbox mesh, `kit/people/build/mesh.py` |
| Skin is a painted 2048 colour map with a 1024 normal map. No real pores. | Seen | `build/tex.py` (`paint_head`, line 221), `build/pack.py` (`SIZE`, line 11) |
| Skin shader only wraps diffuse light. No real scattering under the skin. | Seen in code. That this causes the wax look is a guess. | `materials.js`, `DIRECT`, about line 194 |
| Painted mouth and old teeth | Seen | `mouth.js` stand-in |
| Hair is cards or a painted shell | Seen | `materials.js`, head meshes |
| Cloth detail is dye and painted folds over modern clothes. The better coat is not in. | Seen | `build/tex.py` (`paint_body`, line 126), `cast.json` |
| Mara's coat adds its own glow so it stands out. It may look self-lit and plastic. | Glow seen in code. The effect is a guess. | `afterlight/src/film/cast.js`, `coatGlow`, line 137 |
| Stiffness: generic idle and talk clips picked by mood, not performed for the line | Code seen. Main cause is a guess. | `acting.js`, `cast.js` `MOOD` |
| Faces move little and hold one expression | Seen | `face.js` (`FEEL`, line 17), Rocketbox shapes |
| People stand frontal, evenly spaced, with nothing to do | Seen by judges | `lamp-set.js`, `crew-body.js`, Afterlight `film/moves.js`, `moments.js` |
| Child Pia is an adult body scaled and dressed. Reads as a small adult with a pink face. | Seen | `parallax/.../crew-body.js` lines 284, 444 |
| Far level swaps to flatter shapes and maps | Seen in code, visual weight a guess | `pack.py`, the games' LOD switches |
| Outright breakages: a pale strip out of Voss's head, Mara's coat shoulders like cardboard or brighter than her face, people sitting on nothing | Seen (Dec 24 notes) | fault lists in [AFTERLIGHT.md](AFTERLIGHT.md) and [PARALLAX.md](PARALLAX.md) |

What the tests taught (Dec 23, 20:48): skin, eyes, hair or feeling alone never carried a close-up. Light from one side, a dark wall behind, near profile and a hat did more. That night's rule (owner's Mac: round2/LEADS.md) was "do not spend more nights on heads". The owner's new target reopens it, so test it once, properly, with all parts together.

## 5. Options for the next round

**A. Finish and frame what we have (all three games).** Merge the mouth and Mara's coat (exist only on the owner's Mac). Remove or test `coatGlow`. Replace the MakeHuman sleepers and Parallax's arms. Cool rim and a dark background, hats and coats, profiles and three-quarter views, people 2 to 5 m away, each with a job.
Cost: low, mostly work already made. Risk: low, but the ceiling is low. It will not reach the target. Licence: MIT and our own, confirmed. 60 fps: should hold, not measured on the Air with the new mouth and coat. Suits Crosswind and Parallax.

**B. Better heads for a few leads, live in the browser (Afterlight).** New head with scan-based skin on the existing body and skeleton, plus our own skin, eye and hair shaders and face shapes.
Sources: MetaHuman (best untried source), or ICT shape with scanned skin (licences confirmed, weaker textures).
MetaHuman facts: Epic's saved licence page says it may be used in any engine or creative software. Whether the files may sit in a public repo, or be served to browsers under the current terms (dated Dec 10, 2026, not opened), is **not confirmed**. It needs an Epic account, accepted terms and an Unreal install, which only the owner can decide. The export has head data and textures, no hair or clothes. A research note guesses 6 to 7 of 10. Nobody has opened one.
Cost: high (conversion, shaders, shapes, lips). Risk: high, mainly hair, licence and face animation. 60 fps: likely for one or two hero heads in a close-up, not measured. Suits Afterlight only.

**C. Rendered film for the close-ups (Afterlight).** Render key moments offline and play video.
Cost: high and repeated for every branch and every change (86 to 122 server hours per 10 minutes with the old heads; about 39 MB per minute in H.264, 13 in HEVC). Servers cost money, ask first. Risk: the look jumps between film and live, and no mouse look inside a video. It only helps if the heads are first much better. Licence: fine for Rocketbox renders, not confirmed for other head sources. 60 fps: video playback should be fine, not measured. Does not suit Crosswind or Parallax.

**Recommendation: B, on one person only, with A as the floor under all three games.** Try a MetaHuman head for the single test shot, kept local and out of git until the current licence text is read and allows it. If the owner will not accept Epic's terms, or the licence says no, run the same test with the ICT route. Do not try to make Crosswind or Parallax faces match the target: the owner's earlier ruling was that they need good people and great play, and Afterlight carries the realism.

## 6. The test

**The shot.** One man with close-cropped hair and stubble, so strand hair is out of the way (Teo restyled is the obvious choice; tell the owner, it changes how he looks). Head to mid-chest, camera slightly below the eyes, portrait lens, standing outdoors at night. Weak soft key, cool rim from a lit sign, soft city behind. A wet or snowed jacket with at least three materials. Real time in the Afterlight renderer, plus five seconds of motion: a breath, a blink, eyes finding something, the jaw setting.

**What must be seen to pass**, at full size and 745 px wide, in colour and grey, beside the target:

1. Two judges who built none of it hesitate over which frame is from a released game. Their first-named giveaway is not skin, eyes, mouth, hair or clothes.
2. Brow and jaw read in grey. The two sides of the face differ.
3. Upper lid covers the iris edge. Wet line. No black rim. One small glint that matches a light in the scene.
4. Highlights break up over pores. No single tone from forehead to chin.
5. Stubble and hairline are soft and made of small detail.
6. Seams, zips and straps have thickness. The dark side still shows cloth detail.
7. The five-second clip does not read as a mannequin.
8. It runs at 60 fps at 1920x1080 on the MacBook Air when the machine is quiet, with no stall from the new shaders. Measure it, do not infer it from a faster machine.

The builder's own yes does not count. Show the owner only after the judges pass it.

**When to stop.** Two full rounds (all parts together, judged each time). If the judges still name the head or skin first, switch head source once. If that also fails, stop work on heads, take option A everywhere, and tell the owner plainly that this browser build does not reach the target.

**Only after a pass:** a second person (an older woman, with hair) before any cast-wide work, then Afterlight's six leads. Then decide what of it is cheap enough for the other two games.
