// Game-frame stage for path A heads: body from kit/humans/out + head_<who>.glb rebound to its bones, lit by kit/skin.js.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createLens } from '../../lens.js'
import { createFace } from '../../skin.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
renderer.autoClear = false
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
document.body.append(renderer.domElement)
const lens = createLens(renderer, { tonemap: 'aces', ao: { intensity: 0, radius: .035 }, bloom: { strength: .06, threshold: 1.0 }, grain: .03, vignette: .32, grade: { saturation: .86 } })
lens.setQuality('high')
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), textures = new THREE.TextureLoader()

// attach a head GLB to a body: swap its bones for the body's by name, hide the body's own head pieces
async function assemble(who, spec) {
  const files = spec.ship ? 'out/ship' : 'out', t0 = performance.now()
  const [body, head] = await Promise.all([loader.loadAsync(`/kit/humans/out/${who}.glb`), loader.loadAsync(`/kit/humans/${files}/head_${who}${spec.ship === 'lite' ? '_lite' : ''}.glb`)])
  console.log('loaded', who, files, spec.ship ?? '', Math.round(performance.now() - t0), 'ms')
  const model = body.scene
  model.updateMatrixWorld(true); head.scene.updateMatrixWorld(true)
  if (spec.film) for (const o of model.getObjectsByProperty('isMesh', true)) if (o.name === 'body' || (/^skin_/.test(o.material.name) && !/^head/.test(o.name))) { // as film/acting/head.js behead()
    const g = o.geometry.clone(), J = g.attributes.skinIndex, Wt = g.attributes.skinWeight, B = o.skeleton.bones
    const above = v => [0, 1, 2, 3].reduce((s, k) => s + (/^(neck_01|head|eye_?[lr])$/i.test(B[J.getComponent(v, k)]?.name) ? Wt.getComponent(v, k) : 0), 0) > .5
    const src = g.index.array, keep = []
    for (let t = 0; t < src.length; t += 3) if (!(above(src[t]) && above(src[t + 1]) && above(src[t + 2]))) keep.push(src[t], src[t + 1], src[t + 2])
    g.setIndex(keep); o.geometry = g; o.userData.kept = true
  }
  for (const o of [...model.getObjectsByProperty('isMesh', true)])
    if (!o.userData.kept && (/^(body|brows|lashes|teeth|tongue|hair|eye_[LR]_mesh)/.test(o.name) || /^(skin|hair|brows|lashes|eyes|teeth|tongue)_/.test(o.material.name))) o.removeFromParent()
  // heads are authored on sil's skeleton; other bodies are taller or shorter, so the head moves to their head bone
  const d = model.getObjectByName('head').getWorldPosition(new THREE.Vector3()).sub(new THREE.Vector3(0, 1.5984, .0494))
  // the body's eye bones move to this head's eyeballs, or they would turn about the wrong centre
  for (const n of ['eye_L', 'eye_R']) {
    const a = head.scene.getObjectByName(n), b = model.getObjectByName(n)
    if (a && b) { b.position.copy(b.parent.worldToLocal(a.getWorldPosition(new THREE.Vector3()).add(d))); b.updateMatrixWorld(true) }
  }
  const meshes = head.scene.getObjectsByProperty('isMesh', true).slice()
  const jaw = head.scene.getObjectByName('jaw')
  if (jaw) model.getObjectByName('head').attach(jaw)
  for (const mesh of meshes) {
    const bones = mesh.skeleton.bones.map(b => model.getObjectByName(b.name) ?? b)
    model.add(mesh)
    mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4().makeTranslation(d).multiply(mesh.bindMatrix))
  }
  // groomed hair cards (kit/humans/hd), fitted to the ICT head before it was moved onto the body
  const groom = (await loader.loadAsync(`/kit/humans/hd/out/a/hair_${who}.glb`)).scene
  // the groom has its own filled scalp now; my export-time cards are only a fallback (spec.under)
  const under = head.scene.getObjectByName('hair')
  if (under) !spec.under ? under.removeFromParent() : under.material.color.setRGB(...(spec.underTint ?? [1.5, 1.2, 1.1]))
  groom.traverse(o => { if (o.isMesh) o.material.color.multiplyScalar(/scalp/.test(o.material.name) ? spec.scalpGain ?? 1 : spec.hairGain ?? 1) })
  model.getObjectByName('hair')?.removeFromParent()
  groom.position.set(0, 1.5963, .0557).add(d)
  model.add(groom); model.updateMatrixWorld(true)
  model.getObjectByName('head').attach(groom)
  // waxed cloth, not patent leather
  model.traverse(o => { if (o.isMesh && /coat|outfit|jumper|boot/.test(o.name)) { o.material.roughness = .82; o.material.metalness = 0; o.material.envMapIntensity = .35; o.material.color.multiply(new THREE.Color(.8, .82, 1.25)) } })
  model.getObjectByName('jumper_collar')?.removeFromParent()
  if (spec.noScalp) groom.traverse(o => { if (o.isMesh && /scalp/.test(o.material.name)) o.visible = false })
  const tex = async (file) => Object.assign(await textures.loadAsync(`/kit/humans/${files}/${file}`), { flipY: false, anisotropy: 8 })
  for (const mesh of meshes) {
    const m = mesh.material
    m.name = m.name.replace(/^(brows|lashes)_/, 'my$1_') // our own ribbons: skin.js must not regrow them
    const part = m.name.match(/^skin_\w+?_(face|head)$/)?.[1]
    if (part) {
      m.name = `skin_${part}`
      m.roughness = .68  // dull first, wet second
      m.userData = { specMap: await tex(`head_${who}_${part}_spec.jpg`), heightMap: await tex(`head_${who}_${part}_height.png`), heightDepth: .0016 }
    }
  }
  return model
}

