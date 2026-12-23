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

async function stage(place, light) {
  if (sets[place + light]) return sets[place + light]
  const data = await createSet(place, { renderer, quality: 'medium' })
  await applyBake(data, new URL('/GamesNoBacon/afterlight/assets/bake/' + place + '/', location.href).href, renderer)
  if (light) data.light(light)
  const scene = new T.Scene()
  scene.background = data.background; scene.fog = data.fog; scene.environment = data.environment
  scene.add(data.group)
  const spot = color => { const l = new T.SpotLight(color, 0, 12, .75, .8, 2); scene.add(l, l.target); return l }
  const key = spot(0xffbd82), rim = spot(0x8db6dd)
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0004; key.shadow.normalBias = .02; key.shadow.camera.near = .2
  return sets[place + light] = { data, scene, key, rim, actors: {} }
}

// what the shader will take as the colour: the atlas in linear light, alpha-weighted, after skin.js's mix and .62
function albedo(map) {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 128 }), g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(map.image, 0, 0, 256, 128)
  const px = g.getImageData(0, 0, 256, 128).data, lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
  const sum = [0, 0, 0]; let w = 0
  for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < 128) continue; w++; for (let k = 0; k < 3; k++) sum[k] += lin(px[i + k]) }
  const mean = sum.map(v => v / w), lum = .3 * mean[0] + .59 * mean[1] + .11 * mean[2]
  return mean.map(v => v.toFixed(3)).join('/') + ' shaded ' + mean.map(v => ((.3 * lum + .7 * v) * .62).toFixed(3)).join('/')
}

async function person(s, who, place) {
  if (s.actors[who]) return s.actors[who]
  const actor = await createActor(who)
  s.scene.add(actor.root)
  const a = place === 'wheelhouse' ? { p: [0, 0, -.55], yaw: Math.PI } : s.data.anchors[who] ?? s.data.anchors.sil ?? s.data.anchors.bench ?? Object.values(s.data.anchors)[0]
  const at = V(...(a.p.isVector3 ? a.p.toArray() : a.p)), face = V(Math.sin(a.yaw), 0, Math.cos(a.yaw))
  actor.place(at, a.yaw)
  const ahead = at.clone().addScaledVector(face, 4).add(V(0, 1.6, 0))
  for (let i = 0; i < 60; i++) actor.update(1 / 30, { look: ahead, mood: 'neutral', still: true })
  s.scene.updateMatrixWorld(true)
  const head = actor.head(V(0, 0, 0))
  const hair = []
  actor.root.traverse(o => { if (o.isMesh && /^hair/.test(o.material.name)) hair.push(o) })
  for (const o of hair.slice(0, 2)) console.warn('warning', who, o.material.name, o.material.map?.colorSpace, o.material.userData.hdMaps?.aux, 'a2c', o.material.alphaToCoverage, 'albedo', albedo(o.material.map))
  if (!hair.length) console.warn('warning', who, 'NO HAIR MESH')
  return s.actors[who] = { actor, head, face, hair }
}

window.face = async spec => {
  if (spec.coat) { // the new hanging oilskin beside the cylinder it replaces
    const stg = await stage('wheelhouse', '')
    for (const o of Object.values(stg.actors)) o.actor.root.visible = false
    const { oilskinGeometry } = await import('/GamesNoBacon/afterlight/src/film/sets/oilskin.js')
    const g = oilskinGeometry()
    console.warn('warning coat triangles', g.attributes.position.count / 3)
    const coat = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0x66673f, roughness: .42 }))
    coat.position.set(-.5, 1.22, 1.7 - .14); coat.castShadow = coat.receiveShadow = true; stg.scene.add(coat)
    stg.key.intensity = stg.rim.intensity = 0
    renderer.toneMappingExposure = stg.data.exposure ?? 1
    stg.scene.environmentIntensity = stg.data.envIntensity
    camera.fov = 40; camera.near = .05
    camera.position.set(spec.x ?? -.55, 1.35, .05); camera.lookAt(-.82, 1.22, 1.56); camera.updateProjectionMatrix()
    const lens = lensFor('agx'); lens.set({ dof: null })
    for (let i = 0; i < 3; i++) { stg.data.update(1 + i / 30, 1 / 30, camera); lens.render(stg.scene, camera, null, null, 1 / 30) }
    stg.scene.remove(coat)
    return renderer.domElement.toDataURL('image/jpeg', .92)
  }
  const place = spec.set ?? 'wheelhouse', stg = await stage(place, spec.light ?? '')
  const p = await person(stg, spec.who, place), s = { ...stg, ...p }
  for (const [who, o] of Object.entries(stg.actors)) o.actor.root.visible = who === spec.who
  const side = V(0, 1, 0).cross(s.face).normalize()
  s.key.position.copy(s.head).addScaledVector(s.face, .9).addScaledVector(side, -1.05).add(V(0, .55, 0)); s.key.target.position.copy(s.head).y -= .15
  s.rim.position.copy(s.head).addScaledVector(s.face, -1).addScaledVector(side, -.55).add(V(0, .65, 0)); s.rim.target.position.copy(s.head).y -= .2

  s.scene.environmentIntensity = spec.env ?? s.data.envIntensity ?? .2
  s.scene.fog = spec.fog === false ? null : s.data.fog
  s.key.intensity = spec.key ?? 5; s.rim.intensity = spec.rim ?? 13
  renderer.toneMappingExposure = s.data.exposure ?? 1
  const eyes = []
  s.actor.root.traverse(o => { if (o.isBone && /^eye_[LR]$/.test(o.name)) eyes.push(o.getWorldPosition(V(0, 0, 0))) })
  const mid = eyes.reduce((a, p) => a.add(p), V(0, 0, 0)).divideScalar(eyes.length || 1)
  camera.fov = spec.fov ?? 13.3
  const target = mid.clone().add(V(0, -.026 + (spec.lift ?? 0), 0))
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
  s.actor.root.traverse(o => { if (o.isLOD) console.warn('warning', spec.name, 'groom level', o.getCurrentLevel(), 'at', camera.position.distanceTo(mid).toFixed(2), 'm') })
  if (spec.ref === undefined) return renderer.domElement.toDataURL('image/jpeg', .94)
  const ref = await createImageBitmap(await (await fetch('/demos/faces/b-7.jpg')).blob())
  const out = Object.assign(document.createElement('canvas'), { width: W * 2, height: H }), g = out.getContext('2d')
  g.drawImage(ref, spec.ref, 0, W, H, 0, 0, W, H); g.drawImage(renderer.domElement, W, 0)
  return out.toDataURL('image/jpeg', .94)
}
window.ready = true
