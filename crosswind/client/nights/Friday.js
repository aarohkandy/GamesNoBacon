// Friday, "Bonded Stores" (cape): the dockers have lifted the company's launch out of the sea and hung
// it over the middle of the town, still streaming, its anchor swinging where the start arch frames it.
// Copper dusk, dry and windy, leaflets blowing over the quay.
// Owner: cape. PLACES.md section 7 has the plan. Nothing solid comes below 5.6 m.
import * as THREE from 'three'
import { District } from '../scenery-mesh.js'
import { crane } from '../scenery-harbour.js'
import { buildLaunch } from '../scenery-launch.js'
import { softPuff } from '../scenery-steamer.js'
import { setSky } from '../scenery-sky.js'
import { perches } from '../nights.js'
import { lay, tackle } from './cape-strew.js'

export const row = { fog: [0x8a5a50, 45, 200], sky: [0x34456a, 0xe08c52], key: [0xff9455, 2.8, [-46, 17, 22]], probe: [.55, 0xc89088], rain: 0 }

const rad = THREE.MathUtils.degToRad
const v = (x, y, z) => new THREE.Vector3(x, y, z)
// The launch hangs from a hook over the plaza's east side, bow to the west-south-west so that her port
// hawse, and the anchor under it, stand in the start arch's line from the south spawn (x 0, z 3). She is
// heeled 24 degrees to the south-east so that her deck and funnel show to the south.
const HANGS = v(5.3, 23, -2.4), HOOK = v(5.3, 39, -2.4)
const BOW = v(-.8, 0, .6), TILT = v(.6, 0, .8)
const UP = v(0, Math.cos(rad(24)), 0).addScaledVector(TILT, Math.sin(rad(24)))
// The dock crane outside the east wall, jib tip over the hook.
const CRANE = { x: 48, z: 8, height: 46.2, swing: Math.atan2(8 - HOOK.z, HOOK.x - 48), reach: Math.hypot(48 - HOOK.x, 8 - HOOK.z) }
const ANCHOR_FOOT = 5.6
const DOOR = v(-22.2, 3.5, 4.98) // on the upper floor: the plug below can burn away
const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }

// Falling water as threads of different lengths, to scroll down a card.
function streaks() {
  const W = 64, H = 256, data = new Uint8Array(W * H * 4).fill(255)
  for (let i = 3; i < data.length; i += 4) data[i] = 0
  for (let n = 0; n < 150; n++) {
    const x = Math.floor(hash(n, 1) * W), from = Math.floor(hash(n, 2) * H), long = 14 + Math.floor(hash(n, 3) * 90), bright = 90 + hash(n, 4) * 165
    for (let s = 0; s < long; s++) {
      const i = (((from + s) % H) * W + x) * 4 + 3
      data[i] = Math.max(data[i], bright * Math.sin((s + .5) / long * Math.PI))
    }
  }
  const map = new THREE.DataTexture(data, W, H)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

function anchor(m, drop) {
  const iron = 0x222528, red = 0x6e2a1e
  const foot = -drop, at = (x, y, z = 0) => v(x, foot + y, z)
  // Crown, shank, ring, and the stock across the arms' plane.
  m.span(at(0, .25), at(0, 3.85), .2, iron, 10)
  m.stone(0, foot + .28, 0, .34, .32, .26, iron, 0, 1)
  m.span(at(0, 3.45, -1.25), at(0, 3.45, 1.25), .13, iron, 8)
  for (const z of [-1.3, 1.3]) m.stone(0, foot + 3.45, z, .2, .2, .16, iron, 0, 1)
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, b = (i + 1) / 16 * Math.PI * 2
    m.span(at(Math.cos(a) * .3, 4.1 + Math.sin(a) * .3), at(Math.cos(b) * .3, 4.1 + Math.sin(b) * .3), .08, iron, 6)
  }
  // Two arms curving up from the crown to broad flukes.
  for (const s of [-1, 1]) {
    const curve = t => at(s * 1.55 * Math.sin(t * Math.PI / 2), .25 + 1.45 * (1 - Math.cos(t * Math.PI / 2)))
    for (let i = 0; i < 8; i++) m.span(curve(i / 8), curve((i + 1) / 8), .24 - i * .012, iron, 8)
    const tip = at(s * 1.62, 2.25), inner = at(s * .95, 1.45), outer = at(s * 1.95, 1.25)
    for (const z of [-.12, .12]) m.triangle(tip, inner.clone().setZ(z), outer.clone().setZ(z), red)
    m.triangle(inner.clone().setZ(-.12), outer.clone().setZ(.12), inner.clone().setZ(.12), red)
    m.triangle(inner.clone().setZ(-.12), outer.clone().setZ(-.12), outer.clone().setZ(.12), red)
  }
  // Stud-link chain up to the hawse, each link turned a quarter from the last.
  const link = new THREE.TorusGeometry(1, .24, 5, 10), turn = new THREE.Quaternion()
  for (let y = 4.45, i = 0; foot + y < -.1; y += .42, i++) {
    turn.setFromAxisAngle(v(0, 1, 0), i % 2 * Math.PI / 2)
    m.shape(link, iron, at(0, y), v(.19, .3, .19), turn)
  }
  link.dispose()
}

