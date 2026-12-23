// A first start as the owner gets it, then the second, on the Mac.
//   python3 kit/slot.py perf node GamesNoBacon/crosswind/scripts/load-time.js [storm] [cape] [ridge]
// macOS keeps compiled shaders system-wide, so a new browser profile alone is not cold. Every map
// therefore gives its shaders a fresh unused uniform name: the first start misses every cache, the
// second, on the same profile, hits them. After the first start a match is played through its
// firsts (shot, tram, linked device, death), counting shaders linked and the longest frame.
import { build } from 'vite'
import { mkdtempSync, rmSync } from 'node:fs'
import { loadavg, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { startHost } from '../server/host.js'
import { RULES } from '../shared/game.js'

const asked = process.argv.filter(a => ['storm', 'cape', 'ridge'].includes(a))
const root = fileURLToPath(new URL('..', import.meta.url))
const dist = mkdtempSync(join(tmpdir(), 'crosswind-dist-'))
const mac = process.platform === 'darwin'

let room
const add = Set.prototype.add
Set.prototype.add = function (value) {
  if (value?.game?.players && value.clients) room = value
  return add.call(this, value)
}

function probe(salt) {
  HTMLCanvasElement.prototype.requestPointerLock = async () => {}
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => document.getElementById('game') })
  const log = window.__load = { compile: 0, upload: 0, programs: 0, stall: 0, done: 0, stages: [], links: [], worst: 0, over200: 0, tag: 'menu', at: '' }
  const proto = WebGL2RenderingContext.prototype
  const source = proto.shaderSource
  proto.shaderSource = function (shader, code) {
    return source.call(this, shader, code.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/,
      'uniform float ' + salt + ';\nvoid main() {\nif (' + salt + ' > 1e9) return;\n'))
  }
  const time = (bucket, names) => {
    for (const name of names) {
      const real = proto[name]
      proto[name] = function (...args) {
        const start = performance.now()
        const out = real.apply(this, args)
        if (!log.done) log[bucket] += performance.now() - start
        return out
      }
    }
  }
  const link = proto.linkProgram
  proto.linkProgram = function (program) {
    if (log.done) log.links.push(log.tag)
    else log.programs++
    return link.call(this, program)
  }
  time('compile', ['compileShader', 'linkProgram', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog',
    'getShaderInfoLog', 'getActiveUniform', 'getActiveAttrib', 'getUniformLocation', 'getAttribLocation'])
  time('upload', ['texImage2D', 'texImage3D', 'texSubImage2D', 'texSubImage3D', 'texStorage2D', 'texStorage3D',
    'compressedTexImage2D', 'generateMipmap', 'bufferData'])
  let last = performance.now()
  requestAnimationFrame(function tick() {
    const now = performance.now(), screen = document.getElementById('loading'), gap = now - last
    last = now
    if (!log.done) {
      // The longest the page could not repaint while the loading screen was up.
      if (gap > log.stall) log.stall = gap, log.stalled = log.stages.at(-1)?.[0]
      const doing = document.getElementById('load-label')?.textContent.split('· ')[1]
      if (doing && doing !== log.stages.at(-1)?.[0]) log.stages.push([doing, now])
      if (screen && !screen.hidden) log.shown ||= now
      else if (log.shown) log.done = now
    } else {
      if (gap > 200) log.over200++
      if (gap > log.worst) log.worst = gap, log.at = log.tag
    }
    requestAnimationFrame(tick)
  })
}

const s = x => (x / 1000).toFixed(1) + ' s'
const read = page => page.evaluate(() => {
  const files = performance.getEntriesByType('resource').filter(e => e.responseEnd < window.__load.done).sort((a, b) => a.responseEnd - b.responseEnd)
  return { ...window.__load, files: files.at(-1)?.responseEnd ?? 0, last: files.slice(-3).map(e => e.name.split('/').at(-1) + ' ' + (e.responseEnd / 1000).toFixed(1)) }
})

