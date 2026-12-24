// Monday morning after the week (client/story.js shows it). Owner: story.
// The rain is over, a low sun stands up Clock Avenue on wet setts, the tower is boarded and in
// scaffolding where the face came off, and either tram 17 runs or the depot is chained.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { scannedMaterial } from '../materials.js'
import { WALL } from './Tuesday.js'

export const row = {
  fog: [0xcbb59c, 40, 260], sky: [0x7fa2d6, 0xffd9a6], key: [0xffd2a0, 3.6, [14, 30, 34]], lampLevel: .04, rain: 0,
  // Full morning: the sky fills the shade, so that nobody in the street is a black shape.
  exposure: .95, probe: [2.2, 0xfff0e0],
  fires: ['off', 'off', 'off']
}

// The tram as the street built it lies along x about this point; in the morning it runs along z.
const HOME = { x: .1, z: .5 }, RAIL_X = -.3

const live = typeof window !== 'undefined' && typeof Image !== 'undefined'
let seed = 1948
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)

function instances(geometry, material, list, name) {
  const mesh = new THREE.InstancedMesh(geometry, material, list.length), one = new THREE.Object3D(), tone = new THREE.Color()
  list.forEach(([x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, shade = 1], i) => {
    one.position.set(x, y, z)
    one.scale.set(sx, sy, sz)
    one.rotation.set(rx, ry, rz)
    one.updateMatrix()
    mesh.setMatrixAt(i, one.matrix)
    mesh.setColorAt(i, tone.setScalar(shade))
  })
  mesh.computeBoundingSphere()
  mesh.castShadow = mesh.receiveShadow = true
  mesh.name = name
  return mesh
}
const timber = () => live ? scannedMaterial('timber', { roughness: .92 }) : new THREE.MeshStandardMaterial({ color: 0x6b5238, roughness: .92 })
const iron = () => live ? scannedMaterial('rust', { roughness: .66, metalness: .35 }) : new THREE.MeshStandardMaterial({ color: 0x2c2723, roughness: .6, metalness: .4 })

// Scaffolding up the clock tower and boards nailed over the hole the face left.
function tower(group) {
  const poles = [], planks = []
  const pole = (x1, y1, z1, x2, y2, z2) => {
    const d = new THREE.Vector3(x2 - x1, y2 - y1, z2 - z1), long = d.length()
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(long)))
    poles.push([(x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, 1, long, 1, e.x, e.y, e.z, .8 + rand() * .3])
  }
  const xs = [-5, -2.9, -.6, 1.7, 3.9, 5.1], lifts = [13.4, 15.6, 17.8, 20, 22.2, 24.4]
  for (const x of xs) for (const z of [-38, -36.9]) pole(x, 11.6, z, x + (rand() - .5) * .08, 25.6 + rand(), z)
  for (const y of lifts) {
    for (const z of [-38, -36.9]) pole(-5.4, y, z, 5.5, y + (rand() - .5) * .06, z)
    for (const x of xs) pole(x, y, -38.2, x, y, -36.7)
  }
  for (let i = 0; i < xs.length - 1; i += 2) for (let k = 0; k < lifts.length - 1; k += 2) pole(xs[i], lifts[k], -36.85, xs[i + 1], lifts[k + 2] ?? 25, -36.85)
  // Walking boards on three lifts, and a ladder's worth of odd ones.
  for (const [y, from, to] of [[13.45, -5.2, 5.2], [17.85, -5.2, 1.5], [24.45, -2.8, 5.3]]) {
    for (let x = from; x < to; x += 2.3) for (const z of [-37.75, -37.45, -37.15]) planks.push([Math.min(x + 1.15, to - .6), y + .03 + rand() * .02, z, 2.3, .05, .27, 0, (rand() - .5) * .04, 0, .9 + rand() * .4])
  }
  // Boards over the face: upright, ragged, two of them sprung and one short.
  for (let x = -3.9; x <= 3.9; x += .34) {
    const half = Math.sqrt(Math.max(.2, 4.05 ** 2 - x * x))
    const short = rand() < .08 ? 1.3 : 0
    planks.push([x, 21.11 - short / 2 + (rand() - .5) * .25, -38.36 + rand() * .05, .31, half * 2 - short + rand() * .5, .06, 0, 0, (rand() - .5) * .05, .75 + rand() * .55])
  }
  for (const [y, tilt] of [[22.9, .09], [20.6, -.05], [18.9, .03]]) planks.push([0, y, -38.27, 7.4, .2, .05, 0, 0, tilt, .85])
  // And the hole tram 9 tore on Tuesday, shut with whatever the Corporation had.
  for (let i = 0; i < 10; i++) {
    const long = WALL.r * (1.6 + rand() * .8)
    planks.push([WALL.x + (rand() - .5) * .5, WALL.y - WALL.r + i * WALL.r * .22, WALL.z + .08 + (i % 3) * .03, long, .26, .06, 0, 0, (rand() - .5) * (i % 4 ? .1 : .7), .6 + rand() * .6])
  }
  group.add(instances(new THREE.CylinderGeometry(.045, .045, 1, 6), iron(), poles, 'Morning / scaffold poles'))
  return planks
}

