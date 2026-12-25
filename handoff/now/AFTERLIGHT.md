# Afterlight handoff (December 24, 2026)

Read [START-HERE.md](START-HERE.md) first. For the people, read [CHARACTERS.md](CHARACTERS.md). Code paths below start at `afterlight/` unless they start with `kit/`.

## Where it stands
- Final commit: `e66c941a`. The branch head `57b4462a` changes Crosswind after it.
- It plays from the title to an ending. It does not pass the owner's bar of 7 for fun and 7 for looks.
- Last AI newcomer score: fun 6, looks 5. It was given on `35f1a27e`, two small fix rounds before the final commit, after about 4.5 minutes of opening plus a short piece of the tower route.
- The last full gate check (verdict 09:06 December 24, on builds from 08:16 to 08:55) failed all nine lines of the gate in START-HERE. Some faults it named were fixed afterwards. No full check ran on the final commit.
- The worst problem is the people. They look waxy and stand stiffly.

## 1. The game and what a player does
A story game, set in one night in a flooding port. You are Mara Venn. You carry lanterns that hold a dead person's last ninety seconds. The last one in your bag is your mother's. The city says she opened the sea gate on her own street nine years ago. Story contract: `STORY.md`.

1. Title. "Begin story" opens a few stills with one sentence each. Space or click skips.
2. A short walk on the quay (WASD, E to look and knock), then hold to open the first lantern's shutter.
3. The night bag: pull the paper from the torn lining, or lift out the last lantern.
4. On Sil's boat: play your mother's ninety seconds or keep them sealed. If you play them, you turn the flood wheel with her hands.
5. The crossing: a radio to tune, a boat to steer between lamps or wires, a bell rope at the market.
6. Pump house, lantern store and Director Voss's desk. Then take the key or leave it.
7. The switch: pumps with Teo, the tower with Voss, or the ferries with Sil.
8. Each route has its own instrument: valves (pumps), a broadcast switchboard (tower), a searchlight (ferries). On the tower route, sending water through the market plays a short flood film.
9. Ending. A hands-on action, sometimes held pictures of the faces you saw and of who was lost, a summary card and the story chart.

The data has 171 scenes, 198 choices and 81 endings (27 per route), counted from `src/story/` today. A story choice takes one click or its number key. Hands-on moments are held or circled. Run length was never timed. An estimate from the script on December 23 was 12 to 13 minutes, before later changes.

## 2. Run it and check it
`package.json` asks for Node 22.13 or newer. START-HERE uses Node 24.

```sh
cd afterlight
npm ci
npm start          # builds, then serves http://127.0.0.1:4782/
npm run lint
npm run typecheck  # fails today, see section 5
npm test
npm run build
```
The arcade menu for all three games is `node launcher/server.mjs --open` from the repo root (port 4780). Keep the same host and port, because the save lives in the browser (`afterlight.game.v1`).

Browser checks named in `README.md` (`tests/browser.mjs`, `tests/failures.mjs`, `tests/frames.mjs`, run through `launcher/one-browser.py`) need installed Chrome. No note shows them passing on the final version.

Address-bar switches that exist in the code:
- `?street=0` turns off the flooding-street view during the flood wheel (`src/film/street-on.js`).
- `?piece=<id>&flags=a,b`, `?node=<scene>&line=<n>`, `?night=all`: localhost only. They write a save at that point and can overwrite yours. They also switch on the unfinished "night" pieces (`src/night/play.js` near line 370). Piece ids are in `src/night/index.js`.

`kit/segments.mjs` makes honest saves for each chapter of each route. `kit/check.py afterlight` runs lint, build and tests, but on a Mac it sends the work to the owner's own server. Elsewhere use the npm commands. It counts only the type errors that break at run time.

## 3. Map of the code
| File | What it is |
|---|---|
| `src/main.js` | Screens, menu, save, choices, endings, hands-on moments, credits |
| `src/engine.js` | Story state: advance, choose, replay checks |
| `src/story/index.js` | Joins `opening.js`, `pump.js`, `spire.js`, `ferry.js`; chapters and goals |
| `src/film/film.js` | The 3D picture: loads sets, casts people, runs cameras. No WebGL means black behind the text |
| `src/film/camera.js`, `framing.js`, `shots.js` | Which shot each line gets and where the camera stands |
| `src/film/cast.js` | People, taken from `kit/people` |
| `src/film/acting/` | Poses, gestures, gaze and jobs for hands |
| `src/film/sets/` | One file per place; shared materials in `lib.js` |
| `src/film/moments.js`, `hold.js` | Which line asks for an action, and the ring that runs it |
| `src/film/acts.js`, `things.js`, `hand.js` | The objects and hands in close-ups |
| `src/film/endings.js`, `loss.js`, `mourn.js`, `farewell.js` | How endings are staged and who is lost |
| `src/film/flood.js`, `drowning.js` | The two big set pieces |
| `src/ui.js` | Choice layout around faces, controller support |
| `src/worlds.js` | Loads the interactive scenes (`harbor/`, `vault/`, `finale/`, `authority/`) |
| `src/audio.js`, `src/dialogue.js`, `assets/voices/` | Mix and recorded lines. A line's file is keyed by speaker and exact text |
| `src/night/` | Extra playable pieces, built and not live: `OPEN = []` in `index.js` |

