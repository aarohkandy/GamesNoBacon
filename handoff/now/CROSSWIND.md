# Crosswind handoff (Dec 24, 2026)

Final version: `57b4462a`, branch `full-games`. The game runs from start to end. It does **not** pass the owner's bar.
AI testers who had never seen it gave fun 6 and looks 6 (on `7bc66f39`, Dec 24, 09:06). The bar is 7 and 7. The biggest complaint: bot fights feel routine.
The owner also set nine pass lines. A judging run on Dec 24 (08:33, an 08:10 copy of the code) failed eight. Only honesty (tests, credits) passed.

The owner's words for the bar: "triple a quality", "hella fun", light "in the middle" with "a lot of admosphere", nothing "plastic or clay or ai generated", sound realistic and not "noise polution".

Where this file and `crosswind/README.md`, `crosswind/STATUS.md` or the root `HANDOFF.md` disagree, believe the code. Those are older (the README still calls the sides Ember and Tide).

## 1. The game

A five-a-side first-person shooter with bots. A northern port, 1947, a tram strike. Strikers raise a wire and "the Company" stops them. In the campaign the player is always a striker.

- First start: a getting-ready page with newspaper front pages, then the title.
- **Strike Night** is the campaign: seven matches, Monday to Sunday. **Quick match** is one match on Blackwater, Cape Solis or Frostline. Two computers can also play over a private network.
- Monday: one telegram card says the job ("set the wire at A or B"). WASD and mouse to move and aim, click to fire, E to set the wire or use things, Enter to skip the wait. Stores (B) open from Wednesday and in quick matches. On Monday and Tuesday a gun is handed out and Q only offers a waistcoat.
- After death, E takes over a living teammate.
- A campaign match is first to 3 rounds. A quick match is first to 5 (`crosswind/shared/game.js:17`).
- Each night has its own thing: a lone man who comes for you, a flooded street, a balloon to cut loose, red flares, a crane lowering guns, soldiers who ask to go, a moving broadcast site. On Wednesday a young soldier is in the balloon basket and you choose whether to cut the last strand.
- Rounds can also bring one city event, such as a burst standpipe (`shared/round-events.js`).
- After each night a telegram and a newspaper report what happened, and the city keeps one mark. Six of eight points wins the strike (the broadcast counts two). Other totals give a settlement or a loss. Then a last morning and a last page.

## 2. Run it and check it

Use a full clone. The game imports from `kit/` at the repo root. Use Node 22.13 or newer (`package.json` says 20.19, the root launcher needs 22.13).

```sh
cd crosswind
npm ci
npm start            # builds, then http://127.0.0.1:4781
npm run lan          # same, for two computers on one trusted network
```

Root `Play Games.command` starts the launcher for all the games. Installing and building from a clean copy of `57b4462a` worked on December 24. A second machine was not tried.

```sh
npm run check            # lint
npm run typecheck
npm run build
npm test                 # part of the 465 passed, 0 failed run below
npm run test:matches     # headless bot matches. Known to fail, see below
npm run test:startup     # needs port 4781 free
npm run test:browser     # needs Chrome or Playwright's Chromium; -- --quick for solo
```

Lint, types, build and tests passed together on `57b4462a` (465 tests, 0 failed, Dec 24, 09:55), run by `kit/check.py` on the owner's remote server.
`test:matches` failed on every seed on Dec 24 at 06:33. The script has not changed since Dec 23 and was not reported fixed. The other two scripts: not confirmed on the final build.

Address-bar switches found in the code:

| Switch | Effect |
|---|---|
| `?mode=solo` or `?mode=lan` | pick the tab (`client/launcher-mode.js`) |
| `?arena=storm`, `cape`, `ridge` | open match setup on that map |
| `?night=Monday` (any day) | hold that night's set dressing, for pictures (`client/nights.js:94`). Add `?arena=` if the night is on another map |
| `?ready` / `?ready=0` | force or skip the getting-ready page. Automated browsers skip it without `?ready` |
| `?lamps=live` | Frostline lamps computed live (`client/ridge-light.js:85`) |
| `?lights` | exports lights for the light baker |

`kit/check.py` (on a Mac), `kit/farm.py` and `kit/m3.py` drive the owner's own remote and second machines. You will not have them.

## 3. Code map (paths under `crosswind/`)

