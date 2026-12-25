# Parallax: handoff, Dec 24, 2026

Final version: commit `0a5479fc` (branch `full-games`). It runs from the title to the credits. It does NOT pass the bar.
Newcomer scores by AI testers: fun 6, looks 7, given on `7bc66f39`, one change before the final. The owner's bar is 7 and 7.
Those scores also sit beside a failed full gate (section 4). Treat the game as not finished.
No real person has played the final version by hand in front of a camera.

Owner's taste, in their words: "triple a quality", "hella fun", light "in the middle" with "a lot of admosphere", nothing "plastic or clay or ai generated", sound that is realistic and not "noise polution".

`HANDOFF.md`, `AGENTS.md`, `handoff/*.md` and `parallax/STATUS.md` are older and describe a 5v5 game. Do not follow them. The controls table in `parallax/README.md` is also out of date (it says close and throw). Use this file and the code.

## 1. What the game is

A blacked-out, rainy harbor city in first person. You carry light in your bare hands. Nobody dies: people your light hits sit down with an ember.

Controls (checked in code):

| Act | Camera | Mouse |
| --- | --- | --- |
| Shoot | Open palm resting on a target. Keeps firing while held | Hold left button (a click also fires) |
| Block | Both hands up before your face | Hold right button |
| Stronger shot (bonus) | Squeeze a fist, open it, then palm at the target | Longer hold. Space adds a second hand |
| Give light gently | Hold an open hand on the person | E |
| Pause | Escape | Escape |

The first night opens with a lesson that stands in for South Quay's stops (`tactical/client/intro.js`): the title offers hands or mouse. Camera players get a permission panel and a short setup (show an open hand, hold the palm on a lamp). Iri, a voice, says neighbours are out taking lamps. You stop two with crowbars, block a thrown lamp, and give a flame to Pia, a child. The first window lights.

The nine places (`places.js`) are South Quay, Orchid Row, Needle Lane, North Quay, the Concourse, Relay Club, then across to a second map for Turbine, Flight Deck and Port Meridian. North Quay, the Concourse, Turbine and Port Meridian play only one stop each (`WAYS`). Most places end with one lamp task. Relay Club ends with a choice about where your light goes. The last scene is the great lamp: both hands up, the ferry comes in, Iri's mother is on it, then credits.

## 2. Run it and check it

Node: `package.json` sets none. The installed Vite and Vitest need 22.12 or newer (Vitest skips odd majors 23 and 25). Keep the whole clone: the build imports from `kit/`. `npm ci` and `npm run build` worked on a clean copy on December 24. The other commands were not run for this file.

```sh
cd parallax
npm ci
npm start          # vite build, then serves dist/ at http://localhost:4783/
npm test           # vitest (not tactical/), then node --test on tactical/tests
npm run typecheck
npm run lint
npm run lan        # same, open to the private network
```

`npm run dev` is the same as `npm start`: there is no hot reload. Use Chrome with hardware acceleration. The camera needs localhost.
`kit/check.py parallax` runs lint, types, build and tests together, but from a Mac it sends the work to a paid remote server, and the `kit/` scripts have folder paths fixed to the owner's Mac. From a clone, use the npm commands.
The old `tests/*.browser.mjs` scripts were not confirmed to work on this version.

Address-bar switches that exist in the code:

- `?gpu=0` hand tracking on the CPU. `?calibrate=0` skip hand setup. `?lean=1` body leaning. `?feed=page` comparison only.
- `?ferry=0` the old South Quay lamp. `?arena=ridge` or `cape` picks the map. `?carry=mouse&place=N&arena=...` replays place N (from 0) of an existing save.
- `?size=.85` holds the render size, `&sharp=0` leaves it soft. `?qa=1&still=1` holds the title view.
- `?qa=1` (localhost) exposes `window.__PARALLAX_TEST__` and the old 5v5 menu. `?probe=1` (localhost) exposes `__night`, `__crew`, `__stage`.
- `/hands.html` is the hand practice page. `/roam.html` is an old mode the title no longer links to.

