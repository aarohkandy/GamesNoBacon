# Crosswind

## Local release

- Use Node 22.12+ or 24. Run `npm ci` once on a new host, then `npm start` for [solo](http://127.0.0.1:4781) or `npm run lan` for private Wi-Fi. Both commands build offline on port 4781. No external services or pending compute requests.
- The host selects Private LAN, a team, arena and level. Esc shows the invite. Open that address on the second machine. The first buy clock waits for the guest or Enter. In solo, Q buys a kit and Enter skips the buy timer. Z calls A, X calls B, and E operates the uplink or rail switches. Enter rematches immediately after the final point. M or Esc → Change match returns the host and guests to setup.
- `cover.jpg` is a native 2560×1440 High gameplay frame with HUD and labels disabled. `preview.jpg` is a live 1440×810 Blackwater match with Kite in view. Both are ready for the launcher.

## Verification

- Lint, typecheck, Vite build and both production launch commands passed, including GET /, bundle, /api/info and every advertised address. Vite flags the 744 kB main chunk containing Three.js. Arena scenery loads separately. See `artifacts/build-release.log`, `artifacts/startup-release.log`, `artifacts/tests-release.log` and `artifacts/audio-final.log`.
- Two isolated Chrome clients on one M5 Mac used loopback and the advertised Wi-Fi IPv4 address. Both completed rounds on all three maps. Two physical machines remain untested. LAN assumes a trusted network.
- **Same-team LAN passed** in `artifacts/coop-live.log`. Robin and Pax both joined Ember on Frostline. Each saw the other’s site call, Kite acknowledged the change, and both clients recorded Tide’s unlink win 0–1 after 1,774 and 1,746 snapshots. See `artifacts/ridge-{shared-call,live,round}.jpg` for the private call, responding teammates and personal round report.
- In `artifacts/lan-replay.log` the host recovered from a dropped socket with the same seat, gear and credits. Opposing teams received private bot replies. Both clients observed Tram 17 move cover 12 m, then recorded a 1–0 uplink win after 1,927 and 1,908 snapshots. They reopened setup, swapped sides and joined Cape Solis at level 7 with a clean score. The guest waited for the host.
- `3b33a24` closes the last assist boundary. Reconnecting preserves assists and 100 credits, while replacing the owner twice in one solo simulation gives the new player a clean record. All 38 focused checks passed in `artifacts/seat-credit.log`.
- `npm run test:matches` ran 24 rounds at level 4, seed 2738162. Frostline finished 2–5, Cape Solis 5–4 and Blackwater 5–3. All bots left spawn and purchased affordable protection. All three matches reset for a rematch. See `artifacts/full-matches.log`.

## In-engine captures

- Under `artifacts/`, see `storm-{lobby,ember,buy,dispatch,tram,crossing,round,waiting,switch,new-arena}.jpg` for the real match and `storm-survey-{relay,gallery,bar-door,north}.jpg` for player-height views.
- `storm-survey-turn-{idle,plant,step,settled,seam,return,finish}.jpg` shows Cove 2.6 m from the camera. The hips follow aim with alternating foot plants through a turn across 180°. Hitboxes are unchanged.
- `ridge-survey-{start,north,pass,clock-hall,gallery,cable}.jpg` shows the outdoor lighting, protected starting lanes, lodges, clock hall and mountain backdrop.

## Headless simulation contract

Import `{createGame, step}` from `./shared/game.js` as ES modules. Start with `createGame({mode:'solo', map:'storm', level:4, seed:123})` for ten bots. Other arena IDs are `cape` and `ridge`. Call `step(game, new Map(), 1/60)` through buy, live and end. Inspect `game.round`, `game.score`, `game.players`, `game.device`, `game.tram`, `game.winner` and `game.reason`. Team a attacks and b defends. Stop when `game.phase === 'finished'` or continue ten seconds for the next seeded opening.
