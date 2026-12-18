import * as THREE from 'three'
import { fitPlates, scorePlates } from './finger-coating.js'
import { relief } from './surface-relief.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Lay out the parts in millimetres on the alpha channel. Neutral grey keeps
// the coating, dark values shade recesses and light values expose bare metal.
const span = 160
function contactMap(pixels, size, skin) {
  const scale = size / span, half = size / 2
  function stroke(x, y, endX, endY, radius, depth, feather = .5) {
    const dx = endX - x, dy = endY - y
    const reach = radius + feather
    const min = a => Math.max(0, Math.floor(half + (a - reach) * scale))
    const max = a => Math.min(size, Math.ceil(half + (a + reach) * scale))
    const left = min(Math.min(x, endX)), right = max(Math.max(x, endX))
    const top = max(Math.max(y, endY))
    for (let j = min(Math.min(y, endY)); j < top; j++) {
      for (let i = left; i < right; i++) {
        const u = (i + .5 - half) / scale - x, v = (j + .5 - half) / scale - y
        const t = THREE.MathUtils.clamp((u * dx + v * dy) / (dx * dx + dy * dy || 1), 0, 1)
        const d = Math.sqrt((u - t * dx) ** 2 + (v - t * dy) ** 2)
        if (d >= reach) continue
        const k = 4 * (j * size + i) + 3
        pixels[k] = Math.round(THREE.MathUtils.lerp(pixels[k], 128 + depth * 127,
          1 - THREE.MathUtils.smoothstep(d, radius - feather, reach)))
      }
    }
  }
  function scrape(x, y, dx, dy, width) {
    // A contact leaves a dark primer shoulder and an uneven polished land.
    stroke(x, y, x + dx, y + dy, width + .65, -.68, .8)
    stroke(x, y + .3, x + dx * .67, y + dy * .67, width, .98)
    stroke(x + dx * .72, y + dy * .72, x + dx, y + dy, width * .47, .76)
  }
  if (skin) {
    scorePlates(stroke,scrape)
    // Back plate under the 19 mm dial and cuff shoulders, in bind space.
    stroke(1, 41, 1, 41, 20.5, -.94, 3.6)
    for (const sign of [-1, 1]) {
      stroke(36 * sign, -64, 36 * sign, -26, 10, -.8, 4)
      stroke(26 * sign, -58, 26 * sign, -33, 5, -.56, 3)
    }
    scrape(20, 19, 9, 10, 1.24)
    scrape(21, 23, 3.7, 4.6, .54)
    scrape(-27, 30, -6.5, 14, .9)
    scrape(-32, 39, -2.6, 5.8, .48)
    scrape(28, 65, -9, 2.9, 1.35)
    scrape(-17, 60, -4.5, -1.8, .78)
    scrape(46, -55, 1, 6, .94)
    scrape(-43, -60, -4, .6, .87)
    return
  }
  // Cuff rails below the atlas centre, interchangeable emitter above it.
  // Bolt spacing registers all four housings to the same service marks.
  for (const sign of [-1, 1]) {
    const rail = 39 * sign
    stroke(rail, -52, rail, -38, 5.6, -.77, 1.4)
    for (const [x, y, r] of [[rail, -60, 3.6], [rail, -30, 3.6], [24 * sign, 12, 3], [24 * sign, 64, 3]]) {
      stroke(x, y, x, y, r + 1.25, -.96, 1.15)
      stroke(x, y, x, y, r - .12, .8, .38)
      stroke(x, y, x, y, r * .58, -.6, .4)
    }
  }
  scrape(-42, -61, -1.2, -5, 1.1)
  scrape(41, -27, 2.3, 3.2, .9)
  scrape(35, -52, -.3, 8, .74)
  scrape(-27, 9, -3.8, -2.3, 1.12)
  scrape(27.5, 10.7, 2.6, -.6, .78)
  scrape(27.5, 65.6, 2.5, 3.4, .81)
  scrape(-38, 52, 1.6, 13, 1.42)
  scrape(38, 19, -1, 8, 1.16)
  scrape(15, 3, -11, -.8, 1.14)
  scrape(-12, 72, 7, 1.2, .89)
}