Saves are in localStorage key `parallax.blackout.v1`. To start at a given place in a script, see `nightAt()` in `prepare.js`.

**Never use the owner's physical webcam in tests.** Use Chrome's fake camera with a recorded file: `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream --use-file-for-fake-video-capture=FILE`. Rendered hand clips are in `kit/handbench/clips/`. They are mp4, and Chrome's fake camera takes y4m or mjpeg, so convert one first. Mute every browser.

## 3. Code map

Paths under `parallax/`. The game is `tactical/client/`. `src/` holds the shared tracking code (and much old free-roam code).

| File | What it does |
| --- | --- |
| `tactical/client/main.js` | Boot, warm-up, title, `startStory` (line 131), frame loop (30 fps cap with camera, line 720) |
| `tactical/client/campaign.js` | The director: walk, meet, task, choice, ending, saves, hints |
| `tactical/client/places.js` | The nine places, their lines, tasks (`DEEDS`) and which stops play (`WAYS`) |
| `tactical/client/intro.js` | The first minute |
| `tactical/client/plays/*.js` | One special situation per file (sheets, glass, band, gangway, stay, wind). See its README |
| `tactical/client/places-art/*.js` | Scenery and `mood` (light, fog) per place |
| `tactical/client/crew.js`, `crew-body.js` | People: behavior, then bodies, poses, clothes |
| `tactical/client/lamp-set.js`, `close-up.js`, `meridian*.js` | The great lamp ending |
| `tactical/client/camera-source.ts` | Camera to light events. GPU default at line 149 |
| `tactical/client/fist.ts` | Gesture rules. All thresholds in `FIST` at the top |
| `tactical/client/mouse-light.js` | The mouse version of the same events |
| `tactical/client/camera-check.js`, `camera-view.js` | Hand setup, corner picture, screen glow |
| `tactical/client/flash.js`, `impact.js`, `sound.js` | Light effects, hits, sound |
| `tactical/client/prepare.js` | First-start "getting ready" page |
| `src/camera.ts`, `src/inference.worker.ts` | Camera stream and the MediaPipe workers |
| `tactical/server/host.js` | The local server and its content security policy |

Flow: `main.js` starts `createCampaign`. It reads a place from `places.js`, walks you to a stop, spawns the crew or a `plays/` situation, takes events from the camera or mouse, runs the task, then moves on. Changing map reloads the page behind a title card.

Hand tracking: the camera is asked for 1280x720. A window that follows the player goes to the MediaPipe hand model in one worker (GPU by default), body pose runs in a second worker (CPU), and a small net of our own helps in dim light. `fist.ts` turns landmarks into events.

Measured on the owner's Mac (M5 MacBook Air) with a rendered dim-room hand film, noted at 09:15 on Dec 24:

| Tracker | Hand readings per second | Age of a reading |
| --- | --- | --- |
| GPU | 10.3 to 10.8 | 52 to 83 ms |
| CPU | 6.7 to 7.4 | 116 to 134 ms |

The two figures are two runs. The machine's load was not recorded. Frame rate when quiet: 60 with the mouse, 30 drawn with the camera (the cap is deliberate, so the tracker gets more looks).

## 4. What works, and the proof

"Owner's Mac: round2/..." notes are not in this clone. Their substance is here.

