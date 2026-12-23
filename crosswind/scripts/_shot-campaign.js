// Temporary: nights 6 and 7 to the last page, real client and server. argv: out dir, 'won' | 'lost'.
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
// The host keeps its rooms to itself; watch them go into the set.
const rooms = [], add = Set.prototype.add
Set.prototype.add = function (v) { if (v?.game && v.clients) rooms.push(v); return add.call(this, v) }

const outDir = await mkdtemp(join(tmpdir(), 'cw-camp-'))
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir }, plugins: [{ name: 'peek', enforce: 'pre', transform(code, id) {
    if (!id.endsWith('/client/main.js')) return
    const at = 'function snapshot(state) {'
    if (!code.includes(at)) throw new Error('no snapshot hook')
    return code.replace(at, at + `
    if (state.phase === 'finished') {
      const mine = state.players.find(p => p.id === myId).team, theirs = mine === 'a' ? 'b' : 'a'
      window.__real = { winner: state.winner, mine, score: state.score, map: state.map, mask: state.city.mask, round: state.round }
      const win = window.__want === 'won' ? mine : theirs, lose = win === 'a' ? 'b' : 'a'
      const hi = Math.max(state.score.a, state.score.b), lo = Math.min(state.score.a, state.score.b)
      state = { ...state, winner: win, score: { [win]: hi, [lose]: lo } }
    }`) + '\nwindow.__peek = () => game\n'
  } }] })
  host = await startHost({ port: 0, root: outDir })
  browser = await chromium.launch({ args: ['--mute-audio'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(180000)
  page.on('pageerror', e => console.log('PAGEERROR', e.message))
  page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text()) })
  page.on('websocket', ws => ws.on('framesent', f => {
    const s = String(f.payload)
    if (s.includes('"join"')) console.log('JOIN SENT', s.replace(/"resume\w+":"[^"]*",?/g, ''))
  }))
  await page.addInitScript(want => {
    window.__want = want
    localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'low', volume: 0 }))
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.setItem('crosswind.campaign', JSON.stringify({ match: 5, maskByMap: { storm: 16 | 8 | 2 | 1 }, won: [true, true, true, true, true], tutorial: 6, changes: [
      { match: 0, map: 'storm', id: 'tram', name: 'Osei', round: 2 }, { match: 0, map: 'storm', id: 'chandlery', name: 'Kite', round: 3 },
      { match: 1, map: 'storm', id: 'hydrant', name: '', round: 1 }, { match: 2, map: 'storm', id: 'fusebox', name: 'Juno', round: 2 }] }))
  }, want)
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm')
  await page.locator('#loading').waitFor({ state: 'hidden' })
  await page.click('#campaign')
  const card = () => page.locator('dialog.campaign[open]')
  const button = name => card().getByRole('button', { name })
  const say = async label => console.log(label, '::', (await card().innerText()).replace(/\s*\n\s*/g, ' | '))
  const save = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('crosswind.campaign')); return JSON.stringify({ match: s.match, won: s.won, lost: s.lost, marks: s.changes.length }) })
  const shot = async name => { await page.waitForTimeout(1200); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 90 }); console.log('shot', name) }

  async function report(night) {
    await card().waitFor()
    if (await button(/Take the night tram/).count()) {
      await Promise.all([page.waitForEvent('load'), button(/Take the night tram/).click()])
      await page.locator('#loading').waitFor({ state: 'hidden' })
    }
    await card().waitFor()
    await say(night + ' brief')
    await shot(night + '-brief')
    await button('Report for duty').click()
    await page.waitForFunction(() => window.__peek())
    const g = rooms.at(-1).game
    console.log(night, 'SERVER', JSON.stringify({ map: g.map, level: g.level, foeTeam: g.foeTeam, foeLevel: g.foeLevel,
      me: g.players.find(p => !p.bot).team, wins: g.wins, mask: g.city.mask }))
  }

  async function fight(night) {
    await page.setViewportSize({ width: 320, height: 180 })
    const end = realNow() + 600000
    while (!(await card().count())) {
      if (realNow() > end) throw new Error(night + ' never finished')
      if (await page.locator('#resume').isVisible()) await page.click('#resume', { timeout: 5000 }).catch(() => {})
      const phase = await page.evaluate(() => window.__peek()?.phase)
      if (phase === 'buy') await page.keyboard.press('Enter')
      if (phase === 'live') { await page.keyboard.down('f'); await page.keyboard.up('f') }
      await page.waitForTimeout(1500)
    }
    console.log(night, 'REAL', JSON.stringify(await page.evaluate(() => window.__real)))
    await page.setViewportSize({ width: 1280, height: 720 })
    await say(night + ' debrief')
    console.log(night, 'SAVE', await save())
    await shot(night + '-debrief')
  }

  await report('n6'); await fight('n6')
  if (want === 'won') {
    await button('Next night').click()
    await report('n7'); await fight('n7')
    await button('Read the last page').click()
  } else {
    await button('Go again').click()
    await report('n6again'); await fight('n6again')
    await button('Let that night go').click()
    await report('n7'); await fight('n7')
    await button('Let the week end there').click()
  }
  await card().waitFor()
  await say('LAST PAGE')
  console.log('SAVE', await save())
  await shot('last-page')
  console.log('DONE', want)
} catch (err) {
  console.log('FAILED', err.stack)
} finally {
  await browser?.close()
  await host?.close()
  await rm(outDir, { recursive: true, force: true })
  process.exit(0)
}