Flow of a scene: `render()` in `main.js` calls `changeScene()`, which starts the music and calls `film.show()`. The line waits for the set, then subtitle and voice start. If `MOMENTS` has the key `scene:line`, the action mounts and the story waits. At the last line `decision()` or an interactive scene appears. `take()` commits the choice, saves and renders the next scene.

## 4. What works, and the proof
Do not break these.
- Lint passed and 293 tests passed with 0 failures on `e66c941a` (owner's Mac: round2/candidates.txt, 09:39 December 24). Typecheck did not pass, and the build used a script that ignores most type errors.
- Routes reach their ends on render servers with software graphics: all 12 pump and tower parts on `2ef1b75f` (09:18). Ferries ran to the end on earlier builds that morning. A part is a section started from a made save, not one unbroken game.
- On an M3 Pro, the tower flood piece ran to the ending with no errors on `7bc66f39`.
- One click or number key takes every story choice (`src/ui.js`, `src/main.js`).
- The flood piece plays whatever speed you choose at (6 of 6 starts on an M3 Pro, morning of December 24).
- Black eyes, mirrored signs, a grey cylinder in Teo's hand, a white table on the title, a cut-off chart label, two broken poses and a rope that looked like a noose were fixed before `e66c941a`.
- The prologue lantern now reads ANNIE ROWE. ODA VENN appears only at the bag, which is the reveal.
- Speed on the owner's MacBook Air (M5, 16 GB): the opening ran at 60 fps when quiet. Call it about 60 when warm, with short stutters when scenes start. Runs on a busy Mac were marked void.
- Voices are synthetic and were chosen by the owner: Mara, Teo, Sil = Maya1. Ines (Voss) = Qwen3. Oda (Mum) = Qwen3, with her last words in Maya1. Details: `scripts/voice-sources.md`.

## 5. What is wrong now, worst for a player first
1. **People look waxy, stiff and doll-like**, most in close-up and while moving. Hair reads as a shell. Open `src/film/cast.js`, `src/film/acting/`, `kit/people/`; CHARACTERS.md says why and how. A fix shows: a moving face at talking distance that two viewers who did not build it cannot pick out.
2. **Endings feel like one repeated beat**, the same ring over a table or ledge. A judge opened ten endings and saw it in all ten. In the data, each of the 81 endings has a ring moment on its last line: 76 are hold or hold-and-let-go, 5 are a circle drag (counted from `src/film/moments.js`, ending entries from about line 117). All use `mountAct` in `hold.js`. Mostly the verb and prop change. A fix shows: a few endings per route played in a row feel like different acts, with something large changing in the picture.
3. **Long, dim stretches of talk.** An AI newcomer on `5dc65cab` (06:46 December 24) reported long runs of one person standing in the dark saying a line, in the same framing, mostly Voss at the window and Sil at the wheel. Dark midtones were raised afterwards, but in that test a speaker's face got bright enough in only 3 of 8 dark scenes. Line cuts were tried and taken out as unproven. Start at `src/film/camera.js`, `shots.js` and `src/story/`. A fix shows: a newcomer does not complain of waiting or of faces they cannot read.
4. **Prop close-ups look like a model kit**: smooth tube fingers, flat flame discs, plain pegs, bare table tops. Open `src/film/things.js`, `acts.js`, `props.js`, `hand.js`, `src/film/sets/`. Why: these are simple shapes built in code, held at full frame. A fix shows: either the object holds up at 1280 wide, or the shot stays wider with a face in it.
5. **The WIND control shows bad fingers or nothing.** In the infirmary (05:32, a pump ending, `pump-palm:2`) the bandaged hand is pale cylinders beside a card reading R. PALM (`src/film/sets/office-stage.js` near line 614). At the pump starter (`pump-pilot:2`) there is bare table, a cut-off sign and no hand or winder. Both are `turn('Wind', 'crank')` in `moments.js`. A fix shows: a hand on a crank that turns, in frame, on a real graphics card.
6. **Voss: a flat pale strip sticks out of the back of the head through the hair** (seen at `spire-entry` on `35f1a27e`), and **at `spire-pledge:1` the order stands edge-on against Voss's nose**. The strip's cause is not confirmed; start at `src/film/cast.js` and `kit/people`. The paper is line 0's `hold-paper-up` pose carrying into line 1 (`src/story/spire.js`, `src/film/acting/words.js`). A fix shows: before and after pictures of both lines, no strip, paper clear of the face.
7. **Mara's coat shoulders stand up like cardboard** in the close-up at `postage:1`. A closer shot was tried and put a sleeve over the face. The idea left in the notes: lower the `peel-newer-poster-over-newspaper` pose (`src/story/opening.js` line 16). A fix shows: that frame with natural shoulders and a clear face.
8. **The chart says "1 of 27 endings" while the end card says "01 / 81".** `src/chart.js` near line 497 counts one route's tab; `summary()` in `src/main.js` counts all. Nothing on screen says 27 is per route. A fix shows: both screens make the two numbers agree at a glance.
9. **Choice text can cover Mara's face** for a moment while Mara moves, seen at the "Sign beside her" choice. `layoutChoices()` in `src/ui.js` re-places choices four times a second. A fix shows: no overlap in any frame of that choice.
10. **The tower flood film may not read.** A judge on the 08:55 build saw smeared light blobs and streaks over blocky dark houses. The night's director had accepted an earlier clip of it. No change to it is recorded after the judge. `src/film/flood.js`. A fix shows: a viewer who did not build it says that water filled a market.
11. **Stalls.** At `wake:0`, the start of chapter 2, one M3 Pro run froze for 1.2 s. Cause not traced; look at `src/film/film.js`. On the MacBook Air under other load (08:54, `35f1a27e`) the first 6 s of a scene stalled up to 1.0 s, and one stall in play was 150 ms. Not repeated there on a quiet machine. A fix shows: cold and warm runs on a quiet machine with no frame over 100 ms in play.
12. **`npm run typecheck` fails with 45 errors** (counted on the tree of about 08:55 December 24; not recounted on `e66c941a`). They are type mismatches that `kit/check.py` does not count as run-time breaks: 17 in `src/film/sets/office.js`, 6 in `src/main.js`, the rest spread over 12 other files. Tests pass. A fix shows: exit code 0.
13. Smaller, seen on `35f1a27e`, no note says fixed: status lines sit half on the black bar; the onboarding card covers the poster clue on the walk; opening the first shutter shows no clear result; the poster's eyes are not scratched although the text says so; the night bag's instructions read like a manual; Sil's thrown line starts as a short stub with no knot; in server runs the `Hold` prompt at `pump-blue:2` did not appear.
14. Sound, judged on an earlier build and only partly fixed: ten music tracks are reused by mood across chapters, and many effects are synthesized and sound like it. Silent gaps and a quiet title were fixed afterwards. Nobody has listened to the result.

**Decisions for the owner:** (1) 18 old pictures with no recorded origin were replaced, but they remain in the public git history. Only a history rewrite removes them. (2) The credits say "An original production with Codex" (`src/main.js` line 1082). Do not change it without asking.

## 6. Tried and thrown away
- **Strand hair** for Mara and the old man: outside judges saw a wig or a translucent shell. Now caps and simple hair.
- **Swapping in other heads:** rejected.
- **Pre-rendered video:** every branch would need rendering at about 9 to 12 server hours per film minute, no mouse look, and faces still failed.
- **New coats for all five leads:** only Mara's went ahead; each new model added about 7 MB of loading.
- **Arms and hands holding flat things in close-ups:** they floated. The rule now is no arm unless it truly touches something.
- **Baked light everywhere:** on only in kitchen and vault today (`BAKED` in `src/film/baked.js`; sump was switched off); elsewhere no visible gain or worse.
- **First-start preparation page** (`src/prepare.js`, `ON = false`): it raised shader errors on a real Mac and held the Begin button.
- **Adding and removing lamps at run time:** every material rebuilt. All sets now share one lamp count (`src/film/lamp-loop.js`).
- **Hold-to-pick on choices:** a plain click did nothing, which blocked a newcomer at the lantern. Now one click.
- **A 35 to 50 minute version:** the extra pieces in `src/night/` were never passed by an outside player, so none is open.
- Old notes and file headers that still describe held choices (`hold.js` header, parts of `STORY.md`) are out of date. `afterlight/STATUS.md` is from December 16.

## 7. Not tested
- The "06:55 Old salt pans" loading card once stayed up for good near the end of the tower route (M3 Pro, about 06:19). A guard was added, and 0 of 4 later ending runs stuck. The cause was not reproduced, so it is not proven gone.
- If the market set is not ready, the flood waits up to 8 s and then falls back to a short cut. Forced on a software server, the next line came about 135 s late.
- No note records a person playing the final version. Nobody has heard its sound.
- No single unbroken playthrough per route on the final commit. No ferry run recorded on `2ef1b75f` or `e66c941a`.
- Frame rate across a whole run, with headroom, and a true first start with an empty shader cache.
- Phones, touch, controllers, Safari, Firefox: not confirmed by any note from December 23 or 24.

## 8. Next three jobs, in order
These do not wait for the face work in CHARACTERS.md.
1. **Make endings and their close-ups worth doing** (faults 2, 4 and 5). Start with one ending per route, including both WIND moments. Done when a viewer who did not build them names three different actions and calls none of the close-ups a model. Judge on a real graphics card at 1280 wide or more.
2. **Clear the visible breakages** (faults 6 to 9 and 13). Done when each has a before and after picture, `npm test` and lint pass, and nothing new covers a face.
3. **Honesty and smoothness** (faults 11 and 12, then one unbroken playthrough per route). Done when typecheck exits 0, `wake:0` shows no frame over 100 ms in three runs, and all three routes are played title to ending on one commit with the save carried through.

After these, take faults 3 and 10.

Longer notes are only on the owner's Mac (owner's Mac: round2/leads/afterlight/PLAN.md, round2/NIGHT.md, round2/gate/afterlight/). What matters from them is above.
