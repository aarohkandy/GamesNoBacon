import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function fixtures(root) {
  async function file(name, data) {
    const filename = join(root, name);
    await mkdir(join(filename, '..'), { recursive: true });
    await writeFile(filename, data);
  }
  await file('launcher/public/index.html', 'Fixture library');
  for (const id of ['crosswind', 'afterlight', 'parallax']) {
    await file(id + '/dist/index.html', id);
    await file(id + '/preview.jpg', 'fixture');
    await file(id + '/package.json', '{"type":"module"}');
    const server = `
      import { createServer } from 'node:http';
      import { readFileSync } from 'node:fs';
      import { join } from 'node:path';
      export function createGameServer(root, port, lan) {
        const html = readFileSync(join(root, 'index.html'));
        return createServer((req, res) => {
          if (req.url === '/api/info' && port) {
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ lan, players: 0, urls: ['http://127.0.0.1:' + port] }));
          }
          res.setHeader('Content-Type', 'text/html');
          res.end(html);
        });
      }
      export async function startHost({ root, port, lan }) {
        const server = createGameServer(root, port, lan);
        await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
        return { close() { server.close(); server.closeAllConnections(); } };
      }
    `;
    await file(id + '/server/' + (id === 'afterlight' ? 'media.mjs' : 'host.js'), server);
  }
}
