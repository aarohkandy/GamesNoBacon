# GamesNoBacon

Three original games share a local arcade launcher. Solo play needs no cloud server.

| Game | What to play | Details |
| --- | --- | --- |
| Crosswind | A 5v5 tactical shooter with three arenas, ten bot levels and private LAN play | [Controls and maps](crosswind/README.md) |
| Parallax | A 5v5 shooter with optional hand and body tracking, orbital and city arenas, and an exploration campaign | [Controls and camera](parallax/README.md) |
| Afterlight | A branching story set in a flooded port, with interactive investigations and 81 endings | [Story and controls](afterlight/README.md) |

[Watch the four gameplay recordings](Gameplay/)

## Run from source

Use Node.js 24.2 or newer and npm. Run from the root of a fresh clone.

```sh
npm ci --prefix crosswind &&
npm ci --prefix parallax &&
npm ci --prefix afterlight &&
node launcher/server.mjs --open
```

On macOS, **Play Games.command** also opens the library after installation. Use the URL printed in Terminal. If another app occupies port 4780, the library tries 4880. Afterlight independently tries 4882 when 4782 is busy. Crosswind keeps 4781 and Parallax keeps 4783. Browser saves are specific to the profile and game origin, including the port.

Library sounds start muted on each visit. Use the speaker button to enable them for that visit. Keep Terminal open during play. Control-C stops the launcher and games it started. Host only on a trusted private network. Camera tracking needs browser permission and a local or secure origin.

## Local verification · December 16, 2026

Afterlight includes all 404 spoken story recordings and nine radio calls. All 413 decoded and matched the [duration catalog](afterlight/src/voice-catalog.js). Local tests exercised all three games, including multiplayer reconnects on one Mac. A physical webcam and two Macs on Wi-Fi still need verification.

See [Mac release and two-player checks](handoff/RELEASE.md) for browser tests, packaging and [guest setup](launcher/guest/README.md). The Apple Silicon app uses an ad hoc signature and is unnotarized.

**Continuing development?** Read the [agent instructions](AGENTS.md) and [original handoff](HANDOFF.md). Its unfinished-work list describes the earlier snapshot. Run `bash handoff/check-mac.sh` for a read-only local check. See the [server guide](handoff/COMPUTE.md) and [voice authoring notes](afterlight/scripts/voice-sources.md) for optional development tools.