| File | What it is |
|---|---|
| `server/start.js`, `server/host.js` | build, serve, run the match. The server owns the game state |
| `shared/game.js` | rounds, money, damage, wire, take-over |
| `shared/bots.js` | how every bot moves, hears, shoots |
| `shared/campaign.js` | the seven nights: rules, difficulty, telegram text, save, endings |
| `shared/night-rules.js` | each night's special rule. `BOY` switches the basket soldier |
| `shared/round-events.js`, `shared/wire-guard.js` | city events per round; guarding the set wire |
| `client/main.js` | the page: connection, events, frame loop |
| `client/ui.js`, `client/campaign-ui.js` | menus, HUD, telegram and debrief cards |
| `client/render.js` | renderer, warm-up, picture size |
| `client/nights.js`, `client/nights/` | what each night and quick map looks like |
| `client/worker-kit.js`, `client/avatars.js` | people: bodies, clothes, poses |
| `client/audio.js`, `client/voice.js`, `public/voice/` | sound and recorded lines (`lines.json`) |
| `client/scenery-harbour.js` | Cape Solis quay, gulls |
| `client/light-table.js`, `client/lamp-grid.js` | lamps and shade per place |
| `tests/` | rules, text, assets. `voice-lines.test.js` fails on a screen line with no recording |

Flow: the page sends the match options from `matchOptions(save)` to `host.js`. The host steps `shared/game.js` 60 times a second with bots filling seats, and sends snapshots. The client draws them. When the match ends, `finishMatch` updates the save in the browser and `letter()` writes the telegram.

## 4. What works. Do not break it

- Proof on `7bc66f39` (Dec 24, 09:01): all six whole-run groups passed (four needed a second run after the test script learned a new headline), 465 tests, no shader errors. In those runs the server ended many rounds, so this is not seven nights of honest play.
- On `2ef1b75f` (09:27): only the week 1, week 2 with quick Cape, and fought Friday groups were re-run. They passed. Fought Tuesday, week 3 and menus were not.
- On `57b4462a` (09:55): the check above and a launch test. The only change was the lorry canvas.
- Speed on the owner's MacBook Air (M5, 16 GB) when quiet: 59 to 60 fps (Dec 24, 09:52, measured just before `57b4462a`).
- Difficulty, bot simulation only (200 seeds, Dec 24, 07:00): a bot playing as a newcomer wins 66 to 83 % of nights on the first try, a player who stands still at most 21 %. Take-overs and city events are not simulated. A later Friday change gave 76 % and 4.5 %.
- Testers praised: the title and front pages, the Monday wire under pressure, the balloon, the Sunday opening with the fallen clock face, the Frostline viaduct and train, the written endings.
- The balloon cut, spare, and die-halfway paths all reached the save and the last page (end-to-end test, Dec 24, about 03:00).

## 5. What is wrong now, worst for a player first

**1. Bot fights feel routine.** A tester on `7bc66f39` would try a night or two more, not all seven. Open `shared/bots.js`, `shared/campaign.js`. Why: every night is the same loop of walk out, trade shots, die, take over another body. An earlier tester (06:46) said the city's big moments are mostly a small line of text. A map blink and a sound were added after that. A fix must show: a new tester says they would finish the week and scores fun 7 or more, on real play.

**2. Enemies are hard to see at distance.** "A few dark blue pixels on dark walls", worst on Friday dusk. Open `client/worker-kit.js`, `client/lamp-grid.js`, `client/light-table.js`. Why: small dark coats on dark brick, often with only a pistol. A warm edge was added (setting "Warm edge on enemies", on by default, `client/avatars.js`). A blind reader then found 11 of 12 in picked pictures (10 without it). Testers on `7bc66f39` said the same edge is thick, jagged, orange-red and makes enemies look like cut-out sprites. A fix must show: in random frames of real fights at 1280x720, a fresh reader finds the enemy 9 times in 10, with no sticker-like outline.

**3. People are stiff and doll-like.** Open `client/worker-kit.js`, `client/avatars.js`, `client/nights/Morning.js`, `kit/people/`. Why: smooth tube arms that barely fold at the elbow, coats and packs that merge into one lump, a torn red shape poking through a teammate's coat. In the won last morning the strikers share one raised-arm pose. A fix must show: a moving clip at 2 to 5 m that a fresh judge does not call dolls or mannequins.

**4. Long hitches and slow starts.** On the M3 Pro test Mac (busy at the time, the 08:10 copy): 317 and 233 ms freezes in Monday round 1, 217 ms at the Friday briefing, and some starts of 10 to 14 s (some were first-ever starts). On `7bc66f39`, warm loads took 6 to 8 s, but 350 and 183 ms frames were seen on result screens. The bar is no freeze over 100 ms and ready in 10 s. Open `client/render.js` (`warm()`), `client/prepare.js`. Cause not found. A fix must show: those numbers met on a quiet machine. Low numbers from a busy Mac do not count.

