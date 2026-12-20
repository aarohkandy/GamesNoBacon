# Continue development on GamesNoBacon

The December 20 handoff collects Crosswind, Parallax, Afterlight, Motion Lab 2 and the Mac launcher on [one branch](https://github.com/ojaskandy/GamesNoBacon/tree/codex/games-handoff). It includes the Parallax bot changes in `ebf886b`. The [December 16 handoff](https://github.com/aarohkandy/GamesNoBacon/blob/ca129d42e563489f1ee0a770decca3fca2411ecb/HANDOFF.md) is a historical snapshot. Its deadlines and unfinished-work list have expired.

## Start from a fresh clone

Use Node.js 24 LTS (24.2 or later in the 24.x series) and npm. Quit any running copy of Play Arcade first so the local game ports are free. Keep development dependencies enabled for the build tools.

```sh
git clone --branch codex/games-handoff https://github.com/ojaskandy/GamesNoBacon.git
cd GamesNoBacon
npm ci --prefix crosswind &&
npm ci --prefix parallax &&
npm ci --prefix afterlight &&
node launcher/server.mjs
```

Open the library URL printed in Terminal. Choose **Parallax → Play → Solo vs bots → Play with keyboard** to start on Aphelion. The launcher builds each game on first launch. Press Control-C in Terminal when finished.

For a separate camera demo, run `npm run studio --prefix parallax` from the repository root. Open the printed link. The demo starts with a sample player. Select **Start camera** to use your own movements. The [Motion Lab controls](parallax/README.md#motion-lab) cover walking, aiming and flight.

## Where to work

| Area | Code | First check from the repository root |
| --- | --- | --- |
| Parallax match tactics and bot rotations | [Opening plans](parallax/tactical/shared/bot-openings.js) and [bot behavior](parallax/tactical/shared/bots.js) | `node --test parallax/tactical/tests/openings.test.js` |
| Motion Lab and Parallax camera | [Step detection](parallax/src/studio/gait.ts), [aim](parallax/src/studio/aim.ts) and [tracking](parallax/src/camera.ts) | `npm test --prefix parallax` |
| Crosswind | [Match logic](crosswind/shared/game.js) and [client](crosswind/client/) | `npm test --prefix crosswind` |
| Afterlight | [Story](afterlight/src/story/), [walkable scenes](afterlight/src/walk/) and [voices](afterlight/assets/voices/) | `npm test --prefix afterlight` |
| Arcade | [Launcher](launcher/server.mjs) and [Mac packaging](launcher/release/README.md) | `npm test --prefix launcher` |

Run checks one at a time. Follow [AGENTS.md](AGENTS.md) for browser testing and [the release guide](handoff/RELEASE.md) for packaging. Solo development runs locally with the included game assets, voice tracks and camera models. Keep personal recordings, local credentials and generated builds outside Git.

## Before a release

Test camera tracking with a real player, including stepping, stopping, aiming and regaining tracking. Check a private match on two Macs over Wi-Fi. Automated tests and single-machine sessions cover only part of those flows.

The [Mac arcade and matching LAN guest](https://github.com/ojaskandy/GamesNoBacon/releases/tag/parallax-openings) and [standalone Motion Lab 2](https://github.com/ojaskandy/GamesNoBacon/releases/download/motion-lab-2/Motion-Lab-2-Mac.zip) are available separately. The arcade is ad hoc signed and unnotarized.
