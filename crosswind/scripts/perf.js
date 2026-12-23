// Frame time on Blackwater, Medium, 1440x810, in a real fight (the simulation runs until player 0 meets an enemy).
//   Mac timing (quiet minute, uncapped):  python3 kit/slot.py perf node GamesNoBacon/crosswind/scripts/perf.js
//   Counts on the server (no timing):     python3 kit/farm.py run crosswind -- node scripts/perf.js --counts
//   No shader compiles in two rounds:     python3 kit/farm.py run crosswind -- node scripts/perf.js --rounds
// Options: --frames N (counts, default 300)  --no-changes (leave the city as it is)  --out file.json  --shots dir
import { build } from 'vite'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, loadavg, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startHost } from '../server/host.js'
import { chromium } from 'playwright'

const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name)
  return i < 0 ? fallback : process.argv[i + 1]
}
const rounds = process.argv.includes('--rounds')
const counting = rounds || process.argv.includes('--counts')
const changing = !process.argv.includes('--no-changes')
const frames = Number(arg('frames', 300))
const shots = arg('shots', '')
const root = fileURLToPath(new URL('..', import.meta.url))
const dist = mkdtempSync(join(tmpdir(), 'crosswind-perf-'))

// Added to client/main.js: drive the real renderer, HUD and sound from a local simulation.
const inspection = `
  import { createGame as demoGame, step as demoStep } from '../shared/game.js'
  import { visible as demoSees } from '../shared/physics.js'
  let demo, demoSeen = 0, demoHUD = 0
  const feed = () => { const fresh = demo.events.filter(e => e.n > demoSeen); demoSeen = demo.eventId; snapshot({ ...demo, events: fresh }) }
  const near = () => {
    const me = demo.players[0]
    return Math.min(99, ...demo.players.filter(p => p.alive && p.team !== me.team && demoSees(me.x, me.z, p.x, p.z, me.y + 1.5, p.y + 1.4))
      .map(p => Math.hypot(p.x - me.x, p.z - me.z)))
  }
  window.demoStart = range => {
    for (let seed = 1; seed < 90; seed++) {
      demo = demoGame({ map: mapId, seed, level: 4, money: 6000 })
      demo.players[0].bot = true
      for (let i = 0; i < 2400 && demo.players[0].alive; i++) {
        demoStep(demo, new Map(), 1/30)
        if (demo.phase === 'live' && demo.players[0].alive && near() < range && demo.remaining > 40 && demo.players[0].hp > 70) {
          window.holdInspection = true
          audio.unlock().catch(() => {})
          demoSeen = demo.eventId
          welcome(demo, demo.players[0].id, false)
          return { seed, step: i }
        }
      }
    }
  }
  window.demoChange = bit => {
    if (bit < 0) { if (demo.tram) Object.assign(demo.tram, { activatedBy: -1, moving: true }) }
    else if (demo.city) demo.city.mask |= 1 << bit
  }
  // Play on without drawing, then draw one frame.
  window.demoSkip = steps => {
    for (let i = 0; i < steps; i++) { demoStep(demo, new Map(), 1/30); feed() }
    window.demoLive(1/30)
    return { round: demo.round, phase: demo.phase, alive: player.alive }
  }
  window.demoCut = seconds => { if (demo.phase === 'live' && demo.remaining > seconds) demo.remaining = seconds }
  window.demoLive = dt => {
    // The match server is its own process in real play: its time is taken off the browser's.
    const began = performance.now()
    demoStep(demo, new Map(), dt)
    window.__sim = performance.now() - began
    feed()
    const view = player.alive ? demo.players[0] : listener(demo)
    renderer.draw(demo, view, dt, { x: 0, y: 0 })
    hitfx.update(view.yaw)
    if ((demoHUD += dt) > .032) { demoHUD = 0; radar(demo, view) }
    audio.update({ ...renderer.weather, phase: demo.phase, speed: Math.hypot(view.vx, view.vz), ear: view, alive: view.alive, grounded: view.grounded, time: demo.time, remaining: demo.remaining }, dt)
    footsteps(demo, view, dt)
  }
`

