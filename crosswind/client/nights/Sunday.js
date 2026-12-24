// Sunday, "The Broadcast": the clock face blown off the tower, hanging over the court, and the fire
// burning in the hole it left.
// Owner: blackwater. PLACES.md has the plan.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildBlaze } from '../fires.js'
import { WALL } from './Tuesday.js'
import { litter } from './litter.js'

// A field left out keeps today's value. fog: [colour, near, far]. sky: [zenith, horizon]. key: [colour,
// intensity, position]. exposure (times today's). rain: 0..1.6. lampTint (avenue lamps). lampLevel.
// fires: [brazier, north car, west car] lit or not.
export const row = { fog: [0x0d1a1e, 14, 100], key: [0x7fa0a8, .35], lampLevel: .6, rain: 1.6 }

// Where the dial was (skyline-station.js) and where it hangs now: low, leaning out over the court.
const SEAT = { x: 0, y: 21.11, z: -38.57, r: 3.774 }
export const FALL = { x: 2.2, y: 14.5, z: -34.6, roll: .49, pitch: .21 }
const R = SEAT.r, TAU = Math.PI * 2
const CABLE_END = new THREE.Vector3(4.3, 18.3, -35.5)

let seed = 1917
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v

function dataMap(size, paint, srgb = true) {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, g, b] = paint((x + .5) / size, (y + .5) / size), o = (y * size + x) * 4
    data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  if (srgb) map.colorSpace = THREE.SRGBColorSpace
  map.needsUpdate = true
  return map
}

// Value noise on a wrapping 64 lattice, three octaves.
const lattice = Float32Array.from({ length: 4096 }, rand)
function noise(x, y) {
  let sum = 0, weight = .55
  for (let octave = 0; octave < 3; octave++, x *= 2.13, y *= 2.13, weight *= .5) {
    const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty)
    const at = (i, j) => lattice[(j & 63) * 64 + (i & 63)]
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx, b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx
    sum += (a + (b - a) * sy) * weight
  }
  return sum
}

// The two torn edges of the missing wedge, as turns clockwise from twelve at a fraction of the radius.
const torn = [far => 1.9 + .13 * Math.sin(far * 11) + .05 * Math.sin(far * 37), far => 3.1 + .16 * Math.sin(far * 8 + 2) + .05 * Math.sin(far * 29)]

// Opal glass in leaded panes: milky, brighter where the lamp stands behind it, darker where the smoke has
// lain, the came lines black between the numerals, twelve heavy hour blocks that read from the far gate.
function opal(u, v) {
  const x = u * 2 - 1, y = v * 2 - 1, far = Math.hypot(x, y) / .985, turn = (Math.atan2(x, y) + TAU) % TAU
  const ring = far < .31 ? 0 : far < .70 ? 1 : 2
  const pane = Math.floor((turn + Math.PI / 12) / (Math.PI / 6)) % 12 + ring * 12
  const tone = .82 + .3 * lattice[(pane * 97) % 4096]
  const lamp = 1 - .42 * clamp(Math.hypot(x + .22, y - .16) * 1.05)
  const milk = .8 + .42 * noise(u * 9, v * 9) + .12 * (noise(u * 46, v * 46) - .5)
  const stain = clamp((noise(u * 4 + 7, v * 4 + 3) - .45) * 3) * clamp(far * 1.3 - .3)
  let glow = lamp * tone * milk
  let r = 222 * glow, g = 240 * glow, b = 224 * glow
  r += (96 * glow - r) * stain * .6; g += (86 * glow - g) * stain * .6; b += (60 * glow - b) * stain * .6
  // Lead: between the panes.
  const spoke = Math.abs(((turn + Math.PI / 12) % (Math.PI / 6) + Math.PI / 12) % (Math.PI / 6) - Math.PI / 12) * far
  const lead = (ring > 0 && spoke < .011) || Math.abs(far - .31) < .012 || Math.abs(far - .70) < .014
  // The hour blocks and the dark band round the rim.
  const hour = Math.abs((turn + Math.PI / 12) % (Math.PI / 6) - Math.PI / 12) * far
  const block = far > .73 && far < .90 && hour < (Math.round(turn / (Math.PI / 6)) % 3 === 0 ? .06 : .038)
  // Cracks running out from the break.
  let crack = false
  for (const [from, reach, bend] of [[1.95, .1, -.5], [2.2, .34, .9], [3.05, .16, .6], [1.9, .42, -.9]]) {
    if (far > reach && Math.abs(turn - from - bend * (1 - far) - .06 * Math.sin(far * 40)) * far < .006) crack = true
  }
  if (lead || block) return [16, 20, 20]
  if (far > .93) return [42, 48, 46]
  if (crack) return [70, 84, 80]
  return [r, g, b].map(n => n > 255 ? 255 : n)
}

