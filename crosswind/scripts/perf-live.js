// The speed gate: loading time and every frame of a live match, on all three maps, in one command.
//   node scripts/perf-live.js [--arena storm|cape|ridge] [--nights Thursday,Sunday|none] [--full] [--out DIR] [--vsync]
//                             [--cpu] [--warm] [--headed] [--overlay DIR]
//   M3_VSYNC=1 python3 round2/leads/crosswind/gate.py m3 perf crosswind --no-build --timeout 600 --out DIR -- node scripts/perf-live.js --out DIR
// --vsync (or M3_VSYNC=1) keeps the screen's 60 a second; without it the frame rate is uncapped and shows the headroom.
// --cpu samples the JavaScript and names, for loading and for every frame over the limit, what ran in it.
// --overlay DIR builds with the files in DIR (crosswind/client/x.js, kit/people/y.js) in place of the game's: a
// change can be measured before it is made.
// Real build, server and menu in Chrome at 1920x1080, medium quality, muted, no window unless --headed.
// Three campaign nights (opened from the title with an honest save), then the three quick maps. Each loads on
// shaders nothing has cached (--warm to allow the cache), then plays buy, shooting, a hit, a round change, a
// planted wire, death and spectating. --full plays the long match instead: every gun, the city's changes, the
// tram, the last round and a second match from the menu. It ends with one table: loading time and the worst
// frame of the first 15 s after it, of buying, of round changes and of death. Only the match server's state is
// nudged. Exit code 1 if a limit is broken.
import { build } from 'vite'
import { execSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { cpus, loadavg, tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { startHost } from '../server/host.js'
import { GEAR } from '../shared/gear.js'
import { CHANGES } from '../shared/changes.js'
import { sites as stormSites } from '../shared/storm.js'
import { sites as capeSites } from '../shared/cape.js'
import { sites as ridgeSites } from '../shared/ridge.js'
import { MATCHES, SAVE_KEY, newSave, matchOptions } from '../shared/campaign.js'

// Ready in 10 s; no frame over 100 ms after the start; 60 a second with headroom for a fanless M5:
// uncapped, 19 frames in 20 inside 16.7 ms and the middle one inside 13; with vsync, at most 1 frame in 20
// late, and the middle frame's script and graphics time each inside 13 ms.
const LIMIT = { loadS: 10, frameMs: 100, median: 13, p95: 16.7, late: .05 }
const sitesOf = { storm: stormSites, cape: capeSites, ridge: ridgeSites }

const arg = (name, or) => { const i = process.argv.indexOf(name); return i < 0 ? or : process.argv[i + 1] }
const flag = name => process.argv.includes(name)
const arenas = arg('--arena') ? [arg('--arena')] : ['storm', 'cape', 'ridge']
const full = flag('--full')
const nights = arg('--nights', arg('--arena') || full ? 'none' : 'all').split(',').filter(d => d !== 'none')
  .flatMap(d => d === 'all' ? ['Thursday', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Friday'] : d)
// The week as it stands on the evening of night i: every night before it won, by the game's own rules.
function weekBefore(i) {
  let save = newSave()
  for (let j = 0; j < i; j++) save = { ...save, match: j + 1, won: [...save.won, true], maskByMap: { ...save.maskByMap, [MATCHES[j].map]: matchOptions(save).mask } }
  return { ...save, tutorial: 99 }
}
const onNight = day => {
  const i = MATCHES.findIndex(m => m.day === day)
  if (i < 0) throw new Error('No night called ' + day)
  return { name: day, arena: MATCHES[i].map, night: i }
}
// The three heaviest nights and the quick maps first: a run cut short by its time limit has those.
const runs = [...nights.slice(0, 3).map(onNight), ...arenas.filter(a => a !== 'none').map(arena => ({ name: arena, arena, night: null })), ...nights.slice(3).map(onNight)]
const out = arg('--out')
const root = fileURLToPath(new URL('..', import.meta.url))
const dist = mkdtempSync(join(tmpdir(), 'crosswind-live-'))
const mac = process.platform === 'darwin'
const vsync = flag('--vsync') || !!process.env.M3_VSYNC, cpu = flag('--cpu')
const overlay = arg('--overlay'), games = dirname(join(root, '.'))
const swap = overlay && { name: 'overlay', enforce: 'pre', load(id) {
  const file = relative(games, id.split('?')[0])
  return !file.startsWith('..') && existsSync(join(overlay, file)) ? readFileSync(join(overlay, file), 'utf8') : null
} }
// A software renderer (the servers) proves the flow only; it is told to wait longer.
const slow = mac ? 1 : 10
// A server only proves the flow: its software graphics get a quarter of the picture so the run can end.
const WIDE = mac ? 1920 : 960, HIGH = mac ? 1080 : 540

const { SourceMapConsumer } = createRequire(import.meta.url)('source-map-js')

// The server keeps its rooms to itself; catch the one a match opens.
let room
const add = Set.prototype.add
Set.prototype.add = function (value) {
  if (value?.game?.players && value.clients) room = value
  return add.call(this, value)
}

function record(salt) {
  const log = window.__log = { frames: [], long: [], steps: [], links: 0, ready: 0, tag: 'menu', card: '' }
  let drawn = 0, sent = 0, previous = null, gl, timer, shown = false
  const waiting = []
  const proto = WebGL2RenderingContext.prototype
  if (salt) {
    const source = proto.shaderSource
    proto.shaderSource = function (shader, code) {
      return source.call(this, shader, code.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/,
        'uniform float ' + salt + ';\nvoid main() {\nif (' + salt + ' > 1e9) return;\n'))
    }
  }
  for (const name of ['texImage2D', 'texImage3D', 'texSubImage2D', 'texSubImage3D', 'compressedTexImage2D', 'bufferData']) {
    const real = proto[name]
    proto[name] = function (...args) { if (args.at(-1)?.byteLength !== 4096) sent++; return real.apply(this, args) }
  }
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const real = proto[name]
    proto[name] = function (...args) { drawn++; gl = this; return real.apply(this, args) }
  }
  const link = proto.linkProgram
  proto.linkProgram = function (program) { log.links++; return link.call(this, program) }
  // What the browser itself says ran in a long frame, message handlers included.
  try {
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) log.long.push({ at: e.startTime, ms: e.duration, scripts: (e.scripts || []).map(s =>
        `${s.invoker} ${Math.round(s.duration)}ms ${s.sourceFunctionName || ''}@${(s.sourceURL || '').split('/').pop()}:${s.sourceCharPosition}`) })
    }).observe({ type: 'long-animation-frame', buffered: true })
  } catch { /* an older browser: the frame's own numbers still say where to look */ }
  new MutationObserver(() => {
    if (log.ready) return
    const screen = document.getElementById('loading')
    if (screen && !screen.hidden) shown = true
    else if (shown) { log.ready = performance.now(); return }
    const step = document.getElementById('load-label')?.textContent.split('· ')[1]
    if (step && step !== log.steps.at(-1)?.[0]) log.steps.push([step, performance.now()])
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true })
  const next = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = run => next(time => {
    timer ??= gl?.getExtension('EXT_disjoint_timer_query_webgl2')
    while (waiting.length && gl.getQueryParameter(waiting[0][0], gl.QUERY_RESULT_AVAILABLE)) {
      const [query, frame] = waiting.shift()
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) frame.gpu = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6
      gl.deleteQuery(query)
    }
    drawn = sent = 0
    const query = timer && gl.createQuery()
    if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
    const start = performance.now()
    run(time)
    const cpu = performance.now() - start
    if (query) gl.endQuery(timer.TIME_ELAPSED_EXT)
    const frame = { tag: log.tag, at: start, cpu, draws: drawn, uploads: sent, gpu: null, gap: null }
    if (query) waiting.push([query, frame])
    if (!drawn) return
    if (!log.card) { const info = gl.getExtension('WEBGL_debug_renderer_info'); log.card = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) }
    // A frame lasts until the next one starts, so its own work is what the wait is charged to.
    if (previous) { previous.gap = start - previous.at; if (log.ready && previous.at > log.ready) log.frames.push(previous) }
    previous = frame
  })
  // No real capture of the pointer: the game is only told it has one.
  HTMLCanvasElement.prototype.requestPointerLock = async () => {}
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => document.getElementById('game') })
}

