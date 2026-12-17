import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const app = process.env.QA_PORTABLE_APP || resolve(import.meta.dirname, '../../../Play Arcade.app');
const launcher = resolve(app, 'Contents/Resources/Suite/launcher/arcade.mjs');
const launcherPort = Number(process.env.QA_LAUNCHER_PORT || 4970);
const firstGamePort = Number(process.env.QA_FIRST_GAME_PORT || 4971);
const logs = process.env.QA_PORTABLE_LOGS
  ? resolve(process.env.QA_PORTABLE_LOGS) : resolve(import.meta.dirname, '../artifacts/portable-logs');
const ports = {
  crosswind: firstGamePort,
  afterlight: firstGamePort + 1,
  parallax: firstGamePort + 2,
};

if (![launcherPort, ...Object.values(ports)].every(port => Number.isInteger(port) && port > 1024 && port < 65536)) {
  throw new Error('QA portable ports must be unprivileged integers.');
}

await mkdir(logs, { recursive: true });
const { startArcade } = await import(pathToFileURL(launcher).href);
const server = await startArcade({ port: launcherPort, ports, logs });
if (!server) throw new Error(`A launcher already owns QA port ${launcherPort}.`);

process.stdout.write(`${JSON.stringify({ launcher: `http://127.0.0.1:${launcherPort}`, ports, logs })}\n`);

let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await server.shutdown();
  process.exitCode = 0;
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, close);
