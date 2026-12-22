// Test stage for kit/skin.js. window.face(spec) renders one still; window.perf(spec) times it.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createLens } from '../lens.js'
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

async function build(spec) {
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
  const az = { front: .06, three: .68, profile: 1.52 }[spec.view ?? 'front']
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
  renderer.toneMappingExposure = spec.exposure ?? 1
  s.rig.update(0)
  // settle the expression without a blink in frame
  for (let i = 0; i < 90; i++) s.face?.update(1 / 30, { mood: spec.mood ?? 'neutral', look: camera.position, still: true, ...spec.pose })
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