// The glass that is left, out to both torn edges, and those edges' own thickness.
function glassGeometry() {
  const rings = 24, turns = 72, position = [], uv = [], colour = [], index = []
  const put = (far, turn, z, tint, at) => {
    const r = far * R * .985, x = Math.sin(turn) * r, y = Math.cos(turn) * r
    position.push(x, y, z)
    uv.push(...at ?? [x / (R * 2) + .5, y / (R * 2) + .5])
    colour.push(...tint)
  }
  for (let i = 0; i <= rings; i++) {
    const far = i / rings, from = torn[1](far), span = torn[0](far) + TAU - from
    for (let j = 0; j <= turns; j++) put(far, from + span * j / turns, .082, [1, 1, 1])
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < turns; j++) {
    const a = i * (turns + 1) + j, b = a + turns + 1
    index.push(a, b + 1, b, a, a + 1, b + 1)
  }
  for (const edge of torn) {
    const base = position.length / 3
    for (let i = 0; i <= rings; i++) {
      put(i / rings, edge(i / rings), .13, [.62, 1.25, 1], [.4, .57])
      put(i / rings, edge(i / rings), -.02, [.2, .55, .46], [.4, .57])
    }
    for (let i = 0; i < rings; i++) index.push(base + i * 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2, base + i * 2 + 3, base + i * 2 + 2)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
  geometry.setIndex(index)
  return geometry
}

// The real clock's triangles with whatever lay across the missing wedge gone with the glass.
function broken(geometry) {
  const position = geometry.getAttribute('position'), from = geometry.index.array, keep = []
  for (let i = 0; i < from.length; i += 3) {
    let x = 0, y = 0
    for (let k = 0; k < 3; k++) { x += position.getX(from[i + k]) / 3; y += position.getY(from[i + k]) / 3 }
    const far = Math.hypot(x, y) / R, turn = Math.atan2(x, y)
    if (!(far < 1.0 && turn > torn[0](far) && turn < torn[1](far))) for (let k = 0; k < 3; k++) keep.push(from[i + k])
  }
  geometry.setIndex(keep)
  return geometry
}

// Paint a primitive one colour, so iron, cable and timber can share a material and a draw.
function tinted(geometry, hex) {
  const c = new THREE.Color(hex), count = geometry.getAttribute('position').count
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [c.r, c.g, c.b]).flat(), 3))
  return geometry
}

const UP = new THREE.Vector3(0, 1, 0)
function bar(a, b, thick, hex, wide = thick) {
  const along = new THREE.Vector3().subVectors(b, a), length = along.length()
  const box = new THREE.BoxGeometry(wide, length, thick)
  box.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.normalize()))
  box.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return tinted(box, hex)
}

