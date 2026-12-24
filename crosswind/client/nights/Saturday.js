// Saturday, "Troop Train" (ridge). Owner: frostline. PLACES.md section 9.
// The soldiers' train rolls in along a stone viaduct above the station as the round opens,
// every window lit, stops with a jolt and stands breathing steam. It is south of the map
// because the defenders start north and face it.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RULES } from '../../shared/game.js'
import { SCAN_METRES, scannedMaterial } from '../materials.js'
import { perches, strew } from '../nights.js'
import { snow as drivenSnow } from './cloth.js'

// Cobalt snow night. `probe` scales the baked sky light, `land` the scenery that paints
// its own. The moon stands behind the defenders, so the arches catch it.
export const row = {
  fog: [0x2a3a62, 40, 300], sky: [0x101c48, 0x6b7cae], key: [0x8fb1d6, 1.25, [-30, 24, -26]],
  // The last of the sun, a rose line behind the ridge the light comes over.
  glow: 0xb0708c, probe: [.8, 0x7488c8], land: [.46, 0x98a8d8]
}

const Z = 42, DECK = 31          // the viaduct's middle line and the track on it
// It runs on further east than west: the train comes in from there.
const PITCH = 12.4, ARCHES = 16, WEST = -74.4, MIDDLE = WEST + ARCHES * PITCH / 2
// The train is built engine to the east, then turned about and drawn SIZE times as large
// (length and height, not width) so that it reads from the north start, 73 m away.
const CARS = [-13.8, -3.6, 6.6, 16.8]
const FUNNEL = [32.6, 4.9]       // along the train, and above the track
const SIZE = 1.75, STAND = 26    // where it stops: a point at x along it stands at STAND - SIZE * x
const RUN = 60, ARRIVES = 6      // metres it rolls in, and the seconds that takes

/** How far east of its stopping place the train is, `t` seconds into the round. */
export function arrival(t) {
  const u = Math.min(1, t / ARRIVES), s = t - ARRIVES
  // Still moving when the brakes bite, so it stops dead and rocks back.
  if (s <= 0) return RUN * (1 - u * (1.6 - .6 * u))
  return s < 1.6 ? .8 * Math.exp(-3.2 * s) * Math.sin(13 * s) : 0
}

let seed = 9
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296

// Parts that share a material become one draw: geometry plus one flat colour each.
function bag() {
  const parts = [], colour = new THREE.Color()
  return {
    add(geometry, hex, x = 0, y = 0, z = 0, shade = 1) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry
      g.translate(x, y, z)
      colour.setHex(hex).multiplyScalar(shade)
      const n = g.attributes.position.count, rgb = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) colour.toArray(rgb, i * 3)
      g.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
      parts.push(g)
    },
    box(w, h, d, hex, x, y, z, shade) { this.add(new THREE.BoxGeometry(w, h, d), hex, x, y, z, shade) },
    mesh(name, material, metres = 0) {
      const g = mergeGeometries(parts)
      if (metres) {
        // True-size stone: project each face along the axis it looks down.
        const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv
        for (let i = 0; i < p.count; i++) {
          const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i))
          uv.setXY(i, (nx > .7 ? p.getZ(i) : p.getX(i)) / metres, (ny > .7 ? p.getZ(i) : p.getY(i)) / metres)
        }
      }
      const mesh = new THREE.Mesh(g, material)
      mesh.name = 'Saturday / ' + name
      return mesh
    }
  }
}

function dataTexture(width, height, paint) {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set(paint((x + .5) / width, (y + .5) / height), (y * width + x) * 4)
  }
  const texture = new THREE.DataTexture(data, width, height)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

