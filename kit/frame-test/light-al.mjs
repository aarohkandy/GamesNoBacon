// farm.py shot afterlight --scale 1 -- node <this> OUT_PREFIX : the wheelhouse as the film director stages it
import { createRequire } from 'node:module'
const P = process.env.HOME + '/gamebacon/GamesNoBacon/afterlight'
const { chromium } = createRequire(P + '/package.json')('playwright')
const { createGameServer } = await import(P + '/scripts/server.mjs')
const out = process.argv[2]
const server = createGameServer(P + '/dist')
await new Promise(r => server.listen(0, '127.0.0.1', r))
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=metal'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.on('pageerror', e => console.log('pageerror:', e.message))
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('console:', m.text().slice(0, 300)) })
  // NOSIL=1: same camera, Sil not drawn (her head is being replaced)
  if (process.env.NOSIL) await page.route('**/src/film/film.js', async route => {
    const res = await route.fetch(), body = await res.text(), from = 'actor.root.visible = cast.includes(who);'
    if (!body.includes(from)) console.log('pageerror: could not hide Sil')
    await route.fulfill({ response: res, body: body.replace(from, "actor.root.visible = cast.includes(who) && who !== 'sil';") })
  })
  await page.goto(`http://127.0.0.1:${server.address().port}/`)
  await page.evaluate(async () => {
    const { createFilm } = await import('/src/film/film.js')
    const host = Object.assign(document.createElement('div'), { id: 'probe' })
    host.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#000'
    document.body.append(host)
    window.film = createFilm(host, { quality: 'medium' })
    window.film.show({ node: { id: 'probe', time: '01:50', place: 'Quince · wheelhouse', lines: [['Sil', 'x']] }, art: 'sil-helm', speaker: 'Sil', text: '' })
  })
  await page.waitForFunction("document.querySelector('#probe canvas')?.dataset.ready === 'wheelhouse'", null, { timeout: 300000 })
  await page.waitForTimeout(5000)
  await page.screenshot({ path: out + '.jpg', type: 'jpeg', quality: 94, timeout: 200000 })
  console.log('saved', out)
} finally { await browser.close(); server.close() }
