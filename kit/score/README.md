# kit/score: original music for the three games

Notes written in code (`src/`), played by sampled real instruments, rendered on render-1. No music generator.
**Nobody has listened to it.** Level, clipping, loop seams, tuning and gaps were measured (`src/check.py`).
Audition page: `demos/music.html`.

## Afterlight: drop-in, no code change
Copy `afterlight/*.m4a` over `afterlight/assets/audio/score/` (same nine names). Each is a loop cut from a full
piece (`demos/music-new/`):

| stem | cut from | stem | cut from |
|---|---|---|---|
| title, rain | Night Round (Mara) | storm | The Breakwater |
| machine | Wheel Pit (Teo) | hush | Ninety Seconds |
| warm | The Quince (Sil) | dawn | First Light, the theme whole |
| tension | Works (Ines) | grief | silence |

Spare tenth stem: `oda.m4a`, her tune very slow, for a scene about Oda (needs a mood name in the game; optional).
Credit line: "Original score played on VSCO 2 CE, VCSL (CC0) and University of Iowa MIS samples."

Two hooks for DESIGN-afterlight.md (director's files, not mine):
- an ending whose mood is grief, rain, storm or tension has no music: `sound.music(false)` (and `true` again after).
  `grief.m4a` is already silent; rain, storm and tension still play in story scenes.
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

### Crosswind (all stems share a 76 bpm grid; changes land on the beat)
```js
// each time the round state changes
if (game.phase === 'menu') score.set('menu');
else if (game.phase === 'buy') score.set('quiet');
else if (game.phase === 'live') score.set(mine === 1 && team.length > 1 ? 'last' : secondsSinceShotOrDamage < 8 ? 'contact' : 'quiet');
// once, on the 'result' event
score.set(null); score.sting(winner === myTeam ? 'won' : 'lost');
```
`mine` is the number of live players on your team. quiet, contact and last have nothing struck and nothing
above 1.3 kHz, so footstep clicks stay clear; keep the music gain near .5 during play all the same.

### Parallax (the player plays the tune)
```js
score.set('explore');            // walking; 'fight' with enemies up; 'title', 'ending'
score.charge();                  // fist.ts 'gather'
score.burst(power);              // 'burst': under .34 SPARK, under .84 LANCE, else FULL (use .25 / .6 / 1)
score.give();                    // 'give'
score.fizzle();                  // hand lost while charged
```
Each burst advances one note of an eight-note tune; charge is that chord suspended, burst resolves it.
The dry crack and sub thump stay with the sound effects; the burst music has no hit of its own.

## Rebuild
On a render server: `SCORE_ROOT=/dev/shm/score bash src/fetch.sh` (samples and venv; the RAM disk is wiped on
shutdown, so this is how to get them back), then with the same `SCORE_ROOT`:
`venv/bin/python src/afterlight.py`, `src/harmony.py`, `src/check.py afterlight afterlight-full`.
Licences in `licences/`.
