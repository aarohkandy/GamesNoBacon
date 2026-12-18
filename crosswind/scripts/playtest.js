import { launch, device } from './chrome.js'
import { mkdir } from 'node:fs/promises'
import { build } from 'vite'
import assert from 'node:assert/strict'
import { startHost } from '../server/host.js'
import { checkUI, checkShop } from './check-ui.js'

const quick = process.argv.includes('--quick')
const ridge = process.argv.includes('--ridge')
const runout = process.argv.includes('--runout') && quick
const compact = process.argv.includes('--compact')
const tram = process.argv.includes('--tram') && !ridge && !quick
const changeMatch = process.argv.includes('--setup') && !ridge && !quick
const coop = process.argv.includes('--coop') && !quick && !tram && !changeMatch
const suffix = ridge ? 'ridge-' : runout ? 'crew-' : 'storm-'
const viewport = quick && compact ? { width:1280, height:720 } : { width:1440, height:810 }
const errors = []
const clients = []
const capture = async (page, name) => {
  await page.screenshot({ path: 'artifacts/' + suffix + name + '.jpg', type: 'jpeg', quality: 93, timeout: 15000 })
  console.log('Captured', name)
}
async function makePage(browser, url, name) {
  const started = Date.now()
  const guest = name === 'Pax'
  const page = await browser.newPage({ viewport: guest ? { width: 1280, height: 720 } : viewport, deviceScaleFactor: 1 })
  // Seed a stale loud preference on every navigation. Report any attempt to
  // create a real mixer, even if the game catches the constructor exception.
  await page.addInitScript(low => {
    const key = 'crosswind.preferences.v1'
    const settings = JSON.parse(localStorage.getItem(key) || '{}')
    if (low) settings.quality = 'low'
    localStorage.setItem(key, JSON.stringify({ ...settings, volume: 1 }))
    window.AudioContext = window.webkitAudioContext = class {
      constructor() {
        console.error('Unrequested Web Audio context during silent playtest')
        throw new Error('Sound was never enabled')
      }
    }
  }, guest || compact)
  page.setDefaultTimeout(60000)
  const record = { page, name, snapshots: 0, events: [], game: null, id: 0, welcomes:0 }
  // Keep a handle to the actual browser socket for a deliberate drop. No
  // network frames are replaced or altered, and production code has no hook.
  if (!guest && !quick) await page.addInitScript(() => {
    const Native = window.WebSocket
    window.WebSocket = class extends Native {
      constructor(...args) {
        super(...args)
        window.dropMatch = () => this.close()
      }
    }
  })
  clients.push(record)
  page.on('pageerror', err => { errors.push(err.message); console.error('Page error', err) })
  page.on('console', msg => {
    if (msg.type() === 'error') { errors.push(msg.text()); console.error('Console error', msg.text()) }
    if (msg.type() === 'warning') console.log('Chrome warning', msg.text().slice(0, 230))
  })
  page.on('websocket', ws => ws.on('framereceived', frame => {
    const msg = JSON.parse(frame.payload.toString())
    if (msg.type === 'welcome') { record.id = msg.id; record.welcomes++ }
    if (msg.game) {
      record.snapshots++
      record.game = msg.game
      if (msg.game.call?.ack) record.acknowledged = msg.game.call
      record.events.push(...msg.game.events)
      if (msg.game.phase === 'end') record.completed = msg.game
    }
  }))
  const response = await page.goto(url)
  assert.equal(response.status(), 200)
  console.log(name, 'launcher response in', Date.now()-started, 'ms')
  await page.locator('#level-bars i').first().waitFor({ state: 'attached' })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 90000 })
  await page.evaluate(async () => { await document.fonts.ready })
  await page.waitForTimeout(400)
  if (await page.locator('#menu-error').isVisible()) throw new Error(await page.locator('#menu-error').innerText())
  assert.equal(await page.locator('#volume').inputValue(), '0')
  console.log(name, 'arena loaded in', Date.now()-started, 'ms')
  return record
}

