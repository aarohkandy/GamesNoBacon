# kit/sound: places and bodies

`space.js` plus `assets/` (3.0 MB, AAC). Beds, footsteps (10 takes a surface), cloth, breath, creaks, drips; a reverb per place; walls muffle; HRTF placement; rain drops when you step indoors. No music, voices or guns. **Nobody has listened to it.** Levels were set by measurement; expect to trim after a human hears it.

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
space.indoors(1);                                 // through a door: rain falls about 16 dB and dulls
space.hold(true);                                 // the silence after a line: rain stays, the rest draws back
space.duck(-18, .4, .6);                          // under a flash or a shot
space.dispose();                                  // on leaving
```

Scenes: `quay deck wheelhouse memory sump office vault ward heights tower` (Afterlight), `blackwater cape ridge` (Crosswind), `blackout` (Parallax).
Surfaces: `stone cobble asphalt wood metal puddle water boot concrete gravel snow`. Sprites: `step_* cloth breath creak drip`.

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
`space.scene('blackout')`, `space.listener(camera)`, one `space.person()` per crew member (you hear them before you see them: steps stay above the rain to about 10 m and fade by 20, breath 6 m), `space.duck(-18,.4,.6)` on a burst.

## Sources
All under `licences/`. USC Cinema / Sunset Editorial effects library, CC0, via archive.org (collection `usc-sound-effect-archive`): footsteps, cloth, breath, creaks, drips, water, wind, most rain. radio aporee on archive.org, Public Domain Mark: rain on a tin shed (Duane Null), rain on a glass roof (Piotrek Zyla). Rebuild with `tools/edit.py`; check with `test.mjs`.
