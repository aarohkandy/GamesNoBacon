# Local arcade acceptance suite

This suite checks the launcher and all three games through the same local interfaces a player uses. It never opens the real webcam. Chrome receives a synthetic camera stream when a game requests camera access.

## Install once

```bash
cd /Users/aaroh/Downloads/csgo/launcher/qa
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install
```

The suite uses the installed Google Chrome application, so Playwright does not download a second browser.

## Verify the harness

```bash
npm run test:stub
```

The stub has deterministic launcher states, game pages, assets, input hooks, animation, and a fake camera request. It verifies the harness independently from the production launcher.

## Test the real suite

Start the launcher on port 4780, then run this from another terminal.

```bash
npm run test:live
```

For a portable release on isolated loopback ports, start the app's bundled server with its bundled Node and run browser batches through the shared queue.

```bash
'/Users/aaroh/Downloads/csgo/Play Arcade.app/Contents/Helpers/node' support/start-portable.mjs
python3 /Users/aaroh/Downloads/csgo/launcher/one-browser.py env QA_BASE_URL=http://127.0.0.1:4970 QA_SKIP_LAN=1 npx playwright test --grep 'crosswind reaches'
```

The portable bootstrap uses 4970 for the launcher and 4971–4973 for games. All are loopback-bound in solo mode. `QA_SKIP_LAN=1` prevents a release smoke test from creating an externally reachable listener.

Use `npm run test:live:headed` to watch Chrome. The suite starts and stops games through the launcher API. It also briefly starts Crosswind in its explicitly selected LAN mode.

Results are written beneath `artifacts/`. Every game gets desktop and laptop screenshots plus a JSON evidence file. That file separates menu heap usage from active-game heap usage and reports request-animation-frame presentation timing sampled during active play. A smooth browser presentation rate does not prove simulation or rendering throughput inside a game engine, so the report names it accordingly.

Parallax reports both measurements separately. `activeGameplay.engine` samples the game's own FPS hook for five seconds after a two-second warmup while forward movement is held. `activeGameplay.presentation` measures an independent 120-callback browser cadence. Entry-hook FPS is startup evidence and must not be reported as sustained performance.

The network report keeps intentionally aborted media in `abortedMedia`. A scene transition may cancel an in-flight score before the server responds. Other aborted requests, failed assets, HTTP errors, and external requests remain failures.

If a game exposes `window.__GAME_QA__`, the suite verifies that test input changes `inputCount` and records the reported phase. Games without that hook still receive actual keyboard, pointer, and click events and remain covered by browser, network, screenshot, frame timing, and heap checks.

Parallax receives two independent passes. `/` covers Tactical 5v5 and `/roam.html?qa=1` covers the Port Meridian free-roam campaign. The suite understands the read-only `window.__PARALLAX_TEST__` hook on loopback and records its screen, camera, rendering, roster, and objective evidence when present.

The live suite preserves existing play sessions. It records an already-running server as pre-existing, never stops it, and skips any LAN-mode mutation that would require a restart. Cleanup is limited to processes started by this QA run.

See [LIVE_SMOKE_PLAN.md](./LIVE_SMOKE_PLAN.md) before the coordinated real-game run.
