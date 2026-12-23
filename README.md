# GamesNoBacon

**Continuing on another Mac?** Start with [the handoff](HANDOFF.md) and [agent instructions](AGENTS.md). Run `bash handoff/check-mac.sh` for a read-only local check. The handoff includes the December 16, 2026, 9:30 p.m. Pacific target, the latest unfinished work and the separate [server guide](handoff/COMPUTE.md).

Three original games and a local launcher, all in the browser, all drawn live in 3D.

| Game | What it is | Details |
| --- | --- | --- |
| Afterlight | A story you play like a film. A sinking port, one hour left, your mother's last memory in a lantern, 81 endings. | [Story and controls](afterlight/README.md) |
| Crosswind | A tactical shooter with bots, set in 1947 on the night of a tram strike. Seven matches in one city that remembers what you did to it. | [Controls and maps](crosswind/README.md) |
| Parallax | You carry light through a dark, rainy city with your own hands. Close your fist to gather it, throw it open to let it go. Works with a camera or a mouse. | [Controls and camera](parallax/README.md) |

![Crosswind, the avenue on Blackwater](crosswind/preview.jpg)
![Parallax, the harbor street](parallax/preview.jpg)
![Afterlight, the Quince at the quay](afterlight/preview.jpg)

These pictures are the live title views of the games. The recordings in [Gameplay](Gameplay/) show an older version from December 16, 2026.

## Run from source

Use Node.js 24 and npm. From the root of a fresh clone run the following commands.

```sh
npm ci --prefix crosswind
npm ci --prefix parallax
npm ci --prefix afterlight
node launcher/server.mjs --open
```

On macOS the **Play Games.command** shortcut also opens the launcher once dependencies are installed. The local library uses port 4780. Hosting on a trusted private network is optional. Camera tracking needs browser permission and a local or secure origin.

## Good to know

- Built and timed on an Apple M5 laptop with Chrome. The first start of each game takes longer because the graphics card has to prepare every scene.
- Camera video in Parallax is processed on your computer and is never recorded or sent anywhere.
- Each game lists the voices, music, motion data and textures it uses in its credits.

See the [Mac packaging notes](launcher/release/README.md), [guest setup](launcher/guest/README.md) and [voice authoring notes](afterlight/scripts/voice-sources.md). Dependencies, local environments, downloaded authoring models, caches and machine logs are excluded. No cloud server is required for gameplay.