// Four compartments side by side, soldiers in all of them: a man and his rifle, two men,
// a man under a half blind, a big man close to the glass.
function compartments() {
  return dataTexture(160, 56, (u, v) => {
    const kind = Math.floor(u * 4), x = u * 4 - kind
    const lamp = 1 - .45 * Math.hypot(x - .5, v - .95)
    let c = [255 * lamp, 190 * lamp, 108 * lamp]
    // Head, shoulders and a side cap worn over one ear.
    const man = (cx, cy, r) => Math.hypot((x - cx) * 1.1, v - cy) < r || v < cy - r * .8 && Math.abs(x - cx) < r * 2 - (cy - r - v) * .2 ||
      Math.abs(x - cx - .02) < r * 1.1 && v > cy + r * .55 && v < cy + r * 1.3
    const soldier = kind === 0 && (man(.34, .42, .17) || Math.abs(x - .72 - (v - .4) * .12) < .035 && v < .82) ||
      kind === 1 && (man(.27, .4, .15) || man(.7, .46, .16)) || kind === 2 && man(.6, .34, .16) || kind === 3 && man(.48, .4, .22)
    if (soldier) c = [38, 22, 18]
    if (kind === 2 && v > .58) c = [168 - 30 * v, 96, 52]
    // The sash and its one glazing bar.
    if (x < .06 || x > .94 || v < .05 || v > .95 || Math.abs(v - .7) < .02) c = [34, 24, 18]
    return [c[0], c[1], c[2], 255]
  })
}

function softDot() {
  return dataTexture(32, 32, (u, v) => {
    const a = Math.max(0, 1 - Math.hypot(u - .5, v - .5) * 2)
    return [255, 255, 255, Math.round(255 * a * a)]
  })
}

// Steam on the left half of one sheet, a sole and heel on the right.
function steamAndPrints() {
  const lumps = Array.from({ length: 26 }, () => [.5 + (rand() - .5) * .55, .5 + (rand() - .5) * .55, .09 + rand() * .15])
  return dataTexture(128, 64, (s, v) => {
    const u = s * 2
    if (u >= 1) {
      const x = u - 1.5, y = v - .5
      const d = Math.min(Math.hypot((x - .14) / .3, y / .34), Math.hypot((x + .28) / .17, y / .28))
      return [255, 255, 255, Math.round(255 * Math.min(1, Math.max(0, (1.15 - d) * 3)))]
    }
    let a = 0, lit = 0
    for (const [x, y, r] of lumps) {
      const d = Math.max(0, 1 - Math.hypot(u - x, v - y) / r)
      a += d * .55
      lit += d * Math.max(0, v - y + r) * 2
    }
    const edge = Math.max(0, 1 - Math.hypot(u - .5, v - .5) * 2.1)
    const tone = Math.round(150 + 105 * Math.min(1, lit))
    return [tone, tone, tone, Math.round(255 * Math.min(1, a) * Math.min(1, edge * 2.4))]
  })
}

function viaduct(stone, snow) {
  const spring = DECK - .8 - .6 - 5          // where each arch starts to curve
  for (let i = 0; i <= ARCHES; i++) {
    const x = WEST + i * PITCH, height = spring + 24
    // Piers batter outwards towards their feet, down into the slope and the valley.
    const pier = new THREE.BoxGeometry(2.4, height, 3.4, 1, 6, 1)
    const p = pier.attributes.position
    for (let k = 0; k < p.count; k++) {
      const down = .5 - p.getY(k) / height
      p.setX(k, p.getX(k) * (1 + .5 * down))
      p.setZ(k, p.getZ(k) * (1 + .34 * down))
    }
    pier.computeVertexNormals()
    stone.add(pier, 0x8b909c, x, spring - height / 2, Z, .9 + rand() * .15)
    stone.box(3, .42, 3.95, 0xa6abb4, x, spring, Z)
    snow.box(3.02, .1, 3.97, 0xffffff, x, spring + .26, Z)
  }
  for (let i = 0; i < ARCHES; i++) {
    const x = WEST + (i + .5) * PITCH, top = DECK - .8, half = PITCH / 2
    const shape = new THREE.Shape()
    shape.moveTo(-half, spring)
    shape.lineTo(-5, spring)
    shape.absarc(0, spring, 5, Math.PI, 0, true)
    shape.lineTo(half, spring)
    shape.lineTo(half, top)
    shape.lineTo(-half, top)
    stone.add(new THREE.ExtrudeGeometry(shape, { depth: 3.2, bevelEnabled: false, curveSegments: 16 }), 0x848a97, x, 0, Z - 1.6, .92 + rand() * .12)
    // The ring of cut stones round the arch, each its own shade.
    for (let k = 0; k < 17; k++) {
      const a = (k + .5) / 17 * Math.PI
      const block = new THREE.BoxGeometry(.66, .92, 3.46).rotateZ(a - Math.PI / 2)
      stone.add(block, 0xa3a7b0, x + Math.cos(a) * 5.3, spring + Math.sin(a) * 5.3, Z, .8 + rand() * .34)
    }
  }
  const length = ARCHES * PITCH + 3
  stone.box(length, .34, 3.9, 0xa6abb4, MIDDLE, DECK - .92, Z)
  stone.box(length, .78, 4.2, 0x7e8491, MIDDLE, DECK - .39, Z)
  for (const side of [-1.95, 1.95]) {
    stone.box(length, .86, .34, 0x8b909c, MIDDLE, DECK + .43, Z + side)
    stone.box(length, .16, .5, 0xa6abb4, MIDDLE, DECK + .93, Z + side)
    for (let x = MIDDLE - length / 2 + 1; x < MIDDLE + length / 2 - 1; x += 2.2) {
      snow.box(2.25, .09 + rand() * .11, .46, 0xffffff, x, DECK + 1.06, Z + side)
    }
  }
  // The rails.
  for (const z of [-.72, .72]) snow.box(ARCHES * PITCH, .14, .09, 0x22242a, MIDDLE, DECK + .09, Z + z)
}

