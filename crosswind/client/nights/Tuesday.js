// Tuesday, "Standpipe": tram No. 9 through the station wall.
// Owner: blackwater. PLACES.md has the plan.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { alsoWait, scannedMaterial } from '../materials.js'
import { streetModel } from '../wrecks-models.js'
import { litter } from './litter.js'

// A field left out keeps today's value. fog: [colour, near, far]. sky: [zenith, horizon]. key: [colour,
// intensity, position]. exposure (times today's). rain: 0..1.6. lampTint (avenue lamps). lampLevel.
// fires: [brazier, north car, west car] lit or not.
export const row = { fog: [0x9a9ca4, 30, 150], sky: [0x50627e, 0xd9bd98], key: [0xffc08a, 1.8, [30, 10, -12]], lampLevel: .3, rain: 0, fires: /** @type {(boolean|string)[]} */ (['off', 'off', false]) }

// The wreck came out of the station's west belfry, high over Clock Court, where the north gate's defenders
// begin the day. It hangs tail in the torn wall, clear of the corner house (x -8.5) and of 5.6 m, its long
// side to their first view and low enough to pass under the score board. The place is settled: do not move it.
export const WALL = { x: -9.2, y: 10.2, z: -39.35, r: 1.8 }
export const TRAM = { x: -6, y: 8.3, z: -34.8, yaw: .5, pitch: .14, roll: -.1, size: 1.05 }
// The car as built, before `size`.
const CAR = { w: 2.66, h: 3.35, length: 10.6 }
const MODEL = { width: .447, height: .636, length: 2 }
const WATER = .092

const live = typeof window !== 'undefined' && typeof Image !== 'undefined'
let seed = 9
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)

