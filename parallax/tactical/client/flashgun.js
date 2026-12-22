// A battered press-camera strobe. Grip centre at the origin, lens facing -Z.
// The four gear ids are one family with different heads.
import * as THREE from 'three'
import { Parts } from './model-parts.js'

// radius, depth, horizontal and vertical stretch, lathe sides
export const HEADS = {
  pulse: { r: .043, depth: .05, sx: 1, sy: 1, sides: 28 },
  gust: { r: .04, depth: .046, sx: 1.65, sy: .86, sides: 28 },
  vector: { r: .054, depth: .062, sx: 1, sy: .92, sides: 8 },
  prism: { r: .065, depth: .098, sx: 1, sy: 1, sides: 28, snoot: .034 },
}
const paint = 0xffffff, alloy = 0x9a9b98, dull = 0x55565a, leather = 0x8a5a36, brass = 0xb08a4c, black = 0x17181b
export const LAMP = 0xff9a35
const HEAD_Y = .108

function noiseMap(seed, draw) {
  const size = 256, data = new Uint8Array(size * size * 4)
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  draw(random, size, (x, y, r, g = r, b = r) => data.set([r, g, b, 255], ((y & 255) * size + (x & 255)) * 4))
  const map = new THREE.DataTexture(data, size, size)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

let materials
function kit() {
  if (materials) return materials
  // Black enamel worn through to the cast alloy: hairline scratches and chips.
  const scratched = noiseMap(4177, (random, size, set) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const v = 26 + random() * 12
      set(x, y, v, v, v + 3)
    }
    for (let i = 0; i < 90; i++) {
      let x = random() * size, y = random() * size
      const a = random() * Math.PI, length = 4 + random() ** 3 * 50, v = 70 + random() * 90
      for (let t = 0; t < length; t++) set(Math.round(x += Math.cos(a)), Math.round(y += Math.sin(a) * .5), v, v, v * .96)
    }
    for (let i = 0; i < 26; i++) {
      const x = Math.floor(random() * size), y = Math.floor(random() * size), r = 1 + random() * 4
      for (let j = -5; j <= 5; j++) for (let k = -5; k <= 5; k++) {
        if (j * j + k * k < r * r * random() * 1.6) set(x + j, y + k, 130, 126, 118)
      }
    }
  })
  const grain = noiseMap(911, (random, size, set) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const v = 170 + 40 * Math.sin(x * .7 + 3 * Math.sin(y * .23)) * Math.sin(y * .61) + random() * 45
      set(x, y, Math.min(255, v))
    }
  })
  materials = {
    shell: new THREE.MeshStandardMaterial({ map: scratched, roughness: .42, metalness: .45 }),
    soft: new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, bumpMap: grain, bumpScale: .0009, roughness: .68 }),
    alloy: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .85 }),
    glass: new THREE.MeshStandardMaterial({
      color: 0xbcd0e0, roughness: .06, metalness: .2, transparent: true, opacity: .3, depthWrite: false
    }),
  }
  return materials
}

// Surface of revolution around the lens axis. Profile points are [radius, forward].
function dish(p, color, profile, head, finish, inward = false) {
  const points = profile.map(([r, z]) => new THREE.Vector2(r, z))
  if (inward) points.reverse()
  const sides = p.simple ? 8 : head.sides
  const geometry = new THREE.LatheGeometry(points, sides, Math.PI / sides)
  geometry.rotateX(-Math.PI / 2).scale(head.sx, head.sy, 1)
  geometry.computeVertexNormals()
  p.add(geometry, color, 0, HEAD_Y, 0, null, finish)
}

