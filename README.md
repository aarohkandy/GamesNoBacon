# GamesNoBacon

Three original games share a local arcade launcher. Solo play needs no cloud server.

[Continue development from the full handoff](HANDOFF.md) · [Download the Mac arcade and LAN guest](https://github.com/ojaskandy/GamesNoBacon/releases/tag/parallax-openings) · [Download Motion Lab 2](https://github.com/ojaskandy/GamesNoBacon/releases/download/motion-lab-2/Motion-Lab-2-Mac.zip)

| Game | What to play | Details |
| --- | --- | --- |
| Crosswind | A 5v5 tactical shooter with three arenas, ten bot levels and private LAN play | [Controls and maps](crosswind/README.md) |
| Parallax | 5v5 and four explorable worlds with camera controls, private co-op and 64 story recordings | [Controls and camera](parallax/README.md) |
| Afterlight | Explore a flooded port on foot, investigate a family secret and choose who gets out across 81 endings | [Story and controls](afterlight/README.md) |

The [original gameplay recordings](Gameplay/) predate the walkable 3D opening in Afterlight and the lighting and equipment changes in both shooters.

## Play on Apple Silicon

Extract **Play-Arcade-Mac.zip** and open **Play Arcade.app** on macOS 13.5 or later. The app includes all three games and their local servers. The library and games share one native Mac window.

- Choose a game and press **Play**. The library and each game start silent. Use the speaker button or the game's audio settings to enable sound for that visit.
- Select **Parallax → Camera setup** to practice aboard Aphelion. Pick your aiming hand, enable the camera and follow the prompts. Use **Practice with camera** in the game lobby for other worlds. Choose **Explore** and a world for an untimed walk. Choose **Host on LAN** from the library, then **Explore together** in the game, to share a story. [Guest Mac setup](launcher/guest/HOW%20TO%20PLAY.txt).
- In Afterlight, select **Begin story**. Walk with **WASD**, drag to look and press **E** to approach the mailbag. Move during a conversation to take control of the camera.
- Press **Command-L** to return to the library, **Control-Command-F** for full screen or **Command-Q** to quit. Closing the window leaves the menu-bar controls and hosted matches available.
- Reopen the app to continue saved progress on this Mac. Saves belong to the app and the game's local address, including its port. **Open Library in Browser** uses the chosen browser's separate saves.

See the [Mac controls and verification guide](launcher/release/README.md) for shortcuts, camera controls and packaging.

## Run from source

Use Node.js 24 LTS (24.2 or newer in the 24.x series) and npm. Run from the root of the [handoff checkout](HANDOFF.md#start-from-a-fresh-clone).

```sh
npm ci --prefix crosswind &&
npm ci --prefix parallax &&
npm ci --prefix afterlight &&
node launcher/server.mjs --open
```

For [Motion Lab](parallax/README.md#motion-lab), run `npm run studio --prefix parallax` from the repository root. It opens with a sample player so you can explore the controls before turning on the camera.

On macOS, **Play Games.command** also opens the library after installation. Use the URL printed in Terminal. If another app occupies port 4780, the library tries 4880. Afterlight independently tries 4882 when 4782 is busy. Crosswind keeps 4781 and Parallax keeps 4783. Browser saves are specific to the profile and game origin, including the port.

Library sounds start muted on each visit. Use the speaker button to enable them for that visit. Keep Terminal open during play. Control-C stops the launcher and games it started. Host only on a trusted private network. Camera tracking needs browser permission and a local or secure origin.

## Local verification · December 16, 2026

Afterlight includes all 404 spoken story recordings and nine radio calls. All 413 decoded and matched the [duration catalog](afterlight/src/voice-catalog.js). Local tests exercised all three games, including multiplayer reconnects on one Mac. A physical webcam and two Macs on Wi-Fi still need verification.

See [Mac release and two-player checks](handoff/RELEASE.md) for browser tests, packaging and [guest setup](launcher/guest/README.md). The Apple Silicon app uses an ad hoc signature and is unnotarized.

**Continuing development?** Read the [handoff](HANDOFF.md) and [agent instructions](AGENTS.md). Run `bash handoff/check-mac.sh` for a read-only local check. See the [server guide](handoff/COMPUTE.md) and [voice authoring notes](afterlight/scripts/voice-sources.md) for optional development tools.