// Which pass is drawing, and (counts only) every GL and audio call that costs a frame.
function instrument(counting) {
  const tally = window.__tally = { pass: 'load', draws: {}, tris: {}, shadows: 0, mirrors: 0 }
  const bump = (key, n = 1) => { tally[key] = (tally[key] ?? 0) + n }
  window.__hook = ({ renderer, camera, hands }) => {
    const direct = renderer.renderBufferDirect
    renderer.renderBufferDirect = function (eye, scene, geometry, material, object, group) {
      if (tally.objects) {
        let name = object.name
        for (let o = object.parent; o && !name; o = o.parent) name = o.name
        const n = (geometry.index?.count ?? geometry.attributes.position.count) / 3 * (object.isInstancedMesh ? object.count : geometry.instanceCount < 1e9 ? geometry.instanceCount : 1)
        const key = tally.pass + ' | ' + (name || material.type) + (object.isSkinnedMesh ? ' (skinned)' : '')
        const row = tally.objects[key] ??= [0, 0]
        row[0]++
        row[1] += Math.round(Math.min(n, geometry.drawRange.count / 3))
      }
      const compiled = renderer.info.programs.length
      direct.call(this, eye, scene, geometry, material, object, group)
      if (renderer.info.programs.length > compiled) {
        const where = []
        for (let o = object; o && where.length < 4; o = o.parent) where.push(o.name || o.type)
        ;(tally.born ??= []).push([tally.pass, material.type, material.name, where.join(' < '), !!object.isSkinnedMesh, !!object.isInstancedMesh, object.receiveShadow].join(' | '))
      }
      // A material that changes shader between draws makes three re-derive it every frame.
      const program = renderer.properties.get(material).currentProgram
      if (program && material.__program !== program.id) {
        if (material.__program !== undefined) {
          tally.switches = (tally.switches ?? 0) + 1
          if (tally.objects) (tally.switched ??= {})[(material.name || object.name || object.parent?.name || material.type) + ' ' + tally.pass] = 1
        }
        material.__program = program.id
      }
    }
    const render = renderer.render
    renderer.render = function (scene, eye) {
      const was = tally.pass
      tally.pass = eye.name === 'Blackwater reflected view' ? 'mirror' : eye === camera ? 'scene' : eye === hands ? 'hands' : 'post'
      if (tally.pass === 'mirror') tally.mirrors++
      render.call(this, scene, eye)
      tally.pass = was
    }
    const shadow = renderer.shadowMap.render
    renderer.shadowMap.render = function (lights, scene, eye) {
      const was = tally.pass, map = renderer.shadowMap
      if (lights.length && (map.autoUpdate || map.needsUpdate)) tally.shadows++
      tally.pass = 'shadow'
      shadow.call(this, lights, scene, eye)
      tally.pass = was
    }
  }
  if (!counting) return
  const gl = WebGL2RenderingContext.prototype
  const wrap = (proto, name, note) => {
    const real = proto[name]
    proto[name] = function (...args) {
      note(args)
      return real.apply(this, args)
    }
  }
  const draw = (mode, count, instances = 1) => {
    tally.draws[tally.pass] = (tally.draws[tally.pass] ?? 0) + 1
    if (mode === 4) tally.tris[tally.pass] = (tally.tris[tally.pass] ?? 0) + count / 3 * instances
  }
  wrap(gl, 'drawArrays', a => draw(a[0], a[2]))
  wrap(gl, 'drawElements', a => draw(a[0], a[1]))
  wrap(gl, 'drawArraysInstanced', a => draw(a[0], a[2], a[3]))
  wrap(gl, 'drawElementsInstanced', a => draw(a[0], a[1], a[4]))
  wrap(gl, 'linkProgram', () => bump('linked'))
  wrap(gl, 'texStorage2D', () => bump('texAlloc'))
  wrap(gl, 'texStorage3D', () => bump('texAlloc'))
  for (const name of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'compressedTexSubImage2D']) wrap(gl, name, a => {
    const source = a.find(v => v && typeof v === 'object' && (v.width || v.byteLength))
    if (!source) return
    bump('texUploads')
    const bytes = source.byteLength ?? source.width * source.height * 4
    bump('texBytes', bytes)
    if (tally.sizes) { const key = tally.pass + ' ' + (source.byteLength ? source.byteLength + 'B' : source.width + 'x' + source.height); tally.sizes[key] = (tally.sizes[key] ?? 0) + 1 }
  })
  wrap(gl, 'generateMipmap', () => bump('mipmaps'))
  wrap(gl, 'bufferData', a => { bump('bufferData'); bump('bufferBytes', typeof a[1] === 'number' ? a[1] : a[1]?.byteLength ?? 0) })
  wrap(gl, 'bufferSubData', a => bump('bufferBytes', a[4] ? a[4] * a[2].BYTES_PER_ELEMENT : a[2].byteLength))
  const audio = BaseAudioContext.prototype
  wrap(audio, 'createBuffer', a => { bump('audioBuffers'); bump('audioSamples', a[0] * a[1]) })
  wrap(audio, 'decodeAudioData', () => bump('audioDecodes'))
}

