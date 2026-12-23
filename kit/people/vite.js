// Vite plumbing for the shared cast:  import people from '../kit/people/vite.js'  ->  plugins: [people()]
// Imports of kit/people from a game resolve `three` to the game's own single copy, assets/ is served at /people/
// in development and copied to <outDir>/people on build.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { cp } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const assets = join(here, 'assets')
const types = { '.json': 'application/json', '.wasm': 'application/wasm', '.js': 'text/javascript' }

export default function people() {
  let out, root
  return {
    name: 'kit-people',
    config: () => ({
      define: { __PEOPLE_BASE__: JSON.stringify('/people/') },
      resolve: { dedupe: ['three'] },
      server: { fs: { allow: [process.cwd(), here] } }
    }),
    configResolved: c => { root = c.root; out = resolve(c.root, c.build.outDir) },
    configureServer(server) {
      server.middlewares.use('/people/', (req, res, next) => {
        const file = join(assets, decodeURIComponent(req.url.split('?')[0]))
        if (!file.startsWith(assets) || !existsSync(file) || !statSync(file).isFile()) return next()
        res.setHeader('Content-Type', types[file.slice(file.lastIndexOf('.'))] ?? 'application/octet-stream')
        createReadStream(file).pipe(res)
      })
    },
    async closeBundle() {
      if (root && existsSync(assets)) await cp(assets, join(out, 'people'), { recursive: true })
    }
  }
}