// soft boxes for the highlights to find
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

// out-of-focus city: discs, window columns and signs far behind
function cityBokeh(mid) {
  const group = new THREE.Group()
  let seed = 9
  const R = () => (seed = seed * 48271 % 2147483647) / 2147483647
  const sprite = (draw, blur) => {
    const c = document.createElement('canvas'); c.width = c.height = 256
    const x = c.getContext('2d'); x.filter = `blur(${blur}px)`; draw(x)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
  }
  const discs = [5, 14].map(blur => sprite(x => { x.fillStyle = 'rgba(255,255,255,.72)'; x.beginPath(); x.arc(128, 128, 98, 0, 7); x.fill(); x.lineWidth = 9; x.strokeStyle = '#fff'; x.stroke() }, blur))
  const towers = [0, 1, 2].map(() => sprite(x => {
    for (let y = 24; y < 232; y += 13) for (let i = 0; i < 5; i++) {
      if (R() < .48) continue
      x.fillStyle = `rgba(255,255,255,${.15 + R() * R() * .85})`; x.fillRect(58 + i * 29, y, 17, 6)
    }
  }, 4))
  const bar = sprite(x => { x.fillStyle = '#fff'; x.fillRect(40, 108, 176, 40) }, 10)
  const add = (texture, color, strength, sx, sy, x, y, z) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: new THREE.Color(color).multiplyScalar(strength * 2.8), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
    m.scale.set(sx, sy, 1); m.position.set(mid.x + x, mid.y + y, mid.z + z); group.add(m)
  }
  const colours = [0x7fc4e8, 0x5fd8d0, 0xd9c79a, 0x9fb4ff, 0xc77fb0]
  for (let i = 0; i < 110; i++) {
    const z = -3 - R() * 6, spread = (1.15 - z) * .24, size = .03 + R() * R() * .13
    add(discs[R() < .5 ? 0 : 1], colours[Math.floor(R() * R() * 5)], .02 + R() * R() * .28, size, size, (R() - .5) * spread * 2, (R() - .62) * spread * 1.1, z)
  }
  for (const [c, x, y, w, h, k] of [[0x6fd0ff, -.74, .18, .42, .95, .55], [0x8fe0d8, .68, .05, .5, 1.3, .6], [0xbfd6ff, 1.0, .32, .35, .8, .3], [0xd8b8ff, -1.1, -.12, .4, .9, .25], [0x6fb0d8, .34, .4, .3, .6, .2], [0x9fc8ff, -.36, .42, .3, .55, .2]])
    add(towers[Math.floor(R() * 3)], c, k, w, h, x, y, -4)
  // building fronts: dim slabs with window grids, so the dark has depth like a city
  for (let i = 0; i < 16; i++) add(towers[i % 3], [0x7fc4e8, 0x5fd8d0, 0xd9c79a, 0x8fa8d0][i % 4], .12 + R() * .3, .22 + R() * .3, .6 + R() * .8, (R() - .5) * 2.6, -.25 + (R() - .5) * .5, -4.6 - R())
  add(bar, 0x2fb8e8, 1.3, .55, .5, -.55, .27, -4.2)
  add(bar, 0x35d8c0, .8, .075, 1.5, .66, -.02, -4.1)
  add(bar, 0x35d8c0, .7, .5, .34, .7, .10, -4.1)
  return group
}

// the Cycles light: soft cool key from camera right, warm low fill from the left, blue rims along the jaw
function lights(scene, head, spec) {
  const at = (x, y, z) => head.clone().add(new THREE.Vector3(x, y, z))
  const spot = (color, intensity, x, y, z, angle, shadow) => {
    const l = new THREE.SpotLight(color, intensity, 6, angle, .9, 2)
    l.position.copy(at(x, y, z)); l.target.position.copy(head); scene.add(l, l.target)
    if (shadow) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.radius = 9; l.shadow.bias = -.0002; l.shadow.normalBias = .002; l.shadow.camera.near = .2; l.shadow.camera.far = 3 }
    return l
  }
  const key = spot(0xcbd8ee, spec.key ?? 4.6, .85, .35, .75, .42, true)
  spot(0xffb088, spec.fill ?? .45, -1.0, -.05, .7, .5)
  spot(0x3f8cff, spec.rim ?? 1.5, .7, .05, -.55, .4, true)
  spot(0x58a6ff, spec.rim2 ?? 1.2, -.72, .12, -.5, .4, true)
  spot(0xaebfe0, spec.top ?? 1.2, .1, .8, -.15, .4)
  return key.position.clone()
}