// One read gives us twill, moulded grain, brushed metal and the contact map.
function swatch(woven) {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  let seed = woven ? 117 : 821
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const angle = 2 * Math.PI / size
  for (let y = 0; y < size; y++) {
    const v = angle * y
    const brush = 214 + random() * 24 + 6 * Math.sin(16 * v)
    for (let x = 0; x < size; x++) {
      const offset = (y * size + x) * 4
      const u = angle * x
      // Offset each pick by one bundle. A longer warp than weft keeps the
      // nap running down the sleeve at grazing angles.
      const warp = (((x >> 2) - (y >> 3)) & 3) < 3
      const strand = warp ? x & 3 : (y >> 1) & 3
      const nap = [155, 202, 239, 211][strand] + 8 * Math.cos(16 * u - 8 * v)
      const pick = Math.min(x % 16, y % 16)
      const warpCord = pick === 0 ? -54 : pick === 1 ? 23 : 0
      const pressure = 12 * Math.sin(4 * u + 3 * v) * Math.cos(3 * u - v)
      pixels[offset] = Math.min(255, nap + random() * 13 + warpCord + pressure)
      pixels[offset+1] = Math.min(255, 208 + random() * 40 + pressure)
      pixels[offset+2] = Math.min(255, brush + 9 * Math.cos(7 * u + 37 * v) + random() * 4)
      pixels[offset+3] = 128
    }
  }
  // Fine tooling scars and paint chips. The blue channel carries their
  // depth, allowing the finish to expose bare edges only in contact areas.
  for (let i = 0; i < 178; i++) {
    const x = random()*size, y = random()*size
    const len = 1 + Math.floor(23*random()**3)
    const a = random()*1.7-.44
    const depth = 37 + 71*random()
    for (let j = 0; j < len; j++) {
      const u = Math.floor(x+Math.cos(a)*j) % size
      const v = Math.floor(y+Math.sin(a)*j+size) % size
      const k = 4*(v*size+u)+2
      pixels[k] = Math.max(0,pixels[k]-depth*(.41+.59*random()))
    }
  }
  contactMap(pixels, size, woven)
  const map = new THREE.DataTexture(pixels, size, size)
  map.name = woven ? 'Glove / compression twill' : 'Glove / protective shell'
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

const polymer = swatch(false)
const weave = swatch(true)

// A single material program covers the rigid kit. The skinned mesh uses the
// same finish after deformation, with no additional passes or bump reads.
function finishShader(shader) {
  const varying = 'varying vec4 vFinish;\n'
  shader.vertexShader = varying + 'attribute vec4 finish;\n' + shader.vertexShader
    .replace('#include <color_vertex>', '#include <color_vertex>\n vFinish = finish;')
  shader.fragmentShader = varying + shader.fragmentShader
    .replace('#include <map_fragment>', `
      vec4 grain = texture2D(map, vMapUv);
      float nap = mix(mix(grain.g, grain.b, vFinish.z), grain.r, step(.9, vFinish.x));
      float contact = (1. - abs(2. * vFinish.x - 1.)) * (grain.a * 2. - 1.);
      float scuff = (1. - smoothstep(.47, .75, grain.b)) * min(1., vFinish.w * 1.9);
      float exposed = max(smoothstep(.02, .92, contact), scuff);
      float recess = max(-contact, 0.);
      float polish = vFinish.w * (1. - recess);
      diffuseColor.rgb *= nap * (1. - .81 * recess);
      diffuseColor.rgb += vec3(.060,.063,.065) * polish * polish;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.74,.72,.66) * max(.66,grain.b), exposed);
    `)
    .replace('#include <roughnessmap_fragment>', `
      float roughnessFactor = clamp(vFinish.y + .22 * (nap - .9)
        + .24 * recess - .105 * polish - .22 * exposed, .21, .94);
    `)
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vFinish.z, .68, exposed);')
  relief(shader, 'nap * mix(.00042, .00108, step(.9, vFinish.x)) - .00032 * recess - .00012 * scuff')
}

