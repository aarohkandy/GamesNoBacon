# Mac release and two-player checks

**Demo target · December 16, 2026 at 9:30 pm Pacific.** Use the current source if the app fails its release checks. The GitHub draft release holds backup ZIPs from **18:47** (Play Arcade) and **18:42** (Parallax Guest) Pacific. Both predate the final edits. Keep them separate from the new outputs and avoid pairing an old guest with a new host.

Git contains the launchers, lockfiles, previews, camera models, WASM, both ship models and the packaging and test scripts. A clone has no built app, ZIPs, game `dist/` folders, dependencies, browser evidence or generated camera fixtures. Run each block from the **clone root**. Stop on the first error.

## Start from source

Use Node 24.2+ with npm. Install development dependencies too. The root and `launcher/` have no install step.

```sh
npm ci --prefix crosswind &&
npm ci --prefix parallax &&
npm ci --prefix afterlight &&
node launcher/server.mjs --open
```

Keep that terminal open. The library at [localhost:4780](http://localhost:4780/) starts and builds each game on demand. Crosswind uses 4781, Afterlight 4782 and Parallax 4783. Afterlight can run with text, score and effects while dialogue is unfinished. Check `launcher/logs/<game>.log` for startup errors. Control-C stops the launcher and games it owns. Stop separately started games in their original terminals.

## Check the launcher and guest

Use Python 3 and installed Google Chrome. Keep browser jobs serial through `launcher/one-browser.py`. Run long-lived servers outside the lock. In a second terminal, with the source library running and its games stopped, run

```sh
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --prefix launcher/qa &&
npm ci --prefix launcher/guest --ignore-scripts &&
npm --prefix launcher run check &&
npm --prefix launcher test &&
python3 launcher/test/test_one_browser.py &&
node --test launcher/release/assets.test.mjs &&
npm --prefix launcher/guest run check &&
npm --prefix launcher/guest run lint &&
npm --prefix launcher/guest run typecheck &&
npm --prefix launcher/guest test &&
python3 launcher/one-browser.py npm --prefix launcher/qa run test:stub &&
python3 launcher/one-browser.py env QA_SKIP_LAN=1 npm --prefix launcher/qa run test:live
```

The stub checks the harness. The live run checks the library, API, all three games and Parallax free roam. Chrome uses a fake camera. Run the [separate tracking checks](PARALLAX.md) for inference. Inspect `launcher/qa/artifacts/report.json`, screenshots and per-game evidence before another run overwrites them. Check skipped cases after a serial failure. Compare [launcher status](http://127.0.0.1:4780/api/status) before and after testing to confirm QA-owned games stopped. For an intentional LAN check on trusted Wi-Fi only, repeat the live command without `QA_SKIP_LAN=1`. It starts both shooters in LAN mode in turn.

## Build a matching pair

Both packagers need native Apple Silicon Node from the official signed distribution, with `LICENSE` next to `bin/`. Both verify the runtime signer. The app also needs Xcode's Swift compiler and targets macOS 13.5 or newer. Quit Play Arcade from its menu bar, stop source servers and move any downloaded backups out of the clone root. The guest release command replaces its ZIP. The app packager refuses a changed archive or one without its matching local `launcher/release/out/release.zip.sha256` receipt.

**Afterlight blocks the app.** The tracked `afterlight/src/voice-catalog.js` is empty. The authoring folder `afterlight/test-results/voice-work/full/` holds 320 of 404 main takes. Nine extra calls are pending. [Install approved takes](AFTERLIGHT.md) in `afterlight/assets/voices/<id>.m4a` with the matching duration catalog before the final build. Even a non-fixture preview requires a nonempty bank. The release check compares staged IDs, durations and bytes with installed files. Verify coverage separately because a matching partial catalog can pass.

Build the guest independently if dialogue is still pending. Use the same Parallax build for both outputs.

```sh
npm --prefix parallax run build &&
npm --prefix launcher/guest run bundle -- --release
```

With the approved bank installed, finish the app and verify the pair.

```sh
npm --prefix crosswind run build &&
npm --prefix afterlight run build &&
node launcher/release/package.mjs --release --check-only &&
node launcher/release/package.mjs --release --zip &&
codesign --verify --deep --strict "Play Arcade.app" &&
shasum -a 256 "Play Arcade Mac.zip" "Parallax Guest Mac.zip"
```

The packagers read existing builds. They check the staged app on temporary ports, verify the extracted app's signatures and run the extracted guest against its local asset manifest. The app is ad hoc signed and unnotarized. The guest command is unsigned. Respect the receiving Mac's security policy. If it blocks launch, use source on the host and the LAN link for keyboard play.

## Check the packaged games

In terminal one, override the hardcoded old checkout in `start-portable.mjs` and start the bundled server on loopback ports 4970–4973.

```sh
app="$PWD/Play Arcade.app"
QA_PORTABLE_APP="$app" QA_PORTABLE_LOGS="$PWD/launcher/qa/artifacts/portable-logs" \
  "$app/Contents/Helpers/node" launcher/qa/support/start-portable.mjs
```

In terminal two, use `test` because `test:live` forces port 4780.

```sh
python3 launcher/one-browser.py env QA_BASE_URL=http://127.0.0.1:4970 QA_SKIP_LAN=1 \
  npm --prefix launcher/qa test
```

Stop the portable server with Control-C. Open the extracted app normally with port 4780 free. Otherwise it can reuse the source library. Confirm the menu bar opens the library, all three games start, a voiced line plays and quitting the app releases its listeners. Logs are in `~/Library/Logs/Play Arcade/`.

## Two Macs on a trusted private LAN

1. Use the normal source or app ports. The helper requires a directly connected private IPv4 subnet and **port 4783**. It cannot join the isolated QA port. LAN play is unencrypted and has no password. Keep it off public networks and never forward the port.
2. Stop any solo session. Choose **Host on LAN** then **Start hosting**. For Crosswind, choose **Host match** and copy the arena invite from Esc. For Parallax, stay on localhost, choose **Private LAN**, select the arena and join. Copy the game's non-loopback invite with `?arena=cape&mode=lan` or `?arena=ridge&mode=lan`. The library's generic link omits the arena. Direct HTTP guests can play by keyboard.
3. For a second camera, unzip **Parallax Guest Mac.zip** on the second Mac. Keep `Runtime/` beside **Join Parallax.command**, open that command, paste the invite and keep Terminal open. Use the printed loopback URL in Chrome, confirm the same arena, choose **Join with camera**, allow browser and macOS camera access and calibrate. Each run chooses a new local port. Check both players appear, movement reaches the host, tracking loss stops commands and reconnect restores the seat. Stop the guest with Control-C and stop hosting in the library.

Frames and landmarks stay local. The guest validates the packaged files and relays allowed gameplay messages over WebSocket `/match`. If a join or camera packet fails, compare `parallax/tactical/client/main.js` (`pulse`) and `network.js` with `launcher/guest/guest.mjs`. Preserve `validForMs` and `validUntilMs` for camera input, a zero lifetime on release and the reconnect proof. The guest tests cover both arenas with loopback clients. They cannot establish that real Wi-Fi or camera permissions work.
