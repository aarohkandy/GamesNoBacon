import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [game, mode] = process.argv.slice(2);
const port = Number(process.env.PORT);
const root = join(process.cwd(), 'dist');
const load = path => import(pathToFileURL(join(process.cwd(), path)).href);

async function start() {
  if (game === 'afterlight' && mode === 'solo') {
    const { createGameServer } = await load('server/media.mjs');
    const media = createGameServer(root);
    await new Promise((resolve, reject) => {
      media.once('error', reject);
      media.listen(port, '127.0.0.1', resolve);
    });
    return () => { media.close(); media.closeAllConnections(); };
  }
  if (!['crosswind', 'parallax'].includes(game) || !['solo', 'lan'].includes(mode)) {
    throw new Error('Unsupported game or mode.');
  }
  const { startHost } = await load('server/host.js');
  const host = await startHost({ port, root, lan: mode === 'lan' });
  return () => host.close();
}

const serving = start();
let closing = false;
async function stop() {
  if (closing) return;
  closing = true;
  const close = await serving;
  await close();
  if (process.connected) process.disconnect();
}
for (const event of ['SIGINT', 'SIGTERM', 'disconnect']) process.once(event, stop);
if (!process.connected) await stop();
await serving;
