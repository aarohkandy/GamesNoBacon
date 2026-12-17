// Keep the same snapshot in memory for all maps even if the game changes mid-trial.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { prepare, submit } from './render.mjs';

/** @param {string | Buffer} value */
const sha = value => createHash('sha256').update(value).digest('hex');
const allModes = ['self', 'paired', 'adjacent'];
const tacticalModes = ['self', 'paired'];

// This probe runs inside the same unprivileged Azure job as the benchmark.
const probe = `import { hostname, userInfo, freemem, availableParallelism, loadavg } from 'node:os';
const host = { name: hostname(), user: userInfo().username, cpus: availableParallelism(),
  node: process.version, freeGiB: Math.floor(freemem() / 2**30), load: loadavg()[0],
  idleOff: execFileSync('systemctl', ['is-active', 'idle-off'], { encoding: 'utf8' }).trim() };
if (host.name !== 'render-1' || host.user !== 'azureuser' || host.cpus < 40 ||
    host.idleOff !== 'active' || host.freeGiB < 12 || host.load > 40) {
  throw Error('Unexpected machine, inactive idle shutdown, or insufficient capacity');
}`;

/** @param {string} source @param {string} map */
export function makeBatch(source, map, modes = allModes, verifyHost = false) {
  const commands = modes.map(mode => ['--workers', '40', '--pairs', '20', '--rounds', '3',
    '--seed', '2718', '--map', map, '--mode', mode]);
  // Each worker pool is torn down before the next mode starts. Compress the
  // reports together to fit in Azure's 4 KiB response.
  const batch = `import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
${verifyHost ? probe : 'const host = null;'}
writeFileSync('trials.mjs', ${JSON.stringify(source)});
const results = ${JSON.stringify(commands)}.map(args =>
  JSON.parse(execFileSync(process.execPath, ['--max-old-space-size=1024', 'trials.mjs', ...args],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })));
console.log(JSON.stringify({ host, gzip: gzipSync(JSON.stringify(results)).toString('base64') }));`;
  return { batch, commands };
}

/** @typedef {{level:number,hits:number,shots:number,wins:number,attackWins:number}} Tier */
/** @typedef {{map:string,mode:string,seed:number,workers:number,games:number,rounds:number,tiers:Tier[],elapsedMs:number}} Report */
/** @param {string} map @param {{gzip:string}} packed */
export function decodeBatch(map, packed, modes = allModes) {
  /** @type {Report[]} */
  const reports = JSON.parse(gunzipSync(Buffer.from(packed.gzip, 'base64')).toString());
  if (reports.length !== modes.length) throw Error('Missing reports');
  for (const [index, mode] of modes.entries()) {
    const r = reports[index];
    const start = mode === 'adjacent' ? 2 : 1;
    const count = 11 - start;
    if (r.map !== map || r.mode !== mode || r.seed !== 2718 || r.workers !== 40 ||
        r.games !== 40 * count || r.rounds !== 120 * count || r.tiers.length !== count ||
        r.tiers.some((tier, i) => tier.level !== start + i || tier.hits > tier.shots ||
          (mode !== 'self' && (!Number.isInteger(tier.wins) || tier.wins < 0 || tier.wins > 120)))) {
      throw Error('Invalid trial counts or mode for ' + map + '/' + mode);
    }
  }
  return reports;
}

/** @param {string} game @param {string[]} maps @param {string[]} modes */
function snapshot(game, maps, modes) {
  const tactical = game === 'parallax';
  const file = tactical ? 'parallax' : 'trials';
  const source = readFileSync(new URL('../bot-trials/dist/' + file + '.mjs', import.meta.url), 'utf8');
  const dir = new URL(tactical ? '../../parallax/tactical/shared/' : '../../crosswind/shared/', import.meta.url);
  const sourceSha256 = Object.fromEntries(readdirSync(dir).filter(n => n.endsWith('.js')).sort()
    .map(n => [n, sha(readFileSync(new URL(n, dir)))]));
  return maps.map(map => {
    const { batch, commands } = makeBatch(source, map, modes, true);
    return { game, map, commands, modes, job: prepare('batch.mjs', [], batch),
      bundleSha256: sha(source), sourceSha256 };
  });
}

/** @param {string[]} args */
function runMaps(args) {
  if (args.some(arg => !['--tactical', '--dry-run'].includes(arg))) {
    throw Error('Usage: node maps.mjs [--tactical] [--dry-run]');
  }
  const tactical = args.includes('--tactical');
  const plan = tactical ? [
    ...snapshot('crosswind', ['storm'], tacticalModes),
    ...snapshot('parallax', ['cape', 'ridge'], tacticalModes),
  ] : snapshot('crosswind', ['cape', 'ridge'], allModes);
  if (args.includes('--dry-run')) {
    for (const { game, map, job, bundleSha256 } of plan) {
      console.log(game, map, bundleSha256, job.digest, job.chunks.length);
    }
    return;
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const out = new URL('results/', import.meta.url);
  mkdirSync(out, { recursive: true });
  for (const { game, map, commands, modes, job, bundleSha256, sourceSha256 } of plan) {
    const startedAt = new Date().toISOString();
    console.error('Dispatch', startedAt, game, map, 'bundle', bundleSha256, 'packet', job.digest, 'chunks', job.chunks.length);
    const packed = submit(job);
    const reports = decodeBatch(map, packed, modes);
    const finishedAt = new Date().toISOString();
    const stem = [stamp, game, map].join('-');
    for (const r of reports) {
      writeFileSync(new URL(stem + '-' + r.mode + '.json', out), JSON.stringify(r, null, 2) + '\n');
      console.log(stem, r.mode, r.rounds, r.elapsedMs, 'ms', r.tiers.map(t => t.wins ?? t.attackWins));
    }
    const meta = { startedAt, finishedAt, game, map, vm: packed.host.name, node: packed.host.node, host: packed.host,
      commands, bundleSha256, packetSha256: job.digest, sourceSha256 };
    writeFileSync(new URL(stem + '.meta.json', out), JSON.stringify(meta, null, 2) + '\n');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { runMaps(process.argv.slice(2)); } catch (err) {
    console.error(err instanceof Error && 'cmd' in err && 'status' in err
      ? 'Remote operation failed with status ' + err.status : String(err));
    process.exitCode = 1;
  }
}
