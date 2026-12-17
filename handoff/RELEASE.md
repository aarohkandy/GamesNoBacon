# Mac release and two-player checks

**December 16, 2026 source status.** All 413 Afterlight recordings are installed and decoded successfully. The [original handoff](../HANDOFF.md) and the earlier draft ZIPs predate these changes. Keep those backups separate. Build the host and guest together and verify the exact archives before distribution.

Local checks covered the native launcher on fallback ports, synthetic camera input and two isolated clients on one Mac. Both clients saw the same Rain District round score after a reconnect. Physical webcam tracking, camera permissions and play across two Macs on Wi-Fi remain unverified.

Run each block from the **clone root**. Stop on the first error. Build outputs and dependencies are local to each checkout.

## Start from source

Use Node 24.2+ with npm. Install development dependencies too. The root and `launcher/` have no install step.

```sh
npm ci --prefix crosswind &&
npm ci --prefix parallax &&
npm ci --prefix afterlight &&
node launcher/server.mjs
```

Keep that terminal open. For interactive play, add `--open` or use **Play Games.command** after installing dependencies. The library builds each game on demand.

| Service | Default port | If another app occupies it |
| --- | --- | --- |
| Library | 4780 | Tries 4880 |
| Crosswind | 4781 | Requires 4781 |
| Afterlight | 4782 | Tries 4882 |
| Parallax | 4783 | Requires 4783 for guest compatibility |

Source and packaged launches select the library and Afterlight ports independently. Use the printed or opened URL. The library can reuse a running launcher. If a port conflict persists, check Terminal and leave unrelated services alone. For game startup failures, check `launcher/logs/<game>.log`. Control-C stops the source launcher and games it owns. Stop separately started games in their original terminals.

## Check the launcher and guest

Use Python 3 and installed Google Chrome. Keep automated browser jobs serial through `launcher/one-browser.py`. Start long-lived servers outside the lock. In a second terminal, with the source library running and its games stopped, install the test dependencies and check the harness. The stub uses loopback port 4870 by default. If busy, set `QA_STUB_PORT` to a free port for the stub command.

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
python3 launcher/one-browser.py npm --prefix launcher/qa run test:stub
```

Set `base` to the actual library port, using `http://127.0.0.1:4880` if the launcher selected 4880. Use `test` with `QA_BASE_URL` because `test:live` forces 4780.

```sh
base=http://127.0.0.1:4780
curl -fsS "$base/api/status" &&
python3 launcher/one-browser.py env QA_BASE_URL="$base" QA_SKIP_LAN=1 npm --prefix launcher/qa test
curl -fsS "$base/api/status"
```

Check the reported ports and confirm QA-owned games stopped. The live run covers the library, API, all three games and Parallax free roam. Both browser runs use muted headless Chrome and a fake camera. The library test checks that old sound preferences, navigation and reloads cannot turn on audio. Run the [separate tracking checks](PARALLAX.md) for inference.

The live Afterlight check starts a new story, walks across the 3D ferry deck with W, approaches the mailbag with E and waits for Sil to speak. Compare `afterlight-ferry.png` with `afterlight-gameplay-laptop.png` in the artifact folder. The fixture run only tests the launcher interface.

Inspect `launcher/qa/artifacts/report.json`, screenshots and per-game evidence before another run overwrites them. Check skipped cases after a serial failure. `QA_SKIP_LAN=1` skips the intentional network-hosting test. Omit it only for an authorized check on trusted Wi-Fi.

## Build a matching pair

Both packagers need native Apple Silicon Node from the official signed distribution, with `LICENSE` next to `bin/`. Both verify the runtime signer. The app also needs Xcode's Swift compiler and targets macOS 13.5 or newer. Quit Play Arcade from its menu bar, stop source servers and move any downloaded backups out of the clone root. The guest release command replaces its ZIP. The app packager refuses a changed archive or one without its matching local `launcher/release/out/release.zip.sha256` receipt.

**Afterlight coverage.** The installed [catalog](../afterlight/src/voice-catalog.js) covers 404 story IDs and nine calls in `afterlight/assets/voices/`. The older `afterlight/test-results/voice-work/` directory is authoring history. The `--release` check requires every current story and call ID and compares staged durations and recording bytes with the installed bank. A preview can pass with a partial bank.

Build all three games once. Use that same Parallax build for both outputs. The `--check-only` rehearsal creates a disposable app.

