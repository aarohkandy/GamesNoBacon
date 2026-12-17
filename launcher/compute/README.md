# Crosswind remote trials

The game runs on the Mac. Only a self-contained simulation bundle goes to the existing, private `render-1` Azure VM. The runner cannot provision or start a VM and needs no direct SSH access. Check power first.

```bash
az vm show -d -g homebase-rg -n render-1 --query powerState -o tsv
cd /Users/aaroh/Downloads/csgo/launcher
node --test compute/render.test.mjs
node compute/render.mjs compute/smoke.mjs probe
node compute/render.mjs bot-trials/dist/trials.mjs --workers 40 --pairs 4 --seed 2718
```

Use trusted, standalone Node bundles only. The file and arguments travel through Azure Run Command and may appear in activity logs. Never pass secrets or player data. The benchmark runs as `azureuser`, receives the supplied arguments, and must print a single JSON object no larger than 3,000 UTF-8 bytes. Warnings and diagnostics should go to stderr. Each benchmark gets 480 seconds, with a 5-second grace period for shutdown. Keep concurrency at or below 48 workers. A second simultaneous Azure Run Command on the same VM will fail.

Each transfer sends compressed chunks of at most 48 KiB. The runner verifies SHA-256 for the complete packet and the Node binary, then removes the run directory on exit. An interrupted upload can leave its unique `job-<id>` directory in `/home/azureuser/work/csgo/.bench`. The ID appears on stderr. Failed or truncated runs are rejected even if Azure reports successful dispatch.

The project cache contains only the extracted Node v24.18.0 Linux x64 executable. To rebuild it as `azureuser` if the cache is missing, use the official archive and verify its SHA-256 before extraction.

```sh
set -eu
mkdir -p "$HOME/work/csgo/.bench"
cd "$HOME/work/csgo/.bench"
temp=$(mktemp -d ./node.XXXXXXXXXX)
curl --proto '=https' --connect-timeout 12 --max-time 90 -fsSL https://nodejs.org/dist/v24.18.0/node-v24.18.0-linux-x64.tar.xz -o "$temp/node.tar.xz"
echo "55aa7153f9d88f28d765fcdad5ae6945b5c0f98a36881703817e4c450fa76742  $temp/node.tar.xz" | sha256sum -c -
tar -C "$temp" -xf "$temp/node.tar.xz" --strip-components=2 node-v24.18.0-linux-x64/bin/node
test ! -e node-v24.18.0
mv "$temp/node" node-v24.18.0
unlink "$temp/node.tar.xz"
rmdir "$temp"
```

## Two-map balance suite

Run `npm run build` in the sibling `bot-trials` folder before running `node maps.mjs` here. It uses one in-memory snapshot across both maps. For each map, each tier plays 120 self-play rounds and 120 rounds against level five. Levels two through ten also each play 120 rounds against the next lower tier. Each paired test swaps teams using the same seed.

The six JSON reports and the per-map invocation metadata go under `results/`. Their shared timestamp is the start of the suite in UTC. Each map is a single Azure request containing three sequential worker pools. Run `node --test *.test.mjs` locally to verify the transport and report validation without Azure.

## Blackwater and Parallax tactical arenas

Build the simulation bundles in the adjacent `bot-trials` project. Use `node maps.mjs --tactical --dry-run` to confirm both bundles are readable and inspect the bundle and transfer SHA-256 values without contacting Azure. Run `node maps.mjs --tactical` to dispatch the verified inputs to an already-running `render-1`.

Crosswind uses `dist/trials.mjs` and the Blackwater map coded as `storm`. Parallax uses its independent `dist/parallax.mjs` and the `cape` and `ridge` tactical arenas. The runner snapshots both bundles before dispatching any job. Each arena gets 1,200 self-play rounds and 1,200 rounds paired against tier five. The reports are labeled with the game, map, mode, and UTC start time. This is headless simulation coverage. It does not test rendering, webcam input, or human play.
