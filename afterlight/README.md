# Afterlight

The dead go home on the last ferry. Tonight, one of them is addressed to you.

Play Mara Venn, the night courier for a city that stores the last ninety seconds of a life in a lantern. The sea wall has one hour left. A family secret, an evacuation order and the remaining charge on the grid all come due before morning.

## Start

With Node.js 22.13 or newer, run the following in this game directory.

```sh
npm start
```

Open [Afterlight on this Mac](http://127.0.0.1:4782/). Keep the terminal open while playing. The server binds only to IPv4 loopback. Close it with Control-C. The production copy is rebuilt from local files at start. All game assets, fonts, music, effects and the Three.js runtime ship locally. No package installation or network connection is needed to play with Node already installed.

Use a current desktop browser with WebGL 2. High renders real-time reflections and the greatest scene detail. Low limits the render budget. Minimal also removes atmospheric overlays. Graphics changes apply as you enter a scene. Reduced motion, larger subtitles and double or unlimited decision time are in Settings. If WebGL is unavailable, illustrated scenes and the regular choice controls let you finish the story.

## Find your way

| Action | Controls |
| --- | --- |
| Walk and look | WASD to move, drag to look. Up and Down move, Left and Right turn. |
| Walk on touchscreens | Tap the floor, or drag on the left to move and the right to look |
| Approach and interact | E, Space, Enter, the destination marker or the subtitle |
| Leave a cinematic shot | Move or drag to look around |
| Choose a response | Click or press its number |
| Auto-walk and advance dialogue until a decision | P |
| Pause, back or close | Escape |
| Field notes and transcript | N |
| Story chart | C |
| Full screen | F |
| Enable sound for this visit | Select the speaker or raise Volume in Settings |
| Mute or enable recorded dialogue | V during a line |

The game starts silent on every load. The dialogue switch only controls which voices play once sound is enabled.

The autosave follows each line and committed decision in this browser profile. It resumes at the start of an unfinished physical interaction. Use the same hostname and port each time. Clearing site data deletes the local record. A new story keeps discoveries. Confirming a replay replaces the current path from the selected scene while keeping other discovered routes and completed endings on the chart.

- In the night bag, inspect the four pins or press 1–4. Choose **Keep looking** to put an item back. Examine the lantern by dragging, scrolling or using the arrow keys.
- Turn the receiver to 6,420 kHz and hold the signal, or use Auto-tune. Steer the ferry with A/D or Left/Right and adjust speed with W/S or Up/Down. Sil can take over. Drag the bell rope down or hold Space to pull.
- In the vault, walk using WASD and drag to look. E inspects or confirms. The numbered destinations provide direct navigation. At the Director’s desk, choose the tag or pen and drag across the signature line, hold Space or select Write my name. Take the key to commit, or put it back and walk away. The distribution board needs a socket selection and a separate confirmation.
- The last act depends on which circuit you supply. Prime a valve, monitor a broadcast, or aim the searchlight at three rescue calls. Each instrument lets you review your choice before committing it.

## Structure

The story is an acyclic graph with immutable relationship and event state. Each save records decisions, witnessed routes and completed ending paths. The engine replays them against the authored rules when loading. Ending names stay hidden until all their lines have been read. The 81 terminal scenes comprise 27 endings per route. Alternative lines within an ending never increase this count.

Explore the Quince, the quays, the service halls, the vault, the pump room and the signal tower on foot. Dialogue uses in-engine shots of the cast. Move freely during a line, or use the approach control to walk to the next encounter. Seven dedicated WebGL activities bring instruments and clues into reach. Original illustrated stills remain on the title, in the archive, in ending summaries and as a fallback. The [speech production notes](scripts/voice-sources.md) identify the synthetic cast, licenses and optional build tools.

## Development and verification

Install development tools with `npm ci`. Run `npm run build`, `npm run lint`, `npm run typecheck` and `npm test`. The serial test suite traverses the reachable graph, validates story state, tests upgrades and replay, and checks physical interactions and the offline server. Browser scripts use installed Chrome through Playwright, a private test profile and an ephemeral loopback port. They close their own browser and server. Use one browser check at a time.

For this three-game workspace, the suite-wide lock serializes the following commands. Run them after building.

```sh
CAPTURE=1 python3 ../launcher/one-browser.py node tests/browser.mjs
python3 ../launcher/one-browser.py node tests/failures.mjs
MANUAL=clear python3 ../launcher/one-browser.py node tests/frames.mjs passage
QUALITY=low MANUAL=ground python3 ../launcher/one-browser.py node tests/frames.mjs passage
python3 ../launcher/one-browser.py node tests/frames.mjs authority
python3 ../launcher/one-browser.py node tests/frames.mjs spire-entry
python3 ../launcher/one-browser.py node tests/frames.mjs ferry-landings
```

The queue helper is only for co-ordinating development checks with sibling projects. The game runs independently. Local captures are under `test-results/screens/`.

## Design references

The [PlayStation flowchart overview](https://blog.ja.playstation.com/2018/04/26/20180426-detroit/) was a reference for showing discovered branches and allowing chapter replay. The world, cast, scripts, state rules, models and art here are original.

The supplied storm-street frames and the [Black Rain demo](https://blackrain-last-district-7gz.tokengremlin.chatgpt.site/) informed the review of light placement, wet surfaces and visual depth. The [original X post](https://x.com/TokenGremlin/status/2131546330287784256) was inaccessible to the research tool. Other technical references included [Davo Galavotti’s discussion of staggered reflections](https://www.linkedin.com/posts/davidgalavotti_threejs-webgl-workers-activity-7320983561405149184-FwcV), [Into the Lighthouse](https://unboring.net/cases/into-the-lighthouse/), [the Three.js color management manual](https://threejs.org/manual/en/color-management.html) and [Blitzwreck’s renderer comparison](https://blitzwreck.com/devlog/destruction-cars-why-we-stayed-on-webgl/). Afterlight uses classic WebGL 2, merges repeated geometry, caps device resolution, and refreshes planar reflections separately from wave animation.
