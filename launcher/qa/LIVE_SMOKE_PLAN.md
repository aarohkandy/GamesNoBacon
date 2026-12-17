# Live smoke plan

Run this only after the three game teams finish their own builds and CPU-heavy browser work. The automated command is `npm run test:live` from this directory.

## Safety gates

- Use the installed Chrome with the suite's fake-media flags. Never remove them or grant the physical camera to the QA profile.
- Capture launcher status before mutation. Preserve any running or starting game, including a process launched manually or through the launcher.
- Start LAN mode only when that game reports `stopped`. Stop every QA-owned LAN process before moving to the next game and confirm the status returns to `stopped`.
- Use fresh browser contexts. This isolates Afterlight autosave and Parallax progress from the player's normal profile.
- Treat every non-loopback HTTP or WebSocket request, failed asset, console error, or page error as a failure.

## Required launcher evidence

- Health and status schemas are valid for Crosswind, Afterlight, and Parallax.
- All three previews load at desktop and 1280 × 800 laptop viewports.
- Afterlight rejects LAN mode. Crosswind and Parallax advertise at least one private LAN URL when QA is allowed to start them in LAN mode.
- Unknown games and invalid modes fail without changing a running process.

## Crosswind · Blackwater

- The landing page names Blackwater and exposes Solo, Private LAN, and bot difficulty 1 through 10.
- A fresh solo run reaches the 5v5 HUD with a ten-player roster. Keyboard movement, pointer aim, purchase UI, scoreboard, pause, and resume remain responsive.
- Record active-play heap and 120 presentation frames after the HUD appears. Capture desktop and laptop gameplay.

## Parallax · Tactical 5v5

- The root page offers Solo vs bots, Private LAN, keyboard entry, camera entry, ten difficulty levels, and the Aphelion or Rain District arenas.
- Open the loopback URL with `?qa=1`, choose keyboard, and require `__PARALLAX_TEST__.game().screen === 'play'`, roster 10, local assets only, and responsive movement and pointer input.
- Camera validation stays synthetic. A separate fake-media check may select camera entry and inspect the read-only snapshot. It must leave keyboard fallback available when calibration cannot complete.

## Parallax · Port Meridian free roam

- Open `/roam.html?qa=1` on the same Parallax server and confirm the Port Meridian title.
- Choose keyboard, require the QA hook to report `screen === 'play'`, and record an objective, rendering statistics, controls, active heap, and 120 presentation frames.
- Capture desktop and laptop gameplay independently from Tactical 5v5.

## Afterlight

- In a fresh context, begin a story without touching the player's autosave.
- Confirm cinematic progression, at least one meaningful choice, keyboard selection, story-chart access, pause or settings, local artwork, and clean audio startup.
- Record heap and frame presentation only after leaving the main menu. Capture desktop and laptop story frames.

## Completion

- The report must show pass and failure counts, skipped mutations for preserved processes, and per-surface evidence files.
- Confirm ports 4781, 4782, and 4783 have no QA-owned listener after cleanup. Existing pre-test listeners must remain untouched.
