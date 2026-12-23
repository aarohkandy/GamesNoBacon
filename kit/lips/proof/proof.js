// window.strip({url, id, mood, times:[[t,label]], title, yaw}) -> one row of frames as a data URL
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createFace, createLanternRig } from '../../skin.js'
import { createLips, loadTrack, sample } from '../lips.js'

const W = 300, H = 334
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(W, H)
renderer.shadowMap.enabled = true
renderer.toneMapping = THREE.ACESFilmicToneMapping
const loader = new GLTFLoader()
const stages = new Map()

async function stage(url) {
  if (stages.has(url)) return stages.get(url)
  const gltf = await loader.loadAsync(url)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x10151b)
  const model = gltf.scene
  scene.add(model)
  model.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.morphTargetInfluences?.fill(0) } })
  const idle = gltf.animations.find(a => /idle/i.test(a.name))
  if (idle) { const m = new THREE.AnimationMixer(model); m.clipAction(idle).play(); m.update(.01) }
  scene.updateMatrixWorld(true)
  const eyes = ['eye_L', 'eye_R'].map(n => model.getObjectByName(n).getWorldPosition(new THREE.Vector3()))
  const mid = eyes[0].clone().add(eyes[1]).multiplyScalar(.5)
  // a finished head brings its own materials; the MPFB bodies need skin.js
  const own = /head_/.test(url)
  const face = own ? { update() {}, lamp() {} } : createFace(model, { base: new URL(url, location.href).href })
  const rig = createLanternRig(scene, { head: mid.clone().add(new THREE.Vector3(0, -.03, -.05)), renderer })
  rig.update(0)
  face.lamp(rig.lamp)
  scene.add(new THREE.HemisphereLight(0xc8d4e0, 0x403428, .5))
  const s = { scene, model, face, mid, lips: createLips(model) }
  stages.set(url, s)
  return s
}

const camera = new THREE.PerspectiveCamera(16, W / H, .05, 30)
window.strip = async ({ url, id, mood = 'neutral', times, title, yaw = .2, span = .17 }) => {
  const s = await stage(url)
  const track = await loadTrack(new URL(`../data/${id}.json`, location.href))
  const out = document.createElement('canvas')
  out.width = W * times.length; out.height = H + 34
  const g = out.getContext('2d')
  g.fillStyle = '#000'; g.fillRect(0, 0, out.width, out.height)
  const target = s.mid.clone().add(new THREE.Vector3(0, -.038, -.02))
  const dist = span / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  camera.position.set(Math.sin(yaw) * dist, 0, Math.cos(yaw) * dist).add(target)
  camera.lookAt(target)
  const now = {}
  for (let i = 0; i < times.length; i++) {
    const [t, label] = times[i]
    for (let k = 0; k < 90; k++) s.face.update(1 / 30, { mood, look: camera.position, still: true, mouth: 0 })
    s.lips.apply({ track, time: t }, 0)
    renderer.render(s.scene, camera)
    g.drawImage(renderer.domElement, i * W, 34)
    sample(track, t, now)
    g.fillStyle = '#fff'; g.font = '18px sans-serif'
    g.fillText(`${label}  ${t.toFixed(2)}s`, i * W + 8, 22)
    g.font = '13px monospace'
    g.fillText(`jaw ${(now.jawOpen || 0).toFixed(2)} close ${(now.mouthClose || 0).toFixed(2)}`, i * W + 8, H + 26)
  }
  g.fillStyle = '#ffd890'; g.font = '16px sans-serif'; g.fillText(title, 8, H + 6)
  return out.toDataURL('image/jpeg', .9)
}
window.ready = true
