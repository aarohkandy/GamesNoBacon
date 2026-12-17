import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const qaRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const parallaxRoot = path.resolve(qaRoot, '../../parallax');
const tempRoot = path.join(qaRoot, 'tmp');
await mkdir(tempRoot, { recursive: true });
const snapshot = await mkdtemp(path.join(tempRoot, 'tactical-dist-'));
await cp(path.join(parallaxRoot, 'dist'), snapshot, { recursive: true });

const { startHost } = await import(pathToFileURL(path.join(parallaxRoot, 'tactical/server/host.js')));
const port = Number(process.env.TACTICAL_QA_PORT || 4795);
const host = await startHost({ port, lan: false, root: snapshot });
console.log(`Tactical QA snapshot at http://127.0.0.1:${host.port}/`);

let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await host.close();
  await rm(snapshot, { recursive: true, force: true });
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await close();
    process.exit(0);
  });
}
