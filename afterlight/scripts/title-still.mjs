// Renders the title's stored picture of the quay, assets/art/title-quay.webp, from the game as it is now. It stands
// from the page's first paint until the live quay is built. Run it again when the quay or the title's camera changes:
//   python3 kit/farm.py run afterlight --scale 1 --timeout 900 -- node scripts/title-still.mjs
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = resolve(import.meta.dirname, '..'), OUT = process.env.OUT ?? join(ROOT, 'assets/art/title-quay.webp'), MOST = 300_000
const { chromium } = createRequire(join(ROOT, 'package.json'))('playwright')

// a copy whose picture is always drawn at full size (the game shrinks it when frames are slow)
const temp = mkdtempSync(join(tmpdir(), 'title-still-')), game = join(temp, 'afterlight')
for (const name of ['index.html', 'package.json', 'src', 'assets', 'scripts']) cpSync(join(ROOT, name), join(game, name), { recursive: true })
cpSync(join(ROOT, '../kit'), join(temp, 'kit'), { recursive: true, filter: from => !from.includes('node_modules') })
symlinkSync(join(ROOT, 'node_modules'), join(game, 'node_modules'))
const film = join(game, 'src/film/film.js'), source = readFileSync(film, 'utf8')
const full = source.replace(/const dpr = Math\.min\([\s\S]*?\* SIZES\[step\];/, 'const dpr = 1;')
if (full === source) throw new Error('title-still: the line that sizes the picture in film.js has changed')
writeFileSync(film, full)
execFileSync('node', ['scripts/build.mjs'], { cwd: game, stdio: 'inherit' })

const { createGameServer } = await import(/** @type {any} */ (pathToFileURL(join(game, 'scripts/server.mjs'))))
const server = createGameServer(join(game, 'dist'))
await new Promise(done => server.listen(0, '127.0.0.1', done))
const browser = await chromium.launch({ args: ['--mute-audio'] })
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage()
page.on('pageerror', e => console.log('page error', e.message.slice(0, 200)))
await page.goto(`http://127.0.0.1:${server.address().port}/`)
await page.locator('canvas.film[data-ready=quay]').waitFor({ state: 'attached', timeout: 600_000 })
await page.waitForTimeout(20_000) // the water and the rain settle
await page.addStyleTag({ content: '#surface,#shade,#title-still,#overlay,#notice{display:none!important}' })
const png = await page.screenshot({ type: 'png', timeout: 120_000 })
const { data, quality } = await page.evaluate(async ([base64, most]) => {
  const image = new Image()
  image.src = 'data:image/png;base64,' + base64
  await image.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
  canvas.getContext('2d').drawImage(image, 0, 0)
  for (let quality = .9; ; quality -= .05) {
    const data = canvas.toDataURL('image/webp', quality).split(',')[1]
    if (data.length * .75 <= most || quality < .4) return { data, quality }
  }
}, [png.toString('base64'), MOST])
writeFileSync(OUT, Buffer.from(data, 'base64'))
console.log('wrote', OUT, Math.round(data.length * .75 / 1000), 'kB at quality', quality.toFixed(2))
await browser.close()
server.close()
rmSync(temp, { recursive: true, force: true })
