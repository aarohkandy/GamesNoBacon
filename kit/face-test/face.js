// Test stage for kit/skin.js. window.face(spec) renders one still; window.perf(spec) times it.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createLens } from '../lens.js'
import { scanHead } from './scan.js'
import { createFace, createLanternRig } from '../skin.js'

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
renderer.autoClear = false
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
document.body.append(renderer.domElement)
const lens = createLens(renderer, { tonemap: 'aces', grade: { saturation: .95 }, ao: { intensity: 0, radius: .035 }, // the lens AO bands on a face this close; skin.js has its own cavity term
 
  bloom: { strength: .05, threshold: 1.2 }, grain: .022, vignette: .3 })
lens.setQuality('high')
const loader = new GLTFLoader()
const cache = new Map()
const urls = {
  mara: '/kit/humans/out/mara.glb',
  sil: '/kit/humans/out/sil.glb',
  ines: '/kit/humans/out/ines.glb',
}
let stage

// soft boxes for the highlights to find: a weak pale panel in front, cool strips at the sides
function cityRoom() {
  const room = new THREE.Scene()
  room.background = new THREE.Color(.012, .018, .028)
  const panel = (color, strength, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }))
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m)
  }
  panel(0xbfc8d6, .4, 3, 2, .8, 1.2, 3)
  panel(0x4b8fc4, 1.1, .7, 3, -3, .2, -1.4)
  panel(0x58b4a8, .7, .5, 3, 3, 0, -1)
  panel(0x6a4c38, .3, 4, 1.5, 0, -2.4, 1)
  return new THREE.PMREMGenerator(renderer).fromScene(room, .02).texture
}

// out-of-focus city: discs and tall window columns far behind, already soft
function cityBokeh(mid) {
  const group = new THREE.Group()
  let seed = 9
  const R = () => (seed = seed * 48271 % 2147483647) / 2147483647
  const sprite = (draw, blur) => {
    const c = document.createElement('canvas'); c.width = c.height = 256
    const x = c.getContext('2d'); x.filter = `blur(${blur}px)`; draw(x)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
  }
  const discs = [18, 30].map(blur => sprite(x => { x.fillStyle = 'rgba(255,255,255,.72)'; x.beginPath(); x.arc(128, 128, 98, 0, 7); x.fill(); x.lineWidth = 9; x.strokeStyle = '#fff'; x.stroke() }, blur))
  const towers = [0, 1, 2].map(() => sprite(x => {
    for (let y = 24; y < 232; y += 17) for (let i = 0; i < 4; i++) {
      if (R() < .38) continue
      x.fillStyle = `rgba(255,255,255,${.15 + R() * R() * .85})`; x.fillRect(58 + i * 36, y, 27, 9)
    }
  }, 7))
  const add = (texture, color, strength, sx, sy, x, y, z) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: new THREE.Color(color).multiplyScalar(strength), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
    m.scale.set(sx, sy, 1); m.position.set(mid.x + x, mid.y + y, mid.z + z); group.add(m)
  }
  const colours = [0x7fc4e8, 0x5fd8d0, 0xd9c79a, 0x9fb4ff, 0xc77fb0]
  for (let i = 0; i < 55; i++) {
    const z = -3 - R() * 6, spread = (1.15 - z) * .24, size = .09 + R() * R() * .28
    add(discs[R() < .5 ? 0 : 1], colours[Math.floor(R() * R() * 5)], .02 + R() * R() * .17, size, size, (R() - .5) * spread * 2, (R() - .62) * spread * 1.1, z)
  }
  for (const [c, x, y, w, h, k] of [[0x5aaee8, -.62, .06, .62, 1.5, 1.9], [0x6fd0c8, .62, .02, .56, 1.6, 1.5], [0xbfd6ff, 1.0, .32, .35, .8, .25], [0xd8b8ff, -1.1, -.12, .4, .9, .2], [0x6fb0d8, .34, .4, .3, .6, .18], [0x9fc8ff, -.36, .42, .3, .55, .16]])
    add(towers[Math.floor(R() * 3)], c, k, w, h, x, y, -4)
  for (let i = 0; i < 70; i++) { // small windows and street lamps further off
    const z = -5 - R() * 4, spread = (1.15 - z) * .24, size = .03 + R() * .05
    add(discs[0], colours[Math.floor(R() * 5)], .12 + R() * R() * .8, size, size, (R() - .5) * spread * 2, (R() - .7) * spread * .9, z)
  }
  return group
}