// A soft blot, bright in the middle and gone at the edges, for mist and ripples.
function soft(size = 32) {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot((x + .5) / size * 2 - 1, (y + .5) / size * 2 - 1)
    const v = 255 * Math.max(0, 1 - d) ** 1.6
    data.set([v, v, v, 255], (y * size + x) * 4)
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

// The torn mouth of the hole: a ragged black plate with the brickwork standing round it in loose courses,
// two rails and their sleepers hanging out, and what has already fallen lying on the string course below.
function breach(group, ground, floor) {
  const edge = Array.from({ length: 22 }, (_, i) => {
    const a = i / 22 * Math.PI * 2, r = WALL.r * (.72 + rand() * .42)
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)
  })
  const mouth = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(edge)), new THREE.MeshBasicMaterial({ color: 0x080605 }))
  mouth.position.set(WALL.x, WALL.y, WALL.z)
  mouth.name = 'No. 9 / hole'
  group.add(mouth)

  const brick = live ? scannedMaterial('brick', { roughness: .9 }) : new THREE.MeshStandardMaterial({ roughness: .9 })
  const bricks = new THREE.InstancedMesh(new THREE.BoxGeometry(.23, .11, .12), brick, 270 + ground.length * 2)
  bricks.name = 'No. 9 / torn brick'
  bricks.castShadow = true
  const at = new THREE.Object3D(), tone = new THREE.Color()
  let n = 0
  const lay = (x, y, z, sx, sy, sz, turn, colour) => {
    at.position.set(x, y, z)
    at.rotation.set((rand() - .5) * .7, (rand() - .5) * .9, turn)
    at.scale.set(sx, sy, sz)
    at.updateMatrix()
    bricks.setMatrixAt(n, at.matrix)
    bricks.setColorAt(n++, tone.set(colour).multiplyScalar(.75 + rand() * .5))
  }
  const fired = () => [0x8d5444, 0x7a4a3c, 0xa2907a, 0x6e6258][Math.floor(rand() * 4)]
  // Ragged courses round the mouth: single bricks and clumps still bonded together.
  for (let i = 0; i < edge.length; i++) for (let k = 0; k < 5; k++) {
    const a = edge[i], b = edge[(i + 1) % edge.length], t = (k + rand() * .6) / 5, out = 1 + rand() * .16
    const clump = rand() < .2
    lay(WALL.x + (a.x + (b.x - a.x) * t) * out, WALL.y + (a.y + (b.y - a.y) * t) * out, WALL.z + rand() * .22,
      clump ? 2.2 + rand() : 1, clump ? 2.4 + rand() : 1, clump ? 2 : 1, (rand() - .5) * (clump ? .5 : 1.4), fired())
  }
  // What is left of the window frames, painted joinery standing out of the mouth at all angles.
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2, r = WALL.r * (.75 + rand() * .45)
    lay(WALL.x + Math.cos(a) * r, WALL.y + Math.sin(a) * r, WALL.z + .3 + rand() * .5,
      5 + rand() * 6, .55, .5, a + (rand() - .5) * 1.6, i % 3 ? 0xd9d2c0 : 0x4f4438)
  }
  // The heap on the string course below.
  for (let i = 0; i < 52; i++) lay(WALL.x + (rand() - .5) * 2.2, 9.38 + rand() * rand() * .5, WALL.z - .12 + rand() * .3,
    .8 + rand() * 1.6, .8 + rand(), 1 + rand(), rand() * 6, fired())
  // Sleepers still spiked to the rails.
  const sill = WALL.y - 1.8
  for (let i = 0; i < 6; i++) {
    const t = .15 + i * .15
    lay(WALL.x + .9 * t + (rand() - .5) * .2, sill - .1 - 2.1 * t * t - .09, WALL.z + 3 * t, 9.5, 1.5, 2.1, (rand() - .5) * .3, 0x4a3728)
  }
  // And what the blast threw over the whole district, lying flat in the gutters and puddles.
  for (const p of ground) for (let k = rand() < .5 ? 2 : 1; k > 0; k--) {
    at.position.set(p.x + (rand() - .5) * .5, p.y + .03, p.z + (rand() - .5) * .5)
    at.rotation.set(rand() < .3 ? Math.PI / 2 : 0, rand() * 6.3, (rand() - .5) * .12)
    const bit = .45 + rand() * .6
    at.scale.set(bit, Math.min(1, bit), Math.min(1, bit))
    at.updateMatrix()
    bricks.setMatrixAt(n, at.matrix)
    bricks.setColorAt(n++, tone.set(fired()).multiplyScalar(.75 + rand() * .5))
  }
  // A spill on the setts under the hole: flat, nothing to hide behind.
  for (let i = 0; i < 26; i++) {
    const x = WALL.x + 2.1 + (rand() - .5) * rand() * 4.2, z = WALL.z + 3.2 + (rand() - .5) * rand() * 5
    at.position.set(x, floor(x, z) + .04 + rand() * .03, z)
    at.rotation.set(rand() < .3 ? Math.PI / 2 : 0, rand() * 6.3, (rand() - .5) * .25)
    at.scale.setScalar(.6 + rand() * .6)
    at.updateMatrix()
    bricks.setMatrixAt(n, at.matrix)
    bricks.setColorAt(n++, tone.set(fired()).multiplyScalar(.75 + rand() * .5))
  }
  // The last places are the stream: chips and grit, each on its own round.
  const from = { x: WALL.x + 1.7, y: WALL.y - WALL.r * .5, z: WALL.z + .6 }, deck = floor(from.x, from.z + .3)
  const first = n, chips = Array.from({ length: 44 }, (_, i) => ({ phase: i / 44 + rand() * .02, x: (rand() - .5) * .34, z: rand() * .5, size: .12 + rand() * rand() * .4 }))
  while (n < first + chips.length) bricks.setColorAt(n++, tone.set(fired()).multiplyScalar(1 + rand() * .4))
  bricks.count = n
  group.add(bricks)
  const trickle = time => {
    const fall = Math.sqrt(2 * (from.y - deck) / 9.8)
    for (let i = 0; i < chips.length; i++) {
      const c = chips[i], u = (time / 2.1 + c.phase) % 1, t = u * fall
      at.position.set(from.x + c.x * (.4 + u), from.y - 4.9 * t * t, from.z + c.z * u)
      at.rotation.set(t * 7 + i, t * 5, i)
      // The stream thickens and thins.
      at.scale.setScalar(c.size * (Math.sin(time * .9 + c.phase * 9) > -.4 ? 1 : .001))
      at.updateMatrix()
      bricks.setMatrixAt(first + i, at.matrix)
    }
    bricks.instanceMatrix.needsUpdate = true
  }
  trickle(0)

  const rails = [-.72, .72].map((u, i) => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(WALL.x + u, sill, WALL.z - .3), new THREE.Vector3(WALL.x + u + .5, sill - .3, WALL.z + 1.9),
    new THREE.Vector3(WALL.x + u + (i ? 1.5 : .7), sill - (i ? 2.9 : 2), WALL.z + 3.1)), 18, .065, 5))
  const steel = new THREE.Mesh(mergeGeometries(rails), new THREE.MeshStandardMaterial({ color: 0x3b332e, roughness: .42, metalness: .75 }))
  steel.name = 'No. 9 / bent rails'
  steel.castShadow = true
  group.add(steel)
  return trickle
}

