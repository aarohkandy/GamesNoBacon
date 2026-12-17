# Parallax | Handoff for the next Mac

**By 9:30 pm Pacific, December 16, 2026**, prioritize realistic first-person 5v5 play on both futuristic maps. Project the centered player's hands and ignore bystanders. Keep keyboard and mouse available throughout. Port Meridian is a bonus.

## What the last Mac established

- **No physical webcam or two-Mac LAN test was completed.** The extended fixture's first torso approach fell inside the 15-second solo buy freeze. The second subject couldn't lock at center. The revised retest stopped. The latest `parallax/tactical/client/motion-control.ts` edits remain unverified. The final synthetic browser run closed mid-test.
- Earlier Chrome runs covered both maps, purchases, combat and camera denial. Two loopback clients bought independently and recovered a seat and gear after disconnect. Bots completed matches, retakes and rematches. The last recorded unit run passed 205 Vitest and 300 tactical checks **before the final edits**.
- Prerecorded imagery established MediaPipe center lock, command revocation on loss and explicit relock. Synthetic landmarks drove practice, deployment, buying, steering and firing. A 9.6-second Aphelion run averaged 37.4 fps and 14 inference results/s with a repeated pose and scripted keyboard movement. Live accuracy remains unknown. [STATUS](../parallax/STATUS.md) describes earlier checkpoints. The clone excludes local caches.

## Finish in this order

1. **Prove camera movement.** Try **Practice with camera**, then a live round after buy ends. Check projected wrists and fingers, handedness, aim drift and release after a pinch or shoulder hold. Try standing and seated with knees and resting hands out of frame. The extended fixture requires over 0.25 m displacement for each of torso and hand movement, then under 0.25 m drift after release.
2. **Challenge the lock.** Have a bystander move at the edge, cross center and stay after the player leaves. Ambiguity, stale frames and focus loss must clear movement and actions. Require deliberate relock after prolonged loss. Test camera denial and switching to keyboard mid-round. On loopback with `?qa=1`, inspect `window.__PARALLAX_TEST__.snapshot()` and `.game()` for subject count, center lock, commands, phase and position. Body geometry cannot authenticate identity.
3. **Play across two Macs.** Stop the solo server. From the repository root run `npm run lan --prefix parallax`. Host via localhost, guest via the printed private HTTP link using keyboard. Choose **Private LAN** and the same arena. Confirm two humans plus eight bots, independent purchases, reconnect and a full round. For two cameras use the [guest helper](../launcher/guest/README.md) on the second Mac with a matching build and a trusted network. Check its input allowlist against `tactical/client/main.js` and `tactical/server/host.js`, including `validForMs`, `validUntilMs`, release and reconnect. Run the guest checks before bundling.
4. **Review both arenas at player height.** Check operator scale, weapon handling, cover, lighting, sightlines and bot paths to both sites, including the Aphelion Hull Rail lift and Rain District Relay passage. The server owns rounds and bot levels 1–10. Work in `parallax/tactical/`, an independent copy of the engine. Shared tracking lives in `parallax/src/` under `camera.ts`, `inference.worker.ts`, `gestures.ts`, `torso.ts` and `hand-pose.ts`.

## Run and verify

Start each block at the repository root. Use Node 24, npm, Python 3 and Chrome with hardware acceleration. Fixture runs need FFmpeg and a first download of pinned public samples. Keep browser checks serial across games.

```sh
cd parallax
npm ci
npm test && npm run typecheck && npm run lint && npm run build
npm start
```

Wait for [localhost:4783](http://localhost:4783/). In a second terminal run the following. The camera benchmark depends on the preceding fixture.

```sh
cd parallax
python3 ../launcher/one-browser.py npm run test:browser
python3 ../launcher/one-browser.py node tests/gestures.browser.mjs
python3 ../launcher/one-browser.py node tests/lan.browser.mjs
python3 ../launcher/one-browser.py node tests/power.browser.mjs
TACTICAL=1 python3 ../launcher/one-browser.py node tests/fixture.browser.mjs
CAMERA=1 python3 ../launcher/one-browser.py node tests/frames.browser.mjs
python3 ../launcher/one-browser.py node tests/game.browser.mjs
```

For the unfinished extended fixture, serve a snapshot of the fresh build on port 4795. Restart this snapshot after each rebuild.

```sh
npm ci --prefix launcher/camera-qa
npm run serve:tactical --prefix launcher/camera-qa
```

In a separate terminal run `python3 launcher/one-browser.py npm run test:tactical --prefix launcher/camera-qa`. Review [the assertions](../launcher/camera-qa/tests/tactical-camera.spec.mjs) alongside the observed movement.

## Controls

Center head and shoulders with arms relaxed for one second. Raise the left hand to walk, higher to run, lower to stop. **T** toggles torso mode. Lean forward or back to travel and sideways to turn. Raise the right hand to steer, open then pinch to fire. Left pinches low, at chest or above eyes focus, reload or swap. Dip and rise to jump. Lower the left hand visibly before each right-shoulder hold to deploy, buy or interact. **L** recalibrates, **V** mirrors and **H** shows hints.

**WASD** moves, mouse or arrows aim, click or **F** fires, right click focuses, **B** buys, **R** reloads, **1/2** swaps, **Space** jumps, **C** crouches and **Tab** shows scores. Hold **E** to link A or B as Ember for three seconds or disconnect as Tide for four. First to five wins. **Esc** pauses solo only.

**Free roam** at [Port Meridian](http://localhost:4783/roam.html) has local saves, hidden discoveries and side quests. Meet Iri, use **E** to talk, **J** for journal, **M** for chart and **C** to recalibrate. Earlier smoke checks reached the first dialogue and resumed after reload. Revisit the updated arrival plaza in play. The previous pass had clumped orange trees, undersized pedestrians, flat façades and a distant skyline. Check what still needs work after the late art pass.