function train(iron, glass, spill) {
  // Its roof snow is painted into the engine's own draw, so it travels with it.
  const snow = { add: (geometry, hex, x, y, z) => iron.add(geometry, 0xc4cfe4, x, y, z) }
  const olive = 0x35432f, dark = 0x17191c, roof = 0x34383e, red = 0x7e2015, brass = 0x9a7838
  // One window on both sides: tile `kind` of the four compartments, with its own brightness.
  const pane = (x, y, w, h, kind, shade) => {
    for (const side of [-1, 1]) {
      const quad = new THREE.PlaneGeometry(w, h)
      const uv = quad.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setX(i, (kind + uv.getX(i)) / 4)
      if (side < 0) quad.rotateY(Math.PI)
      glass.add(quad, 0xffffff, x, y, Z + side * 1.43, shade)
    }
    const fall = new THREE.PlaneGeometry(1.8, 1.5).rotateX(-Math.PI / 2)
    spill.add(fall, 0xffc585, x, DECK + 1.19 / SIZE, Z - 1.95, shade * .55)
  }
  const wheel = (x, r, hex) => {
    for (const side of [-1, 1]) {
      iron.add(new THREE.CylinderGeometry(r, r, .16, 14).rotateX(Math.PI / 2), dark, x, DECK + .16 + r, Z + side * .82)
      iron.add(new THREE.CylinderGeometry(r * .42, r * .42, .2, 10).rotateX(Math.PI / 2), hex, x, DECK + .16 + r, Z + side * .84)
    }
  }
  // A shallow arched roof with its own weight of snow.
  const arched = (into, hex, x, length, y, radius, rise) => {
    const half = new THREE.CylinderGeometry(radius, radius, length, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2)
    half.scale(1, rise / radius, 1)
    into.add(half, hex, x, y, Z)
  }
  for (const x of CARS) {
    iron.box(9.4, 2.35, 2.8, olive, x, DECK + 2.3, Z, .9 + rand() * .2)
    iron.box(9.44, .09, 2.84, 0x8d7c4d, x, DECK + 1.83, Z)
    iron.box(9.44, .09, 2.84, 0x8d7c4d, x, DECK + 3.06, Z)
    iron.box(9.2, .28, 2.5, dark, x, DECK + .98, Z)
    arched(iron, roof, x, 9.5, DECK + 3.46, 1.45, .55)
    arched(snow, 0xffffff, x + (rand() - .5) * .3, 8.6 + rand() * .7, DECK + 3.6, 1.2, .5)
    for (const bogie of [-3.3, 3.3]) {
      iron.box(2.3, .34, 2.1, dark, x + bogie, DECK + .74, Z)
      wheel(x + bogie - .72, .42, 0x2b2d33)
      wheel(x + bogie + .72, .42, 0x2b2d33)
    }
    iron.box(.8, 2, 1.3, dark, x + 5.1, DECK + 2.1, Z)
    for (const end of [-4.35, 4.35]) iron.box(.62, 2.0, 2.86, 0x26301f, x + end, DECK + 2.2, Z)
    for (let i = 0; i < 6; i++) pane(x - 3.4 + i * 1.36, DECK + 2.45, .85, 1, Math.floor(rand() * 4), .85 + rand() * .3)
  }
  // The engine, built facing east: cab, boiler, smokebox, funnel, dome.
  iron.box(3.0, 2.9, 2.9, dark, 24, DECK + 2.6, Z, 1.2)
  arched(iron, roof, 24, 3.4, DECK + 4.05, 1.55, .5)
  arched(snow, 0xffffff, 24, 2.9, DECK + 4.2, 1.25, .42)
  iron.box(12.2, .42, 2.5, dark, 28.6, DECK + 1.55, Z)
  iron.add(new THREE.CylinderGeometry(1.2, 1.2, 7.6, 20).rotateZ(Math.PI / 2), 0x202327, 29.3, DECK + 2.95, Z)
  for (const x of [27.2, 29.4, 31.6]) iron.add(new THREE.CylinderGeometry(1.23, 1.23, .09, 20).rotateZ(Math.PI / 2), brass, x, DECK + 2.95, Z)
  iron.add(new THREE.CylinderGeometry(1.3, 1.3, 1.1, 20).rotateZ(Math.PI / 2), dark, 33.5, DECK + 2.95, Z)
  iron.add(new THREE.CylinderGeometry(.42, .3, 1.15, 14), dark, FUNNEL[0], DECK + FUNNEL[1] - .35, Z)
  iron.add(new THREE.SphereGeometry(.56, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), brass, 29, DECK + 4.05, Z)
  arched(snow, 0xffffff, 28.6, 6, DECK + 3.95, .62, .28)
  iron.box(.34, .5, 3, red, 34.55, DECK + 1.6, Z)
  for (const x of [26.4, 28.6, 30.8]) wheel(x, .98, red)
  wheel(23.6, .5, 0x2b2d33)
  wheel(33, .5, 0x2b2d33)
  for (const side of [-1, 1]) {
    iron.box(5.2, .1, .08, 0x777d86, 28.6, DECK + 1.1, Z + side * .98)
    iron.add(new THREE.CylinderGeometry(.42, .42, 1.3, 12).rotateZ(Math.PI / 2), dark, 33.2, DECK + 1.25, Z + side * 1.05)
  }
  pane(23.3, DECK + 3.2, .6, .7, 0, .6)
  pane(24.6, DECK + 3.2, .6, .7, 3, .5)
  // Headlamp housing.
  iron.box(.45, .55, .55, dark, 34.25, DECK + 3.55, Z)
}

