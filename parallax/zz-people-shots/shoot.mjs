import { build, preview } from 'vite'
import { rm } from 'node:fs/promises'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
const out = '/Users/aaroh/gamebacon/round2/finish/parallax-people'
await mkdir(out, { recursive: true })
const outDir = '/dev/shm/gamesnobacon-people-' + process.pid
await build({ logLevel: 'error', build: { outDir, emptyOutDir: true, rollupOptions: { input: 'zz-people-shots/index.html' } } })
const server = await preview({ logLevel: 'error', build: { outDir }, preview: { port: 4791, strictPort: false } })
const url = server.resolvedUrls.local[0] + 'zz-people-shots/index.html'
const browser = await chromium.launch({ args: ['--mute-audio'] })
const places = {
  ridge: {
    quay: [[1.2, 22], [-2.2, 12.6]], orchid: [[-31.5, 13], [-31.5, 3]], foundry: [[-23, -10], [-32.4, -13.4]],
    northquay: [[-8, -23], [-1.6, -30.7]], concourse: [[18, -21], [26.7, -16]], club: [[32, -4], [33.7, 5.8]]
  },
  cape: { turbine: [[-33, 12], [-31.3, 2.2]] }
}
const kinds = { quay: 'prybar', orchid: 'visor', foundry: 'stripped', northquay: 'line', concourse: 'snuffer', club: 'thrower', turbine: 'prybar' }
const only = process.env.ONLY?.split(',')
for (const [arena, list] of Object.entries(places)) {
  if (only && !Object.keys(list).some(n => only.includes(n))) continue
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.on('pageerror', e => console.error('PAGEERROR', e.message))
  page.on('console', m => { if (!m.text().startsWith('Local server')) console.error(m.text().slice(0, 300)) })
  await page.goto(url + '?arena=' + arena, { timeout: 420000 })
  await page.waitForFunction(() => window.ready, null, { timeout: 420000 })
  await page.evaluate(() => window.ready)
  const snap = async name => { await page.screenshot({ path: `${out}/${name}.jpg`, quality: 90 }); console.log(name) }
  for (const [name, [at, to]] of Object.entries(list)) {
    if (only && !only.includes(name)) continue
    const k = kinds[name], mate = k === 'line' ? 'prybar' : k
    const spawn = [[k, k === 'thrower' ? 5 : 3, 0], [name === 'quay' ? 'prybar' : 'prybar', 3.6, 1.5], ['torch', 4.4, -1.6]]
    await page.evaluate(([a, t, l]) => window.go(a, t, l), [at, to, spawn])
    await page.evaluate(() => window.step(.3, false))
    await page.evaluate(() => window.until('windup'))
    await page.evaluate(() => window.step(.55))
    await snap(name + '-1-windup')
    await page.evaluate(([a, t, l]) => window.go(a, t, l), [at, to, [[mate, 2.6, 0], ['prybar', 3.4, 1.3]]])
    await page.evaluate(() => window.step(1, false))
    console.log('stopped', await page.evaluate(() => window.hit()))
    await page.evaluate(() => window.step(.6)); await snap(name + '-2-cover')
    await page.evaluate(() => window.step(.6)); await snap(name + '-3-buckle')
    await page.evaluate(() => window.step(5)); await page.evaluate(() => window.step(.1)); await snap(name + '-4-kneel')
    await page.evaluate(([a, t]) => window.near(), [at, to]); await snap(name + '-5-ember')
    if (name === 'quay') {
      await page.evaluate(([a, t]) => { window.go(a, t, []); window.folk(); window.step(1.5) }, [at, to]); await snap('folk')
      await page.evaluate(([a, t]) => { window.go(a, t, []); window.others(); window.step(1.5) }, [at, to]); await snap('others')
      await page.evaluate(async ([a, t]) => { window.go(a, t, [], 0); await window.faces(); window.step(1.5) }, [at, to]); await snap('faces')
    }
  }
  await page.close()
}
await browser.close()
await server.close()
await rm(outDir, { recursive: true, force: true })
