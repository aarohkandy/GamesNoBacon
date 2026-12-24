// Thursday, "Night Boat" (cape): the lit steamer coming in through black sea fog under a red flare,
// on a spring tide that brings her deck up to the sea wall.
// Owner: cape. PLACES.md section 6 has the plan. Nothing here is inside the walls but two lantern lights.
import * as THREE from 'three'
import { District } from '../scenery-mesh.js'
import { seaLevel } from '../scenery-coast.js'
import { setSky } from '../scenery-sky.js'
import { shoreLines, softPuff, steamer } from '../scenery-steamer.js'

export const row = { fog: [0x16282a, 8, 75], sky: [0x06101a, 0x1e3234], key: [0x6f8f9c, .35], probe: [.12, 0x6f8f9c], rain: 0 }

// The tide stands three metres up; the boat is drawn a quarter larger and lies a little south of the light.
const TIDE = 3, SEA = seaLevel + TIDE, SIZE = 1.25, BERTH = 2, FROM = -55, ARRIVES = 40, BURNS = 30
const HIGH = new THREE.Vector3(-41, 17, -9), LOW = new THREE.Vector3(-39, 9, -2)
const LANTERNS = [-17, -12, -7, -2, 3, 8]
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

  // Her passengers: forward of the deckhouse behind the bulwark, and two up on the boat deck.
  const people = new District()
  for (const [y, z, hat] of [[3, 2.2, .16], [3, 3.3, .13], [3, 6.4, .17], [3, 7.3, .12], [5.66, -6.2, .15], [5.66, -2.4, .18]]) passenger(people, 3.05, y, z, .8, hat)
  const rail = boat ? people.finish(boat, 'Night / passengers at the rail') : null
  if (rail) rail.visible = false

  // Her ropes and gangway at this height, run out once she is in.
  const lines = shoreLines(group, 'Night / spring tide gangway', SEA, SIZE, BERTH)

  // Lanterns standing on the sea wall's coping.
  const frames = new District(), panes = new District()
  for (const z of LANTERNS) {
    frames.post(-36.45, 1.04, z, .09, .08, 0x1c1f22, .06)
    for (const [dx, dz] of [[-.09, -.09], [.09, -.09], [-.09, .09], [.09, .09]]) frames.post(-36.45 + dx, 1.12, z + dz, .012, .3, 0x1c1f22, .012, 4)
    frames.post(-36.45, 1.42, z, .16, .11, 0x1c1f22, .02, 4)
    panes.box(-36.45, 1.27, z, .15, .28, .15, 0xffffff)
  }
  frames.finish(group, 'Night / quay lantern frames')
  const flames = panes.finish(group, 'Night / quay lantern glass')
  const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa452).multiplyScalar(4) })
  ;/** @type {THREE.Material} */ (flames.material).dispose()
  flames.material = flame
  const halos = points(LANTERNS.length, .9, puff, new THREE.Color(0xff9a44).multiplyScalar(.5))
  LANTERNS.forEach((z, i) => halos.geometry.attributes.position.setXYZ(i, -36.4, 1.3, z))
  group.add(halos)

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
  const fog = new THREE.Mesh(sheet, new THREE.MeshBasicMaterial({ map: puff, color: 0x1b2e31, transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide }))
  fog.renderOrder = 23
  group.add(fog)

  // The flare: a white-hot core, the red glare round it and the smoke it leaves.
  const glow = (scale, colour, opacity) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: colour, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
    sprite.scale.setScalar(scale)
    sprite.renderOrder = 24
    group.add(sprite)
    return sprite
  }
  const core = glow(1.3, new THREE.Color(0xff6a4a).multiplyScalar(30), 1), halo = glow(11, new THREE.Color(0xff3a22), .34)
  const trail = points(40, 1.7, puff, new THREE.Color(0x5a1710))
  group.add(trail)

  const flare = new THREE.Vector3(), warm = new THREE.Color(0xffa250), red = new THREE.Color(0xff3a22)
  const path = t => flare.lerpVectors(HIGH, LOW, t / BURNS).add({ x: Math.sin(t * .7) * .35, y: 0, z: Math.sin(t * .43) * .5 })
  let fresh = false, on = false, began = 0, before = Infinity, horn = -10

  function arrange() {
    on = true
    setSky(ctx.scene, { zenith: 0x06101a, horizon: 0x1e3234, cloud: [0x081017, 0x1b2a2c], glow: 0, seaLight: .16, wind: .7 })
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

    const burn = age % BURNS
    const flicker = 1 + .15 * (.6 * Math.sin(time * 37) + .4 * Math.sin(time * 61.7))
    const pop = 1 + 1.5 * Math.max(0, 1 - burn * 2.5)
    path(burn)
    core.position.copy(flare)
    halo.position.copy(flare)
    core.scale.setScalar(1.3 * flicker * pop)
    halo.scale.setScalar(11 * flicker * pop)
    const spot = ctx.lights.spot1
    spot.position.copy(flare)
    spot.target.position.set(flare.x + 7, 0, flare.z)
    spot.color.copy(red)
    Object.assign(spot, { intensity: 2500 * flicker * pop, distance: 60, decay: 2, angle: 1.4, penumbra: .7 })
    // Red under the flare and three yellow streaks under her ports, on the black water.
    sky?.lampAt.value[0].copy(flare)
    sky?.lampTint.value[0].setRGB(1.2, .11, .05).multiplyScalar(flicker)
    for (let i = 1; i < 4 && sky; i++) {
      sky.lampAt.value[i].set((boat?.position.x ?? steamer.x) + 4.5, SEA + 1.4, BERTH + (i - 2) * 9)
      sky.lampTint.value[i].setRGB(.5, .24, .06).multiplyScalar(stutter)
    }
    const smoke = trail.geometry.attributes.position, shade = trail.geometry.attributes.color
    for (let i = 0; i < smoke.count; i++) {
      const old = (i + (time * 4) % 1) / 4
      const born = burn - old
      path(Math.max(0, born))
      smoke.setXYZ(i, flare.x + old * .35 + Math.sin(i * 7.3 + time) * old * .08, flare.y + old * .28, flare.z + old * .12)
      const bright = born < 0 ? 0 : Math.max(0, 1 - old / 10)
      shade.setXYZ(i, bright, bright, bright)
    }
    smoke.needsUpdate = shade.needsUpdate = true

    // The quay lanterns: two of them light the Jetty.
    const lamp = ctx.lights.spot2, other = ctx.lights.point
    lamp.position.set(-36.2, 1.75, -12)
    lamp.target.position.set(-32, 0, -12)
    lamp.color.set(0xffa452)
    Object.assign(lamp, { intensity: 40, distance: 12, decay: 2, angle: 1.35, penumbra: .8 })
    other.position.set(-36.05, 1.7, -2)
    other.color.set(0xffa452)
    Object.assign(other, { intensity: 14, distance: 10, decay: 2 })
  }

  function shown(show) {
    if (show) { fresh = true; before = Infinity; horn = -10; return }
    if (!on) return
    on = false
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
  return { group, update, shown }
}
