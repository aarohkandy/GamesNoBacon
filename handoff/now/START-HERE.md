# Start here (December 24, 2026)

This folder is the current handoff for Crosswind, Parallax and Afterlight. It replaces the root `HANDOFF.md` and the other files in `handoff/`, which describe December 16. Work from the branch `full-games`. `main` is older.

## Where it stands
All three games can be played from the first screen to an ending. **None is finished by the owner's standard.** The gate is 7 of 10 or more for both fun and looks from a player who has never seen the game.

| Game | What it is | Final commit | Fun | Looks | Biggest fault |
|---|---|---|---|---|---|
| [Crosswind](CROSSWIND.md) | Team shooter with bots, seven nights in a 1947 city that remembers what you did | `57b4462a` | 6 | 6 | Bot fights feel routine |
| [Parallax](PARALLAX.md) | You shoot light with your bare hands, seen by the camera, or with a mouse | `0a5479fc` | 6 | 7 | Later places dark, lighting repeats |
| [Afterlight](AFTERLIGHT.md) | A story game with 81 endings in a flooding port | `e66c941a` | 6 | 5 | People do not hold up in close-ups |

The scores come from AI testers who looked at recorded play, on builds one or two small fixes before the final commits. There is no record of a person other than the owner playing the final versions. The worst fault in all three is the people: stiff, waxy, doll-like. Read [CHARACTERS.md](CHARACTERS.md) before touching anything else.

## Run it
Node.js 24 and npm. From the root of a clone:

```sh
git switch full-games
npm ci --prefix crosswind
npm ci --prefix parallax
npm ci --prefix afterlight
node launcher/server.mjs --open
```

The menu opens at http://localhost:4780. Installing and building from a clean copy of `57b4462a` was tried on December 24: all three worked, about 5 seconds each. The first start of each game is slow, because the graphics driver prepares every scene. Later starts are quick.

## What the owner wants, in their words
- "i want really good, not 3-5 minutes but like an entire game". "hella fun". "triple a quality".
- Nothing that looks "like plastic or clay or ai generated".
- Light: "make sure there isn't too much lighting or too little... its in the middle and has a lot of admosphere". Little bloom. Every bright surface needs a lamp, window or sky that explains it.
- Sound: realistic, not "noise polution". Songs with their own personality.
- Afterlight aims at Detroit: Become Human. "not all 3 have to be this realistic".
- Parallax gestures must be obvious without explanation.
- "Just want a final thing that's amazing": no half-done demos and no check-ins on progress. Ask only about money, accounts, privacy, or what a game is.
- Equal attention to all three games. No game waits for another.
- "you're making everything from scratch too often": look for a professional asset with a fitting licence before building one.

## The gate: a game is done when all nine hold
Judged by people or agents who built none of it, on the newest whole build, on a computer with a real graphics card.
1. **Look.** Ten frames from random moments of play, mixed with frames of released games, are not picked out as the amateur ones.
2. **Composition.** Every main view has one clear subject, depth, a colour idea and something alive.
3. **People.** A face at talking distance and a body at 5 m hold up while moving.
4. **First ten minutes.** A newcomer knows who they are, what they want and what to press, and wants to go on.
5. **Whole.** Three players on different routes reach an end with no dead end and no wrong text.
6. **Feel.** Input answers at once. Hits and choices have weight. No night or place feels repeated.
7. **Sound.** Human voices, believable sounds, music with its own character per chapter.
8. **Speed.** 60 frames a second at 1920x1080 on an M3 Pro with room to spare for a fanless M5 MacBook Air. No freeze over 100 ms after the start. Ready to play within 10 s, except for one honest preparation page (under 90 s) on the first start of a build.
9. **Honesty.** Tests, types and build pass. Every credit and licence is in place.

## Order of work
1. **One face, one shot.** Follow the test at the end of [CHARACTERS.md](CHARACTERS.md). Do not spread anything to three games before that shot passes.
2. In parallel, the first job of each game file. They do not depend on the faces.
3. A real person plays Parallax with their hands in front of a camera. No test has covered that on the final version.
4. A person listens to the final sound of all three. Only levels and spectrograms were checked.
5. Play all three whole, list the worst ten faults per game for a player, fix, play again.

## What cost us time
- **Judge moving pictures from a real graphics card at 1280 pixels or wider.** Server pictures hid a fault that was plain on a Mac, and scores from tiny pictures had to be thrown away.
- **Measure speed only on a quiet computer.** Our own video encoding and Spotlight indexing made good builds look slow. A bad number on a busy Mac proves nothing.
- **Play the whole game early.** Polishing separate scenes for a day left two games that had never run from title to end.
- **Work on one fault at a time, with a time limit.** Two failed tries mean the approach is wrong, so change it.
- **Do not let the builder judge.** Agents called bad work good more than once.
- **More realistic light did not fix scenes with fake-looking objects in them.** Good objects and people did more.

## Finished work that never reached the games
A better mouth and a better coat for Mara were built, but never merged. A plain one is live in their place. Both exist only on the owner's Mac (round2/real/mouth/ship/ and round2/real/wardrobe/mara/). See sections 3 and 5 of [CHARACTERS.md](CHARACTERS.md). Judges scored the mouth 4.5 of 10 against 2 for the live one, so it helps but does not solve the faces.

## Decisions only the owner can make
- Whether to try MetaHuman heads for the test shot. That needs their Epic account and their acceptance of its terms, and the licence for a public repository is not confirmed.
- 18 old Afterlight pictures of unrecorded origin were replaced but remain in the public Git history. Removing them means rewriting that history.
- Whether the work continues with the characters or with the faults they notice while playing.
- When `full-games` goes to `main`.
- What to do with the two open pull requests (1 and 2), which conflict with `main`.
- Whether Afterlight's credits should keep the line "An original production with Codex".

## Rules
- This repository is public. No keys, addresses, camera pictures or personal details. No reference pictures from other games.
- Never open a real webcam in a test. Use a fake camera with recorded or rendered hands.
- Mute any page that plays media in an automated browser.
- Everything added needs a licence that allows a public repository, and a line in that game's `ATTRIBUTION.md`.
- The tools `kit/farm.py`, `kit/m3.py` and `kit/check.py` contain paths and machine names of the owner's own setup. Without that setup, use the plain npm commands in each game file.
