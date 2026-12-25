# Continue GamesNoBacon on a new Mac

> **Out of date.** This page describes December 16, 2026. The current handoff is [handoff/now/START-HERE.md](handoff/now/START-HERE.md), on the branch `full-games`.

**Target: December 16, 2026 at 9:30 p.m. Pacific.** Check `TZ=America/Los_Angeles date` first. The owner wants three playable original games, especially Parallax. Take over on this Mac only. The original development Mac is offline for this project. Never use it as a server, bridge, file share, login relay, browser, worker or test client. A fresh GitHub clone has the necessary source and game assets.

## Start here

1. Read [AGENTS.md](AGENTS.md) and check `git status --short --branch`. Preserve local work. Start from the source on `main`. Base snapshot `1ee9ccd` contains the work in progress, including unfinished edits. Older GitHub draft ZIPs predate fixes. No local history from another machine is needed.
2. Use **GPT-6.3 Astra · Ultra · Fast** for the lead and subagents where available. The project [configuration](.codex/config.toml) requests Astra Ultra for both, Fast at the project level, and up to 12 concurrent subagents. An existing chat can retain its prior settings. If you just cloned from another directory, read these instructions explicitly, use the clone as your workspace, and pass the model and effort to new agents. Check the picker on this device. Account and workspace limits still apply. Keep existing security controls. See [project trust](https://learn.chatgpt.com/docs/config-file/config-basic), [subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents) and [speed](https://learn.chatgpt.com/docs/agent-configuration/speed).
3. Run `bash handoff/check-mac.sh` from the root. Use Node 24, npm, Python 3 and Chrome. Have one owner install each game's locked dependencies once. Use `npm ci --prefix crosswind`, `npm ci --prefix afterlight` and `npm ci --prefix parallax`. Avoid simultaneous reinstalls or competing builds of the same folder. Launch from source with `node launcher/server.mjs --open` when the game ports are free. The library is at [localhost:4780](http://localhost:4780/).
4. **Dispatch immediately.** Let the game leads work independently while the test lead records the baseline. Ask each for the exact files they own, first reproduced failure, next game-visible change and proof. Reallocate idle agents to the largest unresolved risk. One operator owns the browser lock, one owns remote submissions. Do not block local work on cloud access.

## Parallel assignments

| Owner | Immediate assignment | Proof needed |
|---|---|---|
| [Parallax lead](handoff/PARALLAX.md) | Highest priority. Finish interrupted motion controls. Keep first-person 5v5 primary, with a close orbital flypast, powered routes, expressive gauntlets and a rain-lit city. Free roam is optional. | Live movement, gesture release, gear, purchase, fire and tracking loss. Separate recorded and real-user evidence. |
| [Crosswind lead](handoff/CROSSWIND.md) | Fix the Cape module and water integration first. Preserve Blackwater's tram and fire, Frostline's visibility, ten fallible bot levels and round economy. | Two humans on one team or opposing teams, eight bots, reconnect, shared score and one full round. |
| [Afterlight lead](handoff/AFTERLIGHT.md) | Check signing the key receipt, meaningful archive consequences and the 81-ending graph. Assign voice completion to a separate worker. | Reach distinct endings through play, verify saves, chart and replay, and account for 320 saved main voice takes, 84 missing main takes and 9 calls. |
| Camera and guest reviewer | Own `launcher/camera-qa` and coordinate with the Parallax owner. Verify centered-player selection with background people, natural release, torso movement after the buy timer, and guest timing fields. | Prove movement reaches the authoritative match. Never send camera images or landmarks to another computer. |
| [Release engineer](handoff/RELEASE.md) | Own launcher, guest, native packages and portable QA. Resolve the incomplete voice bank before final app staging. | Check the actual packaged app and matching guest ZIP. If blocked, show the working source launch and describe the blocker. |
| [Compute and test lead](handoff/COMPUTE.md) | Start small locally, coordinate one approved remote CPU batch if useful. Check integrity, navigation, assists and bot fairness. | Save commit, seeds, hashes and results. Historical 7,200 rounds predate later changes. |

## What good looks like

Judge actual player-height frames and movement. Use the [four recorded runs](Gameplay/) as the visual baseline. Keep the wet street's fire reflections, clock tower and moving tram, the orbital carrier's silhouettes, the neon city's depth, and the flooded port's practical lantern light. Prefer original, interactable geometry, believable character proportions, grounded footsteps, natural aim, readable objectives and distinct routes. No borrowed game assets or copied characters. Afterlight mixes cinematic stills with playable 3D scenes and synthetic dialogue. Preserve its emotional choices and avoid presenting still frames as animated performance.

The target is a responsive local experience on a 16 GB M5 Air. Measure warm in-game cadence separately from browser callbacks, startup and camera inference. A previous keyboard build held 60 fps in a short tactical sample. One repeated-pose camera benchmark averaged 37.4 fps with keyboard movement. Neither verifies this checkout, real gesture latency, or play between two physical Macs. If the second test device is unavailable, use isolated clients on this Mac and label that limitation.

## Time and release

- **By 8:15 p.m.** Get all three running locally and isolate any failures. Start the voice recovery early if the dependencies are available.
- **By 8:50 p.m.** Verify primary gameplay, cinematics and save/reconnect behavior. Have independent reviewers send reproducible failures and compare new gameplay with the clips.
- **At 9:10 p.m.** Freeze additions. Run serialized final checks, rebuild matching artifacts where possible and check the exact version delivered. If time is short, skip optional additions first.
- **By 9:30 p.m.** Report how to launch, what was actually verified, any missing physical checks, artifact paths and Git revision. If starting after the deadline, report the elapsed target and prioritize a verified runnable checkout. Never report work as done merely because time elapsed.

## Access from this Mac

Public clone and local play need no secret. Use the destination Mac's own authorized GitHub sign-in for writing. Never copy another device's SSH keys, cloud tokens, login state or account configuration. Azure is optional. [Direct Azure sign-in and scaling](handoff/COMPUTE.md#connect-to-render-1) explain the working path. No game runtime depends on a cloud machine.