// The depot gate across the mouth of the street the trams leave by, and the chain going round it.
function gate(group) {
  const bars = [], links = []
  const x = 8.95
  for (const [from, to] of [[-3.3, .72], [.8, 4.8]]) {
    for (let z = from; z <= to; z += .19) bars.push([x, 1.45, z, .035, 2.9 + .12 * Math.sin((z - from) / (to - from) * Math.PI), .035])
    for (const y of [.22, 1.1, 2.55]) bars.push([x, y, (from + to) / 2, .06, .09, to - from + .1])
    for (const z of [from - .05, to + .05]) bars.push([x, 1.55, z, .11, 3.1, .11])
  }
  // Round the meeting stiles, low, where he kneels to it; the slack hangs in a bight.
  for (let i = 0; i < 26; i++) {
    const t = i / 25, z = .25 + t * 1.05, sag = .34 * Math.sin(t * Math.PI)
    links.push([x - .1, .68 - sag, z, 1, 1, 1, i % 2 ? Math.PI / 2 : 0, Math.PI / 2, Math.atan(.9 * Math.cos(t * Math.PI))])
  }
  bars.push([x - .13, .42, .78, .09, .13, .13])
  const material = iron()
  const rails = instances(new THREE.BoxGeometry(1, 1, 1), material, bars, 'Morning / depot gate')
  const chain = instances(new THREE.TorusGeometry(.052, .012, 5, 10).scale(1.35, 1, 1), material, links, 'Morning / chain')
  group.add(rails, chain)
}

// The one window of the strike hall with its lamp still burning.
function hall(group, ctx) {
  const data = new Uint8Array(64 * 64 * 4)
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const bar = Math.abs(x - 32) < 2 || Math.abs(y - 40) < 2 || x < 4 || x > 59 || y < 4 || y > 59
    const glow = Math.max(0, 1 - Math.hypot((x - 24) / 52, (y - 26) / 60))
    const k = bar ? .06 : .35 + .65 * glow * glow
    data.set([255 * k, 205 * k, 130 * k, 255].map(v => Math.min(255, v)), (y * 64 + x) * 4)
  }
  const map = new THREE.DataTexture(data, 64, 64)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.55), new THREE.MeshBasicMaterial({ map }))
  pane.material.color.setScalar(2.1)
  pane.rotation.y = Math.PI / 2
  pane.position.set(-8.36, 5.6, 16)
  pane.name = 'Morning / strike hall lamp'
  const halo = ctx.card(3.4, 3.4, { color: 0xffb066, opacity: .16, texture: map, fog: false })
  halo.rotation.y = Math.PI / 2
  halo.position.set(-8.3, 5.6, 16)
  group.add(pane, halo)
}