const pick = (list, q) => list.length ? list[Math.min(list.length - 1, Math.floor(list.length * q))] : 0
const one = x => x == null ? null : Math.round(x * 10) / 10
function stats(frames) {
  const gap = frames.map(f => f.gap).sort((a, b) => a - b)
  const sorted = key => frames.map(f => f[key]).filter(x => x != null).sort((a, b) => a - b)
  return { n: gap.length, median: one(pick(gap, .5)), p95: one(pick(gap, .95)), p99: one(pick(gap, .99)), max: one(gap.at(-1) ?? 0),
    cpu: one(pick(sorted('cpu'), .5)), gpu: one(pick(sorted('gpu'), .5)), draws: pick(sorted('draws'), .5) }
}

async function match(page, { arena, night }) {
  const long = full && night === null
  const wait = ms => page.waitForTimeout(ms * (slow > 1 ? 2 : 1))
  const tag = name => page.evaluate(name => { window.__log.tag = name }, name)
  const until = async (test, ms = 4000) => { for (const end = Date.now() + ms * slow; !test() && Date.now() < end;) await wait(50) }
  const g = () => room.game
  const me = () => g().players.find(p => !p.bot)
  const foes = () => g().players.filter(p => p.team !== me().team)
  const emit = o => g().events.push({ n: ++g().eventId, time: g().time, ...o })
  const turn = (dyaw, dpitch = 0) => page.evaluate(([x, y]) => { document.dispatchEvent(new MouseEvent('mousemove', { movementX: x, movementY: y })) }, [-dyaw / .00208, -dpitch / .00208])
  const lookAt = (x, z) => { const want = Math.atan2(-(x - me().x), -(z - me().z)), d = want - me().yaw; return turn(Math.atan2(Math.sin(d), Math.cos(d))) }
  const spin = async () => { for (let i = 0; i < 8; i++) { await turn(Math.PI / 4); await wait(150) } }
  const shoot = async () => { await page.mouse.move(WIDE / 2, HIGH / 2); await page.mouse.down(); await wait(300); await page.mouse.up(); await wait(150) }
  const give = id => { const gear = GEAR[id]; me().inventory[id] = { ammo: gear.mag, reserve: gear.reserve, bloom: 0 }; Object.assign(me(), { gun: id, ammo: gear.mag, reserve: gear.reserve, reload: 0, cooldown: 0 }) }
  const join = async label => {
    await tag(label)
    const old = room
    room = null
    // A night is taken up from the title, as a player does it: the match starts after the loading screen.
    if (night === null) await page.click('#play')
    else { await page.click('#campaign'); await page.click('dialog.campaign[open] button.go') }
    await until(() => room, 6000)
    room ??= old
    await page.locator('#hud').waitFor({ state: 'visible', timeout: 30000 * slow })
    await wait(800)
  }
  const live = async label => { await tag(label + ' start'); g().remaining = 0; await until(() => g().phase === 'live'); me().hp = 100000; await wait(1200) }
  const buy = async label => {
    await tag(label + ' first buy'); me().money = 12000; await wait(700)
    await tag('buy screen'); await page.keyboard.press('b'); await wait(900); await page.keyboard.press('b'); await wait(300)
  }
  const reset = async label => {
    await tag(label + ' end')
    for (const p of foes()) if (p.alive) { p.alive = false; p.hp = 0; p.eliminatedAt = g().time; emit({ type: 'death', id: p.id, by: me().id, team: p.team, cause: 'shot', head: false, dx: 0, dz: 1 }) }
    await until(() => g().phase !== 'live')
    await wait(2000)
    await tag(label + ' reset')
    g().remaining = 0
    await until(() => g().phase === 'buy' || g().phase === 'finished')
    await wait(1800)
  }
  const near = () => { // an enemy 5 m ahead
    const e = foes().find(p => p.alive), m = me()
    if (e) Object.assign(e, { x: m.x - Math.sin(m.yaw) * 5, y: m.y, z: m.z - Math.cos(m.yaw) * 5, hp: 100 })
    return e
  }

  await wait(1000)
  await join('join')
  const guns = Object.keys(GEAR).filter(id => g().gear.includes(id))
  await buy('r1')
  await live('r1')
  await tag('look around'); await spin()
  for (const id of long ? guns : guns.slice(0, 1)) { await tag('first shot ' + id); give(id); await wait(350); await shoot() }
  await tag('hit'); give(guns.find(i => GEAR[i].mag > 10) || guns[0])
  for (let i = 0; i < 3; i++) { near(); await shoot() }
  await tag('got hurt'); { const e = foes().find(p => p.alive); if (e) { me().hp = 60; emit({ type: 'hit', id: me().id, by: e.id, team: me().team, strength: .3, head: false, kill: false, dx: 0, dz: 1 }); await wait(600); me().hp = 100000 } }
  await tag('kill'); { const e = near(); if (e) { e.hp = 1; await shoot(); await shoot() } await wait(600) }
  for (const [i, c] of (long ? CHANGES[arena] : []).entries()) {
    const z = c.zone, t = c.trigger.shoot || c.trigger.hold
    await tag('go to ' + c.id)
    Object.assign(me(), { x: t.x + (t.x > 0 ? -5 : 5), z: t.z + 4, y: 0 }); await wait(500); await lookAt(t.x, t.z); await wait(700)
    await tag('change ' + c.id)
    const delay = c.kind === 'open' ? 12 : c.crush ? .5 : c.boxes ? 1.2 : 0
    g().city.mask |= 1 << i; g().city.hp[i] = 0
    if (delay) { g().city.pending |= 1 << i; g().city.due.push({ i, at: g().time + delay, by: me().id }) }
    emit({ type: 'change', id: c.id, by: me().id, team: me().team })
    await wait(2500)
    await lookAt((z.minX + z.maxX) / 2, (z.minZ + z.maxZ) / 2); await wait(500)
  }
  if (long && g().tram) {
    await tag('tram')
    Object.assign(me(), { x: -8, z: 14, y: 0 }); await wait(400); await lookAt(.1, .5); await wait(700); await tag('tram move')
    g().tram.activatedBy = me().id; g().tram.moving = true; emit({ type: 'tram', id: me().id }); await wait(6500)
  }
  await reset('r1')
  await buy('r2')
  await live('r2')
  await tag('r2 shooting'); give(guns[0]); await shoot(); await spin()
  await tag('wire planted')
  { const s = sitesOf[arena][0], m = me(), fuse = 40
    Object.assign(m, { x: s.x + 2, z: s.z + 2, y: 0 }); await wait(400); await lookAt(s.x, s.z); await wait(600)
    g().device = { x: s.x, z: s.z, site: s.id, remaining: fuse, total: fuse }; g().remaining = fuse
    emit({ type: 'link', id: m.id, site: s.id }); await wait(2500) }
  await tag('death')
  { const e = foes().find(p => p.alive); Object.assign(me(), { alive: false, hp: 0, eliminatedAt: g().time, killBy: e?.name })
    emit({ type: 'death', id: me().id, by: e?.id, team: me().team, cause: 'shot', head: false, dx: 0, dz: 1 }) }
  await wait(2500)
  await tag('spectate'); for (let i = 0; i < 4; i++) { await page.mouse.down(); await page.mouse.up(); await wait(600) }
  g().device = null
  await reset('r2')
  if (long) {
    g().score.a = g().wins - 1; g().score.b = g().wins - 1
    await live('last round'); await shoot(); await spin()
    await reset('last round')
    await wait(1500)
    await tag('leave to menu'); await page.evaluate(() => document.getElementById('leave').click()); await wait(2000)
    await join('second match')
    await live('second match'); await spin(); give(guns[0]); await shoot(); await wait(1500)
  }
  await tag('done'); await wait(300)
}