```sh
npm --prefix parallax run build &&
npm --prefix crosswind run build &&
npm --prefix afterlight run build &&
node launcher/release/package.mjs --release --check-only &&
npm --prefix launcher/guest run bundle -- --release &&
node launcher/release/package.mjs --release --zip &&
codesign --verify --deep --strict "Play Arcade.app" &&
shasum -a 256 "Play Arcade Mac.zip" "Parallax Guest Mac.zip"
```

The packagers read existing builds. They check the staged app on temporary ports, verify the extracted app's signatures and run the extracted guest against its local asset manifest. The app is ad hoc signed and unnotarized. The guest command is unsigned. Respect the receiving Mac's security policy. If it blocks launch, use source on the host and the LAN link for keyboard play.

## Check the packaged games

Extract the new app ZIP into a separate directory. In terminal one, print the extracted app path and start its bundled server on loopback ports 4970 through 4973. The helper defaults to the app in the clone root when `QA_PORTABLE_APP` is omitted.

```sh
unpacked=$(mktemp -d) &&
ditto -x -k "Play Arcade Mac.zip" "$unpacked" &&
app="$unpacked/Play Arcade.app" &&
printf 'app="%s"\n' "$app" &&
QA_PORTABLE_APP="$app" \
  "$app/Contents/Helpers/node" launcher/qa/support/start-portable.mjs
```

In terminal two, paste the printed `app="..."` assignment first. Match `base` to the printed library URL. If those ports are busy, set `QA_LAUNCHER_PORT` and `QA_FIRST_GAME_PORT` in terminal one to a free library port and the first of three free consecutive game ports.

```sh
base=http://127.0.0.1:4970
evidence=$(mktemp -d) &&
curl -fsS "$base/api/status" &&
python3 launcher/one-browser.py "$app/Contents/MacOS/PlayArcade" \
  --check-webkit "$base/" "$evidence" &&
printf '%s\n' "$evidence/webkit-library.png" &&
python3 launcher/one-browser.py env QA_BASE_URL="$base" QA_SKIP_LAN=1 npm --prefix launcher/qa test
curl -fsS "$base/api/status"
```

The native check runs WebKit off-screen with temporary storage, suspended media and camera access denied. Inspect the PNG for three complete game covers and readable actions. WebGL 2 and pointer-lock results describe API availability. The separate browser test exercises game routes in headless Chrome. Stop the portable server with Control-C. Logs are in `launcher/qa/artifacts/portable-logs/` and `~/Library/Logs/Play Arcade/`.

### Manual Mac window check

1. Quit any source launcher and open the extracted **Play Arcade.app**. Confirm the library opens in one Mac window and starts silent.
2. Launch each game and Parallax Free roam. Check that gameplay starts silent, try movement and aiming, and use **Command-L** to return. Check full screen with **Control-Command-F** and zoom with **Command-Plus**, **Command-Minus** and **Command-0**.
3. Close the window and use **Show Play Arcade** in the menu bar to reopen it. Hosted matches stay available while the app runs.
4. Quit with **Command-Q** and verify that owned listeners close. Reopen and check story or exploration progress. The app saves locally per game address, including its port. **Open Library in Browser** uses separate browser storage.

## Two Macs on a trusted private LAN

1. Use the normal source or app ports. The helper requires a directly connected private IPv4 subnet and **port 4783**. It cannot join the isolated QA port. LAN play is unencrypted and has no password. Keep it off public networks and never forward the port.
2. Stop any solo session. Choose **Host on LAN** then **Start hosting**. For Crosswind, choose **Host match** and copy the arena invite from Esc. For Parallax, stay on localhost, choose **Private LAN**, select the arena and join. Copy the game's non-loopback invite with `?arena=cape&mode=lan` or `?arena=ridge&mode=lan`. The library's generic link omits the arena. Direct HTTP guests can play by keyboard.
3. For a second camera, unzip **Parallax Guest Mac.zip** on the second Mac. Keep `Runtime/` beside **Join Parallax.command**, open that command, paste the invite and keep Terminal open. Use the printed loopback URL in Chrome, confirm the same arena, choose **Join with camera**, allow browser and macOS camera access and calibrate. Each run chooses a new local port. Check both players appear, movement reaches the host, tracking loss stops commands and reconnect restores the seat. Stop the guest with Control-C and stop hosting in the library.

Frames and landmarks stay local. The guest validates the packaged files and relays allowed gameplay messages over WebSocket `/match`. If a join or camera packet fails, compare `parallax/tactical/client/main.js` (`pulse`) and `network.js` with `launcher/guest/guest.mjs`. Preserve `validForMs` and `validUntilMs` for camera input, a zero lifetime on release and the reconnect proof. The guest tests cover both arenas with loopback clients. They cannot establish that real Wi-Fi or camera permissions work.