// The station clock burns from inside on this night: its own two dials, lifted off the sign
// mesh and drawn as lamps, so the hands stay black.
function litDials(signs) {
  const { position, uv } = signs.geometry.attributes, index = signs.geometry.index
  const at = [], sheet = []
  // The contact shade (baked-places.js) may have unwelded the signs before the nights are built.
  for (let t = 0; t < (index ?? position).count; t += 3) {
    const corners = [0, 1, 2].map(k => index ? index.getX(t + k) : t + k)
    if (!corners.every(i => Math.abs(position.getX(i)) < 1.4 && position.getY(i) > 6.9 && position.getY(i) < 9.75 &&
      (Math.abs(position.getZ(i) - 4.06) < .02 || Math.abs(position.getZ(i) - 8.1) < .02))) continue
    for (const i of corners) {
      at.push(position.getX(i), position.getY(i), position.getZ(i) + (position.getZ(i) < 6 ? -.008 : .008))
      sheet.push(uv.getX(i), uv.getY(i))
    }
  }
  if (!at.length) return null
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(sheet, 2))
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: signs.material.map, color: new THREE.Color(1.3, .98, .62) }))
  mesh.name = 'Saturday / lit dials'
  return mesh
}

// Where the soldiers came down into the streets: one spot to each sixteen metres of the
// map, on ground a man can walk, clear of the starts.
function kitSpots(lanes) {
  const spots = []
  for (let cx = -24.75; cx < 30; cx += 16.5) {
    for (let cz = -24.75; cz < 30; cz += 16.5) {
      let best = null, near = 8
      for (const [a, b] of lanes) {
        for (const t of [.3, .5, .7]) {
          const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t
          const d = Math.hypot(x - cx, z - cz) + rand() * 2
          if (d < near && Math.abs(z) < 27.5) near = d, best = { x, z, a, b, t }
        }
      }
      if (best) spots.push(best)
    }
  }
  return spots
}