// A copy of the clock as it stood, on new broken glass, in its iron drum.
function face(source) {
  const group = new THREE.Group()
  group.name = 'Sunday / fallen face'
  group.position.set(FALL.x, FALL.y, FALL.z)
  group.rotation.set(FALL.pitch, 0, FALL.roll)
  // Its numerals and hands: one mesh, the hands fattened to read across the court, sprung and stopped.
  const metal = []
  let trim = null
  for (const part of source?.children ?? []) {
    const mesh = /** @type {THREE.Mesh} */ (part)
    if (/dial$/.test(mesh.name)) continue
    const geometry = mesh.geometry.clone()
    if (/hour|minute/.test(mesh.name)) {
      const hour = /hour/.test(mesh.name)
      geometry.scale(hour ? 1.8 : 2.1, 1, 1)
      geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(hour ? 0 : .09, hour ? 0 : -.05, hour ? .72 : -2.3)))
      geometry.translate(0, 0, .1)
      metal.push(geometry)
    } else {
      trim = /** @type {THREE.Material} */ (mesh.material)
      metal.push(broken(geometry))
    }
  }
  if (metal.length) {
    const marks = new THREE.Mesh(mergeGeometries(metal), trim)
    marks.name = 'Sunday / numerals and hands'
    group.add(marks)
  }
  const glass = new THREE.MeshBasicMaterial({ map: dataMap(512, opal), vertexColors: true, side: THREE.DoubleSide })
  const pane = new THREE.Mesh(glassGeometry(), glass)
  pane.name = 'Sunday / opal glass'
  group.add(pane)
  // The drum behind: its riveted rim, its back plate, and the bars of the works seen through the gap.
  const reach = R * 1.17
  const rim = new THREE.CylinderGeometry(reach, reach, .66, 56, 1, true).rotateX(Math.PI / 2).translate(0, 0, -.27)
  const lip = new THREE.TorusGeometry(reach, .13, 8, 64).translate(0, 0, .06)
  const back = new THREE.CircleGeometry(reach, 56).translate(0, 0, -.6)
  const rivets = Array.from({ length: 36 }, (_, i) => new THREE.SphereGeometry(.085, 6, 4).translate(Math.cos(i / 36 * TAU) * reach, Math.sin(i / 36 * TAU) * reach, .19))
  const works = [[0, .15], [1.25, .1], [2.45, .12], [-.8, .09]].map(([turn, thick]) =>
    new THREE.BoxGeometry(thick, reach * 1.9, thick).rotateZ(turn).translate(0, 0, -.32))
  const cogs = [[1.5, -1.6, .9], [.55, -2.6, .55], [2.5, -.3, .5]].map(([x, y, r]) => new THREE.TorusGeometry(r, .09, 6, 18).translate(x, y, -.42))
  const drum = new THREE.Mesh(mergeGeometries([rim, lip, back, ...rivets, ...works, ...cogs]),
    new THREE.MeshStandardMaterial({ color: 0x2b302f, roughness: .42, metalness: .75, side: THREE.DoubleSide }))
  drum.name = 'Sunday / face drum'
  drum.castShadow = true
  group.add(drum)
  return { group, glass }
}

// The stone lip of the hole, broken all round: soot-black above the fire, paler broken stone below.
function lip(parts) {
  const at = new THREE.Object3D(), count = 96
  for (let i = 0; i < count; i++) {
    const a = i / count * TAU + rand() * .1, r = 3.75 + rand() * .8
    at.position.set(SEAT.x + Math.cos(a) * r, SEAT.y + Math.sin(a) * r, SEAT.z + .2 + rand() * .35)
    at.rotation.set((rand() - .5) * .8, (rand() - .5) * .8, a + (rand() - .5))
    at.scale.set(.6 + rand() * rand() * 2, .6 + rand(), .6 + rand())
    at.updateMatrix()
    const stone = tinted(new THREE.BoxGeometry(.44, .24, .3), 0x8a8479)
    const shade = Math.sin(a) > .2 ? .16 + rand() * .22 : .55 + rand() * .5
    const colour = stone.getAttribute('color')
    for (let k = 0; k < colour.array.length; k++) colour.array[k] *= shade
    parts.push(stone.applyMatrix4(at.matrix))
  }
}