// Visible lights in the world + in the first-person rig: any change recompiles every material.
function lights({ scene, overlay }) {
  const count = root => {
    let n = 0
    const walk = o => {
      if (!o.visible) return
      if (o.isLight) n++
      for (const child of o.children) walk(child)
    }
    walk(root)
    return n
  }
  return count(scene) + '+' + count(overlay)
}

const at = (list, q) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))]
const spread = list => ({ median: at(list, .5), p95: at(list, .95), max: at(list, 1) })

let browser, host
try {
  await build({ root, logLevel: 'error', build: { outDir: dist, emptyOutDir: true, minify: false }, plugins: [{
    name: 'perf', enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/client/main.js')) {
        const frame = 'function frame(now) {\n  requestAnimationFrame(frame)'
        if (!code.includes(frame)) throw new Error('perf: no render loop in main.js')
        return code.replace(frame, frame + '\n  if (window.holdInspection) return') + inspection
      }
      if (id.endsWith('/client/render.js')) {
        const end = /\n {2}return \{\n {4}draw, shot, settings/
        if (!end.test(code)) throw new Error('perf: no renderer return in render.js')
        return code.replace(end, m => '\n  window.__r = { renderer, scene, overlay, camera, hands, key }\n  window.__hook?.(window.__r)' + m)
      }
    }
  }] })
  host = await startHost({ port: 0, root: dist })
  const mac = process.platform === 'darwin'
  browser = await chromium.launch({
    executablePath: mac ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined,
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
      ...(mac ? ['--enable-gpu', '--use-angle=metal', '--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])]
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.setDefaultTimeout(900000)
  page.on('pageerror', e => console.error('pageerror', e.message))
  page.on('console', m => { if (m.type() === 'error') console.error(m.text()) })
  await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
  await page.addInitScript(instrument, counting)
  const began = Date.now()
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm', { timeout: 600000 })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 900000 })
  const loadMs = Date.now() - began
  await page.addStyleTag({ content: '#toast{display:none!important}' })
  // A few menu frames first, as a player would see before pressing play.
  await page.waitForTimeout(500)
  // Everything from here on is "after the match starts".
  const programsAtLoad = await page.evaluate(() => {
    const t = window.__tally
    for (const k in t) if (typeof t[k] === 'number') t[k] = 0
    t.draws = {}; t.tris = {}
    return window.__r.renderer.info.programs.map(p => p.cacheKey)
  })
  const start = await page.evaluate(() => window.demoStart(11))
  if (!start) throw new Error('perf: no fight found')
  const changeAt = changing ? new Map([[.2, -1], [.35, 0], [.5, 1], [.65, 2], [.8, 3]]) : new Map()

  if (rounds) {
    let state = { round: 1, phase: 'live' }, drawn = 0, deaths = 0, began = 0, round = 0
    for (; drawn < 500 && state.round < 3; drawn++) {
      state = await page.evaluate(() => window.demoSkip(29))
      if (!state.alive) deaths++
      if (state.round !== round) { round = state.round; began = drawn }
      // Half way through the first round everything the city can lose is lost, so round two starts broken.
      if (drawn === 8) for (const [, bit] of changeAt) await page.evaluate(bit => window.demoChange(bit), bit)
      if (drawn - began === 30) await page.evaluate(() => window.demoCut(3))
      if (drawn % 25 === 0) console.error('frame', drawn, JSON.stringify(state))
    }
    const end = await page.evaluate(() => ({ programs: window.__r.renderer.info.programs.length, born: window.__tally.born ?? [] }))
    console.log(JSON.stringify({ roundsFinished: state.round - 1, framesDrawn: drawn, framesDead: deaths,
      programsAfterLoading: programsAtLoad.length, programsAtEnd: end.programs, born: end.born }, null, 1))
  } else if (!counting) {
    const result = await page.evaluate(changes => new Promise(done => {
      const all = [], kinds = {}, cpu = [], gpu = [], waiting = []
      const gl = window.__r.renderer.getContext()
      const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
      const collect = () => {
        while (waiting.length && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
          const query = waiting.shift()
          if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6)
          gl.deleteQuery(query)
        }
      }
      let last = 0, kind = '', elapsed = 0, next = 0
      const loop = now => {
        if (last) {
          all.push(now - last)
          ;(kinds[kind] ??= []).push(now - last)
          elapsed += now - last
        }
        const dt = last ? Math.min(.05, Math.max(.001, (now - last) / 1000)) : 1 / 60
        last = now
        while (next < changes.length && elapsed / 12000 >= changes[next][0]) window.demoChange(changes[next++][1])
        const t = window.__tally, shadows = t.shadows, mirrors = t.mirrors
        let query
        if (timer) {
          collect()
          query = gl.createQuery()
          gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
        }
        const before = performance.now()
        window.demoLive(dt)
        cpu.push(performance.now() - before - window.__sim)
        if (query) {
          gl.endQuery(timer.TIME_ELAPSED_EXT)
          waiting.push(query)
        }
        kind = (t.shadows > shadows ? 'shadow' : '') + (t.mirrors > mirrors ? '+mirror' : '') || 'plain'
        if (elapsed < 12000) requestAnimationFrame(loop)
        else done({ all, kinds, cpu, gpu })
      }
      requestAnimationFrame(loop)
    }), [...changeAt])
    const round = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toFixed(1)]))
    console.log('load ms', loadMs)
    console.log('frame ms', JSON.stringify({ n: result.all.length, ...round(spread(result.all)),
      over16: result.all.filter(x => x > 16.6).length, over50: result.all.filter(x => x > 50).length }))
    // Other work on the Mac stretches the slow frames: a reading is only as good as this is low.
    console.log('mac load average (1 min)', loadavg()[0].toFixed(1), 'of', cpus().length, 'cores')
    console.log('cpu ms (browser only)', JSON.stringify(round(spread(result.cpu))))
    console.log('gpu ms', result.gpu.length ? JSON.stringify(round(spread(result.gpu))) : 'no GPU timer in this browser')
    for (const [kind, list] of Object.entries(result.kinds)) console.log(' ', kind.padEnd(14), JSON.stringify({ n: list.length, ...round(spread(list)) }))
  } else {
    await page.evaluate('window.__lights = ' + lights.toString())
    const cdp = await page.context().newCDPSession(page)
    const log = []
    await cdp.send('HeapProfiler.enable')
    const marks = new Map([...changeAt].map(([f, bit]) => [Math.round(f * frames), bit]))
    const detail = frames - 9
    let objects, sizes
    for (let i = 0; i < frames; i++) {
      const bit = marks.get(i)
      // Steady-state garbage only: compiling and first-sight uploads are counted apart.
      if (i === 8) await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
      if (i === detail) await page.evaluate(() => { const t = window.__tally; t.objects = {}; t.sizes = {} })
      if (i === frames - 1) [objects, sizes] = await page.evaluate(() => { const t = window.__tally, out = [t.objects, t.sizes]; t.objects = t.sizes = null; return out })
      log.push(await page.evaluate(bit => {
        const t = window.__tally
        const before = JSON.parse(JSON.stringify(t)), programs = window.__r.renderer.info.programs.length
        if (bit != null) window.demoChange(bit)
        window.demoLive(.01)
        const out = { draws: {}, tris: {}, lights: window.__lights(window.__r), programs: window.__r.renderer.info.programs.length - programs }
        for (const k in t) if (typeof t[k] === 'number') out[k] = t[k] - (before[k] ?? 0)
        for (const key of ['draws', 'tris']) for (const k in t[key]) out[key][k] = t[key][k] - (before[key][k] ?? 0)
        return out
      }, bit ?? null))
      if (shots && (i === 2 || i === frames - 1)) {
        mkdirSync(shots, { recursive: true })
        await page.screenshot({ path: join(shots, `f${i}.jpg`), type: 'jpeg', quality: 92 })
      }
      if (i % 50 === 0) console.error('frame', i)
    }
    const { profile } = await cdp.send('HeapProfiler.stopSampling')
    const sites = new Map()
    let garbage = 0
    const walk = (node, stack) => {
      const f = node.callFrame
      const here = f.url.includes('/assets/') ? `${f.functionName || 'anon'}:${f.lineNumber + 1}` : stack
      // The local simulation and this harness do not run in a real match's client.
      const sim = /^(window\.)?demo|^feed|^near$|^step$/.test(f.functionName)
      if (node.selfSize && here && !sim) {
        sites.set(here, (sites.get(here) ?? 0) + node.selfSize)
        garbage += node.selfSize
      }
      if (f.functionName !== 'step') for (const child of node.children) walk(child, here)
    }
    walk(profile.head, '')
    const added = await page.evaluate(old => window.__r.renderer.info.programs.filter(p => !old.includes(p.cacheKey))
      .map(p => p.name + ' ' + p.cacheKey.slice(0, 160)), programsAtLoad)
    const sum = list => list.reduce((a, b) => a + b, 0)
    const per = key => sum(log.map(f => f[key] ?? 0))
    const passes = {}
    for (const key of ['draws', 'tris']) {
      passes[key] = {}
      for (const pass of new Set(log.flatMap(f => Object.keys(f[key])))) {
        const hit = log.map(f => f[key][pass] ?? 0).filter(Boolean)
        if (hit.length) passes[key][pass] = { frames: hit.length, each: Math.round(sum(hit) / hit.length) }
      }
      passes[key].frame = spread(log.map(f => Math.round(sum(Object.values(f[key])))))
    }
    const result = {
      frames, loadPrograms: programsAtLoad.length, ...passes,
      shadowFrames: log.filter(f => f.shadows).length, mirrorFrames: log.filter(f => f.mirrors).length,
      lights: [...new Set(log.map(f => f.lights))],
      botMeshes: await page.evaluate(() => {
      let body
      window.__r.scene.traverse(o => { if (o.isSkinnedMesh) body ??= o })
      while (body?.parent?.parent && !body.parent.parent.isScene) body = body.parent
      const list = []
      body?.traverse(o => { if (o.isMesh) list.push([o.visible && o.parent.visible ? "on" : "off", o.name, [o.material].flat().map(m => m.name || m.type).join('+'), o.isSkinnedMesh ? 'skinned' : '', o.castShadow ? 'casts' : '', (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 | 0, o.parent.name].join(' ')) })
      return list
    }), programsAfterStart: added.length, born: await page.evaluate(() => window.__tally.born ?? []), shadowRedraws: await page.evaluate(() => window.__r.renderer.shadowMap.redraws ?? 0), programFrames: log.flatMap((f, i) => f.programs ? [`${i}:+${f.programs}`] : []), added,
      texUploads: per('texUploads'), texUploadFrames: log.flatMap((f, i) => f.texUploads ? [`${i}:${f.texUploads}`] : []).slice(0, 40),
      texKB: Math.round(per('texBytes') / 1024), texAlloc: per('texAlloc'), mipmaps: per('mipmaps'),
      bufferData: per('bufferData'), bufferKBPerFrame: Math.round(per('bufferBytes') / 1024 / frames),
      audioBuffers: per('audioBuffers'), audioSamples: per('audioSamples'), audioDecodes: per('audioDecodes'), programSwitches: per('switches'),
      garbageKBPerFrame: Math.round(garbage / 1024 / (frames - 8)),
      garbageTop: [...sites].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${Math.round(v / 1024 / (frames - 8) * 10) / 10}KB`)
    }
    console.log(JSON.stringify(result, null, 1))
    console.log('materials that changed shader', JSON.stringify(await page.evaluate(() => Object.keys(window.__tally.switched ?? {}).slice(0, 40))))
    console.log('uploads over 8 frames', JSON.stringify(sizes))
    console.log('draws and triangles over 8 frames, by pass and object:')
    for (const [k, v] of Object.entries(objects ?? {}).sort((a, b) => b[1][1] - a[1][1]).slice(0, 70)) console.log(' ', v[0], v[1], k)
    if (arg('out', '')) writeFileSync(arg('out', ''), JSON.stringify({ ...result, log }))
  }
} finally {
  await browser?.close()
  await host?.close()
  rmSync(dist, { recursive: true, force: true })
}
