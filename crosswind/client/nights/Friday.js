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
import { CRATE } from '../../shared/night-rules.js'
import { lay, tackle } from './cape-strew.js'

// The air is clear to 60 m and the eye opens a little, so that a navy coat stands off a wall in shade
// (with light-table.js's shade for this night).
export const row = { fog: [0x826266, 60, 220], sky: [0x34456a, 0xe08c52], key: [0xffa26a, 2.8, [-46, 17, 22]], probe: [.62, 0x8ea2d0], exposure: 1.18, rain: 0 }

const rad = THREE.MathUtils.degToRad
const v = (x, y, z) => new THREE.Vector3(x, y, z)
// The launch hangs from a hook over the plaza's east side, bow to the west-south-west so that her port
// hawse, and the anchor under it, stand in the start arch's line from the south spawn (x 0, z 3). She is
// heeled 24 degrees to the south-east so that her deck and funnel show to the south.
const HANGS = v(5.3, 29, -2.4), HOOK = v(5.3, 45, -2.4)
const BOW = v(-.8, 0, .6), TILT = v(.6, 0, .8)
const UP = v(0, Math.cos(rad(24)), 0).addScaledVector(TILT, Math.sin(rad(24)))
// The dock crane outside the east wall, jib tip over the hook.
const CRANE = { x: 48, z: 8, height: HOOK.y + 11.2, swing: Math.atan2(8 - HOOK.z, HOOK.x - 48), reach: Math.hypot(48 - HOOK.x, 8 - HOOK.z) }
const ANCHOR_FOOT = 10   // high enough that the guns are seen coming down under it, from the start arch and on the run
const DOOR = v(-22.2, 3.5, 4.98) // on the upper floor: the plug below can burn away
const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }

// Falling water as broken threads to scroll down a card: ropes and gaps across it, beads along each.
function streaks() {
  const W = 128, H = 256, data = new Uint8Array(W * H * 4).fill(255)
  for (let i = 3; i < data.length; i += 4) data[i] = 0
  for (let n = 0; n < 230; n++) {
    const x = Math.floor(hash(n, 1) * W), from = Math.floor(hash(n, 2) * H), long = 8 + Math.floor(hash(n, 3) ** 2 * 80)
    const rope = Math.max(0, .45 + .75 * Math.sin(x * .19 + 1) * Math.sin(x * .071 + 2)), bright = (110 + hash(n, 4) * 145) * rope
    for (let s = 0; s < long; s++) {
      const y = (from + s) % H, i = (y * W + x) * 4 + 3
      data[i] = Math.max(data[i], bright * Math.sin((s + .5) / long * Math.PI) * (.75 + .25 * Math.sin(s * .35 + n)))
    }
  }
  const map = new THREE.DataTexture(data, W, H)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

// The crate's column of light: soft at both sides, nothing at its foot, fading as it climbs.
function column() {
  const W = 32, H = 128, data = new Uint8Array(W * H * 4).fill(255)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x + .5) / W * 2 - 1, v = (y + .5) / H
    data[(y * W + x) * 4 + 3] = 255 * Math.exp(-((u * 2.1) ** 2)) * (1 - u * u) * THREE.MathUtils.smoothstep(v, 0, .05) * (1 - v) ** .6
  }
  const map = new THREE.DataTexture(data, W, H)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

// A dark wet patch with a pale copper edge where the water falls: normal blending, so it darkens the setts.
function wetPatch() {
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot((x + .5) / size * 2 - 1, (y + .5) / size * 2 - 1), rim = Math.exp(-(((r - .82) / .08) ** 2))
    const inside = Math.max(0, 1 - r) ** .5 * (r < 1 ? 1 : 0)
    const dark = .6 * inside, bright = 0 * rim
    // broken white water in the middle of it
    const froth = r < .7 && hash(x * 3, y * 5) > .62 + r * .4 ? 1 - r : 0
    data.set([Math.round(255 * (.1 * (1 - bright) + .95 * bright) + 190 * froth), Math.round(255 * (.07 * (1 - bright) + .62 * bright) + 160 * froth), Math.round(255 * (.06 * (1 - bright) + .38 * bright) + 140 * froth), Math.round(255 * Math.min(1, dark + bright + .3 * froth))], (y * size + x) * 4)
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.colorSpace = THREE.SRGBColorSpace
  map.needsUpdate = true
  return map
}