async function play(page, arena) {
  const { sites } = await import('../shared/' + arena + '.js')
  const wait = ms => page.waitForTimeout(ms)
  const tag = name => page.evaluate(name => { window.__load.tag = name }, name)
  await wait(500)
  room = null
  await tag('start of match')
  await page.click('#play')
  for (let i = 0; !room && i < 100; i++) await wait(50)
  await page.locator('#hud').waitFor({ state: 'visible' })
  const game = room.game, me = game.players.find(p => !p.bot)
  const say = event => game.events.push({ n: ++game.eventId, time: game.time, ...event })
  await wait(1000)
  game.remaining = 0
  for (let i = 0; game.phase !== 'live' && i < 100; i++) await wait(50)
  me.hp = 5000
  await wait(1000)
  await tag('first shot')
  await page.mouse.move(720, 405)
  await page.mouse.down()
  await wait(600)
  await page.mouse.up()
  await wait(900)
  if (game.tram) {
    await tag('first tram')
    Object.assign(game.tram, { activatedBy: me.id, moving: true })
    say({ type: 'tram', id: me.id })
    await wait(2000)
  }
  await tag('first device linked')
  const site = sites[0]
  Object.assign(me, { x: site.x + 2, z: site.z + 2 })
  game.device = { x: site.x, z: site.z, site: site.id, remaining: RULES.signal }
  game.remaining = RULES.signal
  say({ type: 'link', id: me.id, site: site.id })
  await wait(2000)
  await tag('first death')
  Object.assign(me, { alive: false, hp: 0, eliminatedAt: game.time, killBy: game.players.find(p => p.team !== me.team).name })
  await wait(2500)
}

async function start(arena, label, port, profile, salt) {
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: mac ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined, headless: !mac,
    viewport: { width: 1440, height: 810 },
    args: ['--mute-audio', ...(mac ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'])],
  })
  try {
    const page = await context.newPage()
    page.on('pageerror', err => console.log('page error', err.message))
    await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
    await page.addInitScript(probe, salt)
    await page.goto('http://127.0.0.1:' + port + '/?arena=' + arena, { timeout: 120000, waitUntil: 'commit' })
    await page.waitForFunction(() => window.__load?.done, null, { timeout: 120000, polling: 100 })
    const r = await read(page)
    console.log(arena, label.padEnd(5), 'total', s(r.done), '| last file at', s(r.files), '| waiting on shader calls', s(r.compile), 'for', r.programs,
      'programs | uploads', s(r.upload), '| longest freeze while loading', s(r.stall), 'during', r.stalled ?? 'the first build')
    if (label !== 'cold') return
    console.log('  stages from', r.stages.map(([name, at]) => name + ' ' + (at / 1000).toFixed(1)).join(', '), '| last files', r.last.join(', '))
    await play(page, arena)
    const after = await read(page)
    console.log(arena, 'in play: shaders linked', after.links.length, after.links.length ? [...new Set(after.links)].join(', ') : '',
      '| longest frame', Math.round(after.worst), 'ms at', after.at, '| frames over 200 ms', after.over200)
  } finally {
    await context.close()
  }
}

let host
try {
  await build({ root, logLevel: 'error', build: { outDir: dist, emptyOutDir: true } })
  host = await startHost({ port: 0, root: dist })
  for (const arena of asked.length ? asked : ['storm']) {
    const profile = mkdtempSync(join(tmpdir(), 'crosswind-profile-')), salt = 'uCold' + Date.now()
    try {
      await start(arena, 'cold', host.port, profile, salt)
      await start(arena, 'warm', host.port, profile, salt)
    } finally {
      rmSync(profile, { recursive: true, force: true })
    }
  }
  console.log('load average', loadavg()[0].toFixed(1))
} finally {
  await host?.close()
  rmSync(dist, { recursive: true, force: true })
}