function build(gun, simple) {
  const head = HEADS[gun]
  const { r, depth, sx, sy, snoot = 0 } = head
  const front = -depth * .55, back = depth * .45
  const p = new Parts(simple)
  // Cast head: a parabolic bowl, a rolled rim, and the mirror inside it.
  dish(p, simple ? black : paint,
    [[.001, -back], [r * .48, -back * .93], [r * .76, -back * .55], [r * .93, 0], [r, -front], [r * 1.07, -front + .006]], head, 'shell')
  dish(p, 0xe8ecef, [[.006, -back * .7], [r * .5, -back * .55], [r * .82, -back * .05], [r * .96, -front + .005]], head, 'alloy', true)
  // Lamp capsule in the middle of the mirror.
  p.rod(0xf2f4ff, r * .13, depth * .5, 0, HEAD_Y, front * .3, 'z', 10, 'alloy')
  // Neck, swivel and the battery grip.
  p.rod(dull, .011, .05, 0, HEAD_Y - r * sy - .012, .004, 'y', 10)
  p.rod(alloy, .008, .048, 0, HEAD_Y - r * sy - .02, .004, 'x', 10)
  p.box(leather, .033, .106, .042, 0, -.006, .004, .011, [.05, 0, 0], 'soft')
  p.box(dull, .038, .017, .048, 0, .053, .002, .004, null, 'alloy')
  p.box(dull, .037, .012, .047, 0, -.063, .007, .003, null, 'alloy')
  if (!simple) {
    const rim = (radius, tube, z, color) => {
      const geometry = new THREE.TorusGeometry(radius, tube, 6, head.sides, Math.PI * 2)
      geometry.rotateZ(Math.PI / head.sides).scale(sx, sy, 1)
      p.add(geometry, color, 0, HEAD_Y, z, null, 'alloy')
    }
    rim(r * 1.055, .0034, front - .005, alloy)
    rim(r * .96, .0018, -.001, dull)
    // Ribbed Fresnel front: concentric steps and vertical flutes.
    for (const k of [.33, .62]) rim(r * k, .0009, front - .006, 0xc8d2da)
    for (let i = -4; i <= 4; i++) {
      const x = i * r * .2, h = 2 * Math.sqrt(Math.max(0, r * r - x * x))
      p.box(0xaebbc6, .001, h * sy * .94, .001, x * sx, HEAD_Y, front - .007, 0, null, 'alloy')
    }
    if (snoot) {
      dish(p, paint, [[r * 1.02, -front + .004], [r * 1.02, -front + snoot]], head, 'shell')
      dish(p, black, [[r * .98, -front + .004], [r * .98, -front + snoot]], head, 'shell', true)
      rim(r * 1.02, .0028, front - snoot, alloy)
    }
    // Rear cap with its screws, range dial and accessory shoe.
    p.rod(paint, r * .46, .018, 0, HEAD_Y, back + .001, 'z', 20, 'shell')
    p.rod(alloy, r * .48, .004, 0, HEAD_Y, back - .006, 'z', 20)
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2
      p.rod(alloy, .0028, .003, Math.cos(a) * r * .33, HEAD_Y + Math.sin(a) * r * .33, back + .0105, 'z', 8)
    }
    p.rod(black, .0072, .006, .001, HEAD_Y - r * .14, back + .012, 'z', 14)
    p.rod(brass, .0024, .007, .001, HEAD_Y - r * .14, back + .013, 'z', 8)
    p.box(dull, .022, .006, .024, 0, HEAD_Y + r * sy + .002, .004, .001, null, 'alloy')
    p.box(alloy, .016, .004, .018, 0, HEAD_Y + r * sy + .006, .004, 0, null, 'alloy')
    p.rod(alloy, .0095, .009, -r * sx - .001, HEAD_Y - .004, .006, 'x', 14)
    // Trigger and its guard, leather stitching, grip rings.
    p.box(brass, .008, .026, .008, 0, .018, -.026, .002, [-.25, 0, 0], 'alloy')
    p.bridge(dull, [0, .044, -.02], [0, .03, -.04], .006, .003, 0, 'alloy')
    p.bridge(dull, [0, .03, -.04], [0, -.002, -.032], .006, .003, 0, 'alloy')
    for (let i = 0; i < 12; i++) p.box(0xd0ab7c, .0009, .0036, .0016, -.0169, -.052 + i * .0083, .018, 0, null, 'soft')
    for (const y of [-.05, .038]) p.box(black, .035, .004, .044, 0, y, .004, .001, null, 'soft')
    // Leather strap looping from the head lug to the butt of the grip.
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-r * sx - .004, HEAD_Y - .004, .006), new THREE.Vector3(-r * sx - .022, .05, .022),
      new THREE.Vector3(-.047, -.02, .034), new THREE.Vector3(-.019, -.064, .016)])
    const strap = new THREE.TubeGeometry(curve, 26, .0052, 6)
    p.add(strap, 0x6d4527, 0, 0, 0, null, 'soft')
  }
  const model = p.build('flashgun/' + gun)
  if (!simple) {
    const m = kit()
    for (const mesh of /** @type {THREE.Mesh[]} */ (model.children)) {
      const finish = mesh.name.split('/').pop()
      if (m[finish]) mesh.material = m[finish]
    }
  }
  model.userData.front = front - snoot
  return model
}

// The charge cell slides out of the butt of the grip and is slapped back in.
function buildCell() {
  const p = new Parts()
  p.box(0x6b2f22, .031, .034, .04, 0, 0, 0, .004, null, 'soft')
  p.box(alloy, .033, .007, .042, 0, -.019, 0, .002, null, 'alloy')
  p.box(dull, .033, .007, .042, 0, .019, 0, .002, null, 'alloy')
  p.box(0xd9c9a0, .032, .01, .041, 0, -.001, 0, .001, null, 'soft')
  for (const x of [-.008, .008]) p.rod(brass, .0035, .008, x, .025, 0, 'y', 8)
  const cell = p.build('powerCell')
  const m = kit()
  for (const mesh of /** @type {THREE.Mesh[]} */ (cell.children)) mesh.material = m[mesh.name.split('/').pop()] ?? mesh.material
  return cell
}

const cache = new Map()
let cellSource

export function createFlashgun(gun, compact = false) {
  if (!Object.hasOwn(HEADS, gun)) throw new RangeError('Unknown flashgun ' + gun)
  const key = gun + (compact ? '/far' : '')
  if (!cache.has(key)) cache.set(key, build(gun, compact))
  return cache.get(key).clone()
}

// The close view adds what an operator across the street cannot see.
export function createViewFlashgun(gun) {
  const model = createFlashgun(gun)
  const { r, depth, sx, sy } = HEADS[gun]
  const back = depth * .45
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.0052, 12, 8),
    new THREE.MeshBasicMaterial({ color: LAMP, toneMapped: false }))
  lamp.name = 'chargeLamp'
  lamp.position.set(r * .02, HEAD_Y + r * .2, back + .013)
  const glassGeometry = new THREE.CircleGeometry(r, HEADS[gun].sides, Math.PI / HEADS[gun].sides)
  glassGeometry.scale(sx, sy, 1).rotateY(Math.PI)
  const glass = new THREE.Mesh(glassGeometry, kit().glass)
  glass.position.set(0, HEAD_Y, model.userData.front - .006)
  cellSource ??= buildCell()
  const cell = cellSource.clone()
  cell.position.set(0, -.089, .009)
  model.add(lamp, glass, cell)
  return { model, lamp, cell, dock: cell.position.clone() }
}
