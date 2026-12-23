// A live match timed on the Mac: the real build, server and menu, with nothing injected into the game.
//   python3 kit/slot.py perf node GamesNoBacon/crosswind/scripts/perf-live.js [--arena cape|ridge]
// Menu, load, buy screen, first shot of every gun, death and spectating, two round resets.
// To fit a 60 s slot only the match server's state is nudged: phases end early, guns are
// handed over, and the death is dealt there.
import { build } from 'vite'
import { mkdtempSync, rmSync } from 'node:fs'
import { cpus, loadavg, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { startHost } from '../server/host.js'
import { GEAR } from '../shared/gear.js'

const at = process.argv.indexOf('--arena')
const arena = at < 0 ? 'storm' : process.argv[at + 1]
const root = fileURLToPath(new URL('..', import.meta.url))
const dist = mkdtempSync(join(tmpdir(), 'crosswind-live-'))
const began = Date.now(), loads = [loadavg()[0]]

// The server keeps its rooms to itself; catch the one this match opens.
let room
const add = Set.prototype.add
Set.prototype.add = function (value) {
  if (value?.game?.players && value.clients) room = value
  return add.call(this, value)
}

function record() {
  const log = window.__log = { frames: [], links: 0, tag: 'menu' }
  let drawn = 0, sent = 0, last = 0, gl, timer
  const waiting = []
  const proto = WebGL2RenderingContext.prototype
  for (const name of ['texImage2D', 'texImage3D', 'texSubImage2D', 'texSubImage3D', 'bufferData']) {
    const real = proto[name]
    proto[name] = function (...args) { if (args.at(-1)?.byteLength !== 4096) sent++; return real.apply(this, args) }
  }
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const real = proto[name]
    proto[name] = function (...args) { drawn++; gl = this; return real.apply(this, args) }
  }
  const link = proto.linkProgram
  proto.linkProgram = function (program) { log.links++; return link.call(this, program) }
  const next = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = run => next(time => {
    timer ??= gl?.getExtension('EXT_disjoint_timer_query_webgl2')
    while (waiting.length && gl.getQueryParameter(waiting[0][0], gl.QUERY_RESULT_AVAILABLE)) {
      const [query, frame] = waiting.shift()
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) frame[4] = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6
      gl.deleteQuery(query)
    }
    drawn = sent = 0
    const query = timer && gl.createQuery()
    if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
    const start = performance.now()
    run(time)
    const cpu = performance.now() - start
    if (query) gl.endQuery(timer.TIME_ELAPSED_EXT)
    const frame = [log.tag, start - last, cpu, drawn, null, sent]
    if (query) waiting.push([query, frame])
    if (!drawn) return
    if (last) log.frames.push(frame)
    last = start
  })
  // No real capture of the owner's pointer: the game is only told it has one.
  HTMLCanvasElement.prototype.requestPointerLock = async () => {}
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => document.getElementById('game') })
}

const pick = (list, q) => list.length ? list[Math.min(list.length - 1, Math.floor(list.length * q))] : 0
const one = x => Math.round(x * 10) / 10
function summary(frames) {
  const gap = frames.map(f => f[1]).sort((a, b) => a - b), cpu = frames.map(f => f[2]).sort((a, b) => a - b)
  const calls = frames.map(f => f[3]).sort((a, b) => a - b)
  const gpu = frames.map(f => f[4]).filter(x => x != null).sort((a, b) => a - b)
  return { n: gap.length, median: one(pick(gap, .5)), p95: one(pick(gap, .95)), max: one(gap.at(-1) ?? 0),
    over50: gap.filter(x => x > 50).length, cpu: one(pick(cpu, .5)), cpuP95: one(pick(cpu, .95)),
    gpu: one(pick(gpu, .5)), gpuP95: one(pick(gpu, .95)), calls: pick(calls, .5), callsP95: pick(calls, .95) }
}