// Caps, a kitbag, a mess tin: small and flat, nothing a man could mistake for cover.
function kit(spot, i, iron, snow) {
  const length = Math.hypot(spot.b.x - spot.a.x, spot.b.z - spot.a.z)
  const dx = (spot.b.x - spot.a.x) / length, dz = (spot.b.z - spot.a.z) / length
  const turn = rand() * 6.28
  const put = (into, geometry, hex, side, up, along, yaw = turn) =>
    into.add(geometry.rotateY(yaw), hex, spot.x - dz * side + dx * along, up, spot.z + dx * side + dz * along)
  const cap = (side, along) => {
    const shape = new THREE.Shape()
    shape.moveTo(-.075, 0)
    shape.lineTo(.075, 0)
    shape.lineTo(.014, .095)
    shape.lineTo(-.03, .08)
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: .27, bevelEnabled: false }).translate(0, 0, -.135)
    const yaw = rand() * 6.28
    put(iron, geometry, 0x46553a, side, .012, along, yaw)
    put(iron, new THREE.BoxGeometry(.165, .022, .275), 0x2c3626, side, .024, along, yaw)
    put(iron, new THREE.SphereGeometry(.016, 6, 4), 0xc9a44c, side, .075, along, yaw)
  }
  if (i % 3 !== 1) {
    put(iron, new THREE.CylinderGeometry(.15, .165, .7, 12).rotateZ(Math.PI / 2), 0x6a6448, .55, .15, 0)
    put(iron, new THREE.CylinderGeometry(.165, .165, .05, 12).rotateZ(Math.PI / 2).translate(-.14, 0, 0), 0x3a2b1c, .55, .15, 0)
    put(iron, new THREE.CylinderGeometry(.05, .09, .09, 8).rotateZ(Math.PI / 2).translate(.39, 0, 0), 0x3f3b2a, .55, .15, 0)
    put(snow, new THREE.SphereGeometry(1, 10, 4, 0, 6.29, 0, 1.3).scale(.27, .05, .12), 0xffffff, .55, .275, 0)
  }
  if (i % 3 !== 0) cap(.3, .55)
  if (i % 3 === 0) cap(.5, -.4)
  put(iron, new THREE.BoxGeometry(.19, .085, .13), 0x767a7e, .25, .045, -.35, rand() * 6.28)
}

