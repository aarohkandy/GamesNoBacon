// Where Blackwater's widest view spends its time: GPU and CPU per frame with one thing off at a time.
//   python3 kit/slot.py perf node GamesNoBacon/crosswind/scripts/perf-wide.js
// City and hands only, no bots. The handles it needs are added to the built copy, never to the source.
// With --lamps it asks one thing only, down the lamp-lit avenue: what do the point lamps cost.
import { build } from 'vite'
import { mkdtempSync, rmSync } from 'node:fs'
import { loadavg, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { startHost } from '../server/host.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = mkdtempSync(join(tmpdir(), 'crosswind-dist-'))
const swap = (code, from, to) => {
  if (!code.includes(from)) throw Error('probe point gone: ' + from)
  return code.replace(from, to)
}
const probe = {
  name: 'probe', enforce: /** @type {const} */ ('pre'),
  transform(code, id) {
    if (id.endsWith('client/render.js')) {
      code = swap(code, 'THREE.ShaderChunk.lights_fragment_begin = ', 'if (!window.__noGuard) THREE.ShaderChunk.lights_fragment_begin = ')
      return swap(code, 'await warm()\n', 'await warm()\n  window.__r = { renderer, scene, camera, overlay, hands, district }\n')
    }
    if (!id.endsWith('client/optics.js')) return
    code = swap(code, 'function draw(scene, camera, time, flash) {', `function draw(scene, camera, time, flash) {
    const off = window.__off || {}
    if (off.post) { renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, camera); return }
    uniforms.quality.value = off.ao ? 0 : off.fog ? 2 : 1`)
    code = swap(code, 'glow(hdr, a, 1, 0, 1)', 'if (!off.bloom) { glow(hdr, a, 1, 0, 1)')
    code = swap(code, 'glow(c, d, 0, 1.4)', 'glow(c, d, 0, 1.4) }')
    return swap(code, 'color += spray(', 'if (quality < 1.5) color += spray(')
  },
}

async function measure() {
  const { renderer, scene, camera, overlay, hands, district } = window.__r
  const gl = renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  window.__hold = true
  const frame = () => new Promise(resolve => window.__raf(() => resolve(undefined)))
  renderer.info.autoReset = false
  camera.aspect = 1440 / 810
  camera.updateProjectionMatrix()
  let t = 100, shadowAt = 0, last = performance.now()
  const draw = off => {
    const now = performance.now()
    t += Math.min(.05, (now - last) / 1000)
    last = now
    window.__off = off
    renderer.info.reset()
    district.update(t, camera)
    const mirrored = !off.mirror && district.reflect()
    if (!off.shadow && t >= shadowAt && (!mirrored || t >= shadowAt + .05)) {
      renderer.shadowMap.needsUpdate = true
      shadowAt = t + .045
    }
    district.draw(t)
    renderer.clearDepth()
    renderer.render(overlay, hands)
  }
  const sample = async (off, count) => {
    const cpu = [], queries = [], calls = []
    for (let i = -12; i < count; i++) {
      await frame()
      // Software rendering has no GPU timer; the run there only proves the script.
      const query = gl.createQuery(), start = performance.now()
      if (ext) gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
      draw(off)
      if (ext) gl.endQuery(ext.TIME_ELAPSED_EXT)
      if (i >= 0) cpu.push(performance.now() - start), ext && queries.push(query), calls.push(renderer.info.render.calls)
    }
    for (let i = 0; i < 4; i++) await frame()
    const gpu = queries.filter(q => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)).map(q => gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
    const at = (list, p) => +[...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))]?.toFixed(1)
    return { gpu: at(gpu, .5), gpu95: at(gpu, .95), cpu: at(cpu, .5), cpu95: at(cpu, .95), draws: at(calls, .5) }
  }
  if (window.__lamps) {
    camera.position.set(0, 1.65, 15)
    camera.rotation.set(0, 0, 0, 'YXZ')
    camera.updateMatrixWorld()
    const lamps = []
    scene.traverse(o => { if (o.isPointLight) lamps.push(o) })
    const row = async name => console.log('ROW', name, lamps.filter(l => l.visible).length, 'point lamps,', lamps.filter(l => l.visible && l.intensity > 0).length, 'lit:', JSON.stringify(await sample({}, 40)))
    await row(window.__noGuard ? 'dark lamps shaded (before)' : 'dark lamps skipped (now)')
    if (window.__noGuard) return
    for (const l of lamps) if (!l.intensity) l.visible = false
    return row('pool shrunk to the lit lamps')
  }
  const spots = []
  for (const x of [-16, 0, 16]) for (const z of [-30, -15, 0, 15, 30]) for (let k = 0; k < 8; k++) spots.push([x, z, k * Math.PI / 4])
  const aim = ([x, z, yaw]) => {
    camera.position.set(x, 1.65, z)
    camera.rotation.set(0, yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
  }
  for (const spot of spots) {
    aim(spot)
    renderer.info.reset()
    renderer.setRenderTarget(null)
    renderer.render(scene, camera)
    spot.push(renderer.info.render.calls)
  }
  spots.sort((a, b) => b[3] - a[3])
  const widest = []
  for (const spot of spots.slice(0, 4)) {
    aim(spot)
    widest.push([spot, await sample({}, 12)])
  }
  widest.sort((a, b) => b[1].gpu - a[1].gpu)
  aim(widest[0][0])
  const rain = []
  scene.traverse(o => { if (/^Crosswind \/ (rain|splash)$/.test(o.name)) rain.push(o) })
  const table = { 'as it is': await sample({}, 45) }
  for (const [name, off] of [['mirror off', { mirror: 1 }], ['AO off', { ao: 1 }], ['bloom off', { bloom: 1 }], ['fog off', { fog: 1 }],
    ['all post off', { post: 1 }], ['shadow refresh off', { shadow: 1 }]]) table[name] = await sample(off, 35)
  for (const o of rain) o.visible = false
  table['rain off'] = await sample({}, 35)
  for (const o of rain) o.visible = true
  renderer.setPixelRatio(.75)
  district.resize('medium')
  table['75% size'] = await sample({}, 35)
  return { view: widest[0][0].map(v => +v.toFixed(2)), table }
}

