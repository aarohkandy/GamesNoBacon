# Crosswind and Parallax tactical bot trials

From this directory, run `npm ci`, `npm test`, `npm run check`, then `npm run build`.
The build creates two independent snapshots. `dist/trials.mjs` uses the current
Crosswind simulation. `dist/parallax.mjs` uses only Parallax's tactical shared
modules. The build fails on mixed game imports or missing instrumentation
points. Run `node smoke.mjs` for a single real opening round in each target
arena, one at a time. Only Node 22 or newer is needed to run a bundle.
Rebuild after a game change. The output directory is intentionally ignored by Git.

## Running

Use `node dist/trials.mjs --workers 2 --pairs 1` for a small local check.
Select exactly one arena per invocation. On Crosswind the IDs are `storm`
(Blackwater), `cape` (Cape Solis, default) and `ridge` (Frostline). On Parallax
`cape` selects Aphelion and `ridge` selects Rain District. The harness verifies the selected
arena against the game's active arena. It uses the same seeds on each map.
Append `--mode paired` for an experimental matchup against level 5 or
`--mode adjacent` for nine head-to-head comparisons of neighboring tiers.
The default seed is 2718. Each tier plays twice per pair. Each game runs
`--rounds` consecutive rounds (1–5, default 1), so later rounds include
survivors' equipment, earnings and changing strategies.

For an authorized remote run, pass the bundle to the adjacent compute runner
with `--workers 40 --pairs 6 --rounds 3 --seed 2718`. This produces 120 games
and 360 rounds for self-play and paired mode, or 108 games and 324
rounds for adjacent mode. Workers use a shared queue, cap at 48 and time out after
400 seconds. Repeating identical inputs with a different worker count should
only change runtime and worker metadata.

## Interpreting the JSON

* **self** uses the native global level and both teams' actual bot decisions.
  All levels face the same ordered seeds. Each pair uses two different seeds.
  Attack wins estimate side bias at that skill, not a bot's strength.
* **paired** is a controlled experiment. Each tested tier plays both sides
  against level 5 with the same seed in each pair. The bundle temporarily
  supplies the requested team level to the original decision function, restoring
  it before gameplay resumes. It does not change the game repository,
  movement, equipment, visibility, random generators or scoring.
  `wins` follows the tested level. Level 5 should win exactly half since
  both sides have equal settings and mirrored seeds.
* **adjacent** uses the same setup as paired, but each level from 2 to 10
  plays the one below it. Each row names the two levels as `level` and
  `opponent`. `wins` counts rounds won by the higher tier.
* `attackWins`, `deployments`, `recoveries` and `timeouts` count all round
  outcomes or events at that tier. `seconds` is mean live duration.
* `shots`, `hits` and `kills` come from the game's own shot events.
  `hitPct` is pooled hits divided by shots, or null if no shots occurred.
  `metersPerBot` averages per-round horizontal path length from the first
  live frame. `idleBots` counts player-rounds with less than one metre of
  travel. All these measures include both squads in self-play, and only
  the tested squad in paired or adjacent mode.
* Initial movement and hit rates are proxies. They cannot prove a bot feels
  human, or exclude individual stalls, awareness bugs or unbalanced routes.
  Consecutive rounds within a match are correlated. Do not treat them as
  independent estimates of adjacent difficulty gaps.

## Read-only probes

The compact `audit` object includes both sides in every mode. Counts of shots
must match the native event stream. The harness injects observers into the
bundle solely at the AI's movement and firing decisions and the game's hit
test. It leaves the game repositories untouched.

- `stuck` counts player-rounds where sustained movement commands left the
  player within 0.6 metres horizontally for at least three seconds.
  `stranded` counts player-rounds where the bot had a goal over three metres
  away and no waypoint, active contact or flank, with no movement for the
  same duration. These are review candidates. Holding an angle intentionally,
  brief obstruction and using a switch should not be counted as failed paths.
  `upper` counts player-rounds above 2.4 m at least once.
- `tramA` and `tramB` count the rounds where each side sent Blackwater's tram.
  `arrived` counts completed trips before the round ended.
- `badAim` counts decisions with an obstructed predicted aim point.
  `staleTarget` means the selected enemy was dead or none of seven live
  head, torso or lower-body points was visible to the shooter at decision
  time. `noSight` means no enemy had a visible sample. `old` is the subset
  of those shots based on contact older than 300 ms. Sampled visibility
  is approximate. It can miss a partially exposed limb, and a brief burst at
  a remembered position is consistent with legitimate player behavior.
- `through` rechecks the segment to an actual credited hit from the firing
  position against the game's solid-cover visibility test. It excludes misses
  that strike a wall. It cannot detect errors shared by both collision systems.

## Check every solo assignment

Run `node objectives.mjs` here for 500 controlled cases using the current
shared game code. The two opening seeds (1 and 4) target A and B across all
five maps, ten skill levels and five starting slots per side. One Ember bot
has to reach the target and finish a link while the defender waits out of
sight. The drill then removes the attacker and starts the Tide bot at its
own spawn to reach the actual device and finish the unlink. Each case checks
both operators' IDs, the site and the round result. A shot invalidates the
drill. Use the paired tournament separately to measure contested play.