// The strikers' red banner, torn to strips by the same blast and washed into the gutters.
function rags(parts, points) {
  for (let i = 0; i < points.length; i += 5) {
    const p = points[i], g = new THREE.PlaneGeometry(.45 + rand() * .6, .1 + rand() * .2, 8, 2), at = g.getAttribute('position')
    const ragged = rand() * 6
    for (let k = 0; k < at.count; k++) {
      const x = at.getX(k), y = at.getY(k)
      at.setXYZ(k, x, y * (1 + .5 * Math.sin(x * 17 + ragged)) + .04 * Math.sin(x * 9 + ragged), .012 + .018 * Math.abs(Math.sin(x * 21 + y * 30 + ragged)))
    }
    g.computeVertexNormals()
    g.rotateX(-Math.PI / 2).rotateY(rand() * TAU).translate(p.x, p.y, p.z)
    parts.push(tinted(g, rand() < .7 ? 0x8a1a12 : 0x5c120e))
  }
}

// Broken opal from the dial, everywhere it was thrown, still giving back a little of its light.
function shards(points) {
  const corners = [], shade = []
  for (let n = 0; n < 6; n++) {
    const x = (rand() - .5) * .7, z = (rand() - .5) * .5, size = .025 + rand() * rand() * .09, turn = rand() * TAU, lit = .35 + rand() * .65
    for (let k = 0; k < 3; k++) {
      const a = turn + k * 2.1 + (rand() - .5)
      corners.push(x + Math.cos(a) * size, .004 + (k ? 0 : rand() * size * .5), z - Math.sin(a) * size)
      shade.push(lit, lit, lit)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3))
  const material = new THREE.MeshBasicMaterial({ color: 0xa9d8c8, vertexColors: true, side: THREE.DoubleSide })
  const mesh = new THREE.InstancedMesh(geometry, material, points.length), at = new THREE.Object3D()
  mesh.name = 'Sunday / opal shards'
  points.forEach((p, i) => {
    at.position.set(p.x, p.y, p.z)
    at.rotation.y = rand() * TAU
    at.scale.setScalar(.6 + rand() * .9)
    at.updateMatrix()
    mesh.setMatrixAt(i, at.matrix)
  })
  return mesh
}

