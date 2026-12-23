// Hair probe: the film's own set, bake, actor and lens, lit as film.js lights an actor, with suspects switchable.
// spec: {who, ref: 0|900 (put that half of demos/faces/b-7.jpg beside the frame), dist, fov, env, fog, tone, key, rim, far}
import * as T from 'three'
import { createActor } from '/GamesNoBacon/afterlight/src/film/cast.js'
import { createSet } from '/GamesNoBacon/afterlight/src/film/sets/index.js'
import { applyBake } from '/GamesNoBacon/afterlight/src/film/baked.js'
import { createLens } from '/GamesNoBacon/afterlight/src/film/kit/lens.js'

const W = 900, H = 822
const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap
renderer.setSize(W, H)
const lenses = {}
const lensFor = tone => lenses[tone] ??= (l => (l.setQuality('high'), l))(createLens(renderer, {
  tonemap: tone, grade: { saturation: 1.05, gamma: .94 }, ao: { intensity: 1, radius: .5 }, bloom: { strength: .035, threshold: 1.6 }, grain: .035, vignette: .34 }))
const camera = new T.PerspectiveCamera(13.3, W / H, .05, 600)
const sets = {}, V = (x, y, z) => new T.Vector3(x, y, z)

async function stage(who, place = 'wheelhouse') {
  if (sets[who + place]) return sets[who + place]
  const data = await createSet(place, { renderer, quality: 'medium' })
  await applyBake(data, new URL('/GamesNoBacon/afterlight/assets/bake/' + place + '/', location.href).href, renderer)
  const scene = new T.Scene()
  scene.background = data.background; scene.fog = data.fog; scene.environment = data.environment
  scene.add(data.group)
  const spot = color => { const l = new T.SpotLight(color, 0, 12, .75, .8, 2); scene.add(l, l.target); return l }
  const key = spot(0xffbd82), rim = spot(0x8db6dd)
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0004; key.shadow.normalBias = .02; key.shadow.camera.near = .2
  const actor = await createActor(who)
  scene.add(actor.root)
  const a = place === 'wheelhouse' ? { p: [0, 0, -.55], yaw: Math.PI } : data.anchors.bench ?? Object.values(data.anchors)[0]
  const at = V(...(a.p.isVector3 ? a.p.toArray() : a.p)), face = V(Math.sin(a.yaw), 0, Math.cos(a.yaw))
  actor.place(at, a.yaw)
  for (let i = 0; i < 60; i++) actor.update(1 / 30, { look: V(0, 1.6, -4), mood: 'neutral', still: true })
  scene.updateMatrixWorld(true)
  const head = actor.head(V(0, 0, 0)), side = V(0, 1, 0).cross(face).normalize()
  key.position.copy(head).addScaledVector(face, .9).addScaledVector(side, -1.05).add(V(0, .55, 0)); key.target.position.copy(head).y -= .15
  rim.position.copy(head).addScaledVector(face, -1).addScaledVector(side, -.55).add(V(0, .65, 0)); rim.target.position.copy(head).y -= .2
  const hair = []
  actor.root.traverse(o => { if (o.isMesh && /^hair/.test(o.material.name)) hair.push(o) })
  for (const o of hair) console.log('warning', who, 'hair', o.material.name, 'map', o.material.map?.image?.width, o.material.map?.colorSpace, 'color', o.material.color.getHexString(), 'aux', !!o.material.userData.hdMaps?.aux, 'hd', !!o.material.userData.hdHair, o.material.customProgramCacheKey())
  if (!hair.length) console.log('warning', who, 'NO HAIR MESH')
  for (const o of hair) console.log('warning', who, 'file', o.material.name, 'aux', o.material.userData.hdMaps?.aux, 'alphaToCoverage', o.material.alphaToCoverage, 'transparent', o.material.transparent)
  console.log('warning', who, 'loaded', performance.getEntriesByType('resource').map(e => e.name.split('/models/humans/')[1]).filter(n => n?.startsWith('hair_' + who)).join(' '))
  return sets[who + place] = { data, scene, key, rim, actor, head, face, hair }
}

window.face = async spec => {
  const s = await stage(spec.who, spec.set)
  s.scene.environmentIntensity = spec.env ?? s.data.envIntensity ?? .2
  s.scene.fog = spec.fog === false ? null : s.data.fog
  s.key.intensity = spec.key ?? 5; s.rim.intensity = spec.rim ?? 13
  renderer.toneMappingExposure = s.data.exposure ?? 1
  const eyes = []
  s.actor.root.traverse(o => { if (o.isBone && /^eye_[LR]$/.test(o.name)) eyes.push(o.getWorldPosition(V(0, 0, 0))) })
  const mid = eyes.reduce((a, p) => a.add(p), V(0, 0, 0)).divideScalar(eyes.length || 1)
  camera.fov = spec.fov ?? 13.3
  const target = mid.clone().add(V(0, -.026, 0))
  const dist = spec.dist ?? .252 / 2 / Math.tan(T.MathUtils.degToRad(camera.fov / 2))
  camera.position.copy(target).addScaledVector(s.face, dist).add(V(.03, .02, 0)); camera.lookAt(target)
  camera.near = Math.max(.05, dist - .32); camera.updateProjectionMatrix() // clips the wheel out of a close-up
  for (const o of s.hair) {
    // trial shader edits, probe only: spec.shader = [[from, to], ...] on top of skin.js's own
    const m = o.material, compile = m.userData.compile ??= m.onBeforeCompile, key = m.userData.key ??= m.customProgramCacheKey()
    m.onBeforeCompile = shader => {
      compile(shader)
      for (const [a, b] of spec.shader ?? []) {
        if (!shader.fragmentShader.includes(a)) console.log('warning no match', a)
        shader.fragmentShader = shader.fragmentShader.replace(a, b)
      }
    }
    m.customProgramCacheKey = () => key + JSON.stringify(spec.shader ?? [])
    m.needsUpdate = true
    const c = o.userData.colour ??= o.material.color.clone()
    o.material.color.copy(c)
    if (spec.tint) o.material.color.multiply(new T.Color().setRGB(...spec.tint))
    if (spec.capred && /scalp/.test(o.material.name)) o.material.color.setRGB(40, 0, 0)
  }
  const lens = lensFor(spec.tone ?? 'agx')
  lens.set({ dof: { focus: camera.position.distanceTo(mid), aperture: 4 } })
  for (let i = 0; i < 3; i++) { s.data.update(1 + i / 30, 1 / 30, camera); lens.render(s.scene, camera, null, null, 1 / 30) }
  s.actor.root.traverse(o => { if (o.isLOD) console.log('warning', spec.name, 'groom level', o.getCurrentLevel(), 'at', camera.position.distanceTo(mid).toFixed(2), 'm') })
  if (spec.ref === undefined) return renderer.domElement.toDataURL('image/jpeg', .94)
  const ref = await createImageBitmap(await (await fetch('/demos/faces/b-7.jpg')).blob())
  const out = Object.assign(document.createElement('canvas'), { width: W * 2, height: H }), g = out.getContext('2d')
  g.drawImage(ref, spec.ref, 0, W, H, 0, 0, W, H); g.drawImage(renderer.domElement, W, 0)
  return out.toDataURL('image/jpeg', .94)
}
window.ready = true