async function buildScan(spec) {
  const key = 'scan' + JSON.stringify([spec.face ?? '', spec.raw ?? false])
  if (stage?.key === key) return stage
  const head = await scanHead()
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x070b11)
  scene.environment = cityRoom()
  scene.add(head.scene, cityBokeh(head.mid))
  scene.updateMatrixWorld(true)
  const face = createFace(head.scene, { eyes: head.eyes, fake: .2, age: .45, wet: 0, iris: 0x3a4648, ...spec.face })
  const rig = createLanternRig(scene, { head: head.mid.clone().add(new THREE.Vector3(0, -.03, -.05)), city: true })
  face.lamp(rig.lamp)
  return stage = { key, scene, model: head.scene, face, rig, mid: head.mid }
}

async function build(spec) {
  if (spec.who === 'scan') return buildScan(spec)
  const key = spec.who + (spec.raw ? ':raw' : '') + (spec.hide ?? '') + JSON.stringify(spec.face ?? '')
  if (spec.ao !== undefined) lens.set({ ao: { intensity: spec.ao } })
  if (stage?.key === key) return stage
  const gltf = cache.get(spec.who) ?? await loader.loadAsync(spec.url ?? urls[spec.who])
  cache.set(spec.who, gltf)
  const { clone } = await import('three/addons/utils/SkeletonUtils.js')
  const model = clone(gltf.scene)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x05080b)
  scene.add(model)
  model.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false } })
  for (const name of spec.hide ?? []) model.traverse(o => { if (o.name === name) o.visible = false })
  const mixer = new THREE.AnimationMixer(model)
  const idle = gltf.animations.find(a => /idle/i.test(a.name))
  if (idle) { mixer.clipAction(idle).play(); mixer.update(.01) }
  scene.updateMatrixWorld(true)
  const eyes = ['eye_L', 'eye_R'].map(n => model.getObjectByName(n).getWorldPosition(new THREE.Vector3()))
  const mid = eyes[0].clone().add(eyes[1]).multiplyScalar(.5)
  const face = spec.raw ? null : createFace(model, { ...spec.face, base: new URL(spec.url ?? urls[spec.who], location.href).href })
  const rig = createLanternRig(scene, { head: mid.clone().add(new THREE.Vector3(0, -.03, -.05)), renderer })
  face?.lamp(rig.lamp)
  return stage = { key, scene, model, face, rig, mid }
}

const camera = new THREE.PerspectiveCamera(16, 1, .05, 30)
function frame(s, spec) {
  const az = spec.az ?? { front: .06, three: .68, profile: 1.52 }[spec.view ?? 'front']
  const target = s.mid.clone().add(new THREE.Vector3(0, spec.dy ?? -.028, -.035))
  const span = spec.span ?? .29 // metres of subject height in frame
  const dist = span / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  camera.position.set(Math.sin(az) * dist, .015, Math.cos(az) * dist).add(target)
  camera.lookAt(target)
}

window.face = async spec => {
  const w = spec.w ?? 1000, h = spec.h ?? 1250
  renderer.setSize(w, h)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  const s = await build(spec)
  frame(s, spec)
  lens.set(spec.dof === false ? { dof: null } : spec.who === 'scan' ? { dof: { focus: camera.position.distanceTo(s.mid) - .004, aperture: spec.aperture ?? 8 },
    grain: .03, vignette: .34, bloom: { strength: .07, threshold: .9 }, grade: { saturation: .88 } } : { dof: null })
  renderer.toneMappingExposure = spec.exposure ?? 1
  s.rig.update(0)
  // settle the expression without a blink in frame
  for (let i = 0; i < 90; i++) s.face?.update(1 / 30, { mood: spec.mood ?? 'neutral', look: s.mid ? new THREE.Vector3(camera.position.x, s.mid.y + .006, camera.position.z) : camera.position, still: true, ...spec.pose })
  lens.render(s.scene, camera, null, null, 1 / 60)
  lens.render(s.scene, camera, null, null, 1 / 60)
  return renderer.domElement.toDataURL('image/jpeg', .93)
}

// GPU cost of the frame: many renders, then a readPixels to drain the queue.
window.perf = async spec => {
  renderer.setSize(1440, 810)
  camera.aspect = 1440 / 810
  camera.updateProjectionMatrix()
  const s = await build(spec)
  frame(s, { ...spec, span: spec.span ?? .34 })
  const gl = renderer.getContext(), px = new Uint8Array(4)
  const run = n => {
    const t = performance.now()
    for (let i = 0; i < n; i++) { s.face?.update(1 / 60, { mood: 'grief', look: camera.position }); s.rig.update(i / 60); lens.render(s.scene, camera, null, null, 1 / 60) }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
    return (performance.now() - t) / n
  }
  run(30)
  const times = []
  for (let i = 0; i < 9; i++) times.push(run(40))
  times.sort((a, b) => a - b)
  return { ms: times[4], info: { ...renderer.info.render } }
}
window.ready = true