// Burning paper off the tower, coming down all over the district.
function papers() {
  const geometry = new THREE.PlaneGeometry(1, .75, 2, 2), at = geometry.getAttribute('position'), shade = []
  const char = new THREE.Color(0x1a120c), ember = new THREE.Color(0xff6a1e).multiplyScalar(2.2)
  for (let i = 0; i < at.count; i++) {
    // The middle is char; the eaten edge glows, more on one side than the other.
    const rim = i === 4 ? 0 : at.getX(i) + at.getY(i) > -.2 ? 1 : .12
    shade.push(...char.clone().lerp(ember, rim).toArray())
    at.setXYZ(i, at.getX(i) * (.8 + rand() * .4), at.getY(i) * (.8 + rand() * .4), (rand() - .5) * .2)
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3))
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 90)
  mesh.name = 'Sunday / burning paper'
  mesh.frustumCulled = false
  const home = Array.from({ length: mesh.count }, () => ({ x: (rand() - .5) * 56, z: (rand() - .5) * 60, phase: rand(), size: .09 + rand() * .13 }))
  const one = new THREE.Object3D()
  return { mesh, update(time) {
    for (let i = 0; i < home.length; i++) {
      const h = home[i], fall = (h.phase + time * (.035 + h.size * .12)) % 1
      one.position.set(h.x + Math.sin(time * .7 + h.phase * 20) * .8 + fall * 3, 7.5 * (1 - fall) + .05, h.z + Math.cos(time * .5 + h.phase * 31) * .6)
      one.rotation.set(time * 1.7 + h.phase * 9, time + h.phase * 23, Math.sin(time * 2 + i))
      one.scale.setScalar(h.size)
      one.updateMatrix()
      mesh.setMatrixAt(i, one.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  } }
}

// Everything iron, stone, torn or nailed that does not swing: the arm that still holds the dial, the parted
// cable, the broken lip and the timbers across the hole, Tuesday's hole boarded over, the rags.
function ironwork(hung, ground) {
  const v = (x, y, z) => new THREE.Vector3(x, y, z)
  const hold = v(-1.1, 3.95, -.55).applyMatrix4(hung.matrixWorld)
  const parts = []
  // A latticed arm out of the masonry, folded at the knee under the weight it was never meant to carry.
  const run = [v(-4.3, 23.4, -38.5), v(-3.7, 19.9, -35.5), hold]
  for (let s = 0; s < 2; s++) {
    const a = run[s], b = run[s + 1], rise = v(0, s ? .5 : .1, s ? .1 : .55)
    parts.push(bar(a, b, .2, 0x39352f), bar(a.clone().add(rise), b.clone().add(rise), .16, 0x39352f))
    const braces = Math.ceil(a.distanceTo(b) / .65)
    for (let i = 0; i < braces; i++) {
      parts.push(bar(a.clone().lerp(b, i / braces), a.clone().lerp(b, (i + .5) / braces).add(rise), .08, 0x4a3b31))
      parts.push(bar(a.clone().lerp(b, (i + .5) / braces).add(rise), a.clone().lerp(b, (i + 1) / braces), .08, 0x4a3b31))
    }
  }
  parts.push(bar(v(-4.8, 24.3, -38.4), v(-4.1, 22.4, -38.4), .3, 0x2c2a27, .9))
  // The power cable, out of the tower, parted short of the dial.
  const cable = new THREE.CatmullRomCurve3([v(3.1, 23.7, -38.4), v(4.3, 22, -37.2), v(4.7, 19.9, -36.1), CABLE_END])
  parts.push(tinted(new THREE.TubeGeometry(cable, 30, .09, 6), 0x0e0d0c))
  for (let i = 0; i < 4; i++) parts.push(bar(CABLE_END, v(CABLE_END.x + (rand() - .5) * .7, CABLE_END.y - .2 - rand() * .35, CABLE_END.z + (rand() - .5) * .4), .03, 0x9a6a3a))
  // Joists left across the mouth, black against the fire.
  for (const [a, b] of [[v(-3.7, 19.6, -38.15), v(.6, 20.3, -37.9)], [v(3.8, 20.6, -38.2), v(1.1, 19.1, -37.8)],
    [v(-2.9, 23.3, -38.2), v(-.2, 21.9, -38)], [v(.9, 24.6, -38.25), v(1.7, 21.6, -38.05)]]) parts.push(bar(a, b, .24, 0x17110d, .3))
  // Tuesday's hole, boarded with whatever the Corporation had.
  for (let i = 0; i < 11; i++) {
    const y = WALL.y - 2.4 + (i % 9) * .58, lean = (rand() - .5) * (i > 8 ? 1.5 : .12), half = 2.2 + rand() * .8, z = WALL.z + .06 + (i > 8 ? .09 : 0)
    const x = WALL.x + (rand() - .5) * .5
    parts.push(bar(v(x - Math.cos(lean) * half, y - Math.sin(lean) * half, z), v(x + Math.cos(lean) * half, y + Math.sin(lean) * half, z), .07, i % 3 ? 0x5c4a38 : 0x41382e, .42))
  }
  lip(parts)
  rags(parts, ground)
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .2, side: THREE.DoubleSide }))
  mesh.name = 'Sunday / arm, rubble, boards and rags'
  mesh.castShadow = true
  return mesh
}

// Two chains from the old seat down to the drum's shoulders, taut, following the swing.
function chains(hung) {
  const ends = [-1, 1].map(side => ({ top: new THREE.Vector3(side * 2.9, 24.3, -38.35), at: new THREE.Vector3(side * 2.5, 3.6, -.3), low: new THREE.Vector3() }))
  hung.updateMatrixWorld(true)
  const counts = ends.map(e => Math.round(e.low.copy(e.at).applyMatrix4(hung.matrixWorld).distanceTo(e.top) / .27))
  const links = new THREE.InstancedMesh(new THREE.TorusGeometry(.165, .048, 5, 10).scale(1, 1.3, 1),
    new THREE.MeshStandardMaterial({ color: 0x35302c, roughness: .45, metalness: .8 }), counts[0] + counts[1])
  links.name = 'Sunday / chains'
  links.castShadow = true
  links.frustumCulled = false
  const at = new THREE.Object3D(), along = new THREE.Vector3()
  function place() {
    hung.updateMatrixWorld()
    let n = 0
    for (let r = 0; r < 2; r++) {
      const e = ends[r]
      e.low.copy(e.at).applyMatrix4(hung.matrixWorld)
      along.subVectors(e.low, e.top).normalize()
      for (let i = 0; i < counts[r]; i++) {
        at.position.lerpVectors(e.top, e.low, (i + .5) / counts[r])
        at.quaternion.setFromUnitVectors(UP, along)
        at.rotateY(i % 2 * Math.PI / 2 + .25)
        at.updateMatrix()
        links.setMatrixAt(n++, at.matrix)
      }
    }
    links.instanceMatrix.needsUpdate = true
  }
  place()
  return { links, place }
}