let host, browser
try {
  await build({ root, logLevel: 'error', plugins: [probe], build: { outDir: dist, emptyOutDir: true } })
  host = await startHost({ port: 0, root: dist })
  const mac = process.platform === 'darwin'
  browser = await chromium.launch({
    executablePath: mac ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined, headless: !mac,
    args: ['--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync', ...(mac ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'])],
  })
  const lamps = process.argv.includes('--lamps')
  for (const noGuard of lamps ? [false, true] : [false]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
    page.on('pageerror', err => console.log('page error', err.message))
    page.on('console', message => { if (message.text().startsWith('ROW') || /shader error/i.test(message.text())) console.log(message.text().slice(0, 200)) })
    await page.addInitScript(([lamps, noGuard]) => {
      Object.assign(window, { __lamps: lamps, __noGuard: noGuard })
      localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' }))
      const raf = window.requestAnimationFrame.bind(window)
      window.__raf = raf
      window.requestAnimationFrame = callback => window.__hold ? 0 : raf(callback)
    }, [lamps, noGuard])
    await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm', { timeout: 60000, waitUntil: 'commit' })
    await page.waitForFunction(() => window.__r && document.getElementById('loading').hidden, null, { timeout: 60000, polling: 100 })
    const out = await page.evaluate(measure)
    await page.close()
    if (lamps) continue
    console.log('view x, z, yaw, draws of the city', out.view.join(' '))
    console.log('| one thing off | GPU ms median | GPU p95 | CPU ms median | CPU p95 | draws |')
    for (const [name, r] of Object.entries(out.table)) console.log('|', name, '|', r.gpu, '|', r.gpu95, '|', r.cpu, '|', r.cpu95, '|', r.draws, '|')
  }
  console.log('load average', loadavg()[0].toFixed(1))
} finally {
  await browser?.close()
  await host?.close()
  rmSync(dist, { recursive: true, force: true })
}