const me = c => c.game?.players.find(p => p.id === c.id) || c.game?.waitingPlayer
const waitFor = async (predicate, seconds = 8) => {
  const until = Date.now() + seconds * 1000
  while (!predicate()) {
    if (Date.now() >= until) throw new Error('Timed out awaiting ' + predicate.toString())
    await new Promise(resolve => setTimeout(resolve, 20))
  }
}
async function join(c, team, lan = false) {
  const page = c.page
  await page.fill('#name', c.name)
  await page.click('[data-team=' + team + ']')
  if (lan) await page.click('#mode-lan')
  c.game = null
  await page.click('#play')
  await page.locator('#hud').waitFor({ state: 'visible' })
  await waitFor(() => me(c))
  assert.equal(me(c).team, team)
  assert.equal(c.game.players.length, 10)
  assert.equal(await page.locator('#volume').inputValue(), '0')
  console.log('Joined', c.name, c.game.mode, c.game.phase)
}

async function switchArena(left, right) {
  const p = left.page, q = right.page
  const original = left.game.level
  assert.equal(left.game.host, true)
  assert.equal(right.game.host, false)
  assert.equal(await q.locator('#change-match').isVisible(), false)
  if (!await p.locator('#pause').isVisible()) await p.keyboard.press('Escape')
  await p.click('#change-match')
  await p.locator('#setup-confirm').waitFor({ state:'visible' })
  await capture(p, 'confirm')
  await p.click('#confirm-setup')
  for (const [page, team] of [[p, 'a'], [q, 'b']]) {
    await page.locator('#menu').waitFor({ state:'visible' })
    await page.locator(page === p ? '#setup-note' : '#guest-wait').waitFor({ state:'visible' })
    assert.ok(await page.locator('#play').evaluate(el => el.getBoundingClientRect().bottom <= window.innerHeight + 1))
    assert.equal(await page.locator('[data-team=' + team + ']').getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('#level').inputValue(), String(original))
    assert.equal(await page.locator('#menu-error').isVisible(), false)
  }
  assert.equal(await p.locator('#play-label').textContent(), 'Host match')
  assert.equal(await q.locator('#play-label').textContent(), 'Waiting for host')
  assert.equal(await q.locator('#play').isDisabled(), true)
  await capture(q, 'waiting')
  await p.locator('#level').press('Home')
  for (let i = 1; i < 7; i++) await p.locator('#level').press('ArrowRight')
  await p.click('[data-team=b]')
  async function cape(page, selector) {
    await page.click(selector)
    await page.waitForURL('**/*arena=cape*')
    await page.locator('#level-bars i').first().waitFor({ state:'attached' })
    await page.locator('#loading').waitFor({ state:'hidden', timeout:90000 })
    assert.equal(await page.locator('#mode-lan').getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('#map-name').textContent(), 'Cape Solis')
  }
  await cape(p, '#map-next')
  await join(left, 'b', true)
  assert.equal(left.game.level, 7)
  assert.equal(left.game.awaitPartner, true)
  await q.bringToFront()
  await q.locator('#play-label', { hasText:'Switch to Cape Solis' }).waitFor({ state:'visible' })
  await capture(q, 'switch')
  await cape(q, '#play')
  await q.locator('#play-label', { hasText:'Join match' }).waitFor({ state:'visible' })
  await join(right, 'a', true)
  await waitFor(() => !left.game.awaitPartner)
  for (const c of [left, right]) {
    assert.equal(c.game.players.filter(p => !p.bot).length, 2)
    assert.equal(c.game.map, 'cape')
    assert.equal(c.game.level, 7)
    assert.deepEqual(c.game.score, { a:0, b:0 })
    assert.equal(c.game.call, null)
  }
  await capture(q, 'new-arena')
  console.log('Same server, switched both sides, Cape Solis, level 7 and clean score')
}