// The hole the face left: the burning inside of the tower, the works and floors black against it, and the
// stone lip broken all round.
function seat(group) {
  const inside = dataMap(256, (u, v) => {
    const x = u * 2 - 1, y = v * 2 - 1
    const rise = Math.exp(-v * 2.6), lick = .45 + 1.1 * noise(u * 7, v * 4)
    let r = 16 + 300 * rise * lick, g = 4 + 112 * rise * rise * lick, b = 3 + 22 * rise * rise * lick
    // The floor joists, a ladder, and two of the clock's great wheels.
    const beam = Math.abs(v - .4 - .03 * u) < .028 || Math.abs(v - .71 + .06 * u) < .022 || Math.abs(u - .24 - .07 * v) < .022
    const rung = Math.abs(u - .74) < .07 && (v * 22) % 1 < .24 && v < .71
    const wheel = [[.63, .57, .17], [.45, .76, .11]].some(([cx, cy, rr]) => {
      const d = Math.hypot(u - cx, v - cy), a = Math.atan2(v - cy, u - cx)
      return Math.abs(d - rr * (1 + .09 * Math.sign(Math.sin(a * 14)))) < .016 || d < rr * .9 && Math.abs(Math.sin(a * 3)) < .12
    })
    if (beam || rung || wheel) { r *= .12; g *= .1; b *= .1 }
    const edge = 1 - clamp((Math.hypot(x, y) - .72) * 3.2)
    return [Math.min(255, r) * edge, Math.min(255, g) * edge, Math.min(255, b) * edge]
  })
  const cavity = new THREE.Mesh(new THREE.CircleGeometry(3.95, 48), new THREE.MeshBasicMaterial({ map: inside }))
  cavity.position.set(SEAT.x, SEAT.y, SEAT.z + .2)
  cavity.name = 'Sunday / burning tower'
  group.add(cavity)
  const fire = buildBlaze({ x: SEAT.x, z: SEAT.z + .5, size: 1.5 }, [
    [0, .9, 0, 2.6, 3.6, 1.05], [-1.6, .5, 0, 1.6, 2.6, 1], [1.7, .6, 0, 1.7, 2.8, 1], [-.6, 1.8, -.02, 1.5, 3.4, .96],
    [.9, 1.7, -.02, 1.3, 3, .95], [-2.4, 1.3, 0, 1, 1.8, .9], [2.4, 1.5, 0, .9, 1.7, .9], [0, .1, .05, 3.4, 1.3, .92]
  ], [[0, 0, 0, .01, .01, 0]])
  fire.root.name = 'Sunday / fire in the tower'
  // Only the flames: the smoke and sparks up here are this night's own.
  for (const part of ['burning bed', 'billowing smoke', 'cinders']) fire.root.getObjectByName('Fire / ' + part).visible = false
  fire.root.children[0].position.y = SEAT.y - 3.3
  group.add(fire.root)
  return { fire, glow: cavity.material }
}

