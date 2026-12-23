// Render the film's own actors (cast.js + its kit copy) in the wheelhouse with the b-7 close-up light.
import { createRequire } from 'node:module'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../../', import.meta.url))
const { chromium } = createRequire(join(root, 'GamesNoBacon/afterlight/package.json'))('playwright')
const [out, file] = process.argv.slice(2), specs = JSON.parse(await readFile(file, 'utf8'))
await mkdir(out, { recursive: true })
const types = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' }
const page_js = `
import * as T from 'three'
import { createActor } from '/GamesNoBacon/afterlight/src/film/cast.js'
import { createSet } from '/GamesNoBacon/afterlight/src/film/sets/index.js'
import { createLens } from '/GamesNoBacon/afterlight/src/film/kit/lens.js'
import { createLookLight } from '/GamesNoBacon/afterlight/src/film/kit/skin.js'
const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap
document.body.append(renderer.domElement)
const lens = createLens(renderer, { tonemap: 'aces', ao: { intensity: 0, radius: .035 }, bloom: { strength: .02, threshold: 1.2 }, grain: .03, vignette: .32, grade: { saturation: .86 } })
lens.setQuality('high')
const camera = new T.PerspectiveCamera(13.3, 1490 / 822, .05, 600)
window.face = async spec => {
  renderer.setSize(1490, 822)
  const scene = new T.Scene(), set = await createSet('wheelhouse', { renderer, quality: 'medium' })
  set.group.position.set(0, 0, .1); scene.add(set.group)
  scene.background = set.background; scene.fog = set.fog; scene.environment = set.environment; scene.environmentIntensity = .4
  set.update(1, 1 / 60, camera); set.group.traverse(o => { if (o.isLight) o.intensity *= .45 })
  const actor = await createActor(spec.who)
  scene.add(actor.root); actor.place(new T.Vector3(), 0); scene.updateMatrixWorld(true)
  const eyesAt = () => { const l = [], v = new T.Vector3(); actor.root.traverse(o => { if (o.isBone && /^eye_?[lr]$/i.test(o.name)) l.push(o.getWorldPosition(new T.Vector3())) }); l.forEach(p => v.add(p)); return v.divideScalar(l.length) }
  camera.position.set(0, 1.62, 1.1)
  for (let i = 0; i < 60; i++) actor.update(1 / 30, { look: camera.position, mood: 'neutral', still: true })
  scene.updateMatrixWorld(true)
  const mid = eyesAt(); mid.z += .012
  const target = mid.clone().add(new T.Vector3(0, -.026, -.02)), dist = .238 / 2 / Math.tan(T.MathUtils.degToRad(6.65)), az = spec.az ?? .06
  camera.position.set(Math.sin(az) * dist, .03, Math.cos(az) * dist).add(target); camera.lookAt(target); camera.updateProjectionMatrix()
  const look = createLookLight(scene, { head: mid, intensity: .9, color: 0xd4deee })
  actor.lamp(look.lamp)
  for (let i = 0; i < 30; i++) actor.update(1 / 30, { look: camera.position, mood: 'neutral', still: true })
  actor.root.traverse(o => { for (const [n, v] of Object.entries(spec.morphs ?? {})) { const i = o.morphTargetDictionary?.[n]; if (i !== undefined) o.morphTargetInfluences[i] = v } })
  lens.set({ dof: { focus: camera.position.distanceTo(mid) - .008, aperture: 5 } })
  renderer.toneMappingExposure = .8
  lens.render(scene, camera, null, null, 1 / 60); lens.render(scene, camera, null, null, 1 / 60)
  const url = renderer.domElement.toDataURL('image/jpeg', .94)
  actor.root.removeFromParent()
  return url
}
window.ready = true
`
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] })
try {
  const page = await browser.newPage({ viewport: { width: 1490, height: 900 } })
  page.on('pageerror', e => console.log('pageerror', e.message))
  page.on('console', m => (m.type() === 'error' || m.type() === 'warning') && console.log(m.type(), m.text().slice(0, 400)))
  await page.route('http://face.test/**', async route => {
    const path = join(root, decodeURIComponent(new URL(route.request().url()).pathname))
    if (path.endsWith('face-a/page.js')) return route.fulfill({ body: page_js, contentType: 'text/javascript' })
    try { await route.fulfill({ body: await readFile(path), contentType: types[extname(path)] ?? 'application/octet-stream' }) }
    catch { console.log('404', path.slice(root.length)); await route.fulfill({ status: 404, body: '' }) }
  })
  await page.goto('http://face.test/kit/humans/face-a/index.html')
  await page.waitForFunction(() => window.ready, null, { timeout: 180000 })
  for (const spec of specs) {
    const url = await page.evaluate(s => window.face(s), spec)
    await writeFile(join(out, spec.name + '.jpg'), Buffer.from(url.split(',')[1], 'base64'))
    console.log('wrote', spec.name)
  }
} finally { await browser.close() }