// What the street sees of a tram overhead: its floor, two bogies with their wheels, the motors and the
// pipes, and the gear that came loose.
function belly(body) {
  const base = -CAR.h / 2, parts = []
  const box = (w, h, d, x, y, z, turn = 0) => parts.push(new THREE.BoxGeometry(w, h, d).rotateZ(turn).translate(x, base + y, z))
  box(2.2, .1, CAR.length - 1.2, 0, .82, 0)
  for (const x of [-.82, .82]) box(.16, .24, CAR.length - 1, x, .68, 0)
  for (let z = -4; z <= 4; z += 1.6) box(2, .12, .14, 0, .72, z)
  for (const end of [-3, 3]) {
    for (const x of [-.74, .74]) box(.14, .2, 2.1, x, .46, end)
    for (const dz of [-.7, .7]) {
      parts.push(new THREE.CylinderGeometry(.07, .07, 1.7, 8).rotateZ(Math.PI / 2).translate(0, base + .39, end + dz))
      for (const x of [-.72, .72]) parts.push(new THREE.CylinderGeometry(.39, .39, .11, 18).rotateZ(Math.PI / 2).translate(x, base + .39, end + dz))
    }
    box(.9, .42, .7, 0, .42, end)
  }
  box(.7, .34, 1.1, .45, .56, .4)
  box(.5, .28, .8, -.55, .58, -.8)
  for (const x of [-.3, .1]) parts.push(new THREE.CylinderGeometry(.045, .045, 5.2, 6).rotateX(Math.PI / 2).translate(x, base + .7, x * 3))
  // A brake rod and a cable, snapped and hanging.
  box(.05, 1, .05, .6, .1, 2.1, .3)
  box(.04, 1.2, .04, -.4, 0, -1.2, -.18)
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: .48, metalness: .7 }))
  mesh.name = 'No. 9 / underframe'
  mesh.castShadow = true
  body.add(mesh)
}

// No. 9 itself: the same model as the tram in the street, turned about its own middle.
function tram(group, blot) {
  const body = new THREE.Group()
  body.name = 'No. 9'
  body.position.set(TRAM.x, TRAM.y, TRAM.z)
  body.rotation.set(TRAM.pitch, TRAM.yaw, TRAM.roll, 'YXZ')
  body.scale.setScalar(TRAM.size)
  group.add(body)
  if (!live) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(CAR.w, CAR.h, CAR.length), new THREE.MeshStandardMaterial({ color: 0x8a2a20 }))
    body.add(block)
  } else alsoWait(streetModel().then(gltf => {
    const copy = gltf.scene.getObjectByName('tram').clone()
    copy.position.set(0, -CAR.h / 2, 0)
    copy.scale.set(CAR.w / MODEL.width, CAR.h / MODEL.height, CAR.length / MODEL.length)
    copy.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      o.castShadow = o.receiveShadow = true
      // Its own red against the pale wall, the haze behind it; and its saloon lamps still have current.
      const lit = o.material.name === 'interior'
      o.material = o.material.clone()
      o.material.fog = false
      if (!lit) return
      o.material.emissive.set(0xffc47a)
      o.material.emissiveMap = o.material.map
      o.material.emissiveIntensity = 2.2
    })
    body.add(copy)
  }))
  belly(body)
  // Its one headlamp, shaken out of its seat, swings on the cable and still has current.
  const paint = (geometry, shade) => {
    const p = geometry.getAttribute('position'), c = new THREE.Color(), colours = []
    for (let i = 0; i < p.count; i++) { shade(c, p.getX(i), p.getY(i), p.getZ(i)); colours.push(c.r, c.g, c.b) }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
    return geometry
  }
  const flat = hex => c => c.set(hex)
  const drop = -.62
  const down = geometry => geometry.translate(0, -drop, 0).rotateX(.35).translate(0, drop, 0)
  const lamp = new THREE.Mesh(mergeGeometries([
    paint(new THREE.CylinderGeometry(.022, .022, .45, 5).translate(0, -.22, 0), flat(0x000000)),
    down(paint(new THREE.CylinderGeometry(.23, .14, .2, 16, 1, true).rotateX(Math.PI / 2).translate(0, drop, -.08), flat(0x1c150a))),
    down(paint(new THREE.SphereGeometry(.14, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).translate(0, drop, -.18), flat(0x161008))),
    down(paint(new THREE.TorusGeometry(.23, .024, 6, 20).translate(0, drop, .02), flat(0x4a3718))),
    // The glass: white at the filament, amber out at the rim.
    down(paint(new THREE.SphereGeometry(.22, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, .45).translate(0, drop, .02),
      (c, x, y) => c.set(0xfff6dc).lerp(new THREE.Color(0x8a4a0c), Math.min(1, Math.hypot(x, y - drop) / .22) ** 1.4)))
  ]), new THREE.MeshBasicMaterial({ color: 0xffd596, vertexColors: true, fog: false, side: THREE.DoubleSide }))
  lamp.position.set(.7, -.62, CAR.length / 2 + .05)
  lamp.name = 'No. 9 / headlamp'
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: blot, color: 0xffb25a, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  halo.scale.setScalar(1.25)
  halo.name = 'No. 9 / headlamp halo'
  body.add(lamp)
  // Light, not a thing: it follows the glass from outside the car, so it is no part of what hangs.
  group.add(halo)
  return { lamp, halo, glass: new THREE.Vector3(0, drop, .14) }
}

