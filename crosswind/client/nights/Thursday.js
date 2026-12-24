// Thursday, "Night Boat" (cape): the company's boat coming in under a string of red parachute flares
// that turn the whole town red, on a spring tide that brings her deck up to the sea wall.
// Owner: cape. PLACES.md section 6 has the plan. Nothing here stands inside the walls.
import * as THREE from 'three'
import { District } from '../scenery-mesh.js'
import { seaLevel } from '../scenery-coast.js'
import { setSky } from '../scenery-sky.js'
import { shoreLines, softPuff, steamer } from '../scenery-steamer.js'
import { perches } from '../nights.js'
import { lay, openGround, silk } from './cape-strew.js'
import { sail, tarp, limewash } from './cloth.js'

// The town's light is the key: red from a fixed quarter so its shadows stand still, teal in the shade.
export const row = { fog: [0x2a1214, 14, 95], sky: [0x05070d, 0x4a1a18], key: [0xff4a30, 2.2, [-30, 34, 20]], probe: [.18, 0x4a7078], rain: 0 }

// The tide stands three metres up; the boat is drawn a quarter larger and lies a little south of the light.
const TIDE = 3, SEA = seaLevel + TIDE, SIZE = 1.25, BERTH = 2, FROM = -55, ARRIVES = 40
// Where each flare's parachute has sunk to when the next one over it pops; one pops every nine seconds.
const FLARES = [[-44, 20, -9], [-32, 26, 4], [-20, 30, 18], [-6, 30, 28], [8, 27, 32]], EVERY = 9, BURNS = FLARES.length * EVERY, SINKS = 3.5
// Lanterns on the sea wall; the two at the Jetty stand tall on their own posts and throw pools.
const LANTERNS = [-17, -7, 3, 8], TALL = [-12, -2]
const SHIPS = ['barque alongside', 'brig in the roads', 'south basin trader', 'north basin trader', 'clipper at anchor']

// A passenger at the rail against the lit ports: coat, hat, hands on the teak. 1.75 m before scaling.
function passenger(mesh, x, y, z, size, hat) {
  const at = (dx, dy, dz) => new THREE.Vector3(x + dx * size, y + dy * size, z + dz * size)
  const coat = 0x15181c, skin = 0x2a2320
  for (const side of [-.1, .1]) mesh.post(x, y, z + side * size, .075 * size, .82 * size, coat, .09 * size)
  mesh.post(x, y + .7 * size, z, .25 * size, .72 * size, coat, .17 * size)
  mesh.stone(x, y + 1.38 * size, z, .17 * size, .14 * size, .25 * size, coat, 0, 1)
  mesh.stone(x, y + 1.61 * size, z, .11 * size, .13 * size, .11 * size, skin, 0, 1)
  mesh.post(x, y + 1.69 * size, z, hat * size, .025 * size, coat, hat * size, 10)
  mesh.post(x, y + 1.71 * size, z, .1 * size, .1 * size, coat, .085 * size)
  for (const side of [-.24, .24]) {
    mesh.span(at(0, 1.34, side), at(.12, 1.08, side * 1.1), .055 * size, coat)
    mesh.span(at(.12, 1.08, side * 1.1), at(.34, 1.05, side * .8), .045 * size, coat)
  }
}