// Smoke rolling up and away to the east, lit from below by the fire, and the steam where the rain gets in.
function smoke() {
  const puff = dataMap(128, (u, v) => {
    const x = u * 2 - 1, y = v * 2 - 1
    const body = clamp(1.25 - Math.hypot(x, y) * 1.25 - .9 * (noise(u * 6, v * 6) - .25))
    const n = 255 * body * body * (3 - 2 * body)
    return [n, n, n]
  }, false)
  const seeds = []
  for (let i = 0; i < 26; i++) seeds.push(i / 26 + rand() * .03, rand(), rand(), 0)
  for (let i = 0; i < 12; i++) seeds.push(i / 12 + rand() * .05, rand(), rand(), 1)
  const card = new THREE.PlaneGeometry(1, 1)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.index = card.index
  geometry.setAttribute('position', card.getAttribute('position'))
  geometry.setAttribute('uv', card.getAttribute('uv'))
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4))
  geometry.instanceCount = seeds.length / 4
  const material = new THREE.ShaderMaterial({
    fog: true, transparent: true, depthWrite: false,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time: { value: 0 }, flare: { value: 1 }, puff: { value: puff } },
    vertexShader: `
      attribute vec4 seed;
      uniform float time;
      varying vec2 vUv;
      varying float vPhase, vKind, vUp;
      #include <fog_pars_vertex>
      void main() {
        float kind = seed.w;
        float phase = fract(seed.x + time * mix(.05, .5, kind));
        vec3 smoke = vec3(${SEAT.x.toFixed(2)} + (seed.y - .5) * 3. + phase * phase * 17. + phase * 2., ${(SEAT.y + .8).toFixed(2)} + phase * 15., ${(SEAT.z + .4).toFixed(2)} + phase * 2.5);
        vec3 steam = vec3(${SEAT.x.toFixed(2)} + (seed.y - .5) * 5.4, ${(SEAT.y - 3.2).toFixed(2)} + phase * 3., ${(SEAT.z + 1.2).toFixed(2)} + phase);
        float size = mix(3.2 + phase * 8., .6 + phase * 1.9, kind);
        float turn = seed.z * 6.28 + time * .04 * (seed.y - .5);
        vec2 corner = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy;
        vec4 mvPosition = viewMatrix * vec4(mix(smoke, steam, kind), 1.);
        mvPosition.xy += corner * size;
        vUv = uv; vUp = corner.y; vPhase = phase; vKind = kind;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D puff;
      uniform float flare;
      varying vec2 vUv;
      varying float vPhase, vKind, vUp;
      #include <fog_pars_fragment>
      void main() {
        float body = texture2D(puff, vUv).r;
        float fade = smoothstep(0., .1, vPhase) * (1. - smoothstep(.55, 1., vPhase));
        float under = clamp(.55 - vUp * 1.5, 0., 1.) * (1. - smoothstep(0., .5, vPhase)) * flare;
        vec3 smoke = mix(vec3(.016, .023, .027), vec3(1.5, .4, .06), under);
        vec3 steam = vec3(.24, .3, .34) + vec3(.55, .18, .03) * (1. - vPhase) * flare;
        gl_FragColor = vec4(mix(smoke, steam, vKind), body * fade * mix(.9, .34, vKind));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Sunday / smoke and steam'
  mesh.frustumCulled = false
  return { mesh, uniforms: material.uniforms }
}

// The parted cable spits in bursts, and the sparks fall through the rain.
function sparking() {
  const count = 70, seeds = [], position = new Float32Array(count * 6)
  for (let i = 0; i < count; i++) {
    const a = rand(), b = rand(), c = rand()
    seeds.push(a, b, c, 0, a, b, c, 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 4))
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, burst: { value: 0 } },
    vertexShader: `
      attribute vec4 seed;
      uniform float time, burst;
      varying float vLife;
      void main() {
        float life = fract(time * (.9 + seed.z) + seed.x);
        float t = max(0., life - seed.w * .035);
        float a = seed.y * 6.28, speed = 1.2 + seed.z * 3.4;
        vec3 at = vec3(${CABLE_END.x.toFixed(2)}, ${CABLE_END.y.toFixed(2)}, ${CABLE_END.z.toFixed(2)})
          + vec3(cos(a) * speed, 1.5 - seed.x * 3., sin(a) * speed * .6) * t + vec3(0., -7. * t * t, 0.);
        vLife = (1. - life) * (1. - seed.w * .8) * step(seed.x, burst);
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `
      varying float vLife;
      void main() {
        gl_FragColor = vec4(vec3(9., 6., 3.) * vLife * vec3(1., vLife, vLife * vLife), 1.);
      }`
  })
  const mesh = new THREE.LineSegments(geometry, material)
  mesh.name = 'Sunday / cable sparks'
  mesh.frustumCulled = false
  return { mesh, uniforms: material.uniforms }
}

