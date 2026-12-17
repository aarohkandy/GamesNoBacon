# Crosswind handoff

**By 9:30 pm Pacific on December 16, 2026**, two brothers should be able to play an original, realistic 5v5 tactical match on a trusted LAN, together or opposed. Eight bots fill the remaining seats, nine in solo. Keep all ten difficulty levels and the first-to-five, two-site uplink rules. Judge the look in motion against [Blackwater gameplay](../Gameplay/Crosswind%20-%20Blackwater.mp4). Firelight should reflect in wet pavement while players, sights and cover stay readable.

## What the next Mac gets

Start from root snapshot `1ee9ccd`. The old Crosswind checkout ended at `ea94ebf` (moving shoe shadows). The root **already includes** four edits beyond that checkout, `crosswind/client/{arena-graphics,arena,render}.js` and `crosswind/scripts/survey.js`, plus three new files, `crosswind/client/{arena-wear,scenery-sea}.js` and `crosswind/tests/cape-coast.test.js`. These cover facade wear, daylight and Frostline reflections, outdoor comparisons, and unfinished sea work. No child Git history is needed.

[Earlier verification](../crosswind/STATUS.md) covered lint, types, build, both launch modes, 230 tests in one release run and 24 rounds across all maps at seed 2738162, level 4. Two Chrome clients on **one Mac** verified shared calls, bot replies, reconnect with gear and credits, the 12 m tram shift, scoring and switching sides into Cape at level 7. Local logs and survey images were excluded from Git. The final edits had no integrated pass. Two physical Macs remain unverified.

## Resume in order

1. **Reproduce the Cape failure first.** From the fresh repository root with Node 24, Python 3 and Chrome installed, run the following commands. The first test is expected to fail on module import based on source inspection.

   ```sh
   npm ci --prefix crosswind
   node --test crosswind/tests/cape-coast.test.js
   ```

   In the test, import `moorings` and `swellAt` from `client/scenery-moorings.js` and keep `buildAnchorage` from `client/scenery-boats.js` (paths under `crosswind/`). In `client/scenery-sky.js`, replace the old water plane with one `buildSea(scene, quality, seaLevel, uniforms)` from `scenery-sea.js`. Share the existing clock. The test also expects a textured `Solis / painted daymark` missing from `scenery-coast.js`. Finish that surface while preserving the lighthouse silhouette. Require both tests to pass, including five synchronized boats and the Low geometry limits.

   Leave the existing procedural fleet and playable geometry in place. The saved `launcher/shipyard/coast/{mesh,solis}.py` authoring work is incomplete. There is no Solis GLB. Keep this optional asset off the release path.

2. **Run the full checks.** Keep port 4781 free for startup. Queue every browser job through the shared lock, including surveys. Each parenthesized command starts at the repository root.

   ```sh
   (cd crosswind && npm run check && npm run typecheck && npm run build && npm test && npm run test:matches && npm run test:startup)
   python3 launcher/one-browser.py npm --prefix crosswind run test:browser -- --quick --runout
   python3 launcher/one-browser.py npm --prefix crosswind run test:browser -- --ridge --coop
   python3 launcher/one-browser.py npm --prefix crosswind run test:browser -- --tram --setup
   (cd crosswind && python3 ../launcher/one-browser.py node scripts/survey.js outdoors medium --turns)
   (cd crosswind && python3 ../launcher/one-browser.py node scripts/survey.js storm high)
   ```

   Inspect `crosswind/artifacts/` at player height. Check footing through turns, daylight weapon exposure in shade, shoreline seams, reflections and opponent visibility. Require clean browser consoles, local assets and successful rematches on `storm` (Blackwater), `cape` (Cape Solis) and `ridge` (Frostline).

3. **Verify the brothers’ actual setup.** Run `npm --prefix crosswind run lan` on one Mac. Open `http://localhost:4781/?mode=lan`, host Blackwater, press Esc and open the displayed invite on the second Mac. Join the same side first. Confirm ten active seats, Q buys gear, Z/X calls get bot replies, and both clients agree on the E interaction and score. Briefly disconnect and return within 20 seconds to verify the seat, then swap to opposing sides and confirm calls stay private. Record any missing physical-device check explicitly.

4. **Check bot behavior before tuning.** Review `crosswind/shared/bots.js` and [trial interpretation](../launcher/bot-trials/README.md). Run a small mirrored comparison across the ten levels, then repeat on `cape` and `ridge` if tuning.

   ```sh
   (cd launcher/bot-trials && npm ci && npm run build && node dist/trials.mjs --map storm --mode paired --workers 2 --pairs 1)
   ```

   Investigate stuck routes and any credited hits through solid cover. Spectate levels 1, 5 and 10 for plausible reaction delays, bursts, rotations and responses to calls. A single pair cannot establish difficulty balance. Prioritize reliable play over additional scenery. At cutoff, record the tested root commit, passed checks and open gaps.
