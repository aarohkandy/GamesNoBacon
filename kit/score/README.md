# kit/score: original music for the three games

Notes written in code (`src/`), played by sampled real instruments, rendered on render-1. No music generator.
**Nobody has listened to it.** Level, clipping, loop seams, tuning and gaps were measured (`src/check.py`).
Audition page: `demos/music.html`.

## Afterlight: drop-in, no code change
Copy `afterlight/*.m4a` over `afterlight/assets/audio/score/` (same nine names; the game's audio tests pass).
Credit line: "Original score played on VSCO 2 CE, VCSL (CC0) and University of Iowa MIS samples."

Two hooks for DESIGN-afterlight.md (director's files, not mine):
- an ending whose mood is grief, rain, storm or tension has no music: `sound.music(false)` (and `true` again after).
  `grief.m4a` is already silent; rain, storm and tension still play in story scenes, very sparse.
- `dawn` is the only place the theme is heard whole. In warm or dawn endings: `sound.music(false)` at line 0,
  then at line 3 `sound.scene('dawn'); sound.music(true)`.

## score.js (Crosswind, Parallax, or anything else)
Copy `score.js` and the game's folder. Working example:

```js
import {createScore} from './score/score.js';
const ctx = new AudioContext();               // from a click or key press
const music = ctx.createGain(); music.gain.value = .7; music.connect(ctx.destination);
const score = createScore(ctx, new URL('./score/crosswind/', import.meta.url), music);
await score.load();
score.set('quiet');                           // later: score.set('contact'), score.set(null)
score.sting('won');                           // one-shot; the stem dips under it
```

## Rebuild
On the render server, in `~/gamesnobacon/score`: `bash src/fetch.sh`, then `venv/bin/python src/afterlight.py`
(venv: numpy, scipy, soundfile), `venv/bin/python src/check.py afterlight`. Licences in `licences/`.