// A parachute over its flare (the flare at the origin): twelve gores of silk, light and dark in turn,
// bright at the hem where the flare catches it, open at the crown, the hem scalloped between its cords.
function parachute() {
  const at = [], tint = [], GORES = 12, RINGS = [.16, .6, 1.05, 1.5], shade = [0x2a0806, 0x55100a, 0xa8301c, 0xff8a58]
  const colour = new THREE.Color()
  const put = (p, hex, gain = 1) => { colour.set(hex).multiplyScalar(gain); at.push(...p); tint.push(colour.r, colour.g, colour.b) }
  // Half steps round the crown: a cord at every even one, a belly of silk at every odd one.
  const silk = (half, ring) => {
    const a = half / GORES * Math.PI, out = half % 2 ? 1.07 : 1
    const hem = ring === RINGS.length - 1 ? (half % 2 ? .3 : 0) : 0
    return [Math.cos(a) * Math.sin(RINGS[ring]) * 1.6 * out, 2.1 + Math.cos(RINGS[ring]) * 1.35 + hem, Math.sin(a) * Math.sin(RINGS[ring]) * 1.6 * out]
  }
  for (let half = 0; half < GORES * 2; half++) {
    const gain = Math.floor(half / 2) % 2 ? .4 : 1
    for (let ring = 0; ring < RINGS.length - 1; ring++)
      for (const [h, r] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) put(silk(half + h, ring + r), shade[ring + r], gain)
  }
  for (let cord = 0; cord < GORES; cord += 2) {
    const [x, y, z] = silk(cord * 2, RINGS.length - 1), side = .028 / Math.hypot(x, z)
    put([x - z * side, y, z + x * side], 0x7a3424)
    put([x + z * side, y, z - x * side], 0x7a3424)
    put([0, .12, 0], 0xffb080)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3))
  return geometry
}