// Children's paper boats on the flood, folded from the strikers' leaflets.
function boats(group, ground) {
  const hull = new THREE.BufferGeometry()
  const bow = [0, .085, .17], stern = [0, .085, -.17], keel = [0, 0, 0], port = [-.06, .075, 0], star = [.06, .075, 0], peak = [0, .19, 0]
  hull.setAttribute('position', new THREE.Float32BufferAttribute([bow, port, keel, keel, port, stern, keel, star, bow, stern, star, keel,
    port, peak, star, star, peak, port].flat(), 3))
  hull.computeVertexNormals()
  const fleet = new THREE.InstancedMesh(hull, new THREE.MeshStandardMaterial({ color: 0xd8d0bc, roughness: .92, side: THREE.DoubleSide, flatShading: true }), 20 + Math.ceil(ground.length / 6))
  fleet.name = 'No. 9 / paper boats'
  const home = Array.from({ length: 20 }, () => ({ x: (rand() - .5) * 13, z: 8 + rand() * 10, phase: rand() * 6.3, size: .85 + rand() * .5 }))
  group.add(fleet)
  const at = new THREE.Object3D()
  // Others have run aground all over the district.
  for (let i = 20; i < fleet.count; i++) {
    const p = ground[(i - 20) * 6]
    at.position.set(p.x, p.y, p.z)
    at.rotation.set(0, rand() * 6.3, (rand() - .5) * .7)
    at.scale.setScalar(.8 + rand() * .5)
    at.updateMatrix()
    fleet.setMatrixAt(i, at.matrix)
  }
  return time => {
    for (let i = 0; i < home.length; i++) {
      const b = home[i]
      at.position.set(b.x + Math.sin(time * .07 + b.phase) * .7, WATER - .012 + Math.sin(time * 1.3 + b.phase) * .006, b.z + Math.cos(time * .05 + b.phase) * .5)
      at.rotation.set(0, b.phase + time * .04, Math.sin(time * 1.1 + b.phase) * .06)
      at.scale.setScalar(b.size)
      at.updateMatrix()
      fleet.setMatrixAt(i, at.matrix)
    }
    fleet.instanceMatrix.needsUpdate = true
  }
}

