# Bot trials on the next Mac

For the **December 16, 2026, 9:30 pm Pacific** target, keep gameplay, browser checks, camera work and LAN testing on the Mac. Use **render-1** only for larger CPU simulations of Crosswind and Parallax Tactical. The [earlier reports](../launcher/compute/results/) include 7,200 tactical rounds on older builds. They do not verify the final edits, graphics, physical camera or two-device play.

## Start locally

Use Node 24 and npm from the repository root. Rebuild both simulation bundles after changes to either game. Stop if the build reports a changed audit point or mixed game imports.

```sh
npm ci --prefix launcher/bot-trials
npm run check --prefix launcher/bot-trials
npm test --prefix launcher/bot-trials
node --test launcher/compute/*.test.mjs
npm run build --prefix launcher/bot-trials
node launcher/compute/maps.mjs --tactical --dry-run
node launcher/bot-trials/smoke.mjs
```

The dry run prints three bundle and transfer hash pairs without contacting Azure. The smoke check plays one opening round per arena sequentially. For a small local tournament, use the following command. Keep one or two workers on the Mac, especially during browser QA.

```sh
node launcher/bot-trials/dist/trials.mjs --map storm --mode paired --workers 2 --pairs 1 --rounds 1 --seed 2718
```

## Connect to render-1

**Last known state at handoff was deallocated.** Azure Run Command worked. Direct SSH failed. Use the existing [Node runner](../launcher/compute/render.mjs) with an authenticated Azure CLI on the Mac. It submits trusted JavaScript bundles and cannot start, resize or stop a VM. The source and arguments may appear in Azure logs. Keep secrets, player data and camera input out of both.

1. On the **destination Mac**, use [Azure CLI](https://learn.microsoft.com/en-us/cli/azure/install-azure-cli-macos) directly. Try `bash handoff/check-mac.sh --azure` first. If it succeeds, skip login. Otherwise the authorized owner can run `az login --output none` and complete the [Microsoft sign-in](https://learn.microsoft.com/en-us/cli/azure/authenticate-azure-cli-interactively) on this Mac using an already enrolled passkey or MFA if offered. Use the correct subscription. On a borrowed Mac, prefer a separate local user or a temporary CLI directory outside the checkout using `export AZURE_CONFIG_DIR="$(mktemp -d)"` before signing in. Use that same shell for the whole session. Sign out of the temporary profile with `az logout` when finished. Do not sign out a preexisting account. If the owner cannot sign in, continue locally.

   The inventory is read-only. Being able to list VMs does not establish permission to start one or [execute a Run Command](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/run-command). No key or account can be obtained from this repository. Nothing routes through the previous computer. Never use a personal account belonging to someone else. Keep all sign-in flows, device codes and credentials outside Git and chat.

   From the root, read the fixed target from the runner. This variable supplies the checks below and does not change where the runner dispatches jobs.

   ```sh
   bash handoff/check-mac.sh --azure
   export RENDER_GROUP="$(node -e "const s = require('fs').readFileSync('launcher/compute/render.mjs', 'utf8'); process.stdout.write(s.match(/'invoke', '-g', '([^']+)', '-n', 'render-1'/)[1])")"
   az vm show -d -g "${RENDER_GROUP:?set RENDER_GROUP first}" -n render-1 --query powerState -o tsv
   ```

2. If the VM is off, continue locally unless the user explicitly requests a paid start for this run. Only then start the existing VM and repeat the power check until it reports `VM running`.

   ```sh
   az vm start -g "${RENDER_GROUP:?set RENDER_GROUP first}" -n render-1
   ```

3. Coordinate with other operators. Allow **one Azure Run Command at a time** on this VM, including probes and uploads. Check that `idle-off` reports `active` and the VM has enough spare capacity.

   ```sh
   az vm run-command invoke -g "${RENDER_GROUP:?set RENDER_GROUP first}" -n render-1 \
     --command-id RunShellScript --scripts 'systemctl is-active idle-off && nproc && free -h && uptime' \
     --query 'value[0].message' -o tsv
   ```

4. Once those checks pass, run the four-worker smoke probe. Expect `render-1`, Node `v24.18.0`, the argument `probe` and squares `[1,4,9,16]`.

   ```sh
   node launcher/compute/render.mjs launcher/compute/smoke.mjs probe
   ```

   If the CLI, VM agent, idle shutdown, cached Node binary or hash check fails, stop remote submissions and use the local path. A successful Azure dispatch alone does not prove execution. Wait for a valid JSON result before continuing.

## Scale one job at a time

For 360 paired rounds on Blackwater, run a single bundle. This prints JSON to the terminal.

```sh
node launcher/compute/render.mjs launcher/bot-trials/dist/trials.mjs \
  --map storm --mode paired --workers 40 --pairs 6 --rounds 3 --seed 2718
```

For the full 7,200-round tactical suite, use the batch runner. Wait for all previous jobs to finish first.

```sh
node launcher/compute/maps.mjs --tactical
```

- The full suite runs Crosswind Blackwater (`storm`), Parallax Aphelion (`cape`) and Rain District (`ridge`) in sequence. Each gets 1,200 self-play rounds and 1,200 against level five. It checks the host, account, active idle shutdown, at least 40 CPUs, at least 12 GiB free and a one-minute load of 40 or less. Plain `maps.mjs` instead covers Crosswind Cape Solis and Frostline, including adjacent tiers.
- Use **40 workers** for the suite. Individual [bot trials](../launcher/bot-trials/README.md) accept 1–48 workers, 1–100 pairs and 1–5 rounds per game. Increase pairs for more samples. Change the seed for independent batches. The pool timeout is 400 seconds and the remote bundle limit is 480 seconds. Split oversized runs into smaller sequential batches.
- Check all six tactical JSON reports and three matching metadata files in `launcher/compute/results/`. Compare bundle hashes with the dry run and preserve the seed and source revision. Review host metadata before sharing. A partial set is incomplete.
- After the last run, repeat the power check and confirm **VM deallocated** after idle shutdown. If it stays allocated, tell the owner and coordinate shutdown after checking other work. Never power off a shared machine blindly.

## Other machines

On December 16, the read-only inventory showed both 80-vCPU render machines and the AI VM deallocated. Two shared Homebase VMs were running. Check again before making decisions. The old Homebase SSH shortcut reached a **different small gateway** with two processors and about 8 GiB RAM. Do not use that shortcut as a compute target or assume the old 32 GB runbook describes it.

| Machine | Use and limits |
|---|---|
| `render-1` | The proven Run Command path above. One submission at a time. Simulations only. |
| `render-2` | Optional second CPU host. There is no second runner configured. Before any approved use, add an allowlisted target to both transport and host validation, test it offline, and verify Node, capacity, idle shutdown and the smoke response separately. Assign disjoint seeds and separate output paths. |
| `homebase-ai` | No game job or GPU availability was verified. Do not use it merely because its name contains AI. |
| `homebase` and `homebase-base` | Separate, shared infrastructure. Leave them running undisturbed. Only use a separately verified private runbook and direct authorized access. Check host identity, `nproc`, `free -h`, `tmux ls`, `docker ps` and `who`. Cap RAM, create `~/work` and `~/logs` before long jobs, and confirm the tmux session and logs. Never blindly shut down shared machines. |

No automatic failover, multi-host scheduling or GPU setup is included. For this deadline, scale the existing worker pool first. Keep local builds and input tests independent of every server.
