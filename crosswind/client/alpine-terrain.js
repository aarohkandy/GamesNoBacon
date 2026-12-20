import * as THREE from 'three'
import { District } from './scenery-mesh.js'

const tau = Math.PI * 2
const v = (x, y, z) => new THREE.Vector3(x, y, z)
function smooth(a, b, t) {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return x * x * (3 - 2 * x)
}

// Each silhouette is an authored chain of high passes, hanging valleys and
// summits. Distances are in degrees clockwise from north, heights in metres.
const nearPeaks = [
  [0, 38], [7, 51], [17, 43], [25, 73], [28, 65], [35, 91], [48, 48],
  [61, 63], [72, 33], [86, 71], [89, 64], [94, 77], [110, 40], [116, 56],
  [130, 40], [140, 62], [149, 45], [159, 84], [168, 100], [178, 44],
  [191, 33], [200, 40], [209, 24], [225, 52], [230, 46], [244, 77],
  [257, 46], [271, 26], [283, 42], [295, 89], [302, 108], [306, 85],
  [313, 96], [325, 41], [339, 54], [352, 28], [360, 38]
]
function corner(angle, far) {
  const degrees = (angle / tau * 360 + (far ? 403 : 360)) % 360
  const index = nearPeaks.findIndex(([a]) => a > degrees)
  const [a, h0] = nearPeaks[index - 1], [b, h1] = nearPeaks[index]
  const t = (degrees - a) / (b - a)
  return (h0 + (h1 - h0) * t) * (far ? .98 : .79) + (far ? 21 : 4)
}

function skyline(a, far) {
  return .5 * corner(a, far) + .25 * (corner(a - .042, far) + corner(a + .042, far))
}