function material(map, roughness, metalness) {
  const result = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness, metalness })
  result.onBeforeCompile = finishShader
  return result
}

// A whole rigid part becomes one draw per finish, regardless of the number
// of seams, inserts, or panels. All the colour is baked into its vertices.
const finishes = {
  remote: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.13 }),
  shell: material(polymer, .445, .055),
  soft: material(weave, .88, 0),
  alloy: material(polymer, .345, .69),
  light: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
}

// The original blue/green ratios identify the authored fabric, rubber, metal
// and paint even where the artist has darkened a joint. Read them once before
// team paint replaces the colours. No changes to the skeleton or skin weights.
const rubber = { roughness: .77, metalness: 0 }
function skinFinish(color, i) {
  const blue = color.getZ(i), green = color.getY(i)
  if (blue < green * 1.1) return finishes.shell
  if (blue < green * 1.8) return finishes.alloy
  return blue < green * 2.2 ? finishes.soft : rubber
}

function finishVertices(geometry, uniform = null, mount = null) {
  const { normal, color, position, skinIndex, uv } = geometry.attributes
  const values = new Uint8Array(normal.count * 4)
  for (let i = 0; i < normal.count; i++) {
    let m = uniform || skinFinish(color, i)
    const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i)
    // A cuff rail, its gasket and its fastener share one rigid draw.
    if (mount && color.getY(i) < .021 && color.getX(i) < .017) m = rubber
    else if (mount?.cuff && color.getY(i) > .15) m = finishes.alloy
    const cloth = m === finishes.soft
    const bone = skinIndex?.getX(i)
    const plate = (bone === 0 || bone === 2) && m === finishes.shell
    const fixture = mount && m !== rubber && !cloth
    const mapped = plate ? position.getZ(i) > 0 : fixture && nz > 0 && (!mount.cuff || position.getZ(i) < .0485)
    // Keep UVs continuous where the mask fades out onto a return edge.
    if (plate || fixture) {
      const x = position.getX(i), y = position.getY(i)
      const u = mount ? x * mount.scaleX : x
      const v = mount ? y * mount.scaleY + mount.origin : y
      uv.setXY(i, .5 + u / span, .5 + v / span)
    }
    // The raised bevels on the back of the hand take the scuffing. Recessed
    // flats keep the grain, and the rubber seals and fabric stay unpolished.
    const bevel = Math.min(1, 3.6 * (1 - Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz))))
    const worn = cloth || m === rubber ? 0 : (.13 + .87 * bevel) * (.69 + .31 * nz)
    // The first byte selects plain, contact-mapped, or woven material.
    values[i*4] = cloth ? 255 : mapped ? 128 : 0
    values[i*4+1] = Math.round(255 * m.roughness)
    values[i*4+2] = Math.round(255 * m.metalness)
    values[i*4+3] = Math.round(255 * worn)
  }
  geometry.setAttribute('finish', new THREE.BufferAttribute(values, 4, true))
}

// The shared articulated rig is authored in millimetres and in bone space.
// Project its fabric there so the weave follows each bending phalanx.
export function dressSkin(mesh, painted = mesh.geometry.attributes.position.count) {
  const pos = mesh.geometry.getAttribute('position')
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[2 * i] = (pos.getX(i) - 0.73 * pos.getZ(i)) * 0.0056
    uv[2 * i + 1] = (pos.getY(i) + 0.62 * pos.getZ(i)) * 0.0056
  }
  mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  finishVertices(mesh.geometry)
  fitPlates(mesh.geometry, painted, span)
  Object.assign(mesh.material, {
    map: weave, onBeforeCompile: finishShader,
  })
}