- Final `0a5479fc` (note of Dec 24, 09:16): 421 tests passed in the check, and the whole night ran through in three parts with a mouse bot on a render server. That says nothing about speed on a Mac. Not re-run for this file.
- No dead end seen. Continue, Places and credits back to title worked in runs on `7bc66f39`. Those runs started from made saves, not one sitting.
- Mouse speed: the intro and eight places held 60 fps at 1080p on an M3 Pro, on `423d5af2`, about 12 s of each opening. Port Meridian's start passed too. The great lamp froze for up to 267 ms.
- Gesture bench (rendered and real-person clips, before the GPU change): palm shots 212 of 241 (88%), block 30 of 30, false shots 0.43 per 5 minutes of real people talking (07:18, Dec 24). The GPU build had targets (palm 86% or more, false shots 0.5 or less per 5 minutes), but no note records its result: not confirmed.
- A face was being read as a second hand. Fixed in `fist.ts` and replayed on rendered clips (07:18, 07:58). Not tried on a real face.
- Best moments, per testers: holding light on the ferry lamp at South Quay while the street lamps wake, and the dawn on the ferry deck. Do not weaken these.

The full gate has nine lines (look, composition, people, first ten minutes, whole, feel, sound, speed, checks). The last full verdict (on `423d5af2`, noted 08:22 Dec 24) failed lines 1 to 8 and passed only 9. The last check on `7bc66f39` (09:18) passed line 4 (mouse only) and failed 5 and 6. Many faults from the full verdict were fixed in between, and nobody has judged all nine again.

## 5. What is wrong, worst for a player first

Seen on `7bc66f39` unless stated. The final differs from it only in turning GPU tracking on (two lines, checked by diff).