/** ctx: { scene, map, quality, b: { ground(x, z), find(name) }, lights: { spot1, spot2, point }, row, night, card(), cone() } */
export function build(ctx) {
  const group = new THREE.Group()
  const real = ctx.b.find('Blackwater / clock face')
  const { group: hung, glass } = face(real)
  const hanging = chains(hung)
  const ground = litter(ctx, { every: 3, open: 130 }), drifting = papers(), glints = shards(ground)
  group.add(hung, hanging.links, ironwork(hung, ground), glints, drifting.mesh)
  const { fire, glow } = seat(group)
  const fumes = smoke(), sparks = sparking()
  group.add(fumes.mesh, sparks.mesh)
  // The pool of the dial's own light on the wet court, moving as it swings.
  const pool = ctx.card(11, 8, { color: 0xbfe6d6, opacity: .1, texture: dataMap(64, (u, v) => {
    const n = 255 * clamp(1 - Math.hypot(u * 2 - 1, v * 2 - 1)) ** 1.5
    return [n, n, n]
  }, false) })
  pool.rotation.x = -Math.PI / 2
  pool.name = 'Sunday / light on the court'
  group.add(pool)
  const { spot1, spot2, point } = ctx.lights
  return {
    group,
    shown(on) {
      if (real) real.visible = !on
    },
    update(time, _game) {
      // It swings on its chains in the wind, and its current comes and goes.
      const swing = .035 * Math.sin(time * 1.1) + .008 * Math.sin(time * 4.7)
      hung.rotation.z = FALL.roll + swing
      hanging.place()
      const stutter = Math.sin(time * 31) + Math.sin(time * 9.7) + Math.sin(time * 2.3) > 1.7 ? .25 : 1
      const lit = .45 + .55 * stutter
      glass.color.setScalar(1.45 * lit)
      const flare = 1 + .2 * Math.sin(time * 6.3) + .14 * Math.sin(time * 13.9)
      fire.tick(time)
      drifting.update(time)
      glints.material.color.set(0xa9d8c8).multiplyScalar(.5 + .12 * Math.sin(time * 1.3) + .2 * lit)
      glow.color.setScalar(1.3 * flare)
      fumes.uniforms.time.value = time
      fumes.uniforms.flare.value = flare
      // A burst, then nothing, then two short ones.
      const spit = Math.sin(time * 2.9) + Math.sin(time * 7.1)
      sparks.uniforms.time.value = time
      sparks.uniforms.burst.value = spit > .7 ? 1 : spit > .2 ? .2 : .04
      point.color.set(0xff6a1e)
      point.position.set(SEAT.x, SEAT.y - .6, SEAT.z + 1.3)
      point.distance = 25
      point.intensity = 600 * flare
      const x = FALL.x - swing * 70, z = -27 + 1.8 * Math.cos(time * .55)
      spot1.color.set(0xd8eee4)
      spot1.position.set(FALL.x, FALL.y - 1, FALL.z + .6)
      spot1.target.position.set(x, 0, z)
      spot1.distance = 42
      spot1.angle = .5
      spot1.penumbra = .6
      spot1.intensity = 900 * lit
      spot1.userData.beam = .3 * lit
      pool.position.set(x, ctx.b.ground(x, z) + .07, z)
      pool.material.opacity = .1 * lit
      // The searchlight that was looking for the strikers lies broken, pointing at the cloud.
      const flick = Math.sin(time * 17) + Math.sin(time * 5.3) > .4 ? 1 : .08
      spot2.color.set(0xcfe4ff)
      spot2.position.set(-13, 12.6, -37)
      spot2.target.position.set(-24, 42, -26)
      spot2.distance = 60
      spot2.angle = .09
      spot2.penumbra = .4
      spot2.intensity = 260 * flick
      spot2.userData.beam = .45 * flick
    }
  }
}
