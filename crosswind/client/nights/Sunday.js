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
export const row = { fog: [0x0a2a2c, 14, 100], sky: [0x060e12, 0x0d1a1e], key: [0x5fc0b0, .6], lampLevel: .6, rain: 1.6, fires: /** @type {(boolean|string)[]} */ ([true, true, true]) }

// Where the dial was (skyline-station.js) and where it hangs now: low, leaning out over the court.
const SEAT = { x: 0, y: 21.11, z: -38.57, r: 3.774 }
export const FALL = { x: 4, y: 14.9, z: -32.6, roll: .49, pitch: .21, scale: 1.25 }
const R = SEAT.r, TAU = Math.PI * 2, HOLE = 4.75
const CABLE_END = new THREE.Vector3(6.6, 18.6, -34.4)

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
  // One bank of the lamp is out, beside the break.
  const dead = clamp(1.25 - Math.hypot(x - .5, y + .02) / .36)
  let glow = lamp * tone * milk * (1 - .72 * dead)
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
  // The fire's light along the drum's upper edge: a band on the rim, strongest at the top.
  const arc = 36, first = position.length / 3, reach = R * 1.17
  for (let j = 0; j <= arc; j++) {
    const lean = 1.25 - 2.5 * j / arc, turn = FALL.roll - lean, fade = Math.max(0, Math.cos(lean * 1.2)) ** .8
    for (const out of [-.04, .2]) {
      position.push(Math.sin(turn) * (reach + out), Math.cos(turn) * (reach + out), .22)
      uv.push(.4, .57)
      colour.push(1.3 * fade, .4 * fade, .08 * fade)
    }
  }
  for (let j = 0; j < arc; j++) {
    const a = first + j * 2
    index.push(a, a + 1, a + 3, a, a + 3, a + 2)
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
  group.scale.setScalar(FALL.scale)
  // Its numerals and hands: one mesh, the hands fattened to read across the court, sprung and stopped.
  const metal = []
  let trim = null
  for (const part of source?.children ?? []) {
    const mesh = /** @type {THREE.Mesh} */ (part)
    if (/dial$/.test(mesh.name)) continue
    const geometry = mesh.geometry.clone()
    // The ray-traced bake (baked-places.js) may have unwelded a part: the cut below and the merge both want an index.
    if (!geometry.index) geometry.setIndex([...Array(geometry.attributes.position.count).keys()])
    geometry.deleteAttribute('bakeUv')
    if (/hour|minute/.test(mesh.name)) {
      const hour = /hour/.test(mesh.name)
      geometry.scale(hour ? 1.8 : 2.1, 1, 1)
      geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(hour ? 0 : .09, hour ? 0 : -.05, hour ? -.62 : 1.85)))
      geometry.translate(0, 0, .1)
      metal.push(geometry)
    } else {
      // Black against the lit glass from any distance, so it takes no fog either.
      trim = /** @type {THREE.Material} */ (mesh.material).clone()
      trim.fog = false
      metal.push(broken(geometry))
    }
  }
  if (metal.length) {
    const marks = new THREE.Mesh(mergeGeometries(metal), trim)
    marks.name = 'Sunday / numerals and hands'
    group.add(marks)
  }
  // Its lamp cuts through the murk, as a lamp does.
  const glass = new THREE.MeshBasicMaterial({ map: dataMap(512, opal), vertexColors: true, side: THREE.DoubleSide, fog: false })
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
  const at = new THREE.Object3D(), count = 170
  for (let i = 0; i < count; i++) {
    // Two courses: a ragged inner edge, then torn masonry standing well proud of the wall.
    const a = i / 85 * TAU + rand() * .12, proud = i >= 85
    const r = (proud ? 4.85 : 4.3) + rand() * rand() * (proud ? 1.1 : .5) + .4 * Math.sin(a * 3 + 1) + .25 * Math.sin(a * 7)
    at.position.set(SEAT.x + Math.cos(a) * r, SEAT.y + Math.sin(a) * r, SEAT.z + .2 + rand() * (proud ? .9 : .4))
    at.rotation.set((rand() - .5) * .9, (rand() - .5) * .9, a + (rand() - .5))
    at.scale.set(.6 + rand() * rand() * 2.6, .7 + rand() * 1.3, .7 + rand() * 1.6)
    at.updateMatrix()
    const stone = tinted(new THREE.BoxGeometry(.44, .24, .3), rand() < .3 ? 0x7a4a3c : 0x8a8479)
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
      // Rucked up in ridges, so the lamps shade it as cloth and not as a stain on the setts.
      at.setXYZ(k, x, y * (1 + .5 * Math.sin(x * 17 + ragged)) + .04 * Math.sin(x * 9 + ragged), .012 + .05 * Math.abs(Math.sin(x * 13 + y * 8 + ragged)))
    }
    g.computeVertexNormals()
    g.rotateX(-Math.PI / 2).rotateY(rand() * TAU).translate(p.x, p.y, p.z)
    parts.push(tinted(g, rand() < .7 ? 0x5e120d : 0x3d0c09))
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
  const cable = new THREE.CatmullRomCurve3([v(3.8, 24.3, -38.4), v(5.9, 22.8, -36.8), v(6.9, 20.4, -35.2), CABLE_END])
  parts.push(tinted(new THREE.TubeGeometry(cable, 30, .09, 6), 0x0e0d0c))
  for (let i = 0; i < 4; i++) parts.push(bar(CABLE_END, v(CABLE_END.x + (rand() - .5) * .7, CABLE_END.y - .2 - rand() * .35, CABLE_END.z + (rand() - .5) * .4), .03, 0x9a6a3a))
  // Joists left across the mouth, black against the fire.
  for (const [a, b] of [[v(-3.7, 19.6, -38.15), v(.6, 20.3, -37.9)], [v(3.8, 20.6, -38.2), v(1.1, 19.1, -37.8)],
    [v(-4.4, 23.6, -38.2), v(-.2, 21.6, -37.7)], [v(.9, 25.9, -38.25), v(1.9, 21.6, -37.7)], [v(-4.9, 18.6, -38), v(-1.4, 19.9, -37.6)],
    [v(4.7, 23.2, -38.1), v(2.2, 22, -37.7)]]) parts.push(bar(a, b, .34, 0x17110d, .42))
  // The works, black against the fire: two great wheels, their spokes and teeth, and the pendulum hanging out.
  for (const [x, y, z, r] of [[-2.5, 20.2, -37.75, 1.6], [1.9, 23.2, -37.85, 1.15], [.3, 18.3, -37.6, .8]]) {
    parts.push(tinted(new THREE.TorusGeometry(r, r * .1, 6, 36).translate(x, y, z), 0x120c08))
    for (let n = 0; n < 4; n++) parts.push(tinted(new THREE.BoxGeometry(r * 2, r * .09, .08).rotateZ(n * Math.PI / 4 + .2).translate(x, y, z), 0x120c08))
    for (let n = 0; n < 28; n++) {
      const a = n / 28 * TAU
      parts.push(tinted(new THREE.BoxGeometry(r * .15, r * .1, .14).rotateZ(a).translate(x + Math.cos(a) * r * 1.13, y + Math.sin(a) * r * 1.13, z), 0x120c08))
    }
  }
  parts.push(bar(v(.9, 20.6, -37.4), v(2.2, 16.2, -36.6), .1, 0x120c08))
  parts.push(tinted(new THREE.CylinderGeometry(.55, .55, .14, 20).rotateX(Math.PI / 2).translate(2.2, 16.2, -36.6), 0x2a1d10))
  // Tuesday's hole, boarded with whatever the Corporation had.
  for (let i = 0; i < 11; i++) {
    const y = WALL.y - 5 + (i % 9) * .58, lean = (rand() - .5) * (i > 8 ? 1.5 : .12), half = 2.2 + rand() * .8, z = WALL.z + .06 + (i > 8 ? .09 : 0)
    const x = WALL.x + (rand() - .5) * .5
    parts.push(bar(v(x - Math.cos(lean) * half, y - Math.sin(lean) * half, z), v(x + Math.cos(lean) * half, y + Math.sin(lean) * half, z), .07, i % 3 ? 0x5c4a38 : 0x41382e, .42))
  }
  lip(parts)
  // The litter's last 130 points are out in the open road: cloth washes to the walls.
  rags(parts, ground.slice(0, -130))
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .2, side: THREE.DoubleSide }))
  mesh.name = 'Sunday / arm, rubble, boards and rags'
  mesh.castShadow = true
  return mesh
}