// Tram 17 lit and full: a saloon card just inside each wall (the windows of the scanned tram are
// open), people's heads and shoulders against the lamps, and the headlamp.
function saloon(ctx) {
  const W = 256, H = 64, data = new Uint8Array(W * H * 4)
  const riders = Array.from({ length: 13 }, (_, i) => ({ x: 10 + i * 19.5 + (rand() - .5) * 9, y: 24 + rand() * 9, r: 5 + rand() * 1.6, hat: rand() < .55, gone: i % 6 === 4 }))
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // Row 0 is the bottom of the card. A lamp every third of the way, under the roof.
    const lamp = Math.max(0, 1 - Math.hypot(((x + 21) % 85 - 42) / 46, (y - 62) / 44))
    let shade = .42 + .58 * lamp
    for (const p of riders) {
      if (p.gone) continue
      const head = Math.hypot(x - p.x, y - p.y) < p.r, body = y < p.y - p.r * .7 && Math.abs(x - p.x) < p.r * 1.75 - Math.max(0, y - p.y + p.r * 2.2) * .6
      const brim = p.hat && y > p.y + p.r * .55 && y < p.y + p.r * (Math.abs(x - p.x) < p.r * .75 ? 1.45 : .9) && Math.abs(x - p.x) < p.r * 1.35
      if (head || body || brim) shade = .09 + .05 * lamp
    }
    data.set([255 * shade, 196 * shade, 118 * shade, 255], (y * W + x) * 4)
  }
  const map = new THREE.DataTexture(data, W, H)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  const sides = [-1, 1].map(side => new THREE.PlaneGeometry(5.9, 1.05).rotateY(side * Math.PI / 2).translate(side * 1.08, 1.93, 0))
  const windows = new THREE.Mesh(mergeGeometries(sides), new THREE.MeshBasicMaterial({ map }))
  windows.material.color.setScalar(1.5)
  windows.name = 'Morning / tram 17 passengers'
  // A round glow, not a square of it.
  const spot = new Uint8Array(32 * 32 * 4)
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const k = Math.max(0, 1 - Math.hypot(x - 15.5, y - 15.5) / 15.5) ** 2
    spot.set([255 * k, 255 * k, 255 * k, 255], (y * 32 + x) * 4)
  }
  const round = new THREE.DataTexture(spot, 32, 32)
  round.magFilter = THREE.LinearFilter
  round.needsUpdate = true
  const lamp = ctx.card(1.4, 1.4, { color: 0xffe2ae, opacity: .8, texture: round, fog: false })
  lamp.position.set(0, 1.2, 5.42)
  lamp.name = 'Morning / tram 17 headlamp'
  const car = new THREE.Group()
  car.add(windows, lamp)
  return car
}

export function build(ctx) {
  const group = new THREE.Group()
  const car = saloon(ctx)
  group.add(car)
  const planks = tower(group)
  group.add(instances(new THREE.BoxGeometry(1, 1, 1), timber(), planks, 'Morning / boards'))
  const shut = new THREE.Group()   // only when the strike is lost
  gate(shut)
  hall(shut, ctx)
  group.add(shut)

  let tram = null, face = null, prompts = null   // the switch's HOLD sign is for a match
  const find = () => {
    tram ??= ctx.b.find('Blackwater tram') ?? null
    face ??= ctx.b.find('Blackwater / clock face') ?? null
    prompts ??= ctx.b.find('Route displays') ?? null
  }
  const stand = (z, sway) => {
    if (!tram) return
    // Turned a quarter about its own middle: x' = z, z' = -x.
    tram.rotation.set(0, Math.PI / 2, 0)
    tram.position.set(RAIL_X - HOME.z, sway, z + HOME.x)
  }
  const home = () => {
    if (!tram) return
    tram.rotation.set(0, 0, 0)
    tram.position.set(tram.position.x, 0, 0)
    tram.visible = true
  }
  return {
    group,
    shown(on) {
      find()
      if (face && on) face.visible = false
      if (prompts) prompts.visible = !on
      if (!on) home()
    },
    update(time, game) {
      find()
      const m = game?.morning
      if (face) face.visible = false
      if (prompts) prompts.visible = false
      // The sun walks round between the pictures; the light itself is the street's own.
      if (m?.sun) row.key[2] = m.sun
      shut.visible = !!m && !m.won
      car.visible = !!m && m.won
      if (!m) return home()
      if (!tram) return
      tram.visible = m.won
      const sway = .012 * Math.sin(m.t * 9.3) * Math.sin(m.t * 2.1)
      if (m.won) stand(m.tram, sway)
      car.position.set(RAIL_X, sway, m.tram ?? 0)
    }
  }
}
