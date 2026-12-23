# GamesNoBacon

Read [HANDOFF.md](HANDOFF.md) at the start of a continuation. It supersedes old deadlines, local paths, build claims and worker timers in per-game notes. The handoff is a snapshot, not permission to restart work on the previous Mac. Resume development on the destination Mac when the owner asks. Keep the original Mac idle.

## Team

Use GPT-6.3 Astra, Ultra reasoning and Fast speed where available. Project defaults live in [.codex/config.toml](.codex/config.toml). Check the active picker and subagent settings. Report overrides honestly. Never change account, OS or global security settings to force access. The project uses one coordinator with up to twelve concurrent subagents, subject to client limits.

- The coordinator owns sequencing, resource budgets, resolving interfaces, visual decisions and the release. Start independent lanes in parallel. Give each new agent the goal, deadline, ownership, exact handoff, acceptance test and constraints. Agents with no inherited context need the full assignment.
- Do small or single-area tasks directly. When work splits into sizeable independent lanes, start only the leads it needs: one per game being changed, a camera and guest reviewer when those flows change, a release engineer for a release, a test lead for a broad test pass. Split further by non-overlapping files. Use read-only reviewers for creative critique, input safety, bot behavior and regression hunts. Send evidence straight back to each owner. Do not let a server or camera blocker idle the other lanes.
- One writer per path. Preserve others' edits. The fresh clone is one Git repository. Run Git commands from its root. Stage only owned paths and make short checkpoint commits after verification. The original machine had nested repositories whose histories are unnecessary on a fresh clone.
- Keep a running list of work, blockers and evidence. Do not recreate the project from scratch. Reproduce failures first, add regression coverage, apply focused changes, then run lint, type checks, tests, builds and player-height visual checks. Distinguish old results, simulations, browser runs, a real webcam and two physical computers.

## Local and remote work

- Gameplay, input, camera inference and frame-rate measurements stay local. Keep every automated browser job behind `python3 launcher/one-browser.py <command> ...` from the repository root, or the corresponding relative path. Run servers outside the lock. Never nest the lock. Do not run concurrent QA browsers, full test sweeps or heavy renders on a memory-constrained Mac.
- Centralize server dispatch in one lane. Follow [the compute guide](handoff/COMPUTE.md). Use the existing Azure Run Command runner for approved CPU jobs. Check actual capacity, billing and other users. A code checkout or this file never authorizes a paid start, a firewall change, credentials transfer or stopping someone else's work.
- Keep keys, tokens, session files, camera frames and personal connection details out of Git, public logs, screenshots and prompts. Use local secure sign-in. Never transfer authentication caches between machines. Never post externally without the owner's authorization.
- Stop only jobs this project started. On a stop request, cancel queued work too. Preserve partial outputs honestly. Do not call a build shipped until the actual target artifact was checked.