let stage
async function build(spec) {
  const who = spec.who ?? 'sil', id = JSON.stringify([who, spec.ship, spec.under, spec.underTint, spec.hairGain, spec.scalpGain, spec.noScalp, spec.key, spec.fill, spec.rim])
  if (stage?.id === id) return stage
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0e1824)
  scene.environment = cityRoom()
  const model = await assemble(who, spec)
  scene.add(model)
  model.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false } })
  scene.updateMatrixWorld(true)
  const eyes = ['eye_L', 'eye_R'].map(n => model.getObjectByName(n).getWorldPosition(new THREE.Vector3()))
  const mid = eyes[0].clone().add(eyes[1]).multiplyScalar(.5)
  mid.z -= .012
  scene.add(cityBokeh(mid))
  model.traverse(o => { if (/^mybrows_/.test(o.material?.name)) { o.material.color.setRGB(.032, .013, .007); o.material.envMapIntensity = 0; o.material.roughness = 1 } })
  const face = createFace(model, { freckles: 0, fake: .35, age: .3, wet: .05, iris: 0x46524c, base: new URL(`/kit/humans/hd/out/a/hair_${who}.glb`, location.href).href })
  face.lamp(lights(scene, mid.clone().add(new THREE.Vector3(0, -.03, -.03)), spec))
  // inside of the mouth falls to black; only the front upper teeth catch a soft hint
  model.traverse(o => {
    if (/^teeth_/.test(o.material?.name)) {
      const p = o.geometry.attributes.position, box = new THREE.Box3().setFromBufferAttribute(p), c = []
      const midY = (box.min.y + box.max.y) / 2
      for (let i = 0; i < p.count; i++) {
        const front = THREE.MathUtils.smoothstep(p.getZ(i), box.max.z - .022, box.max.z)
        const k = (p.getY(i) > midY ? .75 : .2) * (.06 + .94 * front)
        c.push(k, k * .96, k * .9)
      }
      o.geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
      o.material.vertexColors = true; o.material.roughness = .4; o.material.envMapIntensity = .15; o.material.needsUpdate = true
    }
    if (/^tongue_/.test(o.material?.name)) { o.material.color.setRGB(.035, .009, .01); o.material.roughness = .6; o.material.envMapIntensity = .1 }
  })
  return stage = { id, scene, model, face, mid }
}

const camera = new THREE.PerspectiveCamera(13.3, 745 / 411, .05, 30)
window.face = async spec => {
  const w = spec.w ?? 1490, h = spec.h ?? 822
  renderer.setSize(w, h); camera.aspect = w / h
  const s = await build(spec)
  const span = spec.span ?? .272, az = spec.az ?? .15
  const dist = span / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  const target = s.mid.clone().add(new THREE.Vector3(0, spec.dy ?? -.041, -.02))
  camera.position.set(Math.sin(az) * dist, .03, Math.cos(az) * dist).add(target)
  camera.lookAt(target); camera.updateProjectionMatrix()
  lens.set({ dof: { focus: camera.position.distanceTo(s.mid) - .008, aperture: spec.aperture ?? 4 } })
  renderer.toneMappingExposure = spec.exposure ?? 1.2
  s.model.traverse(o => { if (o.morphTargetInfluences) o.morphTargetInfluences.fill(0) })
  for (let i = 0; i < 90; i++) s.face.update(1 / 30, { mood: spec.mood ?? 'neutral', look: camera.position, still: true })
  if (spec.morphs) s.model.traverse(o => { for (const [name, v] of Object.entries(spec.morphs)) { const i = o.morphTargetDictionary?.[name]; if (i !== undefined) o.morphTargetInfluences[i] = v } })
  if (spec.ident) { // every mesh a flat colour of its own, to see which one a flaw belongs to
    const tint = { head: 0xff0000, scarf: 0x0066ff, body: 0x00ff00 }, seen = []
    s.model.traverse(o => { if (o.isMesh) { const mat = o.material.name; const c = o.name === 'scarf' ? tint.scarf : o.name === 'body' || o.userData.kept ? tint.body : /^skin_/.test(mat) ? tint.head : /coat|outfit|jumper|collar/.test(o.name) ? 0x888888 : 0x333300; o.material = new THREE.MeshBasicMaterial({ color: c, side: o.material.side }); seen.push(o.name + ':' + mat + (o.userData.kept ? ':kept' : '')) } })
    console.log('loaded meshes', seen.join(' '))
  }
  lens.render(s.scene, camera, null, null, 1 / 60)
  lens.render(s.scene, camera, null, null, 1 / 60)
  return renderer.domElement.toDataURL('image/jpeg', .94)
}
window.ready = true
