// Submit one trusted, self-contained benchmark. Does not start, stop, or resize the VM.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const nodeHash = '41a74efb34cbde5c7632cdac0cf8bd1a14d0b8d73dc1e82755014d9a9ce70f5c';
const chunkSize = 48 * 1024;

/** @param {string} file @param {string[]} args */
export function prepare(file, args, source = readFileSync(file, 'utf8')) {
  const ext = extname(file);
  if (!['.mjs', '.cjs'].includes(ext)) throw new Error('Expected a .mjs or .cjs benchmark bundle');
  if (!source.trim() || Buffer.byteLength(source) > 1024 * 1024) throw new Error('Expected 1 byte to 1 MiB of JS');
  const packet = Buffer.from(JSON.stringify({ source, ext, args }));
  const digest = createHash('sha256').update(packet).digest('hex');
  const data = gzipSync(packet, { level: 9 }).toString('base64');
  if (data.length > 8 * chunkSize) throw new Error('Minify the benchmark to fit in eight Azure requests');
  const id = randomBytes(12).toString('hex');
  const chunks = data.match(new RegExp('.{1,' + chunkSize + '}', 'g'));
  if (!chunks) throw new Error('Empty transfer packet');
  return { id, chunks, digest };
}

/** @param {ReturnType<typeof prepare>} job @param {number} i */
export function script({ id, chunks, digest }, i) {
  const final = i === chunks.length - 1;
  // Only generated hex/base64 and integers cross the shell boundary. The JS source
  // and all command-line arguments are data until after the SHA-256 check.
  return `set -eu
runuser -l azureuser <<'PROBE'
set -eu
test "$(id -un)" = azureuser
cd "$HOME/work/csgo/.bench"
${i === 0 ? 'mkdir job-' + id : ''}
cd job-${id}
${final ? "trap 'cd .. && rm -rf -- job-" + id + "' EXIT" : ''}
printf '%s' '${chunks[i]}' > part${i}
${final ? `echo "${nodeHash}  ../node-v24.18.0" | sha256sum --check --status
cat part* | base64 --decode | gzip -d > payload.json
echo "${digest}  payload.json" | sha256sum --check --status
../node-v24.18.0 --input-type=module <<'NODE'
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const { source, ext, args } = JSON.parse(readFileSync('payload.json', 'utf8'));
writeFileSync('trial' + ext, source);
const output = execFileSync('timeout', ['--kill-after=5s', '480s', process.execPath,
  '--max-old-space-size=1024', 'trial' + ext, ...args],
  { encoding: 'utf8', maxBuffer: 131072, stdio: ['ignore', 'pipe', 'inherit'] });
const result = JSON.parse(output);
if (!result || typeof result !== 'object' || Array.isArray(result)) throw Error('Expected a JSON object');
const report = JSON.stringify(result);
if (Buffer.byteLength(report) > 3000) throw Error('Report exceeds 3000 bytes');
console.log('RESULT_${id} ' + report);
NODE` : 'echo PART_' + id + '_' + i}
PROBE`;
}

/** @param {ReturnType<typeof prepare>} job */
export function submit(job, invoke = runCommand) {
  for (let i = 0; i < job.chunks.length; i++) {
    const response = invoke(script(job, i));
    const end = i === job.chunks.length - 1;
    const marker = end ? 'RESULT_' + job.id + ' ' : 'PART_' + job.id + '_' + i;
    const line = response.split(/\r?\n/).find(s => s.startsWith(marker));
    if (!line) throw new Error('No acknowledgment from render-1 for part ' + (i+1) + ' of ' +
      job.chunks.length + ' (job-' + job.id + '). ' + response.slice(-1200));
    if (end) return JSON.parse(line.slice(marker.length));
  }
}

/** @param {string} scriptText */
function runCommand(scriptText) {
  return execFileSync('az', ['vm', 'run-command', 'invoke', '-g', 'homebase-rg', '-n', 'render-1',
    '--command-id', 'RunShellScript', '--scripts', scriptText, '--query', 'value[0].message', '-o', 'tsv'],
    { encoding: 'utf8', timeout: 630000, stdio: ['ignore', 'pipe', 'inherit'] });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , file, ...args] = process.argv;
    if (!file) throw new Error('Usage: node render.mjs <bundle.mjs|bundle.cjs> [args...]');
    const job = prepare(file, args);
    console.error(`render-1: job-${job.id}, ${job.chunks.length} request(s), SHA-256 ${job.digest}`);
    console.log(JSON.stringify(submit(job)));
  } catch (err) {
    // ChildProcess errors include the full payload in the command line.
    console.error(err instanceof Error && 'cmd' in err && 'status' in err
      ? 'Azure CLI failed. Check VM power and sign-in. Exit code: ' + err.status : String(err));
    process.exitCode = 1;
  }
}
