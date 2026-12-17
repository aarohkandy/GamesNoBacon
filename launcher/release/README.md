# Play Arcade for Apple Silicon

Open **Play Arcade.app** on a Mac with Apple Silicon and macOS 13.5 or newer. To take the library to another Mac, copy **Play Arcade Mac.zip** and double-click it to extract the app. Node, game servers, graphics, fonts, camera models and the compiled games travel inside the app. No package installation or developer tools are needed to play.

The app opens the game library in Chrome if installed or the default browser otherwise. The Arcade menu-bar icon opens the library again, shows logs or quits the app and its game servers. Quitting a browser tab leaves the app running. Browser saves stay with that browser profile and game origin.

Solo mode uses loopback. Choose **Host on LAN** in Crosswind or Parallax only on a trusted private network. Guests can use the displayed link for keyboard play. Parallax camera access needs localhost or a secure origin. A matching Parallax Guest Mac build can provide a local camera session on a second Mac. Camera permission is a browser setting.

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