// Brick dust washed into red stains where the pieces lie.
function dust(group, ground, blot) {
  const material = new THREE.MeshBasicMaterial({ color: 0x8a4a34, map: blot, alphaMap: blot, transparent: true, opacity: .34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, Math.ceil(ground.length / 2))
  mesh.name = 'No. 9 / brick dust'
  const at = new THREE.Object3D()
  for (let i = 0; i < mesh.count; i++) {
    const p = ground[i * 2]
    at.position.set(p.x, p.y + .004, p.z)
    at.rotation.y = rand() * 6.3
    at.scale.set(.9 + rand() * 1.8, 1, .6 + rand() * 1.2)
    at.updateMatrix()
    mesh.setMatrixAt(i, at.matrix)
  }
  group.add(mesh)
}

/** ctx: { scene, map, quality, b: { ground(x, z), find(name) }, lights: { spot1, spot2, point }, row, night, card(), cone() } */
export function build(ctx) {
  const group = new THREE.Group()
  const ground = litter(ctx, { every: 3.4, open: 110, seed: 9 }), blot = soft()
  const trickle = breach(group, ground, (x, z) => ctx.b.ground(x, z))
  const { lamp: headlamp, halo, glass } = tram(group, blot)
  const drift = boats(group, ground)
  dust(group, ground, blot)

  // Mist lying on the water, twelve low cards in one mesh.
  const mist = ctx.card(1, 1, { color: 0xc9c4bc, opacity: .11, texture: blot })
  mist.geometry.dispose()
  mist.geometry = mergeGeometries(Array.from({ length: 12 }, (_, i) => new THREE.PlaneGeometry(6 + rand() * 3, .75)
    .translate((i % 3 - 1) * 4.6 + (rand() - .5) * 2, .36 + rand() * .12, 7 + i * 1.1)))
  mist.name = 'No. 9 / mist'
  group.add(mist)

  // Every nine seconds one more brick lets go and rings the water.
  const brick = new THREE.Mesh(new THREE.BoxGeometry(.23, .11, .12), new THREE.MeshStandardMaterial({ color: 0x8d5444, roughness: .9 }))
  brick.name = 'No. 9 / falling brick'
  const ring = ctx.card(1, 1, { color: 0xbfc4cc, opacity: 0 })
  ring.geometry.dispose()
  ring.geometry = new THREE.RingGeometry(.42, .5, 32).rotateX(-Math.PI / 2)
  ring.name = 'No. 9 / splash ring'
  const fall = { x: WALL.x + 2.2, z: -35.3, from: WALL.y - 2.6 }
  group.add(brick, ring)

  const ember = ctx.lights.point, sun = ctx.lights.spot1
  // The cable hangs straight down whatever the car's own lean.
  const upright = headlamp.parent.quaternion.clone().invert(), sway = new THREE.Quaternion(), lean = new THREE.Euler()
  return {
    group,
    update(time, _game) {
      drift(time)
      trickle(time)
      mist.position.x = Math.sin(time * .05) * .9
      const t = time % 9, ground = ctx.b.ground(fall.x, fall.z)
      const down = Math.sqrt(2 * (fall.from - ground) / 9.8)
      brick.visible = t < down
      brick.position.set(fall.x, fall.from - 4.9 * t * t, fall.z)
      brick.rotation.set(t * 5, t * 3, 0)
      const spread = t - down
      ring.visible = spread > 0 && spread < 1.8
      ring.position.set(fall.x, ground + .05, fall.z)
      ring.scale.setScalar(.3 + Math.max(0, spread) * 1.3)
      ring.material.opacity = .4 * Math.max(0, 1 - spread / 1.8)
      // The lamp stutters; something inside the wall still smoulders.
      const lit = Math.sin(time * 23) + Math.sin(time * 7.3) > 1.6 ? .3 : 1
      headlamp.material.color.set(0xffd596).multiplyScalar(2.4 * lit)
      halo.material.opacity = .55 * lit
      lean.set(.07 * Math.sin(time * 1.3), 1.75, .2 * Math.sin(time * 2.1), 'YXZ')
      headlamp.quaternion.copy(upright).multiply(sway.setFromEuler(lean))
      headlamp.updateWorldMatrix(true, false)
      headlamp.localToWorld(halo.position.copy(glass))
      // The sun, low between the eastern roofs, lies along the car's side and throws it on the stonework.
      sun.color.set(0xffc08a)
      sun.position.set(20, 16, -21)
      sun.target.position.set(TRAM.x, TRAM.y, TRAM.z)
      sun.distance = 60
      sun.angle = .34
      sun.penumbra = .7
      sun.intensity = 3200
      ember.color.set(0xff6a20)
      ember.position.set(WALL.x, WALL.y - 1.6, WALL.z + .7)
      ember.distance = 8
      ember.intensity = 40 * (1 + .18 * Math.sin(time * 6.1) + .12 * Math.sin(time * 14.7))
    }
  }
}