// Apply once after each team repaint. The three inset lenses on the right
// cuff have a shaded lower lip and a brighter, slightly desaturated top face.
export function shadeGauges(mesh) {
  if (mesh.parent?.name !== 'Right wrist' || !mesh.material.isMeshBasicMaterial) return
  const { position, skinIndex, normal, color } = mesh.geometry.attributes
  const c = Math.cos(.3), s = Math.sin(.3)
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) !== 0 || Math.abs(Math.abs(position.getZ(i) - 49.5) - .75) > .001) continue
    // Undo the tile's rake around its own centre. Match the 8 x 13 mm
    // corners exactly so the wrist strip and the finger lights stay intact.
    const x = position.getX(i), dx = x - 13 * Math.round(x / 13), dy = position.getY(i) + 46
    const u = dx * c - dy * s, v = dx * s + dy * c
    if (Math.abs(Math.abs(u) - 4) > .001 || Math.abs(Math.abs(v) - 6.5) > .001) continue
    const front = normal.getZ(i) > .99
    const gain = front ? (v > 0 ? 1.65 : .47) - u * .044 : normal.getY(i) > .9 ? .85 : .14
    const glint = front && v > 0 ? (u < 0 ? .32 : .07) : 0
    color.setXYZ(i, gain * color.getX(i) + glint, gain * color.getY(i) + glint, gain * color.getZ(i) + glint)
  }
}

export class Parts {
  constructor(simple = false) {
    this.simple = simple
    this.rolled = !simple
    this.batches = new Map()
    this.bolts = []
  }

  add(geometry, color, x = 0, y = 0, z = 0, rotation = null, finish = 'shell') {
    if (this.simple && finish !== 'light') finish = 'remote'
    if (!this.batches.has(finish)) this.batches.set(finish, { v: [], n: [], c: [], i: [], uv: [] })
    const { v, n, c, i, uv } = this.batches.get(finish)
    const count = v.length / 3
    const tint = new THREE.Color(color)
    if (rotation) {
      if (rotation.isQuaternion) geometry.applyQuaternion(rotation)
      else geometry.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)))
    }
    geometry.translate(x, y, z)
    const pos = geometry.getAttribute('position')
    const normals = geometry.getAttribute('normal')
    const colors = geometry.getAttribute('color')
    for (let k = 0; k < pos.count; k++) {
      v.push(pos.getX(k), pos.getY(k), pos.getZ(k))
      n.push(normals.getX(k), normals.getY(k), normals.getZ(k))
      if (colors) c.push(colors.getX(k), colors.getY(k), colors.getZ(k))
      else c.push(tint.r, tint.g, tint.b)
      if (finishes[finish].map) {
        // A continuous, oblique projection keeps the grain lined up across
        // bevels and folds without a separate UV unwrap per little panel.
        uv.push((pos.getX(k) - pos.getZ(k) * 0.74) * 7.6,
          (pos.getY(k) + pos.getZ(k) * 0.42) * 7.6)
      }
    }
    const index = geometry.index
    if (index) {
      for (const entry of index.array) i.push(count + entry)
    } else {
      for (let k = 0; k < pos.count; k++) i.push(count + k)
    }
    geometry.dispose()
  }

  box(color, w, h, d, x, y, z, radius = 0, rotation = null, finish = 'shell') {
    const geometry = radius && !this.simple
      ? new RoundedBoxGeometry(w, h, d, 1, radius)
      : new THREE.BoxGeometry(w, h, d)
    this.add(geometry, color, x, y, z, rotation, finish)
  }

  rod(color, r, h, x, y, z, axis = 'z', sides = 10, finish = 'alloy') {
    // Only off-axis metal fasteners register the plates. The small central
    // lens on the Gust has a similar diameter.
    if (!this.simple && finish === 'alloy' && axis === 'z' && x && y && sides >= 10 && r >= .0025 && r < .004) {
      this.bolts.push([x, y])
    }
    const geo = new THREE.CylinderGeometry(r, r, h, this.simple ? 6 : sides)
    if (axis === 'z') geo.rotateX(Math.PI / 2)
    if (axis === 'x') geo.rotateZ(Math.PI / 2)
    this.add(geo, color, x, y, z, null, finish)
  }

  bridge(color, from, to, w, h, radius = 0, finish = 'shell') {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const mid = a.clone().lerp(b, 0.5)
    const len = a.distanceTo(b)
    const rotation = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 0, 1), b.sub(a).normalize()
    )
    this.box(color, w, h, len, mid.x, mid.y, mid.z, radius, rotation, finish)
  }

  // Each station is [z, width, height, vertical centre, corner cut].
  fairing(color, stations, finish = 'shell') {
    const rings = stations.map(([z, width, height, y = 0, cut = 0.01]) => {
      const a = width / 2, b = height / 2
      const k = Math.min(cut, a * 0.95, b * 0.95)
      return [
        [-a + k, y - b, z], [a - k, y - b, z], [a, y - b + k, z],
        [a, y + b - k, z], [a - k, y + b, z], [-a + k, y + b, z],
        [-a, y + b - k, z], [-a, y - b + k, z],
      ]
    })
    this.add(loft(rings, false, this.rolled), color, 0, 0, 0, null, finish)
  }

  build(name) {
    const group = new THREE.Group()
    group.name = name
    // Register the four screw centres, independent of emitter width and length.
    let mount = null
    if (name === 'Locking cuff') mount = { cuff: true, scaleX: 1000, scaleY: 1000, origin: 0 }
    else if (name.startsWith('tagger/') && this.bolts.length === 4) {
      const [x, y] = this.bolts[0]
      mount = { scaleX: 24 / Math.abs(x), scaleY: 26 / Math.abs(y), origin: 38 }
    }
    for (const [finish, data] of this.batches) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.v, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.n, 3))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.c, 3))
      if (data.uv.length) {
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2))
        finishVertices(geometry, finishes[finish], mount)
      }
      geometry.setIndex(data.i)
      geometry.computeBoundingSphere()
      const mesh = new THREE.Mesh(geometry, finishes[finish])
      mesh.name = name + '/' + finish
      mesh.castShadow = finish !== 'light'
      group.add(mesh)
    }
    this.batches.clear()
    this.bolts.length = 0
    return group
  }
}

