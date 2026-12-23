# kit/sound: places and bodies

`space.js` plus `assets/` (3.4 MB, AAC). A place is a few clear details over very little background: rain that gusts and lulls, single drops near you, a gutter, a creak, a far bell; footsteps (10 takes a surface), cloth, breath; a reverb per place; walls muffle; HRTF placement. No music, voices or guns. The owner heard the first mix ("good, but noise pollution"); **nobody has listened to this one** and it has not run inside a game.

Copy `space.js` and `assets/` into the game (both in one folder, or pass `{base}`), then:

```js
import { createSpace } from './space/space.js';
const space = createSpace(ctx, gameVolumeNode);   // your unlocked AudioContext; its ducking applies
space.scene('quay');                              // beds, room, walls, stray creaks and drips
// each frame
space.listener(camera);
space.step('stone', { own: true, wet: .5 });      // your own foot, on your stride
const them = space.person({ surface: 'wood' });   // once per body
them.update([x, y, z], dt, { wall: 1 });          // steps from distance walked, cloth, breath
space.play('creak', { at: [x, y, z] });           // any sprite, placed
space.indoors(1);                                 // through a door: rain falls about 14 dB and dulls
space.hold(true);                                 // the silence after a line: beds fall 16 dB or more
space.speaking(true);                             // while someone talks: beds step back (call false after)
space.level('ambience', .7);                      // player sliders, 0..1: 'ambience' (default .7), 'effects' (1)
space.duck(-18, .4, .6);                          // under a flash or a shot
space.dispose();                                  // on leaving
```

Scenes: `quay deck wheelhouse memory sump office vault ward heights tower` (Afterlight), `blackwater cape ridge` (Crosswind), `blackout` (Parallax).
Surfaces: `stone cobble asphalt wood metal puddle water boot concrete gravel snow`. Sprites: `step_* cloth breath creak drip drop_tin drop_glass drop_stone bell`.

Settings screen: show four sliders, ambience, music, voices, effects. Ambience and effects are `space.level()`; music and voices are the game's own gain nodes. `scene()` runs drops and stray sounds itself.

## Afterlight
`src/space/` = `space.js` + `assets/`. In `src/audio.js` (`Soundscape`):
```js
import { createSpace } from './space/space.js';
#place = 'quay';
place(name) { this.#place = name; this.space?.scene(name); }
// in start(), after #bed is connected:
this.space = createSpace(ctx, this.#bed); this.space.scene(this.#place);
// in #loadField's loop, first line (space.js now carries rain and water):
if (name !== 'pump') return;
// in music(on):
this.space?.hold(!on);
```
`film.js` show(): after `const set = …` add `api.place = set;`. `main.js`: after `film.show(…)` add `sound.place(film.place)`; where `film.walk(` is called add `sound.place('quay')`.
Mara's steps, in the walk's `update` after `mara.place(position, heading)` (pass `space` in from main.js):
```js
space?.listener(camera);
feet ??= space?.person({ surface: 'stone', wet: .5, gain: .7 });
feet?.update(position, dt);
```

## Crosswind (mix agreed with its sound specialist: guns and hits are theirs)
In `client/audio.js` unlock(): `space = createSpace(ctx, master); space.scene(arena === 'storm' ? 'blackwater' : arena)`.
Replace the `step` sample with `space.step(opts.surface, {own: !distance, pan, distance, wet})`; for left/right/behind pass `at:[x,y,z], wall` instead of pan/distance and call `space.listener(camera)` each frame. Delete the old `outdoors()` wind. `blackwater` has its own rain bed: call `space.bed('rain_open', 0)` if audio-storm.js keeps theirs. Guns may use the room: `gunGain.connect(space.send)` at a low level.

## Parallax
`space.scene('blackout')`, `space.listener(camera)`, one `space.person()` per crew member (you hear them before you see them: steps stay above the rain to about 15 m, breath 6 m), `space.duck(-18,.4,.6)` on a burst.

## Sources
All under `licences/`. USC Cinema / Sunset Editorial effects library, CC0, via archive.org (collection `usc-sound-effect-archive`): footsteps, cloth, breath, creaks, drips, water, wind, most rain, bell buoy. Wikimedia Commons Gutter.ogg by aldor, public domain. radio aporee on archive.org, Public Domain Mark: rain on a tin shed (Duane Null), rain on a glass roof (Piotrek Zyla), single drops (those two and maciej janasik). Rebuild with `tools/edit.py`; check with `test.mjs`; `tools/render.mjs` renders a before/after clip and its numbers (both through `farm.py run`).
