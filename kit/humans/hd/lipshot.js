// The lips-5 close-up (kit/lips/proof/live.js: same set, camera and lamps) with parts of the hair switchable.
// spec: {who, hide: 'cap'|'cards', noShadow: true, far: true, turn: radians, up: radians, hide: 'all', zoom: [x, y, w, h]}
import * as T from 'three'
import { createActor } from '/GamesNoBacon/afterlight/src/film/cast.js'
import { createSet } from '/GamesNoBacon/afterlight/src/film/sets/index.js'
import { createLens } from '/GamesNoBacon/afterlight/src/film/kit/lens.js'
import { createLookLight } from '/GamesNoBacon/afterlight/src/film/kit/skin.js'

const W = 900, H = 822, FPS = 30
const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap
renderer.setSize(W, H)
const lens = createLens(renderer, { tonemap: 'aces', ao: { intensity: 0, radius: .035 }, bloom: { strength: .02, threshold: 1.2 }, grain: .03, vignette: .32, grade: { saturation: .86 } })
lens.setQuality('high')
const camera = new T.PerspectiveCamera(13.3, W / H, .05, 600)
const stages = {}

async function stage(who) {
  if (stages[who]) return stages[who]
  const scene = new T.Scene()
  const set = await createSet('wheelhouse', { renderer, quality: 'medium' })
  set.group.position.set(0, 0, .1); scene.add(set.group)
  scene.background = set.background; scene.fog = set.fog; scene.environment = set.environment; scene.environmentIntensity = .4
  set.update(1, 1 / FPS, camera); set.group.traverse(o => { if (o.isLight) o.intensity *= .45 })
  const actor = await createActor(who)
  scene.add(actor.root); actor.place(new T.Vector3(), 0); scene.updateMatrixWorld(true)
  camera.position.set(0, 1.62, 1.1)
  for (let i = 0; i < 60; i++) actor.update(1 / FPS, { look: camera.position, mood: 'neutral', still: true })
  scene.updateMatrixWorld(true)
  const eyes = [], mid = new T.Vector3()
  actor.root.traverse(o => { if (o.isBone && /^eye_?[lr]$/i.test(o.name)) eyes.push(o.getWorldPosition(new T.Vector3())) })
  eyes.forEach(p => mid.add(p)); mid.divideScalar(eyes.length); mid.z += .012
  const look = createLookLight(scene, { head: mid, intensity: .9, color: 0xd4deee })
  actor.lamp(look.lamp)
  const hair = []
  actor.root.traverse(o => { if (o.isMesh && /^hair/.test(o.material.name)) hair.push(o) })
  for (const o of hair) o.userData.casts = o.castShadow
  console.warn(who, 'hair meshes', hair.map(o => o.material.name + (o.castShadow ? ' casts' : '') + (o.receiveShadow ? ' receives' : '')).join(', '))
  return stages[who] = { scene, set, actor, mid, hair }
}

const taken = {} // frames by name, for {sheet: [names], cols}
window.face = async spec => {
  if (spec.sheet) {
    const cols = spec.cols ?? 4, w = 480, h = Math.round(w * H / W)
    const page = Object.assign(document.createElement('canvas'), { width: cols * w, height: Math.ceil(spec.sheet.length / cols) * h })
    const g = page.getContext('2d'); g.font = '16px sans-serif'; g.fillStyle = '#fff'
    spec.sheet.forEach((n, i) => { const x = i % cols * w, y = (i / cols | 0) * h; g.drawImage(taken[n], x, y, w, h); g.fillText(n, x + 8, y + 20) })
    return page.toDataURL('image/jpeg', .93)
  }
  const s = await stage(spec.who)
  const target = s.mid.clone().add(new T.Vector3(0, -.026, -.02)), dist = (spec.wide ?? 1) * .238 / 2 / Math.tan(T.MathUtils.degToRad(6.65))
  target.y += spec.lift ?? 0
  const el = spec.up ?? 0
  camera.position.set(Math.sin(spec.turn ?? .06) * dist * Math.cos(el), .03 + Math.sin(el) * dist, Math.cos(spec.turn ?? .06) * dist * Math.cos(el)).add(target); camera.lookAt(target); camera.updateProjectionMatrix()
  lens.set({ dof: { focus: camera.position.distanceTo(s.mid) - .008, aperture: 5 } })
  renderer.toneMappingExposure = .8
  s.actor.root.traverse(o => { // the far level, as the film shows it beyond 2.5 m
    if (o.isLOD) { o.autoUpdate = !spec.far; if (spec.far) o.levels.forEach((l, i) => l.object.visible = i === 1) }
  })
  for (const o of s.hair) {
    o.visible = spec.hide !== 'all' && spec.hide !== (/scalp/.test(o.material.name) ? 'cap' : 'cards')
    o.castShadow = o.userData.casts && !spec.noShadow
  }
  if (spec.shader) for (const o of s.hair) { // try a shader edit: [from, to]
    const m = o.material, before = m.userData.before ??= m.onBeforeCompile, [from, to] = spec.shader
    m.onBeforeCompile = (sh, r) => { before.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace(from, to) }
    m.customProgramCacheKey = () => spec.name; m.needsUpdate = true
  }
  if (!s.fill) s.scene.add(s.fill = new T.DirectionalLight(0xd4deee, 0), s.fill.target)
  s.fill.intensity = spec.fill ?? 0; s.fill.position.copy(camera.position); s.fill.target.position.copy(target)
  s.set.group.visible = !spec.bare_set; s.scene.background = spec.bare_set ? new T.Color(0x39414f) : s.set.background
  for (let i = 0; i < 3; i++) { s.set.update(1 + i / FPS, 1 / FPS, camera); lens.render(s.scene, camera, null, null, 1 / FPS) }
  if (spec.pick) { // which mesh is under this pixel
    const ray = new T.Raycaster(); ray.setFromCamera(new T.Vector2(spec.pick[0] / W * 2 - 1, 1 - spec.pick[1] / H * 2), camera)
    console.warn('pick', ray.intersectObject(s.actor.root, true).slice(0, 4).map(h => `${h.object.name}/${h.object.material.name}@${h.distance.toFixed(3)} rgb ${h.object.material.color?.getHexString()}`).join(' | '))
  }
  const copy = taken[spec.name] = Object.assign(document.createElement('canvas'), { width: W, height: H })
  copy.getContext('2d').drawImage(renderer.domElement, 0, 0)
  if (!spec.zoom) return renderer.domElement.toDataURL('image/jpeg', .95)
  const [x, y, w, h] = spec.zoom, out = Object.assign(document.createElement('canvas'), { width: 900, height: Math.round(900 * h / w) })
  out.getContext('2d').drawImage(renderer.domElement, x, y, w, h, 0, 0, out.width, out.height)
  return out.toDataURL('image/jpeg', .95)
}
window.ready = true