export function loft(rings, smooth = false, rolled = false) {
  const points = rings.flat(2)
  const count = rings[0].length
  const last = (rings.length - 1) * count
  const indices = []
  for (let j = 0; j < last; j += count) {
    for (let i = 0; i < count; i++) {
      const a = j + i, b = j + (i + 1) % count
      indices.push(a, b, a + count, b, b + count, a + count)
    }
  }
  for (let i = 1; i < count - 1; i++) {
    indices.push(0, i + 1, i, last, last + i, last + i + 1)
  }
  const indexed = new THREE.BufferGeometry()
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  indexed.setIndex(indices)
  const result = smooth ? indexed : indexed.toNonIndexed()
  if (!smooth) indexed.dispose()
  result.computeVertexNormals()
  if (rolled && !smooth) rollEdges(result, rings, indices)
  return result
}

// A shallow crown on the broad faces lets a reflection travel across the
// plate as the hand turns. Use the contour bisector at each corner so the
// highlight stays independent of the triangles used to close the cap.
function rollEdges(geometry, rings, indices) {
  const contour = []
  for (let j = 0; j < rings.length; j++) {
    const ring = rings[j]
    const axial = j === 0 ? -1 : j === rings.length - 1 ? 1 : 0
    const sides = ring.map(([x, y], i) => {
      const next = ring[(i + 1) % ring.length]
      return new THREE.Vector2(next[1] - y, x - next[0]).normalize()
    })
    for (let i = 0; i < ring.length; i++) {
      const bisector = sides[i].clone().add(sides[(i + ring.length - 1) % ring.length]).normalize()
      contour.push(new THREE.Vector3(bisector.x, bisector.y, axial))
    }
  }
  const normals = geometry.getAttribute('normal'), n = new THREE.Vector3()
  for (let i = 0; i < normals.count; i++) {
    n.fromBufferAttribute(normals, i)
    n.addScaledVector(contour[indices[i]], Math.abs(n.z) > .94 ? .086 : .24).normalize()
    normals.setXYZ(i, n.x, n.y, n.z)
  }
}