function mountains(scene, quality, random, material) {
  const xyz = [], layers = [], indices = []
  const count = quality === 'low' ? 250 : quality === 'medium' ? 368 : 465
  for (const far of [false, true]) {
    const bands = far ? 8 : quality === 'low' ? 11 : 17
    const offset = xyz.length / 3
    for (let i = 0; i < count; i++) {
      const a = i * tau / count
      const k = a + (far ? 1.63 : 0)
      const edge = skyline(a, far) + Math.sin(k * 84) * .88 +
        Math.sin(k * 55) * 1.6 + Math.sin(k * 32) * 2.3 + random() * 2.6
      const radius = (far ? 224 : 173) + Math.sin(k * 7) * 9 + Math.sin(k * 13) * 4.8
      const core = (far ? 136 : 66) + Math.sin(k * 6) * 7
      // Keep both polar coordinates monotonic. An angular fold produces two
      // back-to-back triangles, which look like vertical fins at a distance.
      for (let j = 0; j <= bands; j++) {
        const t = j / bands
        const slope = Math.sin(t * Math.PI)
        const r = core + (radius - core) * t + slope * (.58 * random() + 1.9 * Math.sin(k * 23))
        const angle = a + (1 - t) * .037 * Math.sin(k * 6)
        const y = -19 * (1 - t) + edge * (t ** 1.38) + slope * (
          4.3 * Math.sin(k * 23 + t * 2.1) + 5.1 * Math.sin(k * 10) +
          1.7 * Math.sin(k * 52 - t * 3.1) + 2.4 * (random() - .5))
        const x = Math.sin(angle) * r, z = -Math.cos(angle) * r
        // Sink the toe of the rock face beneath the village snowfield on
        // every radial grid. The terrain on either side stays exposed.
        const basin = smooth(55, 71, -x) * (1 - smooth(111, 130, -x)) *
          smooth(-44, -28, z) * (1 - smooth(46, 61, z))
        xyz.push(x, y - 4.5 * basin, z)
        layers.push(far ? 1 : 0)
        if (j === bands) continue
        const p = offset + i * (bands + 1) + j
        const q = offset + (i + 1) % count * (bands + 1) + j
        if (random() < .5) indices.push(p, q, p + 1, p + 1, q, q + 1)
        else indices.push(p, q, q + 1, p, q + 1, p + 1)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('layer', new THREE.Float32BufferAttribute(layers, 1))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Glacier and north face'
  scene.add(mesh)
}

export function ground(x, z) {
  const dx = Math.max(0, Math.abs(x) - 36.3), dz = Math.max(0, Math.abs(z) - 36.3)
  const out = Math.hypot(dx, dz)
  const roll = 1.55 * Math.sin(x * .17 + z * .092) + 1.2 * Math.cos(z * .24) +
    .66 * Math.sin((x - z) * .4)
  const foothill = Math.min(26, out * .29) * (.74 + .24 * Math.cos(z * .104 + x * .087)) +
    2.35 * Math.sin(x * .074) + 3.45 * Math.cos(z * .093)
  const valley = -16.5 * smooth(0, 22, -x - 36) + Math.max(0, -x - 68) * .58 +
    .53 * Math.cos(z * .133) + .066 * Math.abs(z)
  const west = smooth(0, 9, -x - 36) * (1 - smooth(44, 91, Math.abs(z)))
  // Roll the back of the shelf down into the rock mesh. Its open outer
  // edge used to cut a straight line across the skyline at the lookout.
  const edge = Math.max(Math.abs(x), Math.abs(z))
  const crest = smooth(104, 125, edge) * (2.9 * Math.sin(z * .18 + x * .07) +
    1.6 * Math.cos(x * .25 - z * .39) + 2.35 * Math.sin(x * .12 + z * .065))
  const descent = 36 * smooth(125, 158, edge)
  return -.14 + smooth(.1, 9, out) *
    ((foothill + roll) * (1 - west) + (valley + roll * .12) * west) + crest - descent
}

function groundMesh(scene, random, quality, material) {
  const segments = quality === 'low' ? 28 : 44
  const rings = [36.15, 37.4, 39, 42.5, 46, 51, 56, 61, 67, 72, 78, 84, 90, 97, 104, 111, 117, 124, 133, 144, 159]
  const xyz = [], layers = [], index = []
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i]
    for (let side = 0; side < 4; side++) {
      for (let j = 0; j < segments; j++) {
        const t = 2 * j / segments - 1
        const u = r * (1.35 * t - .35 * t ** 3)
        let x = [-r, u, r, -u][side]
        let z = [-u, -r, u, r][side]
        if (i > 1) {
          x += (random() - .5) * 1.3
          z += (random() - .5) * 1.3
        }
        xyz.push(x, ground(x, z), z)
        layers.push(-1)
        if (i === 0) continue
        const p = i * 4 * segments + side * segments + j
        const q = i * 4 * segments + (side * segments + j + 1) % (4 * segments)
        index.push(p, p - 4 * segments, q, q, p - 4 * segments, q - 4 * segments)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('layer', new THREE.Float32BufferAttribute(layers, 1))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Snow shelf'
  scene.add(mesh)
  const pad = new THREE.Mesh(new THREE.BoxGeometry(72.7, 3, 72.7), new THREE.MeshLambertMaterial({ color: 0xc5d6e2 }))
  pad.position.y = -1.64
  pad.name = 'Glacial foundation'
  scene.add(pad)
}

const gable = new THREE.BoxGeometry()
const oak = 0x503c35, snow = 0xeaf3f8
// The village sits outside the shadow frustum. Bake the contrast of the
// sheltered timber and lit glass into the existing Lambert vertex colours.
const glass = [new THREE.Color(0xffca84).multiplyScalar(2.8), 0x7394a7,
  new THREE.Color(0xffba6b).multiplyScalar(1.8), 0x465968]

// Local wall coordinates are distance along the facade, height above the
// floor, and projection from the wall. Only model the three visible faces.
function frontage(mesh, point) {
  function quad(a, b, c, d, paint) {
    mesh.triangle(a, b, c, paint)
    mesh.triangle(a, c, d, paint)
  }
  function corners(u, h, width, height, out) {
    const left = u - width / 2, right = u + width / 2
    const top = h + height / 2, bottom = h - height / 2
    return [point(left, bottom, out), point(left, top, out), point(right, top, out), point(right, bottom, out)]
  }
  function panel(u, h, w, d, out, paint) {
    const [a, b, c, e] = corners(u, h, w, d, out)
    quad(a, b, c, e, paint)
  }
  function windowBay(u, h, w, d, light, simple = false) {
    if (simple) {
      panel(u, h, w + .24, d + .25, .04, oak)
      panel(u, h, w, d, .06, glass[light % glass.length])
      return
    }
    const rim = corners(u, h, w + .24, d + .25, .19)
    const inset = corners(u, h, w, d, .05)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      quad(rim[i], rim[j], inset[j], inset[i], i === 3 ? 0xbfa996 : 0x352d2b)
    }
    panel(u, h, w, d, .05, glass[light % glass.length])
    panel(u, h, .076, d, .072, oak)
    panel(u, h + d * .19, w, .075, .076, oak)
  }
  return { panel, windowBay }
}

function chalet(mesh, x, z, size, paint, style, bell, contact, low) {
  const y = ground(x, z), h = size * [.73, .83, .68, .76, .8][style]
  const length = size * 1.38, front = x + length / 2, half = size / 2
  const slope = [.46, .69, .82, .54, .62][style]
  const eave = y + h, ridge = eave + half * slope
  const run = half + .56, pitch = Math.atan(slope), sec = 1 / Math.cos(pitch)
  const facade = frontage(mesh, (u, h, out) => v(front + out, y + h, z + u))
  const stain = new THREE.Color(paint)
  const tint = amount => stain.clone().multiplyScalar(amount)
  mesh.box(x, y + h / 2, z, length, h, size, tint(.58))
  mesh.box(x, y - 2.8, z, length + .34, 5.6, size + .34, 0x676773)
  mesh.box(x, y + .03, z, length + .48, .22, size + .48, oak)

  // The snow falls away steeply toward the lookout. Anchor the exposed
  // cellar wall there, with a separate narrow shadow along its full toe.
  contact(x, z, size * .83, bell ? 13 : h + half * slope, .92)
  for (const side of [-1, 0, 1]) contact(front + .19, z + side * size * .4, size * .26, 1.35, .9)
  const courses = low ? 3 : 5, height = 2.6 / courses
  for (let course = 0; course < courses; course++) {
    const start = -half - .17, end = half + .17
    for (let a = start; a < end - .08;) {
      const b = Math.min(end, a + (a === start && course % 2 ? .64 : 1.24))
      const stone = [0x989292, 0x82858a, 0xa49f97][(course + Math.round(a - start)) % 3]
      facade.panel((a + b) / 2, -.14 - height * (course + .5), b - a - .044, height - .06, .18, stone)
      a = b
    }
  }
  if (style % 2 && y - ground(front, z) > 1.25) {
    facade.panel(0, -1.74, 1.44, 2.98, .2, 0x392f2f)
    facade.panel(0, -1.8, 1.18, 2.82, .21, 0x88604b)
    facade.panel(0, -1.8, .09, 2.82, .22, oak)
  }

  function siding(wall, span) {
    const count = Math.round(h / (low ? .6 : .39)), step = h / count
    for (let i = 0; i < count; i++) {
      const shade = i === count - 1 ? .48 : [.91, 1.13, .8, 1][(i + style) % 4]
      wall.panel(0, (i + .5) * step, span, step - .04, .018, tint(shade))
    }
    wall.panel(0, h - .26, span, .17, .032, oak)
  }
  siding(facade, size)
  const columns = size > 4.9 ? 3 : 2
  for (let j = 0; j < columns; j++) {
    const u = ((j + .5) / columns - .5) * size * .92
    const w = Math.min(.99, size / columns * .52)
    facade.windowBay(u, h * .54, w, h * .38, style + j)
    if (style === 1 || style === 2) {
      for (const s of [-1, 1]) facade.panel(u + s * (w / 2 + .24), h * .54, .22, h * .43, .045, 0x354e4e)
    }
  }
  for (const s of [-1, 1]) {
    facade.panel(s * (half - .09), h / 2, .18, h, .048, oak)
    // The playable shelf extends to z = ±36. Side walls beyond it face away
    // from every player, so they need only the body of the chalet.
    if (z * s + half < 36) {
      const side = frontage(mesh, (u, h, out) => v(x + u, y + h, z + s * (half + out)))
      siding(side, length)
      for (const j of [0, 1]) side.windowBay(length * (j * .34 - .06), h * .5, .84, h * .33, style + j + 1, low)
      for (const u of [-length * .27, length / 2 - .1]) side.panel(u, h / 2, .2, h, .047, oak)
    }
    const end = x + s * length / 2
    mesh.triangle(v(end, eave, z - half), v(end, ridge, z), v(end, eave, z + half), tint(.73))
    const q = new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), s * pitch)
    const mid = ridge - slope * run / 2
    mesh.shape(gable, oak, v(x, mid + .11 * sec, z + s * run / 2), v(length + 1.45, .22, run * sec), q)
    mesh.shape(gable, snow, v(x, mid + .35 * sec, z + s * run / 2), v(length + 1.62, .26, run * sec + .12), q)
    if (!low) mesh.box(x, ridge - slope * run - .035, z + s * run, length + 1.55, .18, .12, 0x52535b)
    mesh.triangle(v(front, eave - .86, z + s * half), v(front, eave, z + s * half),
      v(front, ridge - slope * run, z + s * run), oak)
  }
  const rise = ridge - eave
  if (rise > 1.4) facade.windowBay(0, h + rise * .36, .59, .55, style + 2)
  else facade.panel(0, h + rise * .45, .2, rise * .98, .04, oak)
  if (style === 0 || style === 3) {
    // Snow-dusted projecting balconies on the downhill gables.
    mesh.box(front + .48, y + .08, z, 1.04, .2, size + .36, oak)
    mesh.box(front + .96, y + .86, z, .14, .16, size + .31, oak)
    mesh.box(front + .96, y + .99, z, .17, .1, size + .35, snow)
    const posts = Math.ceil(size / .37)
    for (let j = 0; j <= posts; j++) facade.panel((j / posts - .5) * size, .48, .13, .76, .97, oak)
  }
  if (bell) {
    const tower = x + .38 * size
    mesh.box(tower, y + 4, z, 3.2, 12, 3.2, 0xece3cd)
    for (const s of [-1, 1]) {
      mesh.box(tower + 1.62, y + 8.6, z + s * .51, .12, 1.57, .61, 0x384951)
      mesh.box(tower, y + 8.6, z + s * 1.62, .75, 1.57, .12, 0x384951)
    }
    mesh.box(tower, y + 7.64, z, 3.54, .24, 3.54, 0x907b67)
    mesh.box(tower, y + 9.97, z, 3.73, .32, 3.73, oak)
    mesh.post(tower, y + 10, z, 2.7, 5.3, 0x48626c, .035, 4)
    mesh.post(tower, y + 15.1, z, .088, 1.65, 0x393f42)
    mesh.box(tower, y + 16.25, z, .145, .15, 1.13, 0x393f42)
  } else {
    const flue = x + (style % 2 ? -.27 : .18) * size, stack = z - .21 * size
    mesh.box(flue, ridge - .1, stack, .52, 1.94, .61, 0x817371)
    mesh.box(flue, ridge + .81, stack, .69, .22, .79, 0x3e4348)
    if (!low) mesh.box(flue, ridge + 1, stack, .72, .17, .81, snow)
  }
}

// Each lot follows a bend in the hillside. The chapel has a small yard
// with a clear view from the lookout. Keep the cable corridor open below it.
// Centre x/z, gable width, roof style, wall stain, yaw, optional bell tower.
/** @type {Array<[number, number, number, number, number, number, boolean?]>} */
const hamlet = [
  [-101, 43, 5.2, 2, 0, -.12], [-105, 35, 4.5, 0, 4, .58],
  [-100, 27, 4.1, 4, 1, .11], [-102, 20, 5.3, 0, 2, .31],
  [-105, 8, 4, 1, 3, -.48], [-102, -.4, 6, 2, 1, .09, true],
  [-100, -9, 4.8, 0, 3, -.28], [-104, -16.4, 4.3, 3, 0, -.11],
  [-101, -24, 5, 4, 4, -.46],
  [-85, 43, 4.6, 3, 1, -.12], [-81, 34, 5.4, 4, 2, .63],
  [-85.4, 26, 5.2, 0, 3, .11], [-82.5, 18, 3.7, 2, 4, .42],
  [-83, 9, 5.2, 0, 1, -.1], [-86, 1, 4.2, 4, 0, -.54],
  [-82, -12, 5.2, 2, 3, .12], [-84.8, -20, 5, 4, 2, -.09],
  [-73, 28, 4.7, 1, 1, -.41], [-75, -4, 5.4, 0, 0, .07]
]

// Follow the contour between the houses. The uphill edge disappears into
// the bank, while a stone retaining wall carries the downhill edge.
function villageLane(mesh, contact, low) {
  function face(a, b, c, d, paint) {
    mesh.triangle(a, b, c, paint)
    mesh.triangle(a, c, d, paint)
  }
  const lamp = new THREE.Color(0xffcb80).multiplyScalar(1.38)
  let previous
  for (let i = 0; i <= 30; i++) {
    const z = -27 + i * 2.4
    const x = -93 - 1.22 * Math.cos(z * .19) + .91 * Math.sin(z * .31)
    const y = ground(x, z) + .39
    const point = (out, offset) => v(x + out, y + offset, z)
    const outer = x + 1.12
    contact(outer + .45, z, 1.86, .87, .74)
    if (previous) {
      const p = previous
      face(p(-1.32, 0), point(-1.32, 0), point(1.12, 0), p(1.12, 0), 0x95a7b6)
      face(p(1.12, 0), point(1.12, 0), point(1.12, -2.1), p(1.12, -2.1), i % 3 ? 0x766e68 : 0x605853)
      face(p(1.14, .13), point(1.14, .13), point(1.14, -.04), p(1.14, -.04), snow)
      face(p(.72, .13), point(.72, .13), point(1.14, .13), p(1.14, .13), snow)
      if (i % 9 !== 4 && i % 9 !== 5) {
        mesh.span(p(1, .81), point(1, .81), .072, oak, 4)
        if (!low) mesh.span(p(1, .46), point(1, .46), .047, oak, 4)
      }
    }
    if (i % 9 !== 4) mesh.box(outer - .12, y + .43, z, .13, .93, .13, oak)
    if (i % 6 === 2) {
      mesh.box(outer, y + 1.54, z, .14, 3.2, .14, 0x333944)
      mesh.box(outer, y + 3.21, z, .33, .47, .33, lamp)
      mesh.post(outer, y + 3.44, z, .39, .29, 0x364150, .05, 4)
    }
    previous = point
  }
}

function village(scene, random, contact, stone, low) {
  const mesh = new District()
  const plaster = [0xe2ba92, 0xf6e8cf, 0xb26c51, 0x956045, 0x76615b]
  for (const [x, z, size, style, paint, angle, bell] of hamlet) {
    const c = Math.cos(angle), s = Math.sin(angle), start = mesh.positions.length
    function shadow(u, w, radius, h, shade) {
      contact(x + c * (u - x) + s * (w - z), z - s * (u - x) + c * (w - z), radius, h, shade)
    }
    chalet(mesh, x, z, size, plaster[paint], style, bell, shadow, low)
    // Transform the new range in place to preserve one indexed draw.
    for (let i = start; i < mesh.positions.length; i += 3) {
      const u = mesh.positions[i] - x, w = mesh.positions[i + 2] - z
      const nx = mesh.normals[i], nz = mesh.normals[i + 2]
      mesh.positions[i] = x + c * u + s * w
      mesh.positions[i + 2] = z - s * u + c * w
      mesh.normals[i] = c * nx + s * nz
      mesh.normals[i + 2] = c * nz - s * nx
    }
  }
  villageLane(mesh, contact, low)
  mesh.finish(scene, 'Village on the opposite slope')
  const boulders = new District()
  // Large rock outcrops run into the slope. Noise and the same slope-driven
  // snow line as the high peaks replace unrelated polygonal white caps.
  for (let i = 0; i < 59; ++i) {
    const angle = random() * tau
    const r = (40.2 + random() * 19) / Math.max(Math.abs(Math.sin(angle)), Math.abs(Math.cos(angle)))
    const x = r * Math.cos(angle), z = r * Math.sin(angle)
    const y = ground(x, z), h = .7 + random() * 2.6
    contact(x, z, 1.55 * h, h, .82)
    boulders.stone(x, y - h * .54, z, h * 1.7, h * 1.19, h * 1.07, 0x72808a, random() - .5, 1)
  }
  const rocks = boulders.finish(scene, 'Weathered granite')
  const positions = rocks.geometry.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i)
    positions.setY(i, positions.getY(i) + .16 * Math.sin(z * 3.2 + x * 2.4) + .093 * Math.sin(x * 5.9))
  }
  rocks.geometry.setAttribute('layer', new THREE.Float32BufferAttribute(new Float32Array(positions.count), 1))
  rocks.material.dispose()
  rocks.material = stone
}

