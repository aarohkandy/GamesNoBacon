// Bake a map's bounce light once (storm or cape): python3 kit/farm.py run crosswind --timeout 2400 -- node scripts/bake-gi.js storm
// A graphics card does it in seconds: python3 kit/m3.py run crosswind --out <dir> -- node scripts/bake-gi.js storm
// Writes public/light/<map>.json, which the game loads instead of baking (software GL takes some minutes).
import { build } from 'vite'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startHost } from '../server/host.js'
import { launch, device } from './chrome.js'

const map = process.argv[2] || 'storm'
const outDir = await mkdtemp(join(tmpdir(), 'bake-gi-'))
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir } })
  host = await startHost({ port: 0, root: outDir })
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.on('pageerror', e => console.error(e.message))
  page.on('console', m => { if (m.type() === 'error') console.error(m.text()) })
  // Hide any earlier bake so the game bakes afresh.
  await page.route('**/light/*.json', route => route.fulfill({ status: 404 }))
  await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
  // Cape Solis loads its probes on its own (arena-light.js); this asks it to make them instead.
  if (map === 'cape') await page.addInitScript(() => { /** @type {any} */ (window).__bakeCape = true })
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=' + map)
  if (map === 'cape') {
    await page.locator('#loading').waitFor({ state: 'hidden', timeout: 2100000 })
    await page.evaluate(() => /** @type {any} */ (window).__bakeCape())
  }
  await page.waitForFunction(() => '__giSave' in window, null, { timeout: 2100000, polling: 2000 })
  const text = await page.evaluate(() => /** @type {any} */ (window).__giSave())
  await mkdir('public/light', { recursive: true })
  await writeFile('public/light/' + map + '.json', text)
  console.log('public/light/' + map + '.json', Math.round(text.length / 1024) + ' KB on', await device(page))
} finally {
  await browser?.close()
  await host?.close()
  await rm(outDir, { recursive: true, force: true })
}
