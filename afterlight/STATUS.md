# Afterlight

Playable with `npm start` at http://127.0.0.1:4782/. The local server rebuilds from bundled files. No remote services or credentials. Suite target 21:00 Pacific.

## Verified

- [x] The story reaches 171 scenes, 198 choices and 81 authored endings across 380,165 distinct scene and state combinations. All 125 tests, typecheck, lint and build passed at 19:15. Nine focused tests passed after integrating the additional vault shots.
- [x] All four vault discoveries affect each of the three rescues. Twelve original cutaways and twelve follow-ups in the field record. Tested legacy saves and changing the document on replay.
- [x] Chrome 1280×720 complete playthrough, eight interactive sequences, save reload, two endings, cancel and confirm replay, first-time reveal and transcript playback. 1440×810 complete run passed before the new opening shots. Separate Chrome journeys verified all six 3D sets, manual steering success and grounding, tower channels, three distress beacons, tide wheel, damaged saves, keyboard investigation, WebGL fallback and a paused countdown.
- [x] Every ending has a specific synopsis. The first visit holds the shot and text before showing counts. Click or press Space for immediate controls. Fixed the chart height and confirmed it in both resolutions.
- [x] The preview catalog contains 320 takes. Chrome played spoken lines in-game. Pilot at `test-results/voice-work/pilot/listen.m4a`. Checked playback, interruption, text, timing, levels and pronunciation data. No subjective listening review here.

## In progress

- [ ] Offline synthetic speech for 404 main lines and nine instrument calls. 320 main takes at 19:22, 811 MiB peak. Suspended at 19:22 during system pressure. The worker resumes only at normal memory pressure. One low-priority CPU thread until 19:39 at latest. Runtime, mute, transcript replay and captions are integrated. The source catalog waits for completed takes.
- [x] Blocked writes, dialogue recovery and navigating Pause to Settings with no early playback passed in Chrome. Eighteen more unique final stills. All seven 3D sets built. The new signing desk has focused tests for its geometry, written strokes, pause and retracting a signature.
- [ ] Verify the new desk in Chrome, advance the story with newer discoveries in a second tab, verify keyboard focus after chart and notes, and complete individual final stills.
- [ ] Final Chrome checks under the suite queue, final build and production launch check. Use `npm test`, `npm run lint` and `npm run typecheck`. See README for local browser commands.

## QA frames

Real Chrome captures are in `/Users/aaroh/Downloads/csgo/afterlight/test-results/screens/`. Inspect `laptop-02-opening.jpg`, `laptop-03-crossing.jpg`, `laptop-06-wake.jpg`, `laptop-07-home.jpg`, `laptop-10-archive.jpg`, `laptop-14-first-light.jpg`, `laptop-14-last-delivery.jpg` and `laptop-15-chart.jpg` for the latest continuity and outcome pass. See `live-under-bridge.jpg`, `low-live-grounding.jpg`, `live-call-nine.jpg`, `live-seawheel-pressure.jpg`, `live-spire-entry.jpg` and `live-transmit.jpg` for the 3D work. `preview.jpg` is an actual 16:9 gameplay frame.
