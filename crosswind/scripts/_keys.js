// Temporary: how the programs that look like twins differ. Farm only.
import { build } from 'vite'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { startHost } from '../server/host.js'
const root = fileURLToPath(new URL('..', import.meta.url)), dist = mkdtempSync(join(tmpdir(), 'k-'))
await build({ root, logLevel: 'error', build: { outDir: dist, emptyOutDir: true }, plugins: [{ name: 'p', enforce: 'pre', transform(code, id) {
  if (id.endsWith('client/render.js')) return code.replace('await warm()\n', 'await warm()\n  window.__r = { renderer }\n')
  if (id.endsWith('client/storm-scene.js')) return code.replace('  const probe = pmrem.fromScene(', '  window.__early = new Set(renderer.info.programs.map(p => p.cacheKey))\n  const probe = pmrem.fromScene(')
} }] })
const host = await startHost({ port: 0, root: dist })
const browser = await chromium.launch({ args: ['--mute-audio', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm', { timeout: 300000, waitUntil: 'commit' })
await page.waitForFunction(() => window.__r, null, { timeout: 300000, polling: 500 })
const { early, all } = await page.evaluate(() => ({ early: [...window.__early], all: window.__r.renderer.info.programs.map(p => [p.name, p.type, p.cacheKey]) }))
const before = new Set(early), late = all.filter(p => !before.has(p[2])), tally = {}
for (const [name, type, key] of late) {
  const parts = key.split(',')
  let best = null
  for (const old of early) {
    const other = old.split(',')
    if (other.length !== parts.length) continue
    const diff = parts.map((v, i) => v === other[i] ? null : i + ':' + other[i].slice(0, 30) + '>' + v.slice(0, 30)).filter(Boolean)
    if (!best || diff.length < best.length) best = diff
  }
  const label = best && best.length < 6 ? best.join(' ') : 'new: ' + type + ' ' + name
  tally[label] = (tally[label] || 0) + 1
}
console.log('programs', all.length, 'before the probe render', early.length, 'made after', late.length)
for (const [label, n] of Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log(n, '|', label.slice(0, 260))
await browser.close()
await host.close()
