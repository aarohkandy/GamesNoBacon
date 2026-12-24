// Proof of the getting-ready page. Needs a built dist. On the M3:
//   M3_VSYNC=1 python3 kit/m3.py perf crosswind --timeout 600 -- node scripts/first-start.js
//   ... -- node scripts/first-start.js --edges     Skip, and one arena that fails
// A salted first start (no cache has seen these shaders), then on the same profile a browser restart
// for each of the ten places: load it, start its match, count shaders built and long frames in play.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { startHost } from '../server/host.js'
import { MATCHES, SAVE_KEY, newSave, matchOptions } from '../shared/campaign.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = join(root, '../../round2/leads/crosswind/ready')
mkdirSync(out, { recursive: true })

let room
const add = Set.prototype.add
Set.prototype.add = function (value) {
  if (value?.game?.players && value.clients) room = value
  return add.call(this, value)
}

const salt = 'uFresh' + Date.now().toString(36)
function probe(salt) {
  const log = window.__probe = { links: 0, ready: 0, page: false, worst: 0, over100: 0, playing: 0, long: [] }
  const proto = WebGL2RenderingContext.prototype
  const source = proto.shaderSource
  proto.shaderSource = function (shader, code) {
    return source.call(this, shader, code.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/,
      'uniform float ' + salt + ';\nvoid main() {\nif (' + salt + ' > 1e9) return;\n'))
  }
  const link = proto.linkProgram
  proto.linkProgram = function (program) { log.links++; return link.call(this, program) }
  let shown = false
  new MutationObserver(() => {
    log.page ||= !!document.getElementById('first-start')
    const screen = document.getElementById('loading')
    if (log.ready || !screen) return
    if (!screen.hidden) shown = true
    else if (shown) log.ready = performance.now()
  }).observe(document, { subtree: true, childList: true, attributes: true })
  let last = performance.now()
  // What ran in a long frame of play, and how far into the match it came.
  try {
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) if (log.playing && e.startTime > log.playing && e.duration > 100) {
        log.long.push(`at ${((e.startTime - log.playing) / 1000).toFixed(1)} s ${Math.round(e.duration)} ms: ` +
          (e.scripts || []).map(s => `${s.invoker} ${Math.round(s.duration)}ms ${(s.sourceURL || '').split('/').pop()}:${s.sourceCharPosition}`).join(', '))
      }
    }).observe({ type: 'long-animation-frame' })
  } catch { /* an older browser */ }
  requestAnimationFrame(function tick() {
    const now = performance.now()
    if (log.playing) {
      log.worst = Math.max(log.worst, now - last)
      if (now - last > 100) log.over100++
    }
    last = now
    requestAnimationFrame(tick)
  })
  HTMLCanvasElement.prototype.requestPointerLock = async () => {}
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => document.getElementById('game') })
}

const server = await startHost({ port: 4797, root: join(root, 'dist') })
const base = 'http://127.0.0.1:4797/'
const errors = []
const profiles = []
const profile = () => { const dir = mkdtempSync(join(tmpdir(), 'crosswind-first-')); profiles.push(dir); return dir }
async function browser(dir) {
  const context = await chromium.launchPersistentContext(dir, { viewport: { width: 1920, height: 1080 } })
  await context.addInitScript(probe, salt)
  const page = context.pages()[0] ?? await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname) })
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 200)) })
  return { context, page }
}
const loaded = page => page.waitForFunction(() => window.__probe?.ready, null, { timeout: 200000, polling: 250 })
const state = page => page.evaluate(() => ({ ...window.__probe, key: localStorage.getItem('crosswind.ready'), run: window.__ready }))

async function first() {
  const dir = profile()
  const { context, page } = await browser(dir)
  const t0 = Date.now()
  await page.goto(base + '?arena=storm&ready=1')
  await page.locator('#first-start').waitFor({ timeout: 30000 })
  const texts = []
  for (const at of [4, 30, 48]) {
    await page.waitForTimeout(at * 1000 - (Date.now() - t0))
    if (!await page.locator('#first-start').count()) break
    texts.push(await page.evaluate(() => document.querySelector('#first-start .fs-count')?.textContent))
    await page.screenshot({ path: join(out, `page-${at}s.jpg`), type: 'jpeg', quality: 85 })
  }
  await loaded(page)
  const s = await state(page)
  console.log('FIRST START, salted: page total', s.run?.seconds.toFixed(1), 's; title up after', (s.ready / 1000).toFixed(1), 's; key', s.key?.split('|').at(-1))
  for (const load of s.run?.loads ?? []) console.log('  ', load.url.split('?')[1].split('&')[0], load.seconds.toFixed(1), 's', load.ok ? 'ok' : 'MISSED ' + load.why, load.missed.join())
  console.log('   said at 4 s and 30 s:', texts.join(' | '))
  await page.waitForTimeout(1500)
  await page.screenshot({ path: join(out, 'title.jpg'), type: 'jpeg', quality: 80 })
  await context.close()
  return dir
}

