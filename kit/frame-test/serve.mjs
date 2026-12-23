// static files from the gamebacon root: node serve.mjs PORT
import { createServer } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'
const root = resolve(import.meta.dirname, '../..')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }
export function serve(port = 0) {
  const server = createServer((req, res) => {
    const file = join(root, normalize(decodeURIComponent(req.url.split('?')[0])))
    try {
      if (!file.startsWith(root) || !statSync(file).isFile()) throw 0
      res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' })
      createReadStream(file).pipe(res)
    } catch { res.writeHead(404).end() }
  })
  return new Promise(done => server.listen(port, '127.0.0.1', () => done(server)))
}