// Bake soft grounding and directionally stretched shadows on the distant
// snow. This avoids a second shadow map for the valley beyond the arena.
function shadeField(stone) {
  const size = 512, scale = size / 280
  const pixels = new Uint8Array(size * size)
  const map = new THREE.DataTexture(pixels, size, size, THREE.RedFormat)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  stone.uniforms.shadeMap = { value: map }
  function ellipse(x, z, a, b, opacity) {
    const cx = size * .5 + x * scale, cy = size * .5 + z * scale
    const extent = Math.max(a, b) * scale
    for (let j = Math.max(0, Math.floor(cy - extent)); j <= Math.min(size - 1, cy + extent); j++) {
      for (let i = Math.max(0, Math.floor(cx - extent)); i <= Math.min(size - 1, cx + extent); i++) {
        const u = (i - cx) / scale, v = (j - cy) / scale
        const d = ((u * .839 - v * .544) / a) ** 2 + ((u * .544 + v * .839) / b) ** 2
        if (d >= 1) continue
        const index = j * size + i
        const strength = opacity * (1 - d)
        pixels[index] = Math.min(252, pixels[index] + (255 - pixels[index]) * strength)
      }
    }
  }
  return (x, z, radius, h, amount) => {
    ellipse(x, z, 1.24 * radius, radius, amount)
    ellipse(x + .36 * h, z - .235 * h, h * .65 + radius * .7, radius * 1.07, amount * .8)
  }
}

export function buildTerrain(scene, quality, random, stone) {
  const contact = shadeField(stone)
  mountains(scene, quality, random, stone)
  groundMesh(scene, random, quality, stone)
  village(scene, random, contact, stone, quality === 'low')
  return contact
}
