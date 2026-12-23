// node shoot.mjs <site root> <out dir> <jobs.json>   jobs: [{file, names, light, view, lod, width, height}]
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { readFileSync, mkdirSync, globSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'

const [site, out, jobsFile] = process.argv.slice(2)
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary' }
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(req.url.split('?')[0]))
  try {
    const data = await readFile(join(site, path))
    res.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream' }).end(data)
  } catch { res.writeHead(404).end() }
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const require = createRequire(join(homedir(), 'gamesnobacon/live/GamesNoBacon/crosswind/package.json'))
const { chromium } = require('playwright')
const exe = globSync(join(homedir(), 'gamesnobacon/pw/chromium-*/chrome-linux64/chrome')).sort().at(-1)
const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio'] })
const page = await browser.newPage({ viewport: { width: 800, height: 800 } })
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('page:', m.text().slice(0, 600)) })
page.on('pageerror', e => console.log('page error:', e.message))
page.setDefaultTimeout(240000)
await page.goto(`http://127.0.0.1:${server.address().port}/people/test/index.html`)
await page.waitForFunction(() => window.ready)
mkdirSync(out, { recursive: true })
for (const job of JSON.parse(readFileSync(jobsFile))) {
  await page.setViewportSize({ width: job.width ?? 800, height: job.height ?? 800 })
  try {
    const info = await page.evaluate(j => window.show(j), job)
    await page.screenshot({ path: join(out, job.file), type: 'jpeg', quality: 92 })
    console.log('shot', job.file, info.calls, 'calls', info.triangles, 'tris')
  } catch (e) { console.log('FAILED', job.file, e.message.slice(0, 500)) }
}
await browser.close()
server.close()
