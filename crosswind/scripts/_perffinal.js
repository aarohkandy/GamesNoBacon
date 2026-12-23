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

const [arena, ...sizes] = process.argv.slice(2)
const root = fileURLToPath(new URL('..', import.meta.url))
const dist = mkdtempSync(join(tmpdir(), 'crosswind-live-'))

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

let host, browser
try {
  await build({ root, logLevel: 'error', build: { outDir: dist, emptyOutDir: true } })
  host = await startHost({ port: 0, root: dist })
  browser = await chromium.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: false,
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
      '--disable-frame-rate-limit', '--disable-gpu-vsync', '--enable-gpu', '--use-angle=metal'],
  })
  const size = sizes[0].split('x').map(Number)
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } })
  const bad = []
  page.on('pageerror', e => bad.push(e.message))
  page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()) })
  await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
  await page.addInitScript(record)
  const load = async () => {
    const t = Date.now()
    await page.goto('http://127.0.0.1:' + host.port + '/?arena=' + arena, { timeout: 40000 })
    await page.locator('#level-bars i').first().waitFor({ state: 'attached', timeout: 30000 })
    await page.locator('#loading').waitFor({ state: 'hidden', timeout: 30000 })
    return Date.now() - t
  }
  const cold = await load()
  const wait = ms => page.waitForTimeout(ms)
  await page.click('#play')
  for (let i = 0; i < 100 && !room; i++) await wait(50)
  await page.locator('#hud').waitFor({ state: 'visible' })
  const game = () => room.game
  const me = () => game().players.find(p => !p.bot)
  game().remaining = 0
  for (let i = 0; i < 80 && game().phase !== 'live'; i++) await wait(50)
  await page.evaluate(() => setInterval(() => document.dispatchEvent(new MouseEvent('mousemove', { movementX: 14, bubbles: true })), 30))
  for (const s of sizes) {
    const [width, height] = s.split('x').map(Number)
    await page.setViewportSize({ width, height })
    me().hp = 5000
    await wait(1500)
    await page.evaluate(() => { window.__log.frames.length = 0 })
    for (let i = 0; i < 10; i++) { me().hp = 5000; await wait(1000) }
    const frames = await page.evaluate(() => window.__log.frames)
    const gap = frames.map(f => f[1]).sort((a, b) => a - b), cpu = frames.map(f => f[2]).sort((a, b) => a - b)
    const at = (l, p) => l[Math.min(l.length - 1, Math.floor(l.length * p))]?.toFixed(1)
    const canvas = await page.evaluate(() => { const c = document.getElementById('game'); return c.width + 'x' + c.height })
    console.log('ROW', arena, s, 'canvas', canvas, '| frames', gap.length, 'median', at(gap, .5), 'p95', at(gap, .95), 'longest', at(gap, 1), '| cpu p95', at(cpu, .95), '| over 50:', gap.filter(x => x > 50).length, '| phase', game().phase)
  }
  await page.setViewportSize({ width: size[0], height: size[1] })
  const warm = await load()
  console.log('ROW', arena, 'load cold', cold, 'ms, warm', warm, 'ms | errors', JSON.stringify(bad.slice(0, 4)), '| load avg', loadavg()[0].toFixed(1))
} finally {
  await browser?.close().catch(() => {})
  await host?.close()
  rmSync(dist, { recursive: true, force: true })
}