**5. Telegram endings repeat.** With an unhurt mate, "asked for tea" comes Tuesday and Friday, "will not stop saying so" Wednesday and Saturday, "two suppers" Thursday and Sunday. Open `shared/campaign.js`, `MATE_WHOLE` and `mateLine`: three sentences for six nights (`MATE_HURT` also has three, `MATE_CUT` four). The fix needs six new voice files: three new sentences, each for Davy and for Nan. Voice files are matched to the exact words, so a text edit alone goes silent and fails `tests/voice-lines.test.js`. A fix must show: no sentence twice in a week, each one heard.

**6. The telegram card is silent until you press T** (seen Monday to Wednesday on `7bc66f39`). The letter is read when opened; that was chosen on purpose. The card's one big sentence has no recording (`BIG` in `shared/campaign.js`, `watch()` in `client/voice.js`; button at `client/campaign-ui.js:172`). A fix must show: the big sentence is heard without a key (new voice files), or the owner agrees silence is right.

**7. Crude gull in the Friday sky.** A white blob with two orange stick legs hangs in the air at Cape Solis. Open `client/scenery-harbour.js`: `gull()` at line 231, placed by `wallLife` (lines about 281 to 316). Why: it is the standing gull with nothing visible under it, built from a few stones and triangles. Which of the two placements it is: not confirmed. The gliding flocks (`glider()`, line 250) are also a few triangles each. A fix must show: the same view with no floating bird, or a bird that reads as one.

**8. Smaller, from testers on `7bc66f39`, not re-checked on the final:**
- A distance marker drawn over a subtitle at Tuesday round 1. Two A arrows pointing opposite ways at Monday spawn.
- Strikers shown orange on Monday and blue on Cape Solis. Thursday shows the same telegram twice.
- Reopening the last page can play the same ending line again and again.
- The flood sign ends "running carries", which reads as cut off (`shared/round-events.js:50` and `:62`).
- Sandbags up close are brown lumps. Friday's hung ship reads as a flying boat because the crane is hard to see.
- From the director's notes: Tuesday, Wednesday and Sunday use music borrowed from the other two games.

## 6. Tried and thrown away

- White cap covers and gauntlets, then pale oilskin coats, to make guards stand out: they looked waxy cream. Guards are dark again with a pale face, band and belt.
- "The city remembers" as flat icons in the sky: rejected. It is now real objects (`client/remembers-things.js`).
- A matt lorry tarp: read as a tan net up close. Replaced in `57b4462a` with a finer weave. The owner's demo clip still shows the old one.
- Cape washing and flying leaflets: read as flat coloured shapes and a white square. Removed.
- The lumpy title flag: removed.
- Ray-casting Cape walls on every load: too slow. They are a stored list now (`client/nights/flat-walls.js`). If Cape house fronts change, run `scripts/quick-bake-flat-walls.js`.
- Uneven start places on Blackwater: cost attackers about 3 points. Not used.
- Judging from posed cameras or shrunken pictures: it hid real faults. Judge from the player's own start, at 1280 wide or more.
- Re-wording a spoken line without a new recording: it goes silent.

## 7. Not tested

- No person has played it. All play and balance is bots and scripts.
- No person has listened to the voices or the mix. The voices are all machine-generated (the owner chose them). Say so if asked.
- LAN on two physical computers.
- A true first-ever start of the final build on the owner's Mac.
- Low quality setting, Windows, browsers other than Chrome: not confirmed.
- Fairness per start place (simulation, Dec 24, 06:39): mostly 46 to 68 % attacker wins, and some starts get hurt within 4 s. Left as it was.

## 8. Next three jobs, in order

1. **Make enemies readable** (fault 2). Done when fresh readers find the enemy in 9 of 10 random fight frames on all three maps, speed holds at 60, and tests pass.
2. **Make fights less routine** (fault 1). Pick one thing the player does that visibly changes each fight, and prove it on Monday and Friday first. Done when a new tester would finish the week and gives fun 7 or more.
3. **Fix the people** (fault 3). Done when a moving clip and ten random frames are not picked out for dolls, and a new tester gives looks 7 or more.

Cheap ones to take along: the six voice files (fault 5) and the gull (fault 7).

Older working notes are only on the owner's Mac: `round2/GATE.md` (the nine pass lines: look, composition, people, first ten minutes, whole game, feel, sound, speed, honesty), `round2/NIGHT.md`, `round2/leads/crosswind/PLAN.md` and `WOW.md`. `STATUS.md` there is older than `PLAN.md`. What matters from them is in this file.
