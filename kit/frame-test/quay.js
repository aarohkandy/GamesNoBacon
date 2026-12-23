// Test stage: Afterlight's real quay and people through the hooked lens, deterministic time.
// ?frame=0|1&scale=auto|0.75&samples=4&shot=wet|wire|hair|walk
import * as T from 'three'
import { createLens } from './lens.js'
import { createFrame } from '../frame.js'

let seed = 42
Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const q = new URLSearchParams(location.search)
const W = +(q.get('w') ?? 1440), H = +(q.get('h') ?? 810)
const { createSet } = await import('/GamesNoBacon/afterlight/src/film/sets/index.js')
const { createActor } = await import('/GamesNoBacon/afterlight/src/film/cast.js')

const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
renderer.autoClear = false
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
renderer.setSize(W, H)
document.body.append(renderer.domElement)
const lens = createLens(renderer, { tonemap: 'aces', grade: { saturation: .9 }, ao: { intensity: 1, radius: .5 },
  bloom: { strength: .08, threshold: 1.1 }, grain: q.has('grain') ? .035 : 0, vignette: .34 })
lens.setQuality('medium')
let frame = null
if (q.get('frame') !== '0') {
  const s = q.get('scale') ?? 'auto'
  frame = createFrame(renderer, { scale: s === 'auto' ? 'auto' : +s, sharpness: +(q.get('sharp') ?? .55), bias: +(q.get('bias') ?? -.5) })
  lens.use(frame)
}

const data = await createSet('quay', { renderer, quality: 'medium' })
const scene = new T.Scene()
scene.background = data.background ?? new T.Color(0x04090c)
scene.fog = data.fog ?? null
scene.environment = data.environment ?? null
scene.environmentIntensity = data.envIntensity ?? .2
scene.add(data.group)
const spot = (color, shadow) => {
  const l = new T.SpotLight(color, 0, 12, .75, .8, 2)
  l.castShadow = shadow
  if (shadow) { l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -.0004; l.shadow.normalBias = .02; l.shadow.camera.near = .2 }
  scene.add(l, l.target)
  return l
}
const key = spot(0xffb775, true), rim = spot(0x8db6dd, false)
const mara = await createActor('mara'), sil = await createActor('sil')
scene.add(mara.root, sil.root)
data.light?.('night')
const at = id => new T.Vector3(...data.anchors[id].p)
sil.place(at('sil'), data.anchors.sil.yaw)

const camera = new T.PerspectiveCamera(30, W / H, .08, 600)
let shot = q.get('shot') ?? 'walk'
const tmp = new T.Vector3()
let n = 0
function pose(t) {
  if (shot === 'walk') { // Mara crosses the frame, camera holds
    mara.place(tmp.set(-2.6 + 1.3 * t, 0, -20), Math.PI / 2)
    mara.play('walk')
    camera.fov = 34
    camera.position.set(.6, 1.55, -14.5)
    camera.lookAt(.2, 1.25, -22)
  } else if (shot === 'hair') {
    mara.place(tmp.set(.4, 0, -19), .5)
    mara.play('idle')
    const head = mara.head(new T.Vector3())
    camera.fov = 22
    camera.position.copy(head).add(tmp.set(1.35, .05, 1.35))
    camera.lookAt(head.x, head.y - .08, head.z)
  } else if (shot === 'wire') { // ferry rails and rigging against the sky, slow drift
    mara.place(tmp.set(-1.5, 0, -18), 3.1)
    camera.fov = 36
    camera.position.set(-1.8 + t * .12, 1.9, -15)
    camera.lookAt(1.2, 3.2, -30)
  } else { // wet setts, low, pushing forward
    mara.place(tmp.set(-1.8, 0, -12), 3.14)
    camera.fov = 40
    camera.position.set(.4, .75, -3 - t * .5)
    camera.lookAt(-1.2, 0, -12)
  }
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const head = mara.head(new T.Vector3())
  key.position.copy(head).add(tmp.set(1.6, 1.1, 1.2)); key.target.position.copy(head); key.intensity = 9
  rim.position.copy(head).add(tmp.set(-1.2, .9, -1.6)); rim.target.position.copy(head); rim.intensity = 11
}
function step(dt = 1 / 60, move = true) {
  if (move) n++
  const t = n / 60
  seed = 1000 + n
  pose(t)
  mara.update(move ? dt : 0, { look: null, mouth: 0, mood: 'rain' })
  sil.update(move ? dt : 0, { look: null, mouth: 0, mood: 'rain' })
  data.update(t, dt, camera)
  renderer.toneMappingExposure = data.exposure ?? 1
  lens.render(scene, camera, null, null, dt)
}
window.run = (frames, move = true) => { for (let i = 0; i < frames; i++) step(1 / 60, move) }
window.seek = t => { n = Math.round(t * 60) }
window.shoot = () => renderer.domElement.toDataURL('image/png')
window.go = (name, frames) => { shot = name; n = 0; frame?.reset(); window.run(frames) }
window.debug = on => { if (frame) frame.debug = on }
window.bench = count => new Promise(done => {
  const times = []
  let last = 0, left = count + 60
  const loop = now => {
    if (left <= count) times.push(now - last)
    last = now
    step(1 / 60, true)
    if (n > 240) n = 0
    if (--left > 0) requestAnimationFrame(loop)
    else {
      times.sort((a, b) => a - b)
      done({ median: times[times.length >> 1], p95: times[Math.floor(times.length * .95)], max: times.at(-1), scale: frame?.scale ?? 1 })
    }
  }
  requestAnimationFrame(loop)
})
const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info')
window.gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '?'
window.timer = !!gl.getExtension('EXT_disjoint_timer_query_webgl2')
window.ready = true