// Three chains from the torn tower to the drum's upper rim, taut, and a fourth that has parted and swings.
// They have to be drawn against the sky from the far gate, so their light is painted on them: the fire's
// orange where they leave the hole, the dial's own cold light where they reach it.
function chains(hung) {
  const reach = R * 1.17
  // `up` is where on the rim each is made fast, as an angle left of straight up once the drum hangs.
  const ends = [{ x: -4.5, y: 25.4, up: 1 }, { x: 1.2, y: 26.3, up: .15 }, { x: 5.3, y: 24.8, up: -.75 }].map(({ x, y, up }) => ({
    top: new THREE.Vector3(x, y, -38.1), low: new THREE.Vector3(),
    at: new THREE.Vector3(Math.sin(FALL.roll - up) * reach, Math.cos(FALL.roll - up) * reach, .1)
  }))
  hung.updateMatrixWorld(true)
  const STEP = .5, LOOSE = 13, anchor = new THREE.Vector3(-5.3, 22.6, -37.5)
  const counts = ends.map(e => Math.round(e.low.copy(e.at).applyMatrix4(hung.matrixWorld).distanceTo(e.top) / STEP))
  const link = new THREE.TorusGeometry(.29, .105, 5, 10).scale(1, 1.3, 1)
  const facing = link.getAttribute('normal')
  link.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: facing.count }, (_, i) => {
    const lit = .3 + .7 * clamp(facing.getY(i) * .7 + facing.getZ(i) * .7)
    return [lit, lit, lit]
  }).flat(), 3))
  const total = counts[0] + counts[1] + counts[2] + LOOSE
  const links = new THREE.InstancedMesh(link, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), total)
  links.name = 'Sunday / chains'
  links.frustumCulled = false
  const fire = new THREE.Color(0xe07a38), cold = new THREE.Color(0x9fc4b8), colour = new THREE.Color()
  let paint = 0
  for (const count of counts) for (let i = 0; i < count; i++) links.setColorAt(paint++, colour.lerpColors(fire, cold, (i + .5) / count))
  for (let i = 0; i < LOOSE; i++) links.setColorAt(paint++, colour.lerpColors(fire, cold, i / LOOSE * .5))
  const at = new THREE.Object3D(), along = new THREE.Vector3(), tail = new THREE.Vector3()
  let n = 0
  const put = i => {
    at.quaternion.setFromUnitVectors(UP, along.normalize())
    at.rotateY(i % 2 * Math.PI / 2 + .25)
    at.updateMatrix()
    links.setMatrixAt(n++, at.matrix)
  }
  function place(time) {
    hung.updateMatrixWorld()
    n = 0
    ends.forEach((e, r) => {
      e.low.copy(e.at).applyMatrix4(hung.matrixWorld)
      for (let i = 0; i < counts[r]; i++) {
        at.position.lerpVectors(e.top, e.low, (i + .5) / counts[r])
        along.subVectors(e.low, e.top)
        put(i)
      }
    })
    const swing = .34 * Math.sin(time * 1.7) + .1 * Math.sin(time * 3.9)
    tail.copy(anchor)
    for (let i = 0; i < LOOSE; i++) {
      const bend = swing * (.3 + .7 * i / LOOSE)
      along.set(Math.sin(bend), -Math.cos(bend), Math.sin(time * 1.3 + i * .2) * .12)
      at.position.copy(tail).addScaledVector(along, STEP / 2)
      tail.addScaledVector(along, STEP)
      put(i)
    }
    links.instanceMatrix.needsUpdate = true
  }
  place(0)
  return { links, place }
}

