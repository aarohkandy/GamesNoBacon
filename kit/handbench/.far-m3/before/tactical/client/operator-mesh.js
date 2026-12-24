import * as THREE from 'three'
import { retroShader } from './flash.js'

// Material tiles share UVs across albedo, height, roughness and metalness.
// TAPE is retroreflective and LAMP glows; the shader finds both by their tile.
export const FABRIC = 0, PLATE = 1, RUBBER = 2, ALLOY = 3, GLASS = 4, TAPE = 5, LAMP = 6, WEB = 7
const width = 256, height = 256
const types = [
  [0.91, 0.015], [0.53, 0.23], [0.77, 0.03], [0.38, 0.66],
  [0.23, 0.32], [0.35, 0.1], [0.35, 0.1], [0.87, 0.025],
]

function atlas() {
  const base = new Uint8Array(width * height * 4)
  const pbr = new Uint8Array(base.length)
  let seed = 974151
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4
      const surface = (x >> 7) + 2 * (y >> 6)
      const [roughness, metal] = types[surface]
      const u = x % 128, v = y % 64
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const grit = seed / 4294967296 - 0.5
      // Fine twill with overlaid ripstop thread. Coarser webbing runs on a
      // separate tile, so its ribbed finish also follows curved straps.
      const twill = Math.sin((u + 2 * v) * 1.58)
      const seam = (u % 17 === 0 || v % 16 === 0) ? 0.09 : 0
      let value = 0.94 + 0.072 * grit, bump = 0.5 + 0.092 * grit
      if (surface === FABRIC) {
        value = 0.801 + 0.1 * twill + 0.16 * grit - seam
        bump += 0.25 * twill - seam
      } else if (surface === WEB) {
        value = 0.79 + 0.12 * Math.sin(v * 2.45) + 0.12 * grit
        bump += 0.21 * Math.sin(v * 2.45)
      } else if (surface === GLASS) {
        const horizon = 0.46 + 0.058 * Math.cos(u * 0.1)
        value = 0.18 + (v / 64 > horizon ? 0.45 : 0) + 0.33 * Math.exp(-(((v / 64 - horizon) * 7) ** 2))
        bump = 0.5
      }
      const tint = Math.round(255 * value)
      base.set([tint, tint, tint, 255], at)
      pbr.set([255 * bump, 255 * (roughness + 0.075 * grit), metal * 255, 255], at)
    }
  }
  const texture = data => {
    const map = new THREE.DataTexture(data, width, height)
    map.generateMipmaps = true
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.magFilter = THREE.LinearFilter
    map.needsUpdate = true
    return map
  }
  const finish = texture(pbr)
  return new THREE.MeshStandardMaterial({
    name: 'Operator / ceramic, ripstop, optical glass', vertexColors: true, roughness: 1, metalness: 1,
    map: texture(base), roughnessMap: finish, metalnessMap: finish, bumpMap: finish, bumpScale: 0.00048,
  })
}