/** ctx: { scene, map, quality, b, lights: { spot1, spot2, point }, row, night, card(), cone() } */
export function build(ctx) {
  const group = new THREE.Group()
  const stone = bag(), snow = bag(), iron = bag(), glass = bag(), spill = bag()
  viaduct(stone, snow)
  train(iron, glass, spill)
  const station = ctx.b.find('Frostline / alpine weather station')?.userData
  const spots = station?.lanes ? kitSpots(station.lanes) : []
  spots.forEach((spot, i) => kit(spot, i, iron, snow))

  const masonry = scannedMaterial('stone', { vertexColors: true, roughness: .93 })
  masonry.color.setRGB(3.4, 4, 5)
  const dot = softDot()
  const windows = glass.mesh('windows', new THREE.MeshBasicMaterial({ map: compartments(), vertexColors: true, color: new THREE.Color(1.9, 1.9, 1.9) }))
  // Everything that rolls: turned about the track under it, so the engine leads westwards.
  const rolling = new THREE.Group()
  rolling.name = 'Saturday / rolling stock'
  rolling.scale.set(-SIZE, SIZE, 1)
  rolling.position.set(STAND, DECK * (1 - SIZE), 0)
  rolling.add(iron.mesh('train', new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .25 })), windows)
  group.add(stone.mesh('viaduct', masonry, SCAN_METRES.stone),
    snow.mesh('snow', new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xc4cfe4, roughness: .9 })), rolling)

  const signs = ctx.b.find('Frostline / graphics')
  const dials = signs && litDials(signs)
  if (dials) group.add(dials)

  // Headlamp beam, thrown ahead through the falling snow.
  const beam = ctx.cone(17, .22, 2.3, { color: 0xfff0c8, opacity: .045 })
  beam.position.set(34.5, DECK + 3.55, Z)
  beam.rotation.y = Math.PI / 2
  rolling.add(beam)

  // Every additive glow in one draw: window light on the parapet, the headlamp, the red
  // tail lamp, and the firebox under the steam.
  const card = (x, y, z, size, hex, gain) => spill.add(new THREE.PlaneGeometry(size, size), hex, x, y, z, gain)
  card(34.6, DECK + 3.55, Z - .4, 1.9, 0xfff0c8, 2.6)
  card(CARS[0] - 4.9, DECK + 2.6, Z - 1.6, .9, 0xff2a12, 3)
  card(FUNNEL[0], DECK + FUNNEL[1] + .5, Z - .5, 2.6, 0xff3a14, 1.1)
  const glow = spill.mesh('glows', new THREE.MeshBasicMaterial({ map: dot, vertexColors: true, side: THREE.DoubleSide,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }))
  glow.renderOrder = 3
  rolling.add(glow)

  // What reaches the streets: the soldiers' kit and tracks, the engine's steam rolling
  // over the roofs, and snow turning slowly under every lamp.
  const prints = []
  spots.forEach((spot, i) => {
    const length = Math.hypot(spot.b.x - spot.a.x, spot.b.z - spot.a.z)
    const way = i % 2 ? 1 : -1
    const dx = (spot.b.x - spot.a.x) / length * way, dz = (spot.b.z - spot.a.z) / length * way
    const run = length * (way > 0 ? 1 - spot.t : spot.t)
    for (let k = 0, at = .5; k < 11 && at < run - .4; k++, at += .66) {
      const side = (k % 2 ? .12 : -.12) + Math.sin(at * 1.7) * .09
      prints.push([spot.x + dx * at - dz * side, spot.z + dz * at + dx * side, dx, dz])
    }
  })

  // One sheet of cards: boot prints on the ground, steam drifting over the streets, and
  // the engine's own sixteen puffs, which leave the funnel, swell from 1.5 to 6 m and lie
  // over westwards. Drawn in that order.
  const puffs = 16, drifts = 28
  const quads = prints.length + drifts * 2 + puffs
  const cloud = new THREE.BufferGeometry()
  const at = new Float32Array(quads * 12), tint = new Float32Array(quads * 16), uv = new Float32Array(quads * 8), index = []
  for (let i = 0; i < quads; i++) {
    const left = i < prints.length ? .5 : 0
    uv.set([left, 0, left + .5, 0, left + .5, 1, left, 1], i * 8)
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  }
  const paint = (i, r, g, b, a) => {
    for (let k = 0; k < 4; k++) tint.set([r, g, b, a], i * 16 + k * 4)
  }
  // One of the engine's puffs: blue with moonlight on top, red from the firebox below.
  const puff = (n, middle, red, a) => {
    for (let k = 0; k < 4; k++) {
      const under = at[n * 12 + k * 3 + 1] < middle ? red : red * .12
      tint.set([.2 + .95 * under, .25 - .02 * under, .37 - .28 * under, a], n * 16 + k * 4)
    }
  }
  prints.forEach(([x, z, dx, dz], i) => {
    // The sole on the sheet runs heel to toe along the way walked.
    const ax = dx * .17, az = dz * .17, bx = -dz * .085, bz = dx * .085
    at.set([x - ax - bx, .013, z - az - bz, x + ax - bx, .013, z + az - bz, x + ax + bx, .013, z + az + bz, x - ax + bx, .013, z - az + bz], i * 12)
    paint(i, .006, .009, .02, .5)
  })
  const roll = Array.from({ length: drifts }, (_, i) => ({ x: (i * 37 % drifts + rand()) / drifts * 66 - 33,
    y: 3.5 + rand() * 2.6, start: (i + rand() * .6) / drifts, speed: .6 + rand() * .5, size: 3.6 + rand() * 3 }))
  cloud.setAttribute('position', new THREE.BufferAttribute(at, 3))
  cloud.setAttribute('color', new THREE.BufferAttribute(tint, 4))
  cloud.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  cloud.setIndex(index)
  const steam = new THREE.Mesh(cloud, new THREE.MeshBasicMaterial({ map: steamAndPrints(), vertexColors: true, transparent: true,
    depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }))
  steam.name = 'Saturday / steam and tracks'
  steam.frustumCulled = false
  steam.renderOrder = 4
  group.add(steam)

  // Snow turning slowly down through every pool of light in the streets.
  const under = { frostFall: { value: 0 } }
  const lights = station?.streetLamps ?? []
  const each = ctx.quality === 'low' ? 24 : 44
  const flakeAt = [], flakeHue = [], tops = []
  for (const source of lights) {
    const [r, g, b] = source.color ?? [1, .63, .33]
    const x = source.x + (source.nx ?? 0) * .9, z = source.z + (source.nz ?? 0) * .9, top = Math.max(1.6, source.y - .05)
    for (let k = 0; k < each; k++) {
      const a = rand() * 6.283, d = Math.sqrt(rand()) * 1.5, near = 1 - d / 1.9
      flakeAt.push(x + Math.cos(a) * d, rand() * top, z + Math.sin(a) * d)
      flakeHue.push(.25 + r * near, .28 + g * near, .36 + b * near)
      tops.push(top)
    }
  }
  if (tops.length) {
    const fine = new THREE.BufferGeometry()
    fine.setAttribute('position', new THREE.Float32BufferAttribute(flakeAt, 3))
    fine.setAttribute('color', new THREE.Float32BufferAttribute(flakeHue, 3))
    fine.setAttribute('top', new THREE.Float32BufferAttribute(tops, 1))
    const material = new THREE.PointsMaterial({ map: dot, size: .06, vertexColors: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false })
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, under)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float top;\nuniform float frostFall;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed.y = mod(position.y - frostFall * .34, top);
          transformed.x += sin(frostFall * .7 + position.z * 5.) * .14;
          transformed.z += cos(frostFall * .5 + position.x * 5.) * .14;
          vColor.rgb *= .25 + .75 * smoothstep(0., .8, transformed.y / top);`)
    }
    material.customProgramCacheKey = () => 'frostline-lamp-snow'
    const flakes = new THREE.Points(fine, material)
    flakes.name = 'Saturday / snow under the lamps'
    flakes.frustumCulled = false
    flakes.renderOrder = 4
    group.add(flakes)
  }

  // Icicles under the eaves of every street, far above any head.
  const eaves = ctx.boxes ? perches(ctx.boxes, { gutters: true, every: 2.4, chance: .7 }) : []
  if (eaves.length) {
    const spikes = []
    for (let i = 0; i < 7; i++) {
      const length = .14 + rand() * .42
      spikes.push(new THREE.ConeGeometry(.018 + length * .045, length, 5, 1, true).rotateX(Math.PI)
        .translate((i - 3) * .13 + rand() * .06, -.06 - length / 2, .05 + rand() * .05))
    }
    const ice = new THREE.MeshStandardMaterial({ color: 0xbfd4f2, emissive: 0x16233c, roughness: .16, metalness: .1 })
    strew(group, eaves, mergeGeometries(spikes), ice, { lift: .02, size: [.7, 1.25] }).name = 'Saturday / icicles'
  }

  const panes = windows.geometry.attributes.color, lit = Float32Array.from(panes.array)
  const perPane = 6 * 2 * 3   // two quads of six corners, three channels
  let dark = -1, until = 0

  const update = (time, game) => {
    // It comes in while the stores are open; after that it stands.
    const t = game?.phase === 'buy' ? Math.max(0, RULES.buy - game.remaining) : RULES.buy
    const out = arrival(t), moving = t < ARRIVES
    rolling.position.x = STAND + out
    const funnelX = STAND + out - SIZE * FUNNEL[0], funnelY = DECK + SIZE * FUNNEL[1]
    under.frostFall.value = time % 3600
    // The street steam rolls north off the viaduct, over head height, and fades at both ends.
    roll.forEach((puff, i) => {
      const gone = (time * puff.speed / 76 + puff.start) % 1
      const z = 38 - gone * 76, x = puff.x + Math.sin(time * .21 + i) * 1.2
      const y = puff.y + Math.sin(time * .33 + i * 2) * .35, half = puff.size * (.4 + .2 * gone)
      const first = prints.length + i * 2
      at.set([x - half, y - half * .7, z, x + half, y - half * .7, z, x + half, y + half * .7, z, x - half, y + half * .7, z], first * 12)
      at.set([x, y - half * .7, z - half, x, y - half * .7, z + half, x, y + half * .7, z + half, x, y + half * .7, z - half], first * 12 + 12)
      const alpha = .15 * Math.sin(Math.PI * gone)
      paint(first, .2, .25, .37, alpha)
      paint(first + 1, .2, .25, .37, alpha)
    })
    for (let i = 0; i < puffs; i++) {
      const age = (time * (moving ? .17 : .085) + i / puffs) % 1, size = 3.4 + 9 * age
      // The engine heads west, so the steam lies back eastwards, flatter while it runs.
      const x = funnelX + age ** 1.25 * (moving ? 40 : 24) + Math.sin(i * 7) * age
      const y = funnelY + .6 + Math.sqrt(age) * (moving ? 4.5 : 8) + Math.sin(i * 3 + age * 5) * .5 * age
      const z = Z - .3 + Math.sin(i * 5) * 1.6 * age
      const turn = i * 2.4 + age * 1.3, c = Math.cos(turn) * size / 2, s = Math.sin(turn) * size / 2
      const n = prints.length + drifts * 2 + i
      at.set([x - c + s, y - s - c, z, x + c + s, y + s - c, z, x + c - s, y + s + c, z, x - c - s, y - s + c, z], n * 12)
      puff(n, y, Math.max(0, 1 - age * 2.2), Math.min(1, 1.15 * (1 - age) ** 1.1) * Math.min(1, age * 14))
    }
    cloud.attributes.position.needsUpdate = true
    cloud.attributes.color.needsUpdate = true
    // Now and then a man stands up in front of his lamp.
    if (time > until) {
      if (dark >= 0) panes.array.set(lit.subarray(dark * perPane, (dark + 1) * perPane), dark * perPane)
      dark = Math.floor(Math.random() * CARS.length * 6)
      for (let i = dark * perPane; i < (dark + 1) * perPane; i++) panes.array[i] = lit[i] * .16
      panes.needsUpdate = true
      until = time + 2.5 + Math.random() * 4
    }
    const fire = ctx.lights.point
    fire.position.set(STAND + out - SIZE * 23.8, DECK + SIZE * 2.4, Z - 2.3)
    fire.color.setHex(0xff5a1a)
    fire.distance = 19
    fire.intensity = 120 * (.82 + .1 * Math.sin(time * 9.3) + .08 * Math.sin(time * 23))
  }
  update(0)

  // Two dark faces a coat was lost against: the hall's south wall by Arrivals, and the lodge across the hall.
  drivenSnow(group, 'driven snow by Arrivals', [-6.3, 0, 7.56], 3, 2.3)
  drivenSnow(group, 'driven snow on the lodge', [14.8, 0, 18.4], 4.6, 2.6, Math.PI)
  return { group, update }
}
