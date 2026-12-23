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
    const frame = [log.tag, start - last, cpu, drawn, null, sent, start]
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

let host, browser, page
try {
  await build({ root, logLevel: 'error', build: { outDir: dist, emptyOutDir: true, minify: false } })
  host = await startHost({ port: 0, root: dist })
  browser = await chromium.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: false,
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
      '--disable-frame-rate-limit', '--disable-gpu-vsync', '--enable-gpu', '--use-angle=metal'],
  })
  page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.on('pageerror', err => console.log('page error', err.message))
  await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
  await page.addInitScript(record)
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm', { timeout: 40000 })
  await page.locator('#level-bars i').first().waitFor({ state: 'attached', timeout: 30000 })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 30000 })
  const wait = ms => page.waitForTimeout(ms)
  await wait(500)
  await page.click('#play')
  for (let i = 0; i < 100 && !room; i++) await wait(50)
  await page.locator('#hud').waitFor({ state: 'visible' })
  const game = () => room.game
  const me = () => game().players.find(p => !p.bot)
  game().remaining = 0
  for (let i = 0; i < 80 && game().phase !== 'live'; i++) await wait(50)
  me().hp = 5000
  Object.assign(me(), { x: 0, z: 15 })
  await wait(3000)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Profiler.enable')
  await cdp.send('Profiler.setSamplingInterval', { interval: 250 })
  await cdp.send('Profiler.start')
  const sync = await page.evaluate(() => { window.__log.frames.length = 0; const t = performance.now(); function __syncMarker() { while (performance.now() - t < 40); } __syncMarker(); return t })
  // Turn all the way round (and on) while bots move, so the wide views are all in the sample.
  await page.evaluate(() => setInterval(() => document.dispatchEvent(new MouseEvent('mousemove', { movementX: 14, bubbles: true })), 30))
  for (let i = 0; i < 14; i++) { me().hp = 5000; await wait(1000) }
  const { profile } = await cdp.send('Profiler.stop')
  const frames = await page.evaluate(() => window.__log.frames)
  const byId = new Map(profile.nodes.map(n => [n.id, n])), parent = new Map()
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
  const name = n => n.callFrame.functionName + ' ' + n.callFrame.url.split('/').pop() + ':' + (n.callFrame.lineNumber + 1)
  let t = profile.startTime
  const samples = profile.samples.map((id, i) => ({ id, t: (t += profile.timeDeltas[i]) / 1000, d: Math.max(0, profile.timeDeltas[i + 1] ?? 0) / 1000 }))
  const first = samples.find(s => byId.get(s.id).callFrame.functionName === '__syncMarker')
  const shift = first.t - sync
  const slow = frames.filter(f => f[2] > 20), fast = frames.filter(f => f[2] <= 20)
  console.log('frames', frames.length, '| cpu over 20 ms', slow.length, '| gap over 20 ms', frames.filter(f => f[1] > 20).length)
  const table = (label, list) => {
    const self = new Map(), total = new Map(), callers = new Map()
    let sum = 0
    let i = 0
    for (const f of list) {
      const a = f[6] + shift, b = a + f[2]
      while (i < samples.length && samples[i].t < a) i++
      for (let k = i; k < samples.length && samples[k].t < b; k++) {
        const s = samples[k], n = byId.get(s.id), key = name(n)
        self.set(key, (self.get(key) ?? 0) + s.d); sum += s.d
        const seen = new Set()
        for (let id = s.id; id != null; id = parent.get(id)) { const k2 = name(byId.get(id)); if (!seen.has(k2)) total.set(k2, (total.get(k2) ?? 0) + s.d), seen.add(k2) }
        const up = byId.get(parent.get(s.id))
        if (up) { const c = callers.get(key) ?? new Map(); c.set(name(up), (c.get(name(up)) ?? 0) + s.d); callers.set(key, c) }
      }
    }
    const per = v => (v / Math.max(1, list.length)).toFixed(2)
    console.log('\n' + label, list.length, 'frames, sampled ms per frame', per(sum))
    for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log('  self', per(v), k, '<', [...(callers.get(k) ?? [])].sort((a, b) => b[1] - a[1]).slice(0, 2).map(c => c[0]).join(' | '))
    console.log('  garbage collector', per(self.get('(garbage collector) :0') ?? 0))
    for (const [k, v] of [...total].filter(([k]) => !k.startsWith('(')).sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log('  total', per(v), k)
  }
  table('SLOW (cpu > 20 ms)', slow)
  table('WIDE (over 300 draws)', frames.filter(f => f[3] > 300))
  const cpu = frames.map(f => f[2]).sort((a, b) => a - b)
  console.log('cpu median', cpu[cpu.length >> 1]?.toFixed(1), 'p95', cpu[Math.floor(cpu.length * .95)]?.toFixed(1))
  const calls = frames.map(f => f[3]).sort((a, b) => a - b); console.log('draws median', calls[calls.length >> 1], 'p95', calls[Math.floor(calls.length * .95)])
  const wide = frames.filter(f => f[3] > 300), wc = wide.map(f => f[2]).sort((a, b) => a - b), wg = wide.map(f => f[1]).sort((a, b) => a - b)
  console.log('wide', wide.length, 'cpu p50', wc[wc.length >> 1]?.toFixed(1), 'p95', wc[Math.floor(wc.length * .95)]?.toFixed(1), 'gap p95', wg[Math.floor(wg.length * .95)]?.toFixed(1))
  console.log('slow frames cpu/draws/uploads', JSON.stringify(slow.slice(0, 20).map(f => [+f[2].toFixed(1), f[3], f[5]])))
  console.log('mac load', loadavg()[0].toFixed(1), 'on', cpus().length)
} finally {
  await browser?.close().catch(() => {})
  await host?.close()
  rmSync(dist, { recursive: true, force: true })
}