function anchor(m, drop) {
  const iron = 0x4a4e54, weed = 0x1f3a1c, hawser = 0x8a7a58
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
    // A flat curved palm of plate iron on each arm, a spade 1.1 m long and a metre across, a hand thick.
    const palm = []
    for (let i = 0; i < 14; i++) {
      const t = i / 14 * Math.PI * 2, along = .56 * Math.sin(t) * (1 + .08 * Math.cos(t)), across = .5 * Math.cos(t) * (1 - .38 * Math.sin(t))
      palm.push([s * (1.62 + across * .9 + along * .22), 2.02 + along * 1.05 - across * across * .12])
    }
    for (const z of [-.045, .045]) for (let i = 1; i < palm.length - 1; i++) m.triangle(at(...palm[0]).setZ(z), at(...palm[i]).setZ(z), at(...palm[i + 1]).setZ(z), iron)
    for (let i = 0; i < palm.length; i++) {
      const [x0, y0] = palm[i], [x1, y1] = palm[(i + 1) % palm.length]
      m.triangle(at(x0, y0).setZ(-.045), at(x1, y1).setZ(-.045), at(x1, y1).setZ(.045), iron)
      m.triangle(at(x0, y0).setZ(-.045), at(x1, y1).setZ(.045), at(x0, y0).setZ(.045), iron)
    }
    // Weed hanging off the palm and the arm, long, torn and green-black.
    for (let k = 0; k < 4; k++) {
      const x = s * (1.25 + k * .27), y = 1.35 + k * .22, len = .7 + k * .12
      m.triangle(at(x - .05, y), at(x + .05, y), at(x + .02 * s, y - len), weed)
      m.triangle(at(x + .02, y), at(x + .09, y - .1), at(x + .06 * s, y - len * .7), weed)
    }
  }
  // A weed beard on the crown, and a piece of torn hawser hanging off the ring, frayed at its end.
  for (let k = 0; k < 5; k++) m.triangle(at(-.2 + k * .1, .75), at(-.12 + k * .1, .75), at(-.18 + k * .1 + (k % 2 - .5) * .1, .38 - k % 3 * .1), weed)
  m.span(at(.28, 4.05), at(.5, 3.0), .035, hawser, 6)
  m.span(at(.5, 3.0), at(.44, 2.55), .03, hawser, 6)
  for (const [dx, dy] of [[-.07, -.2], [0, -.32], [.08, -.24], [.04, -.16]]) m.triangle(at(.44, 2.6), at(.5 + dx, 2.55 + dy), at(.38 + dx, 2.62 + dy), hawser)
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
  crane(iron, CRANE.x, CRANE.z, CRANE.height, CRANE.swing, CRANE.reach, true, 2.6)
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
  const rigging = new District()
  for (const x of [-6, 6]) {
    const belt = launch.sling(x).map(hung)
    for (let i = 1; i < belt.length; i++) rigging.span(belt[i - 1], belt[i], .16, 0x6a5a40, 6)
    for (const end of [belt[0], belt[belt.length - 1]]) rigging.span(v(0, -.6, 0), end, .15, 0x17181a, 6)
  }
  // The hook block under the jib tip: two falls to a red-lead block with its sheaves, and a thick hook.
  const tip = v(CRANE.x + Math.cos(CRANE.swing) * CRANE.reach, -4.2 + CRANE.height, CRANE.z - Math.sin(CRANE.swing) * CRANE.reach).sub(HOOK)
  for (const side of [-.35, .35]) rigging.span(v(tip.x, tip.y, tip.z + side), v(0, 1.6, side * .6), .09, 0x17181a, 6)
  rigging.box(0, 1.2, 0, 1.1, 1.5, .8, 0x7a2a1a)
  for (const side of [-.45, .45]) rigging.post(side, .72, 0, .26, .1, 0x1c1f22, .26, 14)
  rigging.span(v(0, .9, 0), v(0, -.55, 0), .15, 0x222528, 8)
  rigging.box(0, -.5, 0, .9, .7, .7, 0x5c3420)
  rigging.box(0, -.9, 0, .5, .4, .5, 0x222528)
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
  const iron_ = /** @type {THREE.Mesh} */ (chain.finish(plumb, 'Night / anchor and chain', false, 0xc4c8ca))
  iron_.castShadow = true
  ;/** @type {any} */ (iron_).material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .3, side: THREE.DoubleSide })

  // Water still running out of her: three thin curtains, falling drops and rings where they land.
  const keel = x => hung(launch.keelAt(x)).add(HOOK)
  const water = streaks()
  water.repeat.set(1, 1)
  const at = [], uv = [], index = [], fade = []
  const lands = []
  for (const [i, x] of [-6.5, -1, 5].entries()) {
    const top = keel(x)
    lands.push(top)
    // Two sheets crossing, so the stream reads from every side. Nothing at their sides and nothing
    // below roof height, each strand of them ending at its own height: no edge and no veil on a man.
    for (const [k, half] of [BOW.clone().multiplyScalar(1.25), BOW.clone().cross(v(0, 1, 0)).multiplyScalar(1.25)].entries()) {
      const first = at.length / 3, ACROSS = 8, ROWS = [[0, 0], [.07, .1], [.16, .34], [.34, .6], [.64, .85], [1, 1]]
      for (const [r, [share, bright]] of ROWS.entries()) for (let c = 0; c <= ACROSS; c++) {
        const side = c / ACROSS * 2 - 1, seed = i * 20 + k * 10 + c
        const ragged = r > 0 && r < ROWS.length - 1 ? (hash(seed, 70) - .5) * .09 * Math.min(1, share * 6) : 0
        const wide = (1 + (1 - share) * .9) * (1 + (r < ROWS.length - 1 ? (hash(seed, 71 + r) - .5) * .25 : 0))
        const high = Math.max(0, share + ragged)
        at.push(top.x + half.x * side * wide, top.y * high, top.z + half.z * side * wide)
        uv.push((side + 1) / 2 + (i + k) * .37, high * top.y / 7)
        const lit = bright * (1 - Math.abs(side) ** 2) * (.45 + .55 * hash(seed, 80))
        fade.push(lit, lit, lit)
      }
      for (let r = 0; r < ROWS.length - 1; r++) for (let c = 0; c < ACROSS; c++) {
        const p = first + r * (ACROSS + 1) + c, q = p + ACROSS + 1
        index.push(p, p + 1, q + 1, p, q + 1, q)
      }
    }
  }
  const sheet = new THREE.BufferGeometry()
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  sheet.setAttribute('color', new THREE.Float32BufferAttribute(fade, 3))
  sheet.setIndex(index)
  // Water close to the eye is invisible: streaks fade out completely inside 3 m and are full strength from 9 m.
  const wet = opacity => {
    const material = new THREE.MeshBasicMaterial({ color: 0xffc69a, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying float vEye;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n  vEye = length(mvPosition.xyz);')
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vEye;\nvoid main() {').replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a *= smoothstep(3., 9., vEye);')
    }
    return material
  }
  const curtain = wet(.95)
  curtain.vertexColors = true
  curtain.map = water
  const curtains = new THREE.Mesh(sheet, curtain)
  curtains.name = 'Night / water'
  group.add(curtains)
  // The tackle that dockers cut away from the launch hangs from every gutter, wet, and drips: rope, chain and weed.
  const hangs = perches(ctx.boxes, { gutters: true, every: 6, chance: .6, seed: 7 }).map(p => ({ ...p, y: p.y - .2 }))
  lay(group, hangs, tackle(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .28, metalness: .1, side: THREE.DoubleSide }), { lift: .03, name: 'Night / wet tackle' })
  const SPRAY = 80
  const drops = new THREE.InstancedMesh(new THREE.PlaneGeometry(.022, .4), wet(.55), 1300 + hangs.length * 2 + SPRAY * 3)
  drops.frustumCulled = false
  /** @type {{ x: number, z: number, top: number, start: number, slow?: boolean, cx?: number, cz?: number }[]} */
  const falls = Array.from({ length: 1300 }, (_, i) => {
    const top = keel(hash(i, 11) * 17 - 9)
    return { x: top.x + (hash(i, 12) - .5) * 2.4, z: top.z + (hash(i, 13) - .5) * 2.4, top: top.y, start: hash(i, 14), cx: top.x, cz: top.z }
  })
  // Two threads off the lower end of each rope, falling the rest of the way to the setts.
  const dripping = hangs.flatMap((p, i) => [0, 1].map(k => ({ x: p.x + p.nx * .1 + (k - .5) * .05, z: p.z + p.nz * .1, top: Math.max(.6, p.y - 2.3), start: hash(i, 20 + k), slow: true })))
  falls.push(...dripping)
  group.add(drops)
  const splash = new THREE.MeshBasicMaterial({ map: wetPatch(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
  const rings = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), splash, 3)
  rings.frustumCulled = false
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

  // The crate's column of light stood on the Plaza as a pale box with straight sides, over whoever
  // was there (night-things.js). This one is soft and starts above a man's head; it blinks with hers.
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: column(), color: 0xffc060, opacity: .34, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  beacon.name = 'Night / crate column'
  beacon.center.set(.5, 0)
  beacon.position.set(CRATE.x, 2.8, CRATE.z)
  beacon.scale.set(2.4, 27, 1)
  beacon.visible = false
  group.add(beacon)
  let theirs = null
  function column_() {
    if (!theirs) {
      const thing = ctx.scene.getObjectByName('Night rule / crate')
      const beam = thing?.children.find(o => /** @type {any} */ (o).geometry?.type === 'CylinderGeometry')
      if (!beam) return
      theirs = /** @type {any} */ (beam)
      theirs.material.visible = false
      // its lamp's glow is three and a half metres across: down on the setts it veils a man too
      thing.traverse(o => { if (/** @type {any} */ (o).isSprite) o.scale.setScalar(.65) })
    }
    beacon.visible = theirs.visible && theirs.parent.visible
  }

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

    column_()
    // The streams thin as she drains.
    const drained = THREE.MathUtils.smoothstep(time - began, 0, 60)
    water.offset.y = (time * 1.9) % 1
    curtain.opacity = .95 - .4 * drained
    for (const [i, drop] of falls.entries()) {
      const fallen = (time * (drop.slow ? 2.2 : 11) / drop.top + drop.start) % 1
      // Threads break into spray and spread as they fall; every third holds to the stream.
      const out = drop.slow ? 1 : 1 + fallen * (i % 3 ? 2.2 : .35)
      dummy.position.set(drop.cx === undefined ? drop.x : drop.cx + (drop.x - drop.cx) * out, drop.top * (1 - fallen * fallen), drop.cz === undefined ? drop.z : drop.cz + (drop.z - drop.cz) * out)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(1, .35 + fallen * 1.4, 1).multiplyScalar(i % 2 && drained > (i % 10) / 10 ? 0 : 1)
      dummy.updateMatrix()
      drops.setMatrixAt(i, dummy.matrix)
    }
    // The splash where each stream lands: short bright specks thrown out and falling back, knee high.
    let n = falls.length
    for (const [l, land] of lands.entries()) for (let k = 0; k < SPRAY; k++) {
      const age = (time * 1.7 + hash(k, 30 + l)) % 1, angle = hash(k, 40 + l) * Math.PI * 2, reach = .15 + age * (.5 + 1.1 * hash(k, 50 + l))
      dummy.position.set(land.x + Math.cos(angle) * reach, .04 + (.55 * hash(k, 60 + l) + .2) * Math.sin(Math.PI * age), land.z + Math.sin(angle) * reach)
      dummy.rotation.set(0, angle, 0)
      dummy.scale.set(.8 + hash(k, 90 + l) * .6, .2 + .45 * hash(k, 95 + l) * (1 - age), 1).multiplyScalar(age > .85 ? 0 : 1)
      dummy.updateMatrix()
      drops.setMatrixAt(n++, dummy.matrix)
    }
    drops.instanceMatrix.needsUpdate = true
    // The dark wet patch where each stream lands, breathing a little, and the rings its drops make.
    for (const [i, land] of lands.entries()) {
      dummy.position.set(land.x, .028, land.z)
      dummy.scale.setScalar(1.25 + .06 * Math.sin(time * 1.9 + i))
      dummy.updateMatrix()
      rings.setMatrixAt(i, dummy.matrix)
      rings.setColorAt(i, shade.setScalar(1))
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

    // Copper light thrown back up off the wet plaza: the only way she has a lit belly, and a rim on the anchor.
    const bounce = ctx.lights.spot1
    bounce.position.set(4, 1, 2)
    bounce.target.position.set(1, 18, -9)
    bounce.color.set(0xff9455)
    Object.assign(bounce, { intensity: 900, distance: 45, decay: 2, angle: .55, penumbra: 1 })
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
