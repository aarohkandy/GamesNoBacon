// Where an arena's load goes: CPU self time by function, and when each file arrived.
// Software rendering, so read the proportions and the order, not the milliseconds.
//   python3 kit/farm.py shot crosswind -- node scripts/load-profile.js cape
import { build } from 'vite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { startHost } from '../server/host.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = mkdtempSync(join(tmpdir(), 'crosswind-load-'))
await build({ root, logLevel: 'error', build: { outDir: dist, emptyOutDir: true, minify: false } })
const host = await startHost({ port: 0, root: dist })
const browser = await chromium.launch({ args: ['--mute-audio'] })
try {
  for (const arena of process.argv.slice(2).filter(a => ['storm', 'cape', 'ridge'].includes(a))) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
    await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
    await page.addInitScript(() => {
      window.__links = 0
      const link = WebGL2RenderingContext.prototype.linkProgram
      WebGL2RenderingContext.prototype.linkProgram = function (p) { window.__links++; return link.call(this, p) }
    })
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Profiler.enable')
    await cdp.send('Profiler.setSamplingInterval', { interval: 2000 })
    await cdp.send('Profiler.start')
    await page.goto('http://127.0.0.1:' + host.port + '/?arena=' + arena, { timeout: 600000 })
    await page.locator('#level-bars i').first().waitFor({ state: 'attached', timeout: 600000 })
    await page.locator('#loading').waitFor({ state: 'hidden', timeout: 600000 })
    const { profile } = await cdp.send('Profiler.stop')
    const nodes = new Map(profile.nodes.map(n => [n.id, n])), parent = new Map()
    for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
    const self = new Map(), under = new Map()
    let total = 0
    profile.samples.forEach((id, i) => {
      const t = (profile.timeDeltas[i] ?? 0) / 1000
      total += t
      const label = n => (n.callFrame.functionName || '(anonymous)') + ' ' + n.callFrame.url.split('/').pop() + ':' + n.callFrame.lineNumber
      self.set(label(nodes.get(id)), (self.get(label(nodes.get(id))) ?? 0) + t)
      const seen = new Set()
      for (let at = id; at; at = parent.get(at)) {
        const name = label(nodes.get(at))
        if (!seen.has(name)) seen.add(name), under.set(name, (under.get(name) ?? 0) + t)
      }
    })
    const top = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => (100 * v / total).toFixed(1) + '% ' + k)
    console.log('== ' + arena + ', sampled ' + Math.round(total) + ' ms, ' + await page.evaluate(() => window.__links) + ' programs')
    console.log('self:\n  ' + top(self, 8).join('\n  '))
    console.log('including callees:\n  ' + top(under, 24).join('\n  '))
    console.log('files [asked, arrived, KB, name]:', JSON.stringify(await page.evaluate(() => performance.getEntriesByType('resource')
      .filter(e => e.decodedBodySize > 150000).sort((a, b) => a.startTime - b.startTime)
      .map(e => [Math.round(e.startTime), Math.round(e.responseEnd), Math.round(e.decodedBodySize / 1000), e.name.split('/').slice(-2).join('/')]))))
    await page.close()
  }
} finally {
  await browser.close()
  await host.close()
  rmSync(dist, { recursive: true, force: true })
}
