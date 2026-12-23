// Nights 5-7 and the ending, real server and client. argv: out dir, 'won' | 'lost'.
import { build } from 'vite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { startHost } from '../server/host.js'

const [out, want] = process.argv.slice(2)
const K = 4
const realNow = performance.now.bind(performance), t0 = realNow()
performance.now = () => t0 + (realNow() - t0) * K
const interval = globalThis.setInterval
globalThis.setInterval = (fn, ms, ...a) => interval(fn, ms === 6000 ? ms / K : ms, ...a)

const mark = (map, id, match, name, round) => ({ match, map, id, name, round })
const seed = {
  match: 4, maskByMap: { storm: 16 | 8 | 2 | 1 }, won: [true, true, true, true], tutorial: 6,
  changes: [mark('storm', 'tram', 0, 'Osei', 2), mark('storm', 'chandlery', 0, 'Kite', 3), mark('storm', 'hydrant', 1, '', 1), mark('storm', 'fusebox', 2, 'Juno', 2)]
}
const outDir = await mkdtemp(join(tmpdir(), 'cw-camp-'))
let browser, host, failed = false
try {
  await build({ logLevel: 'error', build: { outDir }, plugins: [{ name: 'peek', enforce: 'pre', transform(code, id) {
    if (!id.endsWith('/client/main.js')) return
    const at = 'function snapshot(state) {'
    if (!code.includes(at)) throw new Error('no snapshot()')
    // The match finishes for real; only who won is chosen here.
    return code.replace(at, at + `
  if (state.phase === 'finished') {
    const mine = state.players.find(p => p.id === myId).team, theirs = mine === 'a' ? 'b' : 'a'
    window.__real = { winner: state.winner, mine, score: state.score, map: state.map, mask: state.city.mask, round: state.round, ledger: state.ledger }
    const win = window.__want === 'won' ? mine : theirs, lose = win === 'a' ? 'b' : 'a'
    const hi = Math.max(state.score.a, state.score.b), lo = Math.min(state.score.a, state.score.b)
    state = { ...state, winner: win, score: { [win]: hi, [lose]: lo } }
  }`) + '\nwindow.__peek = () => game\n'
  } }] })
  host = await startHost({ port: 0, root: outDir })
  browser = await chromium.launch({ args: ['--mute-audio'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(180000)
  page.on('pageerror', e => { failed = true; console.log('PAGEERROR', e.message) })
  page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text()) })
  await page.addInitScript(([save, value]) => {
    window.__want = value
    localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'low', volume: 0 }))
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('crosswind.campaign', save)
      sessionStorage.setItem('seeded', '1')
    }
  }, [JSON.stringify(seed), want])
  const loaded = () => page.locator('#loading').waitFor({ state: 'hidden' })
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('crosswind.campaign')))
  const card = () => page.locator('dialog.campaign[open]')
  const say = async label => console.log(label, '::', (await card().innerText()).replace(/\s*\n\s*/g, ' | '))
  const shot = async name => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.waitForTimeout(1200)
    await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 90 })
    // A tall card scrolls; keep its foot too.
    const tall = await page.evaluate(() => { const c = document.querySelector('dialog.campaign[open] .card'); if (!c || c.scrollHeight <= c.clientHeight + 2) return false; c.scrollTop = c.scrollHeight; return true })
    if (tall) await page.screenshot({ path: join(out, name + '-foot.jpg'), type: 'jpeg', quality: 90 })
    console.log('shot', name, tall ? '(card scrolls)' : '')
  }
  const press = async text => {
    await card().getByRole('button', { name: text, exact: true }).click()
    await page.waitForTimeout(500)
  }

  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm')
  await loaded()
  await page.click('#campaign')

  async function play(night) {
    // Travel reloads the page and comes back to the same telegram.
    if (await card().getByRole('button', { name: /Take the night tram/ }).count()) {
      await Promise.all([page.waitForEvent('load'), card().getByRole('button', { name: /Take the night tram/ }).click()])
      await loaded()
      await card().waitFor()
    }
    await say('brief ' + night)
    await press('Report for duty')
    await page.waitForFunction(() => window.__peek())
    await page.setViewportSize({ width: 320, height: 180 })
    await page.evaluate(() => { delete window.__real })
    const began = realNow()
    let last = ''
    while (!await card().count()) {
      if (realNow() - began > 600000) throw new Error('night ' + night + ' did not finish')
      if (await page.locator('#resume').isVisible()) await page.click('#resume')
      const s = await page.evaluate(() => { const g = window.__peek(); return g && [g.phase, g.round, g.score.a, g.score.b, g.map].join(' ') })
      if (s && s.slice(0, 3) !== last.slice(0, 3)) { last = s; console.log('  night', night, s, Math.round((realNow() - began) / 1000) + 's') }
      if (s?.startsWith('buy')) await page.keyboard.press('Enter')
      if (s?.startsWith('live')) { await page.keyboard.up('f'); await page.keyboard.down('f') }
      await page.waitForTimeout(1500)
    }
    await page.keyboard.up('f')
    console.log('  real finish', night, JSON.stringify(await page.evaluate(() => window.__real)))
    await say('debrief ' + night)
    await shot(night + '-debrief')
  }

  if (want === 'won') {
    for (const night of [5, 6, 7]) {
      await play(night)
      await press(night === 7 ? 'Read the last page' : 'Next night')
    }
    await say('ending')
    await shot('8-ending')
    await press('Close')
    await page.click('#campaign')
    await say('reopened')
    await press('Begin again')
    await say('again')
  } else {
    await play(5)
    // Every way out of a lost night, in turn.
    await press('Back to the menu')
    await page.click('#campaign')
    await say('lost, reopened')
    await shot('5-replay-brief')
    await press('Report for duty')
    await page.waitForFunction(() => window.__peek())
    console.log('replay joined', await page.evaluate(() => [window.__peek().map, window.__peek().city.mask]))
    await page.keyboard.press('Escape')
    await page.locator('#leave').click()
    await page.click('#campaign')
    await press('Let that night go')
    console.log('save', JSON.stringify(await stored()))
    await play(6)
    await press('Go again')
    await say('go again')
    await press('Let that night go')
    await play(7)
    await press('Let the week end there')
    await say('ending')
    await shot('8-ending')
    await press('Begin again')
    await say('again')
  }
  console.log('save', JSON.stringify(await stored()))
  console.log(failed ? 'DONE with page errors' : 'DONE')
} finally {
  await browser?.close()
  await host?.close()
  await rm(outDir, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)