// The fire on what stands beside it: the belfry roofs, their cornices and the wing's coping, brightest on
// the side that faces the tower. Light, painted where it falls, and flickering with the hole.
function roofGlow() {
  const position = [], uv = [], colour = [], index = []
  // Corners anticlockwise from lower inner; `lit` is each corner's share.
  const patch = (corners, lit) => {
    const first = position.length / 3
    corners.forEach(([x, y, z], i) => {
      position.push(x, y, z)
      uv.push(.5, .15)
      colour.push(1.2 * lit[i], 2.4 * lit[i], 1.2 * lit[i])
    })
    index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  for (const side of [-1, 1]) {
    patch([[side * 7.15, 15.98, -39.33], [side * 11.2, 15.98, -39.33], [side * 10.2, 21.9, -41.7], [side * 9.55, 22.45, -42.02]], [1, .1, 0, .5])
    patch([[side * 7.3, 15.55, -39.38], [side * 12.3, 15.55, -39.38], [side * 12.3, 15.9, -39.38], [side * 7.3, 15.9, -39.38]], [1.2, 0, 0, 1.2])
    patch([[side * 12.4, 11.65, -41.4], [side * 19, 11.65, -41.4], [side * 19, 12.2, -41.4], [side * 12.4, 12.2, -41.4]], [.8, 0, 0, .8])
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
  geometry.setIndex(index)
  return geometry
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
    const edge = 1 - clamp((Math.hypot(x, y) - .6) * 2.4)
    return [Math.min(255, r) * edge, Math.min(255, g) * edge, Math.min(255, b) * edge]
  })
  const mouth = new THREE.Shape(Array.from({ length: 40 }, (_, i) => {
    const a = i / 40 * TAU, r = HOLE * (.9 + rand() * .2) + .4 * Math.sin(a * 3 + 1)
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)
  }))
  const torn = new THREE.ShapeGeometry(mouth), from = torn.getAttribute('position'), uv = torn.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, from.getX(i) / (HOLE * 2.3) + .5, from.getY(i) / (HOLE * 2.3) + .5)
  torn.translate(SEAT.x, SEAT.y, SEAT.z + .2)
  const cavity = new THREE.Mesh(mergeGeometries([tinted(torn.deleteAttribute('normal'), 0xffffff), roofGlow()]),
    new THREE.MeshBasicMaterial({ map: inside, vertexColors: true, side: THREE.DoubleSide }))
  cavity.name = 'Sunday / burning tower'
  group.add(cavity)
  // Tongues set further east the higher they stand: the gale is in them.
  const fire = buildBlaze({ x: SEAT.x - .6, z: SEAT.z + .5, size: 1.9 }, [
    [0, .9, 0, 3.2, 4.4, 1.05], [-2.1, .5, 0, 2, 3.2, 1], [2.1, .6, 0, 2.1, 3.4, 1], [-.5, 2.3, -.02, 1.8, 4.2, .96],
    [1.6, 2.2, -.02, 1.6, 3.8, .95], [-2.9, 1.5, 0, 1.3, 2.3, .9], [3.2, 1.9, 0, 1.2, 2.2, .9], [0, .1, .05, 4.4, 1.6, .92]
  ], [[0, 0, 0, .01, .01, 0]])
  fire.root.name = 'Sunday / fire in the tower'
  // Only the flames: the smoke and sparks up here are this night's own.
  for (const part of ['burning bed', 'billowing smoke', 'cinders']) fire.root.getObjectByName('Fire / ' + part).visible = false
  const flames = fire.root.children[0]
  flames.position.y = SEAT.y - 3.9
  group.add(fire.root)
  return { fire, flames, glow: cavity.material }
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
  const count = 190, seeds = [], position = new Float32Array(count * 6)
  for (let i = 0; i < count; i++) {
    const a = rand(), b = rand(), c = rand()
    seeds.push(a, b, c, 0, a, b, c, 1)
    // The first seventy spit from the cable; the rest are embers off the fire, falling past the dial.
    if (i >= 70) position[i * 6] = position[i * 6 + 3] = 1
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
        float ember = position.x;
        float life = fract(time * mix(.9 + seed.z, .07 + seed.z * .07, ember) + seed.x);
        float t = max(0., life - seed.w * mix(.035, .006, ember));
        float a = seed.y * 6.28, speed = 1.2 + seed.z * 3.4;
        vec3 at = vec3(${CABLE_END.x.toFixed(2)}, ${CABLE_END.y.toFixed(2)}, ${CABLE_END.z.toFixed(2)})
          + vec3(cos(a) * speed, 1.5 - seed.x * 3., sin(a) * speed * .6) * t + vec3(0., -7. * t * t, 0.);
        vec3 drift = vec3(${SEAT.x.toFixed(2)} + (seed.y - .5) * 7., ${(SEAT.y - 1.5).toFixed(2)}, ${(SEAT.z + 1.).toFixed(2)})
          + vec3(t * (5. + seed.z * 5.) + sin(t * 23. + seed.x * 40.) * .35, -t * (9. + seed.x * 9.), t * (4. + seed.z * 6.));
        at = mix(at, drift, ember);
        vLife = (1. - life) * (1. - seed.w * .8) * mix(step(seed.x, burst), .45 + .3 * sin(time * 9. + seed.y * 50.), ember);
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
  const { fire, flames, glow } = seat(group)
  // Its light standing in the rain about it.
  const halo = ctx.card(R * 4.4, R * 4.4, { color: 0x9fd8c8, opacity: .2, fog: false, texture: dataMap(128, (u, v) => {
    const r = Math.hypot(u * 2 - 1, v * 2 - 1), n = 255 * clamp(Math.exp(-Math.max(0, r - .52) * 7) * (1 - r))  * 1.9
    return [Math.min(255, n), Math.min(255, n), Math.min(255, n)]
  }, false) })
  // Behind the drum, so the glass stays sharp. Light, not a thing: it is not part of what hangs.
  halo.position.set(FALL.x, FALL.y, FALL.z - 1)
  halo.scale.setScalar(FALL.scale)
  halo.name = 'Sunday / halo in the rain'
  group.add(halo)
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
  // The plan wants no burning car on the title: the one by the south gate is out of the picture there.
  let wreck = null
  const gateCar = () => wreck ??= ctx.scene.getObjectsByProperty('name', 'Saloon / burnt').find(o => o.position.z > 10) ?? null
  return {
    group,
    shown(on) {
      if (real) real.visible = !on
      if (!on && wreck) wreck.visible = true
    },
    update(time, game) {
      row.fires[0] = game ? true : 'off'
      const car = wreck ?? gateCar()
      if (car) car.visible = !!game
      // It swings on its chains in the wind, and its current comes and goes.
      const swing = .035 * Math.sin(time * 1.1) + .008 * Math.sin(time * 4.7)
      hung.rotation.z = FALL.roll + swing
      hanging.place(time)
      const stutter = Math.sin(time * 31) + Math.sin(time * 9.7) + Math.sin(time * 2.3) > 1.7 ? .25 : 1
      const lit = .45 + .55 * stutter
      glass.color.setRGB(1.55 * lit, 1.75 * lit, 1.64 * lit)
      const flare = 1 + .2 * Math.sin(time * 6.3) + .14 * Math.sin(time * 13.9)
      fire.tick(time)
      flames.rotation.z = -.24 + .07 * Math.sin(time * 1.7) + .04 * Math.sin(time * 4.3)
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
      // Out from the seat, so that the fire reaches the house fronts either side of the court.
      point.position.set(SEAT.x + .4 * Math.sin(time * 8.3), SEAT.y - 2, SEAT.z + 8)
      point.distance = 40
      point.intensity = 1500 * (flare + .25 * Math.sin(time * 27.1) * Math.sin(time * 3.7))
      // The dial's cold beam walks the wet avenue as it swings, out over the setts and the tram's roof.
      const x = FALL.x - 2 - swing * 110 + 1.5 * Math.sin(time * .31), z = -12 + 15 * Math.sin(time * .42)
      spot1.color.set(0xd8eee4)
      spot1.position.set(FALL.x, FALL.y - 1, FALL.z + 1)
      spot1.target.position.set(x, 1, z)
      spot1.distance = 70
      spot1.angle = .2
      spot1.penumbra = .65
      spot1.intensity = 4200 * lit
      spot1.userData.beam = .3 * lit
      pool.position.set(x, ctx.b.ground(x, z) + .07, z + 1.5)
      pool.material.opacity = .1 * lit
      halo.material.opacity = .2 * lit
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