1. **Lamp lighting and laundry sheets repeat.** Much of the game is "light the person or the lamp". Needle Lane is three sheets with one action, and a tester's short presses did almost nothing to a sheet for about 30 s. Open `plays/sheets.js`, `places.js` (`DEEDS`, `WAYS`), `campaign.js`. Why: one verb, reused. A fix must show: a newcomer names a different thing they did in each place, and no prompt stays up over about 20 s.
2. **Later places are darker and thinner.** Near-black walks and views on Flight Deck, Port Meridian and the great lamp. Turbine and Port Meridian are one short action each. Open the `mood` block in `places-art/flight-deck.js`, `port-meridian.js`, and `tones.js`. Likely cause, not confirmed: low fill light and one stop per place. The great lamp midtones were raised late and houses still looked flat. A fix must show: full-size frames from each late place with a readable subject, set next to South Quay.
3. **People sit or crouch on nothing.** Lio on the Flight Deck, and a man at the end of Turbine (both seen in testers' pictures). Open `plays/stay.js` (its `SITTING`), `crew-body.js` (poses, `seat()`), `crew.js`. Likely cause for Lio, read from code and not confirmed: `stay.js` sets no `way: 'crate'`, so no seat is made, while `crew.js` line 100 does. Turbine cause not known. A fix must show: something under every sitter, from the player's view.
4. **Placeholder-looking prop for Lio.** A flat black box with an orange ball on it. The code comment says it is a boot with its lace out. Open `places-art/flight-deck.js` (`oneBoot` line 301, `lace` line 551) and `plays/stay.js`. A fix must show: a full-size frame where a stranger says "boot", or no prop. The sleepers behind also read as torn flat sheets with limbs poking through.
5. **Pia looks like a small adult** with a smooth pink face. The cast has no child model: `crew-body.js` line 286 shrinks an adult (`sil`), enlarges the head and adds a coat (`coatPia`). A fix must show: a full-size frame at talking distance and at 5 m that a stranger reads as a child. Needs a real child model or a rework.
6. **Pale, stiff family in Needle Lane** (behind the second sheet): smooth blank faces, a straight row facing the camera. Open `plays/sheets.js` (stop index 1, line 112 area, and `light()`), `crew-body.js`. Likely cause, not confirmed: the spare lamp ends on them from your side, so they are lit flat from the front. A fix must show: varied poses and side light.
7. **Weak finale.** Near-black quay and water, cut-out houses with dot windows, two women with the same ponytail. Open `lamp-set.js`, `close-up.js`, `places-art/finale.js`, `meridian*.js`. A fix must show: random frames of the ending that hold up beside the South Quay ferry moment.
8. **Stalls.** On a shared M3 Pro: up to 3.3 s on arriving at the great lamp, 2.6 s at Port Meridian's start, 1.2 s on a Turbine walk and 1.0 s inside the Relay Club band. Some were hidden by a title card. A great lamp fix (08:31) was measured good from a save, yet the 09:18 check still logged these. Not confirmed on a quiet machine. A fix must show: no frame over 100 ms in play there.
9. **Text and script faults.** "THE POWER IS OUT" prints through the place name after Continue at North Quay (`ui.js` line 13, `main.js` line 162). The "Crowbars. Don't hurt them..." line repeats word for word (`intro.js`, `plays/lure.js`, `plays/sides.js`). On the Relay Club walk Iri describes Osei (`places.js` line 70) while he is not in view. A fix must show: each gone in a played run.
10. **Newcomer confusion.** "Tins" and "tape" are not explained well. The camera setup stacked several instructions for about a minute in a dim film. The player is not clearly told who they are.
11. **Other art tells.** South Quay's "light the road" fills the view with glassy beads that read as bubbles. A man's lantern hand is a shapeless clump. The same cupped hands fill the lower third of most frames. The mirror ball is a cut-off half dome. The band's instruments are plain shapes.

Also: if the GPU context is lost, there are no hands until the page is reloaded. `?gpu=0` avoids it.

## 6. Tried and thrown away

- Close the fist, then throw it open, as the shot. Rendered clips caught only 51 to 57% of throws (target 90%). Replaced by the resting open palm. Do not bring throwing back.
- Copying another build's camera code wholesale. Its model files were the same as ours. Our detector and delivery measured better. Only parts were taken.
- Drawing at 60 with the camera on. The tracker then got about half as many looks (5.5 readings per second on the Air).
- Baked lighting everywhere: kept in only a few places, the rest showed no gain. The lead judged that fake-looking objects mattered more than light.
- South Quay's ferry moment as a squeeze: changed to the open palm, so no new gesture is needed. Keep it that way. The drops still read as bubbles to a tester (fault 11).
- An early build finished idle tasks and the finale by itself: a harsh play tester stopped believing their hands mattered. A lamp task can now fail and darken a window. Some situations still move on after a wait (`plays/stay.js`, `plays/sheets.js`). Do not add more auto-complete.
- Ideas refused at design time: taking the light back from Pia (needs a face close-up that reads as a doll), covered faces (stiff puppet arms), the whole sea answering (water too flat).
- Five against five: still in the code, hidden from the title.

## 7. Not tested

- A real person with a real webcam, in any room, on the final. Also a real face, skin tones, left-handers, two people in frame.
- Sound by ear. All checks were muted or measured. Voices are generated (the owner chose that); trimmed lines were not heard.
- One whole night in one unbroken sitting by a tester. The Relay Club choice "the ferry" was not reached by the last tester.
- Speed on the M5 Air across all places (only South Quay, Needle Lane, Relay Club, Flight Deck and the great lamp, on various versions). Camera speed over a long session.
- A newcomer aiming by themselves: testers' scripts aimed using the game's own target positions.
- Safari, Firefox, Windows. LAN play on this version.
- The three.js license notice inside the built bundle. The CC0 MakeHuman skin mask (`scripts/hands-bake.py`) is not listed in `ATTRIBUTION.md`.

## 8. Next three jobs, in order

1. **Real hands test.** A person who has not seen the game plays with their own camera from title to Needle Lane, with their consent and their own hands on the controls. Finish line: they shoot, block and give without being told how, and a written list of every miss and false shot. Fix gesture faults before art.
2. **One different action per place, starting with Needle Lane and the late places** (faults 1 and 2). Finish line: a newcomer plays title to credits and names a different action for each place, with no prompt held over 20 s, and scores fun 7 or more.
3. **People and the finale** (faults 3 to 7). Finish line: ten random full-size frames of real play, mixed with frames from shipped games, and none is picked out for a floating sitter, a prop, a doll face or a black view. Looks 7 or more from a tester who built none of it.

After each job run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, then play it muted from the title.