export const uniform = atlas()
// Unlit, a faint cold rim and a dim sheen on the tape keep a silhouette
// readable. Lit by a flash from near the viewer, the tape blazes.
const tile = (x, y) => `step(abs(vMapUv.x - ${x}), .25) * step(abs(vMapUv.y - ${y}), .125)`
const tape = tile('.75', '.625'), lamp = tile('.25', '.875')
uniform.onBeforeCompile = shader => {
  retroShader(shader, tape)
  // Wet black cotton: without this a flash at close range turns it pale grey.
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>',
    '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.15;\nreflectedLight.directDiffuse *= 0.55;')
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    float shellEdge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    outgoingLight += vec3(0.085, 0.13, 0.2) * shellEdge * shellEdge * shellEdge;
    outgoingLight += vColor.rgb * (${tape} * 0.15 + ${lamp} * 3.2);
    #include <opaque_fragment>
  `)
}
const block = new THREE.BoxGeometry()
const pebble = new THREE.SphereGeometry(1, 8, 5)
const tube = new THREE.CylinderGeometry(1, 1, 1, 7)
const torus = new THREE.TorusGeometry(1, 0.126, 4, 12)
const up = new THREE.Vector3(0, 1, 0)
const zero = [0, 0, 0]

// All parts of both uniforms use the same geometry builder. Coordinates are
// local to their joint, which is identity until the first animation update.
export function tailor(surfaces) {
  const points = [], normals = [], colors = [], uv = [], faces = [], bones = [], weights = []
  const paint = new THREE.Color()
  const v = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3()
  const rotation = new THREE.Quaternion(), tilt = new THREE.Euler()
  let tile = 0
  function dye(color) {
    paint.setHex(color)
    tile = surfaces.get(color) ?? FABRIC
  }
  function vertex(bone, point, normal, u, v, shade = 1) {
    points.push(point.x, point.y, point.z)
    normals.push(normal.x, normal.y, normal.z)
    colors.push(paint.r * shade, paint.g * shade, paint.b * shade)
    uv.push(((tile & 1) + 0.042 + u * 0.916) * 0.5, ((tile >> 1) + 0.065 + v * 0.87) * 0.25)
    bones.push(bone.userData.paletteIndex, 0, 0, 0)
    weights.push(1, 0, 0, 0)
  }
  /** @param {number[] | THREE.Quaternion} [angles] */
  function primitive(shape, bone, color, position, scale, angles = zero) {
    dye(color)
    const start = points.length / 3
    if (angles instanceof THREE.Quaternion) rotation.copy(angles)
    else rotation.setFromEuler(tilt.set(angles[0], angles[1], angles[2]))
    const attrib = shape.attributes
    const [w, h, d] = scale
    for (let i = 0; i < attrib.position.count; i++) {
      v.fromBufferAttribute(attrib.position, i)
      v.set(v.x * w, v.y * h, v.z * d).applyQuaternion(rotation)
      v.x += position[0]
      v.y += position[1]
      v.z += position[2]
      n.fromBufferAttribute(attrib.normal, i)
      n.set(n.x / w, n.y / h, n.z / d).applyQuaternion(rotation).normalize()
      // SphereGeometry offsets seam texels at its poles. Keep them inside
      // this part's tile instead of accidentally sampling a nearby finish.
      vertex(bone, v, n, THREE.MathUtils.clamp(attrib.uv.getX(i), 0, 1), attrib.uv.getY(i))
    }
    for (const index of shape.index.array) faces.push(start + index)
  }
  function box(bone, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    primitive(block, bone, color, [x, y, z], [w, h, d], [rx, ry, rz])
  }
  function oval(bone, color, at, radius, angles = zero) {
    primitive(pebble, bone, color, at, radius, angles)
  }
  function seam(bone, color, from, to, radius) {
    p.fromArray(from)
    v.fromArray(to).sub(p)
    const length = v.length()
    p.addScaledVector(v, 0.5)
    const q = new THREE.Quaternion().setFromUnitVectors(up, v.normalize())
    primitive(tube, bone, color, p.toArray(), [radius, length, radius], q)
  }
  function rim(bone, color, at, radius, angles = zero) {
    primitive(torus, bone, color, at, [radius, radius, radius], angles)
  }

  // Tailored sections, specified as [height, width, depth, centerX, centerZ,
  // ambient shading]. Shared ring normals keep silhouette edges and folds soft.
  function loft(bone, color, rows, count = 10, exponent = 0.79) {
    dye(color)
    const start = points.length / 3
    const curve = a => Math.sign(a) * Math.pow(Math.abs(a), exponent)
    const rings = rows.map(([y, w, d, x = 0, z = 0]) => {
      const ring = []
      for (let i = 0; i < count; i++) {
        const a = (i + 0.5) * Math.PI * 2 / count
        ring.push(new THREE.Vector3(x + curve(Math.sin(a)) * w / 2, y, z - curve(Math.cos(a)) * d / 2))
      }
      return ring
    })
    const last = rings.length - 1
    for (let j = 0; j <= last; j++) {
      for (let i = 0; i <= count; i++) {
        const k = i % count
        const across = v.subVectors(rings[j][(k + 1) % count], rings[j][(k + count - 1) % count])
        const along = p.subVectors(rings[Math.min(j + 1, last)][k], rings[Math.max(j - 1, 0)][k])
        n.crossVectors(along, across).normalize()
        vertex(bone, rings[j][k], n, i / count, j / last, rows[j][5] ?? 1)
        if (i < count && j < last) {
          const a = start + (count + 1) * j + i, b = a + count + 1
          faces.push(a, b, b + 1, a, b + 1, a + 1)
        }
      }
    }
    // Flat closing caps have their own normals so the last ring never
    // acquires the inflated appearance of a cylinder smoothed over its ends.
    for (const j of [0, last]) {
      const first = points.length / 3
      n.set(0, j ? 1 : -1, 0)
      for (const q of rings[j]) {
        vertex(bone, q, n, 0.5 + (q.x - (rows[j][3] ?? 0)) / rows[j][1],
          0.5 + (q.z - (rows[j][4] ?? 0)) / rows[j][2], rows[j][5] ?? 1)
      }
      for (let i = 1; i < count - 1; i++) {
        if (j) faces.push(first, first + i + 1, first + i)
        else faces.push(first, first + i, first + i + 1)
      }
    }
  }

  // A continuous curved face shield keeps the optics clear of the gasket
  // across the temples. Small top and bottom offsets follow the cheekbones.
  function visor(bone, color) {
    dye(color)
    const start = points.length / 3
    for (let j = 0; j < 6; j++) {
      const q = j / 5
      for (let i = 0; i <= 20; i++) {
        const angle = 1.46 * (i / 10 - 1)
        const s = Math.sin(angle), c = Math.cos(angle)
        const bottom = 0.001 + 0.021 * Math.abs(s) ** 3 + 0.011 * Math.max(0, 1 - 3 * Math.abs(s))
        const top = 0.096 - 0.014 * s ** 6
        v.set(0.124 * s, bottom + q * (top - bottom), -0.063 - (0.096 + 0.003 * Math.sin(q * Math.PI)) * c)
        n.set(s, (q - 0.5) * 0.25, -1.2 * c).normalize()
        vertex(bone, v, n, i / 20, q, 0.69 + 0.31 * c)
        if (j < 5 && i < 20) {
          const a = start + j * 21 + i
          faces.push(a, a + 21, a + 22, a, a + 22, a + 1)
        }
      }
    }
  }

  function finish() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4))
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4))
    geometry.setIndex(faces)
    return geometry
  }
  return { loft, box, oval, seam, rim, visor, finish }
}
