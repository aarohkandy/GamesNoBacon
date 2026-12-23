import * as THREE from 'three'
import { preload, createPerson, setRenderer, setWet } from '../people.js'

const query = new URLSearchParams(location.search)
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.AgXToneMapping
document.body.prepend(renderer.domElement)
setRenderer(renderer)

// name, sun/lamp list [colour, intensity, direction, casts], sky/ground fill, environment panels, background
const LIGHTS = {
  cabin: { exposure: 1.35, back: 0x0b0908, wet: 0, fill: [0x6a5a4a, 0x15100c, .35],
    lamps: [[0xffc490, 3.6, [-.9, .45, .75], true], [0x8ea6c4, 1.1, [1.0, .35, -.8]], [0xc9a487, .35, [.8, -.1, .7]]],
    room: [[0xffc490, 5, [-2, 1.2, 1.4]], [0x394450, 1.2, [2, 1, -1.5]], [0x241a12, 1, [0, -2, 1]]] },
  street: { exposure: 1.3, back: 0x070a0e, wet: .8, fill: [0x55677e, 0x10100e, .55],
    lamps: [[0xc3d2e6, 2.1, [-.5, 1.2, .8], true], [0xffc27c, 2.6, [1.1, .35, -.75]], [0x9ab4d8, 1.8, [-1.0, .5, -.85]]],
    room: [[0x8298b8, 2.2, [0, 2.5, .5]], [0xffb066, 4, [2.4, .8, -1]], [0x1b2026, 1, [0, -2, 1]]] },
  dawn: { exposure: 1.15, back: 0x4a5058, wet: 0, fill: [0xaab6c4, 0x3a342c, 1.0],
    lamps: [[0xe4e6ea, 2.0, [-.8, .7, .8], true], [0xffd9b4, .9, [1.2, .25, -.5]], [0xb8c4d6, .5, [.6, .2, 1]]],
    room: [[0xd8dee8, 2.4, [-1.5, 1.8, 1.6]], [0x8a929e, 1.4, [2, 1, -1]], [0x4a4238, 1, [0, -2, 1]]] },
}

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(20, innerWidth / innerHeight, .05, 60)
const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: .85 }))
floor.receiveShadow = true
scene.add(floor)
const rig = new THREE.Group()
scene.add(rig)
const pmrem = new THREE.PMREMGenerator(renderer)
const environments = {}

// soft distant lights behind, so hair and shoulders read against something
const disc = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 29, 0, 7); g.filter = 'blur(3px)'; g.fill()
  return new THREE.CanvasTexture(c)
})()
const bokeh = new THREE.Group()
let seed = 5
const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
for (let i = 0; i < 70; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: disc, transparent: true, depthWrite: false, opacity: .12 + rand() * .2,
    color: [0x6f86a8, 0xb08a62, 0x8c96a0, 0x46606c][i % 4] }))
  s.position.set((rand() - .5) * 9, rand() * 3.2, -7 - rand() * 3)
  s.scale.setScalar(.07 + rand() * .14)
  bokeh.add(s)
}
scene.add(bokeh)

function light(name) {
  const L = LIGHTS[name]
  rig.clear()
  renderer.toneMappingExposure = L.exposure
  scene.background = new THREE.Color(L.back)
  setWet(L.wet)
  rig.add(new THREE.HemisphereLight(L.fill[0], L.fill[1], L.fill[2]))
  for (const [colour, intensity, dir, casts] of L.lamps) {
    const l = new THREE.DirectionalLight(colour, intensity)
    l.position.set(...dir).normalize().multiplyScalar(4)
    l.position.y += 1.2
    l.target.position.set(0, 1.2, 0)
    if (casts) {
      l.castShadow = true
      l.shadow.mapSize.set(2048, 2048)
      Object.assign(l.shadow.camera, { left: -1.2, right: 1.2, top: 1.3, bottom: -1.3, near: .5, far: 10 })
      l.shadow.radius = 2.5
      l.shadow.bias = -.0001
      l.shadow.normalBias = .02
    }
    rig.add(l, l.target)
  }
  environments[name] ??= (() => {
    const room = new THREE.Scene()
    room.background = new THREE.Color(L.back).multiplyScalar(2)
    for (const [colour, k, at] of L.room) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(k), side: THREE.DoubleSide }))
      m.position.set(...at); m.lookAt(0, 0, 0); room.add(m)
    }
    return pmrem.fromScene(room, .04).texture
  })()
  scene.environment = environments[name]
  scene.environmentIntensity = .45
}

let shown = []
async function show({ names, light: l = 'cabin', view = 'full', lod = 'hero', yaw = 14, feel, cue, clip, frames = 40 }) {
  renderer.setSize(innerWidth, innerHeight)
  await preload(names, { lod })
  for (const p of shown) p.dispose()
  light(l)
  shown = names.map((n, i) => {
    const p = createPerson(n, { lod })
    p.root.position.x = (i - (names.length - 1) / 2) * .78
    p.root.rotation.y = view === 'full' && names.length > 1 ? 0 : -THREE.MathUtils.degToRad(yaw)
    scene.add(p.root)
    return p
  })
  scene.updateMatrixWorld(true)
  for (const p of shown) { if (feel) p.feel(feel); if (clip) p.play(clip); if (cue) p.act(cue) }
  for (let i = 0; i < frames; i++) for (const p of shown) p.update(1 / 30, camera)
  scene.updateMatrixWorld(true)
  const eye = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3()
  const first = shown[0]
  first.bones['Bip01 LEye'].getWorldPosition(a)
  first.bones['Bip01 REye'].getWorldPosition(b)
  eye.addVectors(a, b).multiplyScalar(.5)
  camera.aspect = innerWidth / innerHeight
  const frame = (height, at, fov = 20) => {
    camera.fov = fov
    camera.aspect = innerWidth / innerHeight
    const d = height / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2))
    camera.position.set(at.x, at.y, at.z + d)
    camera.lookAt(at)
    camera.updateProjectionMatrix()
  }
  if (view === 'face') frame(.36, new THREE.Vector3(eye.x, eye.y - .035, eye.z), 16)
  else if (view === 'bust') frame(.75, new THREE.Vector3(eye.x, eye.y - .18, eye.z), 18)
  else frame(Math.max(2.05, names.length * .8 / camera.aspect), new THREE.Vector3(0, .93, 0))
  bokeh.visible = view !== 'full'
  renderer.render(scene, camera)
  return renderer.info.render
}
window.show = show
if (query.has('name')) {
  const run = () => show({ names: query.get('name').split(','), light: query.get('light') ?? 'cabin', view: query.get('view') ?? 'full', lod: query.get('lod') ?? 'hero' })
  const cast = await fetch('../cast.json').then(r => r.json())
  const nav = document.querySelector('nav')
  for (const [key, values] of [['name', Object.keys(cast.people)], ['light', Object.keys(LIGHTS)], ['view', ['full', 'bust', 'face']], ['lod', ['hero', 'near', 'far']]]) {
    const s = nav.appendChild(document.createElement('select'))
    for (const v of values) s.add(new Option(v, v, false, v === query.get(key)))
    s.onchange = () => { query.set(key, s.value); history.replaceState(null, '', '?' + query); run() }
  }
  await run()
}
window.ready = true