let host, browser, page, linksAtLoad, loadMs, reported = false
async function report(note) {
  if (reported) return
  reported = true
  const log = await page.evaluate(() => window.__log)
  const tags = [...new Set(log.frames.map(f => f[0]))]
  // Menu and buy screens are throttled by the game itself, so they are left out of the total.
  const play = log.frames.filter(f => f[0] !== 'menu' && f[0] !== 'buy screen')
  console.log('arena', arena, note)
  console.log('load ms', loadMs, '| shaders compiled after loading', log.links - linksAtLoad)
  console.log('play frames', JSON.stringify(summary(play)))
  console.log('wide views (over 300 draws)', JSON.stringify(summary(play.filter(f => f[3] > 300))))
  // CPU near the gap means the frame's own work; far below it, the pause came from outside the frame.
  console.log('worst [when, frame ms, cpu ms, draws, gpu ms, uploads]', JSON.stringify([...play].sort((a, b) => b[1] - a[1]).slice(0, 4).map(f => [f[0], one(f[1]), one(f[2]), f[3], f[4] && one(f[4]), f[5]])))
  for (const tag of tags) console.log('  ' + tag.padEnd(18), JSON.stringify(summary(log.frames.filter(f => f[0] === tag))))
  loads.push(loadavg()[0])
  console.log('mac load average', loads.map(one).join(' -> '), 'on', cpus().length, 'cores')
}

try {
  await build({ root, logLevel: 'error', build: { outDir: dist, emptyOutDir: true } })
  host = await startHost({ port: 0, root: dist })
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  browser = await chromium.launch({
    executablePath: process.platform === 'darwin' ? chrome : undefined, headless: process.platform !== 'darwin',
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
      '--disable-frame-rate-limit', '--disable-gpu-vsync', '--enable-gpu', '--use-angle=metal'],
  })
  page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.on('pageerror', err => console.log('page error', err.message))
  await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
  await page.addInitScript(record)
  const asked = Date.now()
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=' + arena, { timeout: 40000 })
  await page.locator('#level-bars i').first().waitFor({ state: 'attached', timeout: 30000 })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 30000 })
  loadMs = Date.now() - asked
  linksAtLoad = await page.evaluate(() => window.__log.links)
  loads.push(loadavg()[0])
  // Whatever is measured by 50 s is reported, since the slot ends at 60.
  const watchdog = setTimeout(() => report('(cut short by the clock)').then(() => process.exit(0)), 50000 - (Date.now() - began))

  const wait = ms => page.waitForTimeout(ms)
  const tag = name => page.evaluate(name => { window.__log.tag = name }, name)
  const until = async (test, ms = 4000) => { for (const end = Date.now() + ms; !test() && Date.now() < end;) await wait(50) }
  await wait(1000)
  await page.click('#play')
  await until(() => room, 8000)
  await page.locator('#hud').waitFor({ state: 'visible' })
  const game = () => room.game
  const me = () => game().players.find(p => !p.bot)
  const shoot = async () => {
    await page.mouse.move(720, 405)
    await page.mouse.down()
    await wait(300)
    await page.mouse.up()
    await wait(150)
  }
  async function round(label, guns) {
    await tag(label + ' buy')
    me().money = 12000
    await wait(600)
    await tag('buy screen')
    await page.keyboard.press('b')
    await wait(800)
    await page.keyboard.press('b')
    await tag(label + ' start')
    game().remaining = 0
    await until(() => game().phase === 'live')
    await wait(1200)
    await tag(label + ' shooting')
    me().hp = 5000
    for (const id of guns) {
      const gear = GEAR[id]
      me().inventory[id] = { ammo: gear.mag, reserve: gear.reserve, bloom: 0 }
      Object.assign(me(), { gun: id, ammo: gear.mag, reserve: gear.reserve, reload: 0, cooldown: 0 })
      await wait(250)
      await shoot()
    }
    await tag(label + ' fight')
    await wait(2500)
  }
  async function reset(label) {
    await tag(label + ' end')
    for (const p of game().players) if (p.team === 'b') p.alive = false
    await until(() => game().phase === 'end')
    await wait(2000)
    await tag(label + ' reset')
    game().remaining = 0
    await until(() => game().phase === 'buy')
    await wait(1200)
  }
  const guns = Object.keys(GEAR).filter(id => game().gear.includes(id))
  await round('round 1', guns)
  await tag('death + spectate')
  Object.assign(me(), { alive: false, hp: 0, eliminatedAt: game().time, killBy: game().players.find(p => p.team === 'b').name })
  await wait(2500)
  await page.mouse.down()
  await page.mouse.up()
  await wait(1500)
  await reset('round 1')
  await round('round 2', guns.slice(0, 2))
  await reset('round 2')
  clearTimeout(watchdog)
  await report('(' + guns.length + ' guns, ' + (game().round - 1) + ' round resets)')
} finally {
  await browser?.close().catch(() => {})
  await host?.close()
  rmSync(dist, { recursive: true, force: true })
}
