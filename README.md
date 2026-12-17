# GamesNoBacon

**Continuing on another Mac?** Start with [the handoff](HANDOFF.md) and [agent instructions](AGENTS.md). Run `bash handoff/check-mac.sh` for a read-only local check. The handoff includes the December 16, 2026, 9:30 p.m. Pacific target, the latest unfinished work and the separate [server guide](handoff/COMPUTE.md).

Three original games and a local arcade launcher. This is a work-in-progress snapshot taken when development stopped on December 16, 2026.

| Game | What to play | Details |
| --- | --- | --- |
| Crosswind | A 5v5 tactical shooter with three arenas, ten bot levels and private LAN play | [Controls and maps](crosswind/README.md) |
| Parallax | A 5v5 shooter with optional hand and body tracking, orbital and city arenas, and an exploration campaign | [Controls and camera](parallax/README.md) |
| Afterlight | A branching story set in a flooded port, with interactive investigations and 81 endings | [Story and controls](afterlight/README.md) |

[Watch the four gameplay recordings](Gameplay/)

## Run from source

Use Node.js 24 and npm. From the root of a fresh clone run the following commands.

```sh
npm ci --prefix crosswind
npm ci --prefix parallax
npm ci --prefix afterlight
node launcher/server.mjs --open
```

On macOS the **Play Games.command** shortcut also opens the launcher once dependencies are installed. The library uses port 4780 and Afterlight uses 4782. If another app occupies either port, that service switches to 4880 or 4882 respectively. Crosswind and Parallax keep ports 4781 and 4783. Hosting on a trusted private network is optional. Camera tracking needs browser permission and a local or secure origin.

## Snapshot notes

The last coastline, camera-control and signing-desk changes were saved before a final integrated test. Some authoring and capture tools are unfinished. The voice job stopped after 320 of 404 main recordings, with nine additional calls pending. The [work in progress](afterlight/test-results/voice-work/) includes the takes, manifests and timing data. The completed voice bank has not been installed in the source game.

See the [Mac packaging notes](launcher/release/README.md), [guest setup](launcher/guest/README.md) and [voice authoring notes](afterlight/scripts/voice-sources.md). Dependencies, local environments, downloaded authoring models, caches and machine logs are excluded. No cloud server is required for gameplay.
