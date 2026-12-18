# Play Arcade for Apple Silicon

Open **Play Arcade.app** on a Mac with Apple Silicon and macOS 13.5 or newer. To take the library to another Mac, copy **Play Arcade Mac.zip** and double-click it to extract the app. Node, game servers, graphics, fonts, camera models and the compiled games travel inside the app. No package installation or developer tools are needed to play.

The library and games open in a single native Mac window. The Swift controller uses AppKit and the system WebKit renderer. Each game runs its own local engine. The library and games start silent, including after an earlier visit with sound enabled. Use the speaker or in-game volume controls for sound during the current visit.

For a first camera session, choose **Parallax → Camera setup**. Pick your aiming hand and select **Enable camera**. The [untimed Aphelion lesson](../../parallax/README.md#start-with-the-camera) takes you from your first shot to walking and steering.

The **Play Arcade** menu and menu-bar icon let you show the window, return to the library, open the library separately in your default browser, see logs or quit.

| Shortcut | Action |
| --- | --- |
| Command-L | Leave the current game and return to the library |
| Command-O | Show the current window or reopen the library |
| Control-Command-F | Toggle full screen |
| Command-Plus, Command-Minus, Command-0 | Enlarge, reduce or reset the page |
| Command-W, Command-Q | Close the window or quit the app |

Closing the window releases the game view and camera. Hosted matches can continue for other players until you stop them in the library or quit the app. The app keeps its own local saves for each game address. Afterlight on port 4882 has a separate save history from port 4782. **Open Library in Browser** uses that browser's separate profile. Return to the library before changing clients to leave a match cleanly.

Solo mode uses loopback. Choose **Host on LAN** in Crosswind or Parallax only on a trusted private network. Guests can use the displayed link for keyboard play. Parallax requests video only when you choose a camera control in the active game. The Mac app rejects microphone capture. On a second Mac, the matching Parallax Guest build can provide a local camera session.

The app has a local ad hoc signature, with an independently verified Node.js Foundation signature on the runtime. It is not notarized. A different Mac may ask for approval or block the transferred app under its security policy. The packager makes no changes to those settings.

## Refresh the app and zip

Finish the three production builds first and quit Play Arcade. On the build Mac, use the signed Apple Silicon distribution of Node, its adjacent LICENSE file and Xcode's Swift compiler. Run this command from the repository root.

```sh
node launcher/release/package.mjs --release --zip
```

The packager reads the existing game dist folders, previews, local server code, ws modules, library art and license files. It never builds or writes into game projects. It creates and checks a staged bundle and an extracted zip before publishing both next to the projects. The refresh refuses unrelated applications and changed archives. Keep the ignored checksum in `out/release.zip.sha256` between runs. If it is lost, preserve the earlier zip under another name before rebuilding.

Before final packaging, install Afterlight’s approved voice bank and rebuild its dist folder. The release check requires a recording for every spoken line in the current story and radio calls. It compares the packaged durations and recordings with the installed bank.

Use `node package.mjs --release --check-only` in this folder for a disposable rehearsal of all final checks. Use `node package.mjs --check-only` for a staged preview with a nonempty voice bank while recordings are in progress. Neither publishes an app or archive. Run `node --test assets.test.mjs` for the asset regression tests.

Use `--fixture` alone to build a disposable app with stub projects and test the supervisor. Omit all flags to make a local preview in the ignored out folder. Use `--release` alone to refresh only the app.

## Verification

Packaging verifies the native helper lookup and control pipe with a temporary port. The bundled Node then runs all three games sequentially on temporary loopback ports without npm, checks all packaged dist files against their originals, verifies voice media and a byte-range response, fetches lazy arena chunks and both GLB models, exercises existing and unrelated launcher collisions and verifies cleanup of owned listeners when the native control pipe closes. The zip is expanded and its code signatures are checked. These checks do not launch a browser or request camera access.

The controller reuses a running developer library on the selected port without taking ownership. The library uses 4780 by default and falls back to 4880 when another app occupies 4780. Afterlight independently falls back from 4782 to 4882. Close the developer launcher first to run the packaged snapshot. Logs are under `~/Library/Logs/Play Arcade`. Game code and browser saves never go into the logs.

### Off-screen WebKit check

From the repository root, run the disposable fixture with the actual library art, scripts and WebKit policies. The last lines include the screenshot path.

```sh
python3 launcher/one-browser.py node launcher/release/package.mjs --fixture --webkit
```

To check an already running staged library, use the compiled controller with its exact local URL and an empty evidence folder.

```sh
evidence=$(mktemp -d) &&
python3 launcher/one-browser.py "Play Arcade.app/Contents/MacOS/PlayArcade" \
  --check-webkit http://127.0.0.1:4970/ "$evidence" &&
printf '%s\n' "$evidence/webkit-library.png"
```

This mode creates a detached, nonpersistent web view with media suspended and capture denied. It checks library rendering and reports WebGL 2 and pointer lock availability. It leaves the supplied library running. It does not test a visible window, physical camera or second computer.
