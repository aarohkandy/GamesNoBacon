// Temporary: the loading screen at three points of the bar, and the note gone on a second start. Farm only.
import { build } from 'vite'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { startHost } from '../server/host.js'
const root = fileURLToPath(new URL('..', import.meta.url)), out = process.argv[2]
mkdirSync(out, { recursive: true })
const dist = mkdtempSync(join(tmpdir(), 'ls-'))
await build({ root, logLevel: 'error', build: { outDir: dist, emptyOutDir: true }, plugins: [{ name: 'p', enforce: 'pre', transform(code, id) {
  if (!id.endsWith('client/main.js')) return
  const from = 'renderer = await createRenderer(canvas, ui.settings.quality, ui.loadProgress)'
  if (!code.includes(from)) throw Error('gone')
  return code.replace(from, 'window.__ui = ui; await new Promise(() => {})')
} }] })
const host = await startHost({ port: 0, root: dist })
const browser = await chromium.launch({ args: ['--mute-audio'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm')
await page.waitForFunction(() => window.__ui)
let i = 0
for (const [done, doing] of [[0, 'reading the city'], [.5, 'mixing the paint'], [.95, 'lighting the lamps']]) {
  await page.evaluate(([done, doing]) => window.__ui.loadProgress(done, doing), [done, doing])
  await page.waitForTimeout(1200)
  await page.screenshot({ path: join(out, 'load' + i++ + '.png') })
}
await page.evaluate(() => window.__ui.loadProgress(1, 'ready'))
await page.reload()
await page.waitForFunction(() => window.__ui)
console.log('note on a second start:', JSON.stringify(await page.textContent('#load-note')))
await browser.close()
await host.close()