function weekBefore(i) {
  let save = newSave()
  for (let j = 0; j < i; j++) save = { ...save, match: j + 1, won: [...save.won, true], maskByMap: { ...save.maskByMap, [MATCHES[j].map]: matchOptions(save).mask } }
  return { ...save, tutorial: 99 }
}

async function later(dir, { name, map, night }) {
  const { context, page } = await browser(dir)
  try {
    await page.goto(base + 'api/info')
    await page.evaluate(([key, save]) => localStorage.setItem(key, save), [SAVE_KEY, JSON.stringify(weekBefore(night ?? 0))])
    await page.goto(base + `?arena=${map}&ready=1`)
    await loaded(page)
    const at = await state(page)
    await page.waitForTimeout(700)
    room = null
    await page.evaluate(() => { window.__probe.links = 0; window.__probe.playing = performance.now() })
    if (night === null) await page.click('#play')
    else { await page.click('#campaign'); await page.click('dialog.campaign[open] button.go') }
    await page.locator('#hud').waitFor({ state: 'visible', timeout: 30000 })
    await page.waitForTimeout(3000)
    if (room) room.game.remaining = 0
    await page.waitForTimeout(1500)
    await page.mouse.move(960, 540)
    await page.mouse.down()
    await page.waitForTimeout(500)
    await page.mouse.up()
    await page.waitForTimeout(2500)
    const end = await state(page)
    console.log(`${name.padEnd(12)} ready ${(at.ready / 1000).toFixed(1)} s, page ${at.page ? 'SHOWN' : 'not shown'}; play: ${end.links} shaders built, worst frame ${Math.round(end.worst)} ms, ${end.over100} over 100 ms`)
    for (const line of end.long.slice(0, 4)) console.log('     ', line)
    return { ready: at.ready / 1000, page: at.page, links: end.links, over: end.over100 }
  } finally { await context.close() }
}

async function edges() {
  // Skip: the page goes and the arena loads as it used to.
  let { context, page } = await browser(profile())
  await page.goto(base + '?arena=cape&ready=1')
  await page.waitForTimeout(3000)
  await page.click('#first-start button')
  await loaded(page)
  let s = await state(page)
  console.log('SKIP: title up after', (s.ready / 1000).toFixed(1), 's; key', s.key?.split('|').at(-1), '; page left', await page.locator('#first-start, iframe').count())
  await page.reload()
  await loaded(page)
  console.log('   next start shows the page:', (await state(page)).page)
  await context.close()
  // One arena that never arrives: noted, and the page goes on.
  ;({ context, page } = await browser(profile()))
  await context.route(/arena=cape&prepare=/, route => route.fulfill({ status: 500, body: 'broken on purpose' }))
  await page.goto(base + '?arena=storm&ready=1')
  await page.waitForTimeout(3000)
  await page.screenshot({ path: join(out, 'edges-page.jpg'), type: 'jpeg', quality: 85 })
  await loaded(page)
  s = await state(page)
  console.log('FAILING ARENA: total', s.run?.seconds.toFixed(1), 's; key', s.key?.split('|').at(-1), '; loads', s.run?.loads.map(l => l.ok ? 'ok' : l.why).join(', '))
  await context.close()
}

try {
  if (process.argv.includes('--edges')) await edges()
  else {
    const dir = await first()
    const places = [['Blackwater', 'storm'], ['Cape Solis', 'cape'], ['Frostline', 'ridge']].map(([name, map]) => ({ name, map, night: null }))
    places.push(...MATCHES.map((m, night) => ({ name: m.day, map: m.map, night })))
    const rows = []
    for (const place of places) {
      try { rows.push(await later(dir, place)) } catch (err) { console.log(place.name, 'FAILED', err.message.split('\n')[0]); rows.push({ ready: 99, page: false, links: -1, over: -1 }) }
    }
    const bad = rows.filter(r => r.ready >= 10 || r.page || r.over)
    console.log(`AFTER A RESTART: ${rows.length} places, slowest ${Math.max(...rows.map(r => r.ready)).toFixed(1)} s, page shown ${rows.filter(r => r.page).length} times, shaders built in play ${rows.reduce((n, r) => n + r.links, 0)}, frames over 100 ms ${rows.reduce((n, r) => n + r.over, 0)}; ${bad.length ? 'NOT PASSED' : 'PASSED'}`)
    writeFileSync(join(out, 'rows.json'), JSON.stringify(rows))
    process.exitCode = bad.length ? 1 : 0
  }
} finally {
  if (errors.length) console.log('page messages:', [...new Set(errors)].slice(0, 12).join('\n  '))
  server.close?.()
  for (const dir of profiles) rmSync(dir, { recursive: true, force: true })
  setTimeout(() => process.exit(), 500)
}