/** ctx: { scene, map, quality, b: { ground(x, z), find(name) }, lights: { spot1, spot2, point }, row, night, card(), cone() } */
export function build(ctx) {
  const group = new THREE.Group()

  // The crane, and the lantern bracket by the bonded store's door.
  const iron = new District()
  crane(iron, CRANE.x, CRANE.z, CRANE.height, CRANE.swing, CRANE.reach, true)
  iron.box(CRANE.x, -5.6, CRANE.z, 7.6, 2.8, 7.6, 0x57585a)
  iron.box(DOOR.x, DOOR.y + .2, DOOR.z, .28, .08, .28, 0x1c1f22)
  iron.box(DOOR.x, DOOR.y - .2, DOOR.z, .2, .05, .2, 0x1c1f22)
  iron.box(DOOR.x, DOOR.y + .26, DOOR.z - .14, .05, .05, .34, 0x1c1f22)
  iron.finish(group, 'Night / dock crane and bracket', false, 0xc4c8ca)

  // Everything hung swings about the hook.
  const pivot = new THREE.Group()
  pivot.name = 'Night / hung launch'
  pivot.position.copy(HOOK)
  group.add(pivot)
  const launch = buildLaunch()
  launch.group.position.copy(HANGS).sub(HOOK)
  launch.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(BOW, UP, BOW.clone().cross(UP)))
  launch.group.updateMatrix()
  pivot.add(launch.group)
  const hung = p => p.clone().applyMatrix4(launch.group.matrix)

  // Two strops under her, four cables to the hook, the hook's block, and weed hanging from the bottom.
  const rigging = new District(), none = v(0, 0, 0)
  for (const x of [-6, 6]) {
    const belt = launch.sling(x).map(hung)
    for (let i = 1; i < belt.length; i++) rigging.span(belt[i - 1], belt[i], .16, 0x6a5a40, 6)
    for (const end of [belt[0], belt[belt.length - 1]]) rigging.span(none, end, .09, 0x17181a, 6)
  }
  rigging.span(none, v(0, 3, 0), .12, 0x17181a, 6)
  rigging.box(0, -.4, 0, .7, 1, .7, 0x5c3420)
  for (let i = 0; i < 150; i++) {
    const x = hash(i, 5) * 18 - 9, ring = launch.sling(x)
    // Along the keel and the turn of the bilge, where the weed takes hold.
    const from = hung(ring[Math.floor(ring.length / 2 + (hash(i, 6) - .5) * ring.length * .45)])
    const long = .15 + hash(i, 7) ** 2 * 1.1, wide = .03 + hash(i, 8) * .07, lean = (hash(i, 9) - .5) * .25
    rigging.triangle(from.clone().add(v(-wide, 0, 0)), from.clone().add(v(wide, 0, 0)), from.clone().add(v(lean, -long, lean * .4)), hash(i, 10) < .6 ? 0x24361f : 0x3d4424)
  }
  rigging.finish(pivot, 'Night / slings and weed', false, 0xc4c8ca)

  // The anchor hangs plumb from the port hawse, whatever the hull does above it.
  const hawse = hung(v(launch.hawse.x, launch.hawse.y, -launch.hawse.z))
  const plumb = new THREE.Group()
  plumb.position.copy(hawse)
  pivot.add(plumb)
  const chain = new District()
  anchor(chain, HOOK.y + hawse.y - ANCHOR_FOOT)
  chain.finish(plumb, 'Night / anchor and chain', false, 0xc4c8ca).castShadow = true

  // Water still running out of her: three thin curtains, falling drops and rings where they land.
  const keel = x => hung(launch.keelAt(x)).add(HOOK)
  const water = streaks()
  water.repeat.set(1, 1)
  const at = [], uv = [], index = []
  for (const [i, x] of [-6.5, -1, 5].entries()) {
    const top = keel(x), half = BOW.clone().multiplyScalar(1.1)
    for (const [side, y, u, h] of [[-1, 0, 0, 0], [1, 0, 1, 0], [1, top.y, 1, top.y / 5], [-1, top.y, 0, top.y / 5]]) {
      at.push(top.x + half.x * side, y, top.z + half.z * side)
      uv.push(u + i * .37, h)
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  }
  const sheet = new THREE.BufferGeometry()
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  sheet.setIndex(index)
  const wet = opacity => new THREE.MeshBasicMaterial({ color: 0xffc69a, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
  const curtain = wet(.25)
  curtain.map = water
  const curtains = new THREE.Mesh(sheet, curtain)
  curtains.name = 'Night / water'
  group.add(curtains)
  // The tackle that dockers cut away from the launch hangs from every gutter, wet, and drips: rope, chain and weed.
  const hangs = perches(ctx.boxes, { gutters: true, every: 6, chance: .6, seed: 7 }).map(p => ({ ...p, y: p.y - .2 }))
  lay(group, hangs, tackle(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .28, metalness: .1, side: THREE.DoubleSide }), { lift: .03, name: 'Night / wet tackle' })
  const drops = new THREE.InstancedMesh(new THREE.PlaneGeometry(.035, .5), wet(.4), 300 + hangs.length * 2)
  drops.frustumCulled = false
  /** @type {{ x: number, z: number, top: number, start: number, slow?: boolean }[]} */
  const falls = Array.from({ length: 300 }, (_, i) => {
    const top = keel(hash(i, 11) * 17 - 9)
    return { x: top.x + (hash(i, 12) - .5) * 1.6, z: top.z + (hash(i, 13) - .5) * 1.6, top: top.y, start: hash(i, 14) }
  })
  // Two threads off the lower end of each rope, falling the rest of the way to the setts.
  const dripping = hangs.flatMap((p, i) => [0, 1].map(k => ({ x: p.x + p.nx * .1 + (k - .5) * .05, z: p.z + p.nz * .1, top: Math.max(.6, p.y - 2.3), start: hash(i, 20 + k), slow: true })))
  falls.push(...dripping)
  group.add(drops)
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(.78, 1, 20).rotateX(-Math.PI / 2), wet(.3), 14 + dripping.length)
  rings.frustumCulled = false
  const splashes = [...Array.from({ length: 14 }, (_, i) => falls[i * 21]), ...dripping]
  group.add(rings)

  // Sixty of the strikers' leaflets on the wind.
  const paper = new THREE.InstancedMesh(new THREE.PlaneGeometry(.2, .28), new THREE.MeshLambertMaterial({ color: 0xd8cfb8, side: THREE.DoubleSide }), 60)
  paper.name = 'Night / leaflets'
  paper.frustumCulled = false
  group.add(paper)

  // The lantern over the bonded store's south door.
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softPuff(), color: new THREE.Color(0xff6a1e).multiplyScalar(2.2), opacity: .8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  halo.position.copy(DOOR)
  halo.scale.setScalar(.9)
  group.add(halo)

  const dummy = new THREE.Object3D(), shade = new THREE.Color(), swing = new THREE.Quaternion(), lean = new THREE.Euler()
  const wrap = (n, half) => ((n + half) % (half * 2) + half * 2) % (half * 2) - half
  let fresh = false, on = false, began = 0

  function update(time) {
    if (fresh) {
      fresh = false
      on = true
      began = time
      setSky(ctx.scene, { zenith: 0x34456a, horizon: 0xe08c52, cloud: [0x3d3248, 0xffa45c], glow: 1.5, wind: 9, seaLight: .9 })
    }
    // She turns and sways over nine seconds; the anchor swings 0.6 m under her.
    const beat = time * Math.PI * 2 / 9
    pivot.rotation.set(rad(.6) * Math.sin(beat + 1.3), rad(4) * Math.sin(beat * .5), rad(.9) * Math.sin(beat))
    swing.setFromEuler(lean.set(.02 * Math.sin(time * 1.3 + 1), 0, .046 * Math.sin(time * .9)))
    plumb.quaternion.copy(pivot.quaternion).invert().multiply(swing)

    // The streams thin as she drains.
    const drained = THREE.MathUtils.smoothstep(time - began, 0, 60)
    water.offset.y = (time * 1.9) % 1
    curtain.opacity = .25 - .13 * drained
    for (const [i, drop] of falls.entries()) {
      const fallen = (time * (drop.slow ? 2.2 : 11) / drop.top + drop.start) % 1
      dummy.position.set(drop.x, drop.top * (1 - fallen * fallen), drop.z)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(1, .35 + fallen * 1.4, 1).multiplyScalar(i % 2 && drained > (i % 10) / 10 ? 0 : 1)
      dummy.updateMatrix()
      drops.setMatrixAt(i, dummy.matrix)
    }
    drops.instanceMatrix.needsUpdate = true
    for (const [i, drop] of splashes.entries()) {
      const age = (time * 1.7 + hash(i, 15)) % 1
      dummy.position.set(drop.x, .03, drop.z)
      dummy.scale.setScalar(drop.slow ? .05 + age * .22 : .12 + age * .55)
      dummy.updateMatrix()
      rings.setMatrixAt(i, dummy.matrix)
      rings.setColorAt(i, shade.setScalar(1 - age))
    }
    rings.instanceMatrix.needsUpdate = true
    if (rings.instanceColor) rings.instanceColor.needsUpdate = true

    for (let i = 0; i < 60; i++) {
      // Most of them scrape along the ground; every third is up and tumbling.
      const up = i % 3 === 0, speed = .7 + hash(i, 4) * .8, spin = hash(i, 5) * 6.3
      const gust = time * speed + .8 * Math.sin(time * .9 + spin)
      const y = up ? .3 + hash(i, 3) * 6 + Math.sin(time * 1.3 + spin) * .5 : .03 + .12 * Math.max(0, Math.sin(time * 2.7 + spin * 3)) ** 8
      dummy.position.set(wrap(hash(i, 1) * 60 - 30 + gust * 1.6, 30), y, wrap(hash(i, 2) * 60 - 30 + gust * .5, 30))
      if (up) dummy.rotation.set(time * 2.1 * speed + spin, time * 1.3 + spin, time * .7)
      else dummy.rotation.set(-Math.PI / 2 + .12 * Math.sin(time * 5 + spin), 0, spin + Math.sin(time + spin))
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      paper.setMatrixAt(i, dummy.matrix)
    }
    paper.instanceMatrix.needsUpdate = true

    const lamp = ctx.lights.point
    lamp.position.set(DOOR.x, DOOR.y - .2, DOOR.z + .45)
    lamp.color.set(0xff6a1e)
    Object.assign(lamp, { intensity: 120 * (1 + .08 * Math.sin(time * 9) * Math.sin(time * 23)), distance: 7, decay: 2 })
  }

  function shown(show) {
    if (show) { fresh = true; return }
    if (!on) return
    on = false
    setSky(ctx.scene)
  }
  return { group, update, shown }
}
