// farm.py shot parallax --scale 1 -- node <this> OUT_PREFIX : the Rain District opening street, mouse mode
const P = '/Users/aaroh/gamebacon/GamesNoBacon/parallax'
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const { startHost } = await import(P + '/tactical/server/host.js')
const out = process.argv[2]
const host = await startHost({ port: 0, root: P + '/dist' })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.on('pageerror', e => console.log('pageerror:', e.message))
  await page.goto(`http://127.0.0.1:${host.port}/?arena=ridge&carry=mouse&place=0`)
  await page.locator('#arena-load').waitFor({ state: 'hidden', timeout: 420000 })
  for (const [t, name] of [[8, 'a'], [10, 'b']]) {
    await page.waitForTimeout(t * 1000)
    await page.screenshot({ path: `${out}-${name}.jpg`, type: 'jpeg', quality: 94 })
    for (const [tag, trial] of [['old', { tonemap: 'aces', balance: [1, 1, 1], bloom: { strength: .09, threshold: 1 } }],
      ['agx', { tonemap: 'agx', balance: [.92, 1.2, 1.5], bloom: { strength: .035, threshold: 1.6 } }]]) {
      await page.evaluate(t => { window.lensTrial = t }, trial)
      await page.waitForTimeout(1500)
      await page.screenshot({ path: `${out}-${name}-${tag}.jpg`, type: 'jpeg', quality: 94 })
    }
    await page.evaluate(() => { window.lensTrial = { tonemap: 'aces', balance: [.92, 1.2, 1.5], bloom: { strength: .035, threshold: 1.6 } } })
  }
  await page.mouse.move(720, 405); await page.mouse.down(); await page.waitForTimeout(1500); await page.mouse.up(); await page.waitForTimeout(150)
  await page.screenshot({ path: out + '-burst.jpg', type: 'jpeg', quality: 94 })
  console.log('saved', out)
} finally { await browser.close(); await host.close() }