// The sampled JavaScript, on the page's own clock: what ran between two moments.
function reader(profile, syncedAt) {
  const nodes = new Map(profile.nodes.map(n => [n.id, n])), parent = new Map()
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
  const times = []
  let t = profile.startTime
  for (const d of profile.timeDeltas) times.push(t += d)
  const first = profile.samples.findIndex(id => nodes.get(id).callFrame.functionName === '__sync')
  const offset = first < 0 ? times[0] / 1000 : times[first] / 1000 - syncedAt
  const maps = {}, names = new Map()
  const label = id => {
    let s = names.get(id)
    if (s != null) return s
    const f = nodes.get(id).callFrame
    let at = ''
    if (f.url) {
      const file = f.url.split('/').pop().split('?')[0], map = join(dist, 'assets', file + '.map')
      if (existsSync(map)) {
        maps[file] ??= new SourceMapConsumer(JSON.parse(readFileSync(map, 'utf8')))
        const o = maps[file].originalPositionFor({ line: f.lineNumber + 1, column: Math.max(0, f.columnNumber) })
        if (o.source) at = o.source.replace(/^(\.\.\/)+/, '').replace(/.*node_modules\//, '').replace(/.*GamesNoBacon\//, '') + ':' + o.line
      }
      at ||= file + ':' + (f.lineNumber + 1)
    }
    names.set(id, s = (f.functionName || '(anon)') + (at ? ' ' + at : ''))
    return s
  }
  return (from, to, rows) => {
    const self = {}, incl = {}, paths = {}
    let total = 0
    for (let i = 0; i < profile.samples.length; i++) {
      const at = times[i] / 1000 - offset
      if (at < from || at > to) continue
      const id = profile.samples[i], ms = Math.max(0, profile.timeDeltas[i + 1] ?? 0) / 1000
      total += ms
      self[label(id)] = (self[label(id)] || 0) + ms
      const seen = new Set(), chain = []
      for (let n = id; n; n = parent.get(n)) { seen.add(label(n)); chain.push(label(n)) }
      for (const k of seen) incl[k] = (incl[k] || 0) + ms
      if (!/^\((idle|program)\)/.test(chain[0])) { const path = chain.slice(0, 8).join(' < '); paths[path] = (paths[path] || 0) + ms }
    }
    const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n)
    const list = o => o.map(([k, v]) => v.toFixed(0) + ' ' + k).join(' | ')
    return [
      `       sampled ${total.toFixed(0)} ms; self: ` + list(top(self, rows)),
      '       in: ' + list(top(incl, 400).filter(([k]) => / (crosswind|kit)\//.test(k)).slice(0, rows * 2)),
      ...top(paths, 3).filter(([, v]) => v > total * .08).map(([k, v]) => `       path ${v.toFixed(0)}: ${k}`)
    ]
  }
}

// Other automated browsers on the machine would share the graphics card with this run.
const others = () => {
  if (!mac) return 0
  const rows = execSync('ps -axo pid=,ppid=,command=').toString().split('\n').filter(l => /Google Chrome.*--remote-debugging-pipe/.test(l) && !/--type=/.test(l))
  return rows.filter(l => +l.trim().split(/\s+/)[1] !== process.pid).length
}

const report = [], failures = [], results = {}
const say = line => { console.log(line); report.push(line) }
const save = () => {
  if (!out) return
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'perf.txt'), report.join('\n') + '\n')
  writeFileSync(join(out, 'perf.json'), JSON.stringify(results))
}
let host, browser
try {
  await build({ root, logLevel: 'error', plugins: swap ? [swap] : [], build: { outDir: dist, emptyOutDir: true, ...(cpu ? { sourcemap: true, minify: false } : {}) } })
  host = await startHost({ port: 0, root: dist })
  browser = await chromium.launch({
    executablePath: mac ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined, headless: !flag('--headed'),
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--enable-gpu',
      ...(vsync ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync']),
      ...(mac ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
  })
  for (const run of runs) {
    const { name, arena, night } = run
    const load = loadavg()[0]
    const context = await browser.newContext({ viewport: { width: WIDE, height: HIGH }, deviceScaleFactor: 1 })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
    await page.addInitScript(record, flag('--warm') ? '' : 'uCold' + Date.now())
    if (night !== null) await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [SAVE_KEY, JSON.stringify(weekBefore(night))])
    let log, broke = '', ran = null
    const sampler = cpu && await context.newCDPSession(page)
    if (sampler) {
      await sampler.send('Profiler.enable')
      await sampler.send('Profiler.setSamplingInterval', { interval: 500 })
      await sampler.send('Profiler.start')
    }
    const beside = others()
    try {
      room = null
      await page.goto('http://127.0.0.1:' + host.port + '/?arena=' + arena + (night === null ? '' : '&mode=solo'), { timeout: 90000 * slow, waitUntil: 'commit' })
      await page.waitForFunction(() => window.__log?.ready, null, { timeout: 90000 * slow, polling: 100 })
      const atLoad = await page.evaluate(() => window.__log.links)
      await match(page, run).catch(err => { broke = err.message.split('\n')[0] })
      log = await page.evaluate(() => window.__log)
      log.linked = log.links - atLoad
    } catch (err) {
      broke = err.message.split('\n')[0]
      log = await page.evaluate(() => window.__log).catch(() => null)
    }
    if (sampler && log?.ready) {
      const synced = await page.evaluate(() => { function __sync() { const t = performance.now(); while (performance.now() - t < 20); return t } return __sync() })
      ran = reader((await sampler.send('Profiler.stop')).profile, synced)
    }
    await context.close()
    if (!log?.ready) { say(`== ${name}: did not load. ${broke} ${errors.join(' | ')}`); failures.push(name + ': did not load'); continue }
    const readyS = log.ready / 1000
    // The menu and the buy screen are held at 30 a second by the game itself: stalls count there, rates do not.
    const play = log.frames.filter(f => !['menu', 'buy screen', 'leave to menu'].includes(f.tag))
    const all = stats(play), wide = stats(play.filter(f => f.draws > 300))
    const stalls = log.frames.filter(f => f.gap > LIMIT.frameMs)
    say(`== ${name}: ready in ${readyS.toFixed(1)} s | load average ${load.toFixed(1)} -> ${loadavg()[0].toFixed(1)} on ${cpus().length} cores | shaders linked after loading ${log.linked}`)
    say(`   graphics: ${log.card} | ${vsync ? 'vsync on' : 'uncapped'} | other automated browsers on the machine: ${beside} at the start, ${others()} at the end`)
    say('   loading steps (s): ' + log.steps.map(([name, at], i) => `${name} ${(((log.steps[i + 1]?.[1] ?? log.ready) - at) / 1000).toFixed(1)}`).join(', ') + `; first step at ${((log.steps[0]?.[1] ?? 0) / 1000).toFixed(1)}`)
    if (ran) for (const line of ran(0, log.ready, 25)) say(line)
    say(`   play      median ${all.median}  p95 ${all.p95}  p99 ${all.p99}  max ${all.max} ms  (${all.n} frames, cpu ${all.cpu}, gpu ${all.gpu})`)
    say(`   wide view median ${wide.median}  p95 ${wide.p95}  p99 ${wide.p99}  max ${wide.max} ms  (${wide.n} frames over 300 draws, cpu ${wide.cpu}, gpu ${wide.gpu})`)
    say(`   frames over ${LIMIT.frameMs} ms after the start: ${stalls.length}`)
    for (const f of stalls) {
      const during = log.long.filter(l => l.at < f.at + f.gap && l.at + l.ms > f.at)
      say(`     +${((f.at - log.ready) / 1000).toFixed(1)}s [${f.tag}] ${f.gap.toFixed(0)} ms; in the frame: cpu ${f.cpu.toFixed(0)} ms, gpu ${one(f.gpu)} ms, ${f.draws} draws, ${f.uploads} uploads` +
        (during.length ? '; browser says: ' + during.flatMap(l => l.scripts.length ? l.scripts : [`${l.ms.toFixed(0)}ms, no script`]).slice(0, 4).join(' | ') : ''))
      if (ran) for (const line of ran(f.at, f.at + f.gap, 8)) say(line)
    }
    say('   moment                   frames median    p95    max')
    const byTag = {}
    for (const tagName of new Set(log.frames.map(f => f.tag))) {
      const s = byTag[tagName] = stats(log.frames.filter(f => f.tag === tagName))
      say(`   ${tagName.padEnd(24)} ${String(s.n).padStart(6)} ${String(s.median).padStart(6)} ${String(s.p95).padStart(6)} ${String(s.max).padStart(6)}`)
    }
    if (broke) { say('   the match did not run to its end: ' + broke); failures.push(name + ': ' + broke) }
    if (errors.length) { say('   page errors: ' + errors.join(' | ')); failures.push(name + ': page error') }
    if (readyS > LIMIT.loadS) failures.push(`${name}: ready in ${readyS.toFixed(1)} s, limit ${LIMIT.loadS}`)
    if (stalls.length) failures.push(`${name}: ${stalls.length} frames over ${LIMIT.frameMs} ms, worst ${Math.max(...stalls.map(f => f.gap)).toFixed(0)}`)
    const late = play.filter(f => f.gap > 20).length / (play.length || 1)
    say(`   frames later than 20 ms: ${(late * 100).toFixed(1)}%`)
    if (vsync) {
      if (late > LIMIT.late) failures.push(`${name}: ${(late * 100).toFixed(1)}% of frames late, limit ${LIMIT.late * 100}%`)
      if (all.cpu > LIMIT.median || all.gpu > LIMIT.median) failures.push(`${name}: middle frame takes ${all.cpu} ms of script, ${all.gpu} ms of graphics, limit ${LIMIT.median}`)
    } else {
      if (all.median > LIMIT.median) failures.push(`${name}: median ${all.median} ms, limit ${LIMIT.median}`)
      if (all.p95 > LIMIT.p95) failures.push(`${name}: p95 ${all.p95} ms, limit ${LIMIT.p95}`)
    }
    // The four moments the coordinator asks for, worst frame each.
    const worst = test => Math.round(Math.max(0, ...log.frames.filter(test).map(f => f.gap)))
    results[name] = { arena, night: night === null ? null : name, readyS, broke, first15: worst(f => f.at < log.ready + 15000),
      buy: worst(f => /first buy$|^buy screen$/.test(f.tag)), change: worst(f => /(end|reset)$/.test(f.tag)), death: worst(f => f.tag === 'death'),
      over: stalls.length, linked: log.linked, card: log.card, vsync, late, play: all, wide, stalls, moments: byTag }
    save()
  }
  say('\nworst frame, ms        ready s  first 15 s     buy  round change   death   frames over ' + LIMIT.frameMs)
  for (const [name, r] of Object.entries(results)) say(`${(name + ' (' + r.arena + ')').padEnd(22)} ${r.readyS.toFixed(1).padStart(7)} ${String(r.first15).padStart(11)} ${String(r.buy).padStart(7)} ${String(r.change).padStart(13)} ${String(r.death).padStart(7)} ${String(r.over).padStart(17)}${r.broke ? '   DID NOT FINISH: ' + r.broke : ''}`)
  if (!mac) say('SOFTWARE GRAPHICS: the times above say nothing about speed; only the Mac run counts.')
  say(failures.length ? 'FAIL\n  ' + failures.join('\n  ') : 'PASS: every limit held')
  process.exitCode = failures.length ? 1 : 0
} finally {
  await browser?.close().catch(() => {})
  await host?.close()
  rmSync(dist, { recursive: true, force: true })
  save()
}
