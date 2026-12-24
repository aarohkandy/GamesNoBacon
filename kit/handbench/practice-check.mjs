// Server check of the practice page's recorder: the camera path with a clip as the webcam, press record,
// press stop, and read what was saved. Also a picture of the page while recording.
//   node practice-check.mjs <parallax dir with dist/> <clip.y4m> <out dir>
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { extname, join, resolve } from 'node:path'

const [app, video, out] = process.argv.slice(2).map(p => resolve(p))
const { chromium } = createRequire(join(app, 'package.json'))('playwright')
mkdirSync(out, { recursive: true })
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary' }
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const file = [join(app, 'dist', path), join(app, 'public', path)].find(f => !f.includes('..') && existsSync(f) && extname(f))
  if (!file) return res.writeHead(404).end()
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' })
  res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
  `--use-file-for-fake-video-capture=${video}`, '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['camera'], acceptDownloads: true })).newPage()
  page.setDefaultTimeout(600000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  // a server has no graphics card: the hand model runs on the processor, and nothing is painted while it records
  await page.addInitScript(() => {
    const Real = window.Worker
    window.Worker = class extends Real { constructor(url, o) { super(url, o?.name === 'hands-gpu' ? { ...o, name: 'hands' } : o) } }
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) WebGL2RenderingContext.prototype[name] = () => {}
  })
  await page.goto(`http://127.0.0.1:${server.address().port}/hands.html?qa&quality=low`)
  await page.click('#camera')
  await page.waitForFunction(() => window.__HANDS__?.state.kind === 'camera')
  await page.click('#dots')
  await page.waitForTimeout(40000)
  await page.screenshot({ path: join(out, 'practice-recording.png') })
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#dots')])
  const file = join(out, download.suggestedFilename())
  await download.saveAs(file)
  const text = readFileSync(file, 'utf8'), data = JSON.parse(text)
  console.log('saved', download.suggestedFilename(), text.length, 'bytes; keys', Object.keys(data).join(','), '; frames', data.frames.length,
    'with net', data.frames.filter(f => f.seen).length, '; prompts', data.marks.length, '; anything like a picture:', /data:image|base64/.test(text), '; page errors', errors.length, errors.slice(0, 3))
} finally {
  await browser.close()
  server.close()
}