function points(count, size, map, colour) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3))
  const cloud = new THREE.Points(geometry, new THREE.PointsMaterial({ map, color: colour, size, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  cloud.frustumCulled = false
  return cloud
}

/** ctx: { scene, map, quality, b: { ground(x, z), find(name) }, lights: { spot1, spot2, point }, row, night, card(), cone() } */
export function build(ctx) {
  const group = new THREE.Group()
  const puff = softPuff()
  const find = name => ctx.b.find(name)
  const boat = find('Solis / night boat'), moored = find('Solis / steamer shore lines'), sea = find('The strait')
  const windows = /** @type {any} */ (find('Solis / night boat windows'))?.material
  const ports = /** @type {any} */ (find('Solis / night boat lamps'))?.material
  const sky = /** @type {any} */ (find('High pressure'))?.material.uniforms
  const list = names => names.map(name => find('Solis / ' + name)).filter(o => o !== undefined)
  const ships = list(SHIPS), sloops = list(Array.from({ length: 12 }, (_, i) => 'sloop ' + (i + 1)))
  const mist = list(Array.from({ length: 6 }, (_, i) => 'sea mist ' + i))

  // Her passengers: forward of the deckhouse behind the bulwark (the two on the boat deck hung in the air).
  const people = new District()
  for (const [y, z, hat] of [[3, 2.2, .16], [3, 3.3, .13], [3, 6.4, .17], [3, 7.3, .12]]) passenger(people, 3.05, y, z, .8, hat)
  const rail = boat ? people.finish(boat, 'Night / passengers at the rail') : null
  if (rail) rail.visible = false

  // Her ropes and gangway at this height, run out once she is in.
  const lines = shoreLines(group, 'Night / spring tide gangway', SEA, SIZE, BERTH)

  // Lanterns standing on the sea wall's coping, where nobody can reach to walk through them.
  const frames = new District(), panes = new District()
  const lamps = [...LANTERNS.map(z => [z, 1.27]), ...TALL.map(z => [z, 3])]
  for (const [z, y] of lamps) {
    frames.post(-36.45, 1.04, z, .09, .08, 0x1c1f22, .06)
    if (y > 2) frames.post(-36.45, 1.1, z, .045, y - 1.25, 0x1c1f22, .032, 8)
    for (const [dx, dz] of [[-.09, -.09], [.09, -.09], [-.09, .09], [.09, .09]]) frames.post(-36.45 + dx, y - .15, z + dz, .012, .3, 0x1c1f22, .012, 4)
    frames.post(-36.45, y + .15, z, .16, .11, 0x1c1f22, .02, 4)
    panes.box(-36.45, y, z, .15, .28, .15, 0xffffff)
  }
  // One warm lantern on the wall at the end of each main sight line, at the height of a door lintel: the
  // plaza's north and both ways in, the way out to Jetty and to B. Bracketed to the brick, 15 cm proud.
  const ENDS = [[-3, -11.4], [4, -12.4], [-8.5, 5.6], [9, 5.4], [-17, 3], [-14, -7.5], [21, -8], [21, 8]]
  const spots = perches(ctx.boxes, { height: [2.7, 2.85], every: 2, chance: 1, seed: 5 })
  const wallLamps = ENDS.map(([x, z]) => spots.reduce((best, p) => Math.hypot(p.x - x, p.z - z) < Math.hypot(best.x - x, best.z - z) ? p : best, spots[0]))
  for (const p of wallLamps) {
    const out = (d, y) => [p.x + p.nx * d, y, p.z + p.nz * d]
    frames.box(...out(.07, p.y + .2), p.nx ? .14 : .05, .05, p.nz ? .14 : .05, 0x1c1f22)
    frames.box(...out(.17, p.y + .17), .16, .05, .16, 0x1c1f22)
    panes.box(...out(.17, p.y), .13, .26, .13, 0xffffff)
  }
  ctx.night.addLamps(wallLamps.map(p => ({ x: p.x + p.nx * .4, y: p.y, z: p.z + p.nz * .4, color: [13, 7, 2.3], radius: 8, soft: .35, mark: 'thursday-wall', night: 'Thursday' })))
  // The crate stack right of the north start turns only its shaded faces to that team. The flares'
  // own red, in the lamp grid: one share from their side of the sky onto its top and east face, and
  // the little that the red-lit setts throw back up its front.
  ctx.night.addLamps([
    { x: -9.2, y: 4.3, z: -23.6, color: [90, 8, 4.5], dir: [-2.8, -2.9, -2], inner: .93, outer: .8, radius: 7.5, soft: .5, mark: 'thursday-crate', night: 'Thursday' },
    { x: -11.2, y: .45, z: -28.3, color: [6, .5, .3], radius: 3.5, soft: .8, mark: 'thursday-crate', night: 'Thursday' }
  ])
  frames.finish(group, 'Night / quay lantern frames')
  const flames = panes.finish(group, 'Night / quay lantern glass')
  const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa452).multiplyScalar(4) })
  ;/** @type {THREE.Material} */ (flames.material).dispose()
  ;/** @type {any} */ (flames).material = flame
  const halos = points(lamps.length, .9, puff, new THREE.Color(0xff9a44).multiplyScalar(.5))
  lamps.forEach(([z, y], i) => halos.geometry.attributes.position.setXYZ(i, -36.4, y, z))
  group.add(halos)
  ctx.night.addLamps(LANTERNS.map(z => ({ x: -36.3, y: 1.4, z, color: [13, 7, 2.3], radius: 6, soft: .3, mark: 'thursday-quay', night: 'Thursday' })))

  // Burnt-out parachute silk caught on every gutter of the town and on the sea wall's coping, and smoke
  // lying along the lanes: the same red and the same smell in every street, not only under the flares.
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: THREE.DoubleSide })
  const draped = perches(ctx.boxes, { gutters: true, every: 5.5, chance: .8, seed: 11 }).map(p => ({ ...p, y: p.y - .15 }))
  for (let z = -33; z <= 33; z += 5.2) draped.push({ x: -36.5, y: 1.04, z, nx: 1, nz: 0, scale: .42 })
  lay(group, draped, silk(), cloth, { lift: .02, name: 'Night / burnt silk' })
  const lanes = openGround(ctx.boxes, 110, 21, 1.2)
  const haze = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lanes.flatMap(([x, z], i) => [x, .5 + 1.2 * (i % 5) / 4, z]), 3)),
    new THREE.PointsMaterial({ map: puff, color: 0x3a1210, size: 7, transparent: true, opacity: .2, depthWrite: false }))
  haze.name = 'Night / lane smoke'
  haze.frustumCulled = false
  haze.renderOrder = 22
  group.add(haze)

  // Black fog lying on the water along the wall, eight soft banks in one mesh.
  const banks = []
  for (let i = 0; i < 8; i++) banks.push({ z: -35 + i * 10, y: SEA + 2.2 + (i % 3) * .4, dx: (i % 2) * .7 })
  const sheet = new THREE.BufferGeometry(), at = [], uv = [], index = []
  banks.forEach((bank, i) => {
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      at.push(-38 - bank.dx, bank.y + (v - .5) * 5, bank.z + (u - .5) * 20)
      uv.push(u, v)
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  })
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  sheet.setIndex(index)
  const fog = new THREE.Mesh(sheet, new THREE.MeshBasicMaterial({ map: puff, color: 0x2c1416, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide }))
  fog.renderOrder = 23
  group.add(fog)

  // The parachute flares: a gored silk dome with its cords, the burning star and its glare,
  // a rope of smoke leaning back to the boat, and embers dropping.
  const chutes = new THREE.InstancedMesh(parachute(), new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide, fog: false }), FLARES.length)
  chutes.name = 'Night / parachutes'
  chutes.frustumCulled = false
  group.add(chutes)
  const cores = points(FLARES.length, 1.6, puff, new THREE.Color(0xff8a6a).multiplyScalar(14))
  const glares = points(FLARES.length, 9, puff, new THREE.Color(0xff3a22).multiplyScalar(.6))
  const embers = points(60, .16, puff, new THREE.Color(0xff7a32).multiplyScalar(4))
  for (const cloud of [cores, glares, embers]) {
    /** @type {THREE.PointsMaterial} */ (cloud.material).fog = false
    cloud.renderOrder = 24
    group.add(cloud)
  }
  // Each rope: two strips crossed, eighteen metres, thickening and fading from the flare.
  const LINKS = 24, ropeGeometry = new THREE.BufferGeometry(), ropeIndex = []
  const ropeAt = new Float32Array(FLARES.length * 2 * (LINKS + 1) * 2 * 3), ropeTint = new Float32Array(ropeAt.length / 3 * 4), ropeUv = new Float32Array(ropeAt.length / 3 * 2)
  for (let f = 0; f < FLARES.length; f++) for (let k = 0; k < 2; k++) for (let i = 0; i <= LINKS; i++) for (let e = 0; e < 2; e++) {
    const n = ((f * 2 + k) * (LINKS + 1) + i) * 2 + e, t = i / LINKS
    ropeTint.set([1 - .45 * t, .32 - .2 * t, .22 - .12 * t, .85 * (1 - t) * Math.min(1, t * 9 + .25)], n * 4)
    ropeUv.set([e * .5 + .25, t * 5 + f * .37], n * 2)
    if (i < LINKS && e === 0) ropeIndex.push(n, n + 1, n + 3, n, n + 3, n + 2)
  }
  ropeGeometry.setAttribute('position', new THREE.BufferAttribute(ropeAt, 3))
  ropeGeometry.setAttribute('color', new THREE.BufferAttribute(ropeTint, 4))
  ropeGeometry.setAttribute('uv', new THREE.BufferAttribute(ropeUv, 2))
  ropeGeometry.setIndex(ropeIndex)
  const billow = softPuff()
  billow.wrapS = billow.wrapT = THREE.RepeatWrapping
  const ropes = new THREE.Mesh(ropeGeometry, new THREE.MeshBasicMaterial({ map: billow, color: new THREE.Color(1.5, 1.5, 1.5), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }))
  ropes.name = 'Night / smoke ropes'
  ropes.frustumCulled = false
  ropes.renderOrder = 23
  group.add(ropes)

  const warm = new THREE.Color(0xffa250), star = new THREE.Vector3(), dummy = new THREE.Object3D()
  const stars = FLARES.map(() => new THREE.Vector3())
  let fresh = false, on = false, began = 0, before = Infinity, horn = -10

  function arrange() {
    on = true
    setSky(ctx.scene, { zenith: 0x05070d, horizon: 0x4a1a18, cloud: [0x0c080c, 0x35100e], glow: 0, seaLight: .2, wind: .7 })
    if (sea) sea.position.y = SEA
    if (rail) rail.visible = true
    if (boat) boat.scale.setScalar(SIZE)
    if (moored) moored.visible = false
    for (const bank of mist) bank.visible = false
  }

  function update(time, game) {
    if (fresh) { fresh = false; began = time; arrange() }
    const age = time - began
    // Everything moored rides the tide with her.
    for (const [i, ship] of ships.entries()) ship.position.y = SEA + .06 * Math.sin(time * .6 + i)
    for (const [i, sloop] of sloops.entries()) sloop.position.y = SEA + .1 * Math.sin(time * .9 + i * 1.7)
    const near = THREE.MathUtils.smootherstep(age, 0, ARRIVES)
    if (boat) {
      boat.position.set(FROM + (steamer.x - FROM) * near, SEA + .07 * Math.sin(time * .8), BERTH)
      boat.rotation.z = THREE.MathUtils.degToRad(1) * Math.sin(time * .7)
    }
    lines.visible = near > .999

    // The horn at twenty seconds of the live round: every port stutters with it.
    const left = game?.phase === 'live' ? game.remaining : Infinity
    if (left <= 20 && before > 20) horn = time
    before = left
    const stutter = time - horn < 2.6 ? (Math.sin((time - horn) * 41) + Math.sin((time - horn) * 17) > 0 ? 1 : .12) : 1
    windows?.color.copy(warm).multiplyScalar(5 * stutter)
    ports?.color.setScalar(3 * stutter)

    // Each flare pops high, then sinks and swings under its parachute until it is popped again.
    for (const [f, [x, y, z]] of FLARES.entries()) {
      const since = ((age - f * EVERY) % BURNS + BURNS) % BURNS
      const sway = Math.sin(time * .6 + f * 2.1)
      star.set(x + sway * .9, y + SINKS * (1 - since / BURNS), z + Math.cos(time * .47 + f) * .6)
      stars[f].copy(star)
      const burst = Math.max(0, 1 - since * 1.6)
      const gutter = 1 + .2 * (.6 * Math.sin(time * 37 + f * 9) + .4 * Math.sin(time * 61.7 + f * 4)) + burst * 4
      cores.geometry.attributes.position.setXYZ(f, star.x, star.y, star.z)
      glares.geometry.attributes.position.setXYZ(f, star.x, star.y, star.z)
      cores.geometry.attributes.color.setXYZ(f, gutter, gutter, gutter)
      glares.geometry.attributes.color.setXYZ(f, gutter, gutter, gutter)
      dummy.position.copy(star)
      dummy.rotation.set(0, f, -sway * .12)
      dummy.scale.setScalar(1.15 * Math.min(1, .15 + since * 1.3))
      dummy.updateMatrix()
      chutes.setMatrixAt(f, dummy.matrix)
      // The rope falls away towards the boat, waving more the older its smoke.
      const toBoat = Math.atan2(BERTH - z, steamer.x - x), long = 18 * Math.min(1, .1 + since / 5)
      const dx = Math.cos(toBoat) * .42, dz = Math.sin(toBoat) * .42
      for (let k = 0; k < 2; k++) for (let i = 0; i <= LINKS; i++) {
        const t = i / LINKS, along = t * long
        const wave = Math.sin(t * 11 - time * .9 + f * 3) * t * 1.1
        const cx = star.x + dx * along - dz * wave, cy = star.y - along * .86 + Math.sin(t * 7 + time * .5) * t * .4, cz = star.z + dz * along + dx * wave
        const half = .12 + t * 1.3
        for (let e = 0; e < 2; e++) {
          const side = (e ? half : -half)
          const n = ((f * 2 + k) * (LINKS + 1) + i) * 2 + e
          ropeAt[n * 3] = cx + (k ? 0 : side)
          ropeAt[n * 3 + 1] = cy
          ropeAt[n * 3 + 2] = cz + (k ? side : 0)
        }
      }
    }
    for (const cloud of [cores, glares]) cloud.geometry.attributes.position.needsUpdate = cloud.geometry.attributes.color.needsUpdate = true
    chutes.instanceMatrix.needsUpdate = true
    ropeGeometry.attributes.position.needsUpdate = true
    billow.offset.y = -(time * .11) % 1
    for (let i = 0; i < 60; i++) {
      const from = stars[i % FLARES.length], fall = (time * .28 + i * .618) % 1
      embers.geometry.attributes.position.setXYZ(i, from.x + Math.sin(i * 9.1 + time) * fall * 1.4, from.y - fall * fall * 13, from.z + Math.cos(i * 5.3 + time) * fall * 1.4)
      embers.geometry.attributes.color.setXYZ(i, 1 - fall, 1 - fall, 1 - fall)
    }
    embers.geometry.attributes.position.needsUpdate = embers.geometry.attributes.color.needsUpdate = true

    // Every new star lifts the whole town for a moment.
    row.key[1] = 2.2 * (1 + .5 * Math.exp(-3 * (age % EVERY)))
    // The one light that travels: red on her decks and the wall from the flare over the boat.
    const over = ctx.lights.point
    over.position.copy(stars[0])
    over.color.set(0xff3a22)
    Object.assign(over, { intensity: 600, distance: 40, decay: 2 })
    sky?.lampAt.value[0].copy(stars[0])
    sky?.lampTint.value[0].setRGB(1.2, .11, .05)
    sky?.lampAt.value[1].copy(stars[1])
    sky?.lampTint.value[1].setRGB(.7, .07, .03)
    for (let i = 2; i < 4 && sky; i++) {
      sky.lampAt.value[i].set((boat?.position.x ?? steamer.x) + 4.5, SEA + 1.4, BERTH + (i - 2.5) * 14)
      sky.lampTint.value[i].setRGB(.5, .24, .06).multiplyScalar(stutter)
    }

    // The lane smoke drifts east on the sea wind and breathes.
    haze.position.set(1.4 * Math.sin(time * .11), .15 * Math.sin(time * .3), .9 * Math.sin(time * .09 + 1))
    ;/** @type {THREE.PointsMaterial} */ (haze.material).opacity = .2 + .05 * Math.sin(time * .4)
    ctx.night.level('thursday-quay', 1 + .08 * Math.sin(time * 12) * Math.sin(time * 29))

    // The fog banks slide along the wall and breathe.
    fog.position.set(.25 * Math.sin(time * .19), .22 * Math.sin(time * .23), 4 * Math.sin(time * .07))

    // The two tall lanterns on the wall throw their pools across the Jetty.
    for (const [i, lamp] of [ctx.lights.spot1, ctx.lights.spot2].entries()) {
      const z = TALL[i]
      lamp.position.set(-36.2, 3, z)
      lamp.target.position.set(-29.5, 0, z)
      lamp.color.set(0xffa452)
      Object.assign(lamp, { intensity: 110 * (1 + .06 * Math.sin(time * 11 + i * 2) * Math.sin(time * 27)), distance: 14, decay: 2, angle: .85, penumbra: .8 })
    }
  }

  function shown(show) {
    if (show) { fresh = true; before = Infinity; horn = -10; return }
    if (!on) return
    on = false
    row.key[1] = 2.2
    setSky(ctx.scene)
    if (sea) sea.position.y = seaLevel
    if (rail) rail.visible = false
    if (boat) { boat.position.set(steamer.x, seaLevel, steamer.z); boat.rotation.z = 0; boat.scale.setScalar(1) }
    if (moored) moored.visible = true
    windows?.color.set(0x10181c)
    ports?.color.setScalar(1)
    for (const ship of ships) ship.position.y = seaLevel
    for (const bank of mist) bank.visible = true
  }
  // Where a coat was lost against dark stone: an old sail and a tarpaulin over the two dark stacks, lime wash on the sea wall's end.
  sail(group, 'sail on the south stack', [-27, 0, 7.45], 3.2, 2.25, Math.PI)
  tarp(group, 'tarpaulin on the plaza stack', [-5.75, 0, 15.15], 3.3, 2.2, Math.PI)
  limewash(group, 'lime wash on the sea wall', [-31.2, 0, -10.5], 5.4, 1.28, Math.PI / 2)
  return { group, update, shown }
}
