// farm.py shot parallax --scale 1 -- node <this> OUT_PREFIX : the Rain District opening street, mouse mode
const P = process.env.HOME + '/gamebacon/GamesNoBacon/parallax'
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const { startHost } = await import(P + '/tactical/server/host.js')
const out = process.argv[2]
const host = await startHost({ port: 0, root: P + '/dist' })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.on('pageerror', e => console.log('pageerror:', e.message))
  await page.goto(`http://127.0.0.1:${host.port}/?arena=ridge&carry=mouse&place=1`)
  await page.locator('#arena-load').waitFor({ state: 'hidden', timeout: 420000 })
  const shot = tag => page.screenshot({ path: `${out}-${tag}.jpg`, type: 'jpeg', quality: 94, timeout: 200000 })
  await page.waitForTimeout(20000)
  await shot('after')
  await page.evaluate(() => { window.lensTrial = { tonemap: 'aces', balance: [1, 1, 1], bloom: { strength: .09, threshold: 1 } } })
  await page.waitForTimeout(1500)
  await shot('before')
  await page.evaluate(() => { window.lensTrial = { tonemap: 'aces', balance: [.96, 1.1, 1.25], bloom: { strength: .014, threshold: 3 } } })
  await page.mouse.move(980, 520); await page.mouse.down(); await page.waitForTimeout(7000)
  await shot('charge')
  console.log('saved', out)
} finally { await browser.close(); await host.close() }