await mkdir('artifacts', { recursive: true })
await build({ logLevel: 'error' })
const host = await startHost({ port: 0, lan: true })
const url = 'http://127.0.0.1:' + host.port
let browser
try {
  browser = await launch()
  const left = await makePage(browser, url, 'Robin')
  const p = left.page
  console.log('Rendering on', await device(p))
  if (!quick || compact) await checkUI(p)
  if (ridge) {
    await p.click('#map-prev')
    await p.waitForURL('**/?arena=ridge')
    await p.locator('#level-bars i').first().waitFor({ state: 'attached' })
    await p.locator('#loading').waitFor({ state: 'hidden', timeout: 90000 })
    await p.waitForTimeout(520)
    assert.equal(await p.locator('#map-name').textContent(), 'Frostline')
    assert.equal(await p.locator('#menu-error').isVisible(), false)
  }
  const guestUrl = host.info.urls.find(link => !link.includes('127.0.0.1')) || url
  if (!quick) console.log('Second client using', guestUrl === url ? 'loopback' : 'advertised LAN address')
  const invite = ridge ? '/?arena=ridge&mode=lan' : guestUrl === url ? '/?mode=lan' : '/'
  const right = !quick && await makePage(browser, guestUrl + invite, 'Pax')
  if (right) assert.equal(await right.page.locator('#mode-lan').getAttribute('aria-pressed'), 'true')
  await p.bringToFront()
  if (tram) await p.locator('#level').press('Home')
  await capture(p, 'lobby')
  await join(left, 'a', !quick)
  if (!quick) {
    assert.equal(left.game.awaitPartner, true)
    await p.locator('#await-partner').waitFor({ state:'visible' })
  }
  await p.waitForTimeout(500)
  assert.equal(await p.locator('#solo-ready').isVisible(), quick)
  if (quick) {
    const fit = await p.locator('#phase-note').evaluate(node => {
      const rect = node.getBoundingClientRect()
      return rect.y >= 0 && rect.x >= 0 && rect.bottom <= window.innerHeight && rect.right <= window.innerWidth
    })
    assert.ok(fit, 'Ready and the loadout recommendation must fit on screen')
  }
  await capture(p, 'ember')
  await p.keyboard.press('b')
  await p.locator('#buy').waitFor({ state: 'visible' })
  if (!quick) await checkShop(p)
  await capture(p, 'buy')
  if (quick) {
    await p.click('#buy-close')
    await p.keyboard.press('q')
  } else {
    await p.click('[data-buy=vector]')
    await waitFor(() => me(left).gun === 'vector')
    await p.click('[data-buy=armor]')
    await waitFor(() => me(left).armor === 100)
    await p.click('#buy-close')
  }
  await waitFor(() => me(left).gun === 'vector' && me(left).armor === 100)
  assert.equal(me(left).money,250)
  await p.waitForTimeout(500)
  await capture(p, 'vector')
  if (quick) {
    assert.ok(left.game.remaining > 3 && left.game.phase === 'buy')
    await p.keyboard.press('Enter')
    await waitFor(() => left.game.phase === 'live', 3)
    assert.equal(me(left).gun,'vector')
    assert.equal(me(left).armor,100)
    console.log('Solo ready started play immediately and kept the purchased kit')
  }
  if (runout) {
    for (const name of ['team-1','team-2','team-3','team-4','team-5','team-6']) {
      await p.waitForTimeout(205)
      await capture(p, name)
    }
  }
  if (!quick) {
    const originalSeat = left.id
    await p.evaluate(() => window.dropMatch())
    await waitFor(() => left.welcomes === 2)
    assert.equal(left.id,originalSeat)
    assert.equal(left.game.awaitPartner,true)
    assert.equal(me(left).gun,'vector')
    assert.equal(me(left).armor,100)
    assert.equal(me(left).money,250)
    console.log('Rejoined original seat after browser socket loss, equipment and money intact')
    await right.page.bringToFront()
    await join(right, coop ? 'a' : 'b', true)
    await waitFor(() => left.game.players.filter(p => !p.bot).length === 2)
    assert.equal(right.game.players.filter(p => !p.bot).length, 2)
    assert.equal(right.game.awaitPartner, false)
    assert.equal(left.game.awaitPartner, false)
    assert.notEqual(left.id, right.id)
    await right.page.keyboard.press('x')
    await waitFor(() => right.game.call?.site === 'B')
    assert.equal(right.game.call.by, 'Pax')
    if (coop) {
      await waitFor(() => left.game.call?.by === right.name)
      assert.equal(left.game.call.site, 'B')
    } else assert.equal(left.game.call, null)
    await capture(right.page, coop ? 'wing' : 'tide')
    await right.page.keyboard.down('Tab')
    await capture(right.page, 'scores')
    await right.page.keyboard.up('Tab')
    // Leave the LAN guest in the real match menu. It remains subscribed to all
    // server snapshots and keeps a live view behind the overlay at 15 Hz.
    if (!await right.page.locator('#pause').isVisible()) await right.page.keyboard.press('Escape')
    await right.page.locator('#pause').waitFor({ state: 'visible' })
    await p.bringToFront()
    if (await p.locator('#pause').isVisible()) await p.click('#resume')
    if (!await p.evaluate(() => !!document.pointerLockElement)) await p.mouse.click(640, 400)
    if (coop) {
      await waitFor(() => left.game.time - left.game.call.at > 2.12)
      await p.locator('#site-call').waitFor({ state:'visible' })
      assert.equal(await p.locator('#call-by').textContent(), right.name)
      await capture(p, 'shared-call')
    }
    await p.keyboard.press('z')
    await waitFor(() => left.game.call?.site === 'A')
    if (coop) {
      await waitFor(() => right.game.call?.by === left.name)
      assert.equal(right.game.call.site, 'A')
    } else assert.equal(right.game.call.site, 'B')
    await waitFor(() => left.game.phase === 'live', 35)
    const z = me(left).z
    await p.keyboard.down('w')
    if (tram) {
      // Approach diagonally once past the burning wagon. The concrete base
      // stops the player on the switch side of the street.
      await waitFor(() => me(left).z <= 13.35)
      await p.keyboard.down('a')
      await waitFor(() => me(left).x <= -2.85 || me(left).action === 'Move tram east')
      await p.keyboard.up('a')
      await waitFor(() => me(left).action === 'Move tram east')
      await p.keyboard.up('w')
      await p.keyboard.down('e')
      await waitFor(() => me(left).interact > .18)
      console.log('Panel approach',me(left).x,me(left).z,me(left).action)
      await capture(p, 'dispatch')
      await waitFor(() => left.game.tram.shift > 0 && right.game.tram.shift > 0)
      await p.keyboard.up('e')
      assert.equal(left.game.tram.activatedBy, left.id)
      assert.equal(right.game.tram.activatedBy, 0)
      await waitFor(() => left.game.tram.shift > 3)
      await capture(p, 'tram')
    } else {
      await waitFor(() => me(left).z < z - 2)
      await p.keyboard.up('w')
    }
    assert.ok(me(left).z < z - 2)
    await p.mouse.down()
    await p.waitForTimeout(270)
    await p.mouse.up()
    await waitFor(() => left.events.some(e => e.type === 'shot' && e.id === left.id))
    await p.keyboard.press('r')
    await waitFor(() => me(left).reload > 0)
    await capture(p, 'live')
    if (tram) {
      await waitFor(() => left.game.tram.shift === 12 && right.game.tram.shift === 12)
      await capture(p, 'crossing')
      console.log('Both clients verified Tram 17 moved from 0 to 12')
    }
    await waitFor(() => left.acknowledged && right.acknowledged)
    assert.equal(left.acknowledged.site, 'A')
    assert.equal(right.acknowledged.site, coop ? 'A' : 'B')
    if (coop) {
      assert.deepEqual(right.acknowledged, left.acknowledged)
      console.log('Both teammates saw each other’s calls and', left.acknowledged.ack, 'responded')
    } else console.log('Private calls acknowledged by', left.acknowledged.ack, 'and', right.acknowledged.ack)
    await waitFor(() => left.completed && right.completed, 150)
    assert.deepEqual(left.completed.score, right.completed.score)
    assert.equal(left.completed.reason, right.completed.reason)
    for (const client of [left, right]) {
      const report = client.completed.summary
      assert.ok(report && report.earned >= 1950)
      assert.ok(!client.completed.players.some(p => p.roundStats || p.summary))
    }
    await p.locator('#personal-result').waitFor({ state:'visible', timeout:4500 })
    assert.match(await p.locator('#personal-stats').innerText(), /damage.*CR/)
    await capture(p, 'round')
    console.log('Full round', left.completed.score, left.completed.reason, left.snapshots, right.snapshots)
    if (changeMatch) await switchArena(left, right)
  }
  assert.deepEqual(errors, [])
  console.log('Browser checks passed')
} catch (err) {
  for (const c of clients) {
    const m = me(c)
    console.error('Last state', c.name, c.game?.phase, m?.x, m?.z, m?.alive, m?.action, c.game?.tram?.shift, c.snapshots)
  }
  throw err
} finally {
  await browser?.close()
  await host.close()
}
