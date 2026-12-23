// node kit/humans/hd/probe.mjs OUTDIR SPECS_JSON (run through kit/farm.py shot, never on the laptop)
import { createRequire } from 'node:module'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const { chromium } = createRequire(join(root, 'GamesNoBacon/afterlight/package.json'))('playwright')
const [out, specs] = [process.argv[2], JSON.parse(process.argv[3])]
await mkdir(out, { recursive: true })
const types = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' }
// FACE_CHROME=<binary> FACE_GL="--use-angle=swiftshader ..." on a box without a GPU (looks only, not timing)
const gl = process.env.FACE_GL?.split(' ') ?? ['--use-angle=metal', '--enable-gpu']
const browser = await chromium.launch({ ...process.env.FACE_CHROME ? { executablePath: process.env.FACE_CHROME } : { channel: 'chrome' },
  headless: true, args: [...gl, '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1300 } })
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 1500)) })
  page.on('pageerror', e => console.log('pageerror', e.message))
  await page.route('http://face.test/**', async route => {
    let path = join(root, decodeURIComponent(new URL(route.request().url()).pathname))
    // candidate hair is served over the game's in the browser only, nothing is written: OVERLAY=dir
    const name = path.split('/assets/models/humans/')[1]
    const own = name && process.env.OVERLAY && join(root, process.env.OVERLAY, name)
    // SKIN=1: the shared skin.js and collar.js from kit/, as install.sh will put them in the game
    if (process.env.SKIN && /\/src\/film\/kit\/(skin|collar)\.js$/.test(path)) path = join(root, 'kit', path.split('/').pop())
    if (own && existsSync(own)) { path = own; console.warn('overlay', name) }
    try { await route.fulfill({ body: await readFile(path), contentType: types[extname(path)] ?? 'application/octet-stream' }) }
    catch { if (!path.endsWith('favicon.ico')) console.log('404', new URL(route.request().url()).pathname); await route.fulfill({ status: 404, body: '' }) }
  })
  await page.goto('http://face.test/kit/humans/hd/' + (process.env.PAGE || 'film.html'))
  await page.waitForFunction(() => window.ready, null, { timeout: 180000 })
  for (const spec of specs) {
    const t = Date.now()
    if (process.env.PERF) console.log(spec.name, JSON.stringify(await page.evaluate(s => window.perf(s), spec)))
    else {
      const url = await page.evaluate(s => window.face(s), spec)
      await writeFile(join(out, spec.name + '.jpg'), Buffer.from(url.split(',')[1], 'base64'))
      console.log(spec.name, Date.now() - t, 'ms')
    }
  }
} finally { await browser.close() }
