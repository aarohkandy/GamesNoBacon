import * as THREE from 'three'
import { trim, detailAtlas } from './operator-detail.js'
import { fitWave } from './operator-wave.js'
import { boot, denim, gaiter, helmet, pad, strands, web, weaveAtlas, weaveShader } from './operator-weave.js'

// Material tiles share UVs across albedo, height, roughness, metalness and
// emission. The tiny ID-light atlas uses nearest filtering at all distances.
export const FABRIC = 0, PLATE = 1, RUBBER = 2, ALLOY = 3, GLASS = 4, GOLD = 5, CYAN = 6, WEB = 7
const width = 512, height = 512
const types = [
  [0.93, 0], [0.62, 0.09], [0.81, 0], [0.42, 0.62],
  [0.14, 0.65], [0.75, 0], [0.75, 0], [0.88, 0],
]

function atlas() {
  const base = new Uint8Array(width * height * 4)
  const pbr = new Uint8Array(base.length)
  const light = new Uint8Array(8 * 4)
  light.set([244, 147, 48, 255], GOLD * 4)
  light.set([53, 164, 221, 255], CYAN * 4)
  let seed = 974151
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4
      const surface = (x >> 8) + 2 * (y >> 7)
      const [roughness, metal] = types[surface]
      const u = (x % 256) * .5, v = (y % 128) * .5
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const grit = seed / 4294967296 - 0.5
      // Fine twill with overlaid ripstop thread. Coarser webbing runs on a
      // separate tile, so its ribbed finish also follows curved straps.
      const twill = Math.sin((u + 2 * v) * 1.58)
      const seam = (u % 17 === 0 || v % 16 === 0) ? 0.09 : 0
      let value = 0.94 + 0.072 * grit, bump = 0.5 + 0.092 * grit
      let finish = roughness + 0.075 * grit
      if (surface === FABRIC) {
        // Compression creases run diagonally from the side seams. Keep their
        // wider shadows in the mip chain after individual threads disappear.
        const bias = v + 3.7 * Math.sin(.092 * u + .071 * v) + .16 * u
        const fold = Math.sin(.57 * bias + .76 * Math.sin(.25 * bias))
        const crease = ((1 - fold) * .5) ** 4
        const dye = .065*Math.sin(.32*u-.41*v)*Math.cos(.8*bias) + .05*Math.sin(.18*bias+.32*u)
        value = .89 + .09 * twill + .15 * grit - seam - .32 * crease + dye
        bump += .12 * twill - seam - .28 * crease
      } else if (surface === PLATE) {
        // Abrasion is strongest on exposed rims. Worn spots have a tighter
        // highlight, with the same coordinates used for the paint and relief.
        const edge = Math.min(u - 5, 122 - u, v - 4, 59 - v)
        const wear = Math.max(0, 1 - Math.abs(edge) / 3) * (.52 + grit)
        const scuff = Math.sin(.23 * u + .38 * v) * Math.sin(.031 * u - .16 * v)
        value = .84 + .13 * grit + .07 * scuff + .29 * wear
        finish += .1 * scuff - .2 * wear
        bump -= .25 * wear
      } else if (surface === WEB) {
        // Bound selvedge and intermittent thread catch light at the seam.
        const hem = Math.min(v-4,59-v)
        const binding = Math.min(hem, u-5, 122-u)
        const stitch = Math.abs(hem-4)<.65 && u%6 < 4.3
        const thread = stitch ? .26 : Math.abs(hem-4) < 1.4 ? -.14 : 0
        value = .95 + .075*Math.sin(v*3.15) + .085*grit + thread - .4*Math.exp(-.23*binding*binding)
        bump += .15*Math.sin(v*3.15) + thread - .2*Math.exp(-.23*binding*binding)
      } else if (surface === ALLOY) {
        const grain = Math.cos(v*2.7+.18*u)
        const chip = Math.min(v-4,59-v,u-5,122-u)<2 ? .33*(.5+grit) : 0
        value = .91 + .05*grain + chip + .055*grit
        finish -= chip*.57
        bump += .035*grain
      } else if (surface === RUBBER) {
        // Fine pebble grain on the glove palm and boot toe.
        const grain = Math.sin(.9*u+.81*v) * Math.cos(1.2*v-.4*u)
        value = .96 + .034*grain + .058*grit
        bump += .052*grain
      } else if (surface === GLASS) {
        const horizon = 0.44 + 0.062 * Math.cos((u-64) * .065)
        const rim = Math.min(u-5,122-u,v-4,59-v)
        const level = v / 64 - horizon
        value = (.21 + (level>0 ? .56 : 0) + .31*Math.exp(-((level * 8)**2))) *
          (.35+.65*THREE.MathUtils.smoothstep(rim,1,6))
        finish = .11
        bump = 0.5
      }
      const tint = Math.min(255, Math.round(255 * value))
      base.set([tint, tint, tint, 255], at)
      pbr.set([255 * Math.max(0, bump), 255 * finish, metal * 255, 255], at)
    }
  }
  const texture = data => {
    const map = new THREE.DataTexture(data, width, height)
    map.generateMipmaps = true
    map.anisotropy = 4
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.magFilter = THREE.LinearFilter
    map.needsUpdate = true
    return map
  }
  const emission = new THREE.DataTexture(light, 2, 4)
  emission.minFilter = emission.magFilter = THREE.NearestFilter
  emission.needsUpdate = true
  weaveAtlas(pbr)
  detailAtlas(base)
  const finish = texture(pbr)
  return new THREE.MeshStandardMaterial({
    name: 'Operator / ceramic, ripstop, optical glass', vertexColors: true, roughness: 1, metalness: 1,
    map: texture(base), roughnessMap: finish, metalnessMap: finish, bumpMap: finish, bumpScale: 0.00048,
    emissive: 0xffffff, emissiveMap: emission, emissiveIntensity: .14,
  })
}

export const uniform = atlas()
// A broad camera-side bounce keeps shielded cloth legible in both hangars.
// The glazed silhouette catches cool skylight along grazing angles only.
export function coatKit(shader) {
  weaveShader(shader)
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    float shellEdge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    float skyWrap = clamp(0.64 + 0.42 * normal.y - 0.16 * normal.x, 0.0, 1.0);
    outgoingLight += diffuseColor.rgb * vec3(.12, .15, .19) * (.21 + .95 * skyWrap);
    outgoingLight += vec3(.042, .055, .064) * shellEdge * shellEdge * skyWrap * (1.25 - roughnessFactor);
    vec2 panel = vMapUv * vec2(2., 4.);
    float materialID = floor(panel.x) + 2. * floor(panel.y);
    if (materialID == 2. && vColor.r > max(.082, vColor.g * 1.65)) {
      // Warm light wraps around exposed cheeks and the jaw under the seal.
      outgoingLight += vec3(.075,.033,.021) * (.25 + .56*skyWrap + .17*shellEdge);
    }
    if (materialID == 4.) {
      // A polarized coating picks up a blue-green fringe towards the
      // temples. The stage probe supplies the moving reflection.
      float rim = smoothstep(.04,.84,shellEdge);
      vec3 fringe = vec3(.047,.094,.119);
      outgoingLight += fringe * rim + vec3(.018,.028,.047) * max(normal.y,0.);
    }
    #include <opaque_fragment>
  `)
}
uniform.onBeforeCompile = coatKit
const block = new THREE.BoxGeometry()
const pebble = new THREE.SphereGeometry(1, 8, 4)
const tube = new THREE.CylinderGeometry(1, 1, 1, 5)
const up = new THREE.Vector3(0, 1, 0)
const zero = [0, 0, 0]

// All parts of both uniforms use the same geometry builder. Coordinates are
// local to their joint, which is identity until the first animation update.
export function tailor(surfaces) {
  const points = [], normals = [], colors = [], uv = [], faces = [], bones = [], weights = []
  const paint = new THREE.Color()
  const v = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3()
  const rotation = new THREE.Quaternion(), tilt = new THREE.Euler()
  const stitches = [], fingers = [], detail = []
  let tile = 0, pattern = 0, stamp = 0
  function dye(color) {
    pattern = stamp = 0
    paint.setHex(color)
    tile = surfaces.get(color) ?? FABRIC
  }
  function vertex(bone, point, normal, u, v, shade = 1, across = u) {
    points.push(point.x, point.y, point.z)
    normals.push(normal.x, normal.y, normal.z)
    colors.push(paint.r * shade, paint.g * shade, paint.b * shade)
    uv.push(((tile & 1) + 0.042 + u * 0.916) * 0.5, ((tile >> 1) + 0.065 + v * 0.87) * 0.25)
    stitches.push(((pattern & 1) + .03125 + u * .9375) * .5, ((pattern >> 1) + .0625 + v * .875) * .25)
    const x = THREE.MathUtils.clamp(across,0,1), y = THREE.MathUtils.clamp(v,0,1)
    detail.push(Math.round(((stamp&3)*128+8+112*x)*128),Math.round(((stamp>>2)*128+8+112*y)*128))
    bones.push(bone.userData.paletteIndex, 0, 0, 0)
    weights.push(1, 0, 0, 0)
  }
  /** @param {number[] | THREE.Quaternion} [angles] */
  function primitive(shape, bone, color, position, scale, angles = zero, panel = 0) {
    dye(color)
    stamp = panel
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
  function box(bone, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, panel = 0) {
    primitive(block, bone, color, [x, y, z], [w, h, d], [rx, ry, rz], panel)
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
  // Sweep a padded finger around the handle. A cross section at each
  // joint lets the inside of the glove narrow as the finger closes.
  function digit(bone, color, path, waveDigit = undefined) {
    dye(color)
    if (bone.name.startsWith('Glove.') && tile === RUBBER) stamp = trim.knuckle
    const start = points.length / 3, sides = path[0][3] < .016 ? 5 : 6
    if (waveDigit !== undefined) fingers.push({ start, sides, id: waveDigit, hand: bone.name === 'Glove.L' ? -1 : 1 })
    const tangent = new THREE.Vector3(), across = new THREE.Vector3(), high = new THREE.Vector3()
    const centres = path.map(row => new THREE.Vector3().fromArray(row))
    const last = path.length - 1
    for (let i = 0; i <= last; i++) {
      tangent.subVectors(centres[Math.min(last, i + 1)], centres[Math.max(0, i - 1)]).normalize()
      across.crossVectors(up, tangent).normalize()
      high.crossVectors(tangent, across)
      const radius = path[i][3]
      for (let j = 0; j < sides; j++) {
        const angle = (j + .5) * Math.PI * 2 / sides
        n.copy(across).multiplyScalar(Math.cos(angle)).addScaledVector(high, Math.sin(angle))
        v.copy(centres[i]).addScaledVector(n, radius)
        vertex(bone, v, n, j / sides, i / last, .84 + .23 * n.y)
        if (i === last) continue
        const a = start + i * sides + j, b = start + i * sides + (j + 1) % sides
        faces.push(a, b, a + sides, b, b + sides, a + sides)
      }
    }
    const end = start + last * sides
    for (let j = 1; j < sides - 1; j++) {
      faces.push(start, start + j + 1, start + j, end, end + j, end + j + 1)
    }
  }
  // Tailored sections, specified as [height, width, depth, centerX, centerZ,
  // ambient shading, fore-aft rake, lateral rake]. Shared ring normals keep silhouette edges and folds soft.
  function loft(bone, color, rows, count = 10, exponent = 0.79, caps = 3, panel = 0) {
    dye(color)
    stamp = panel
    const planar = panel && panel !== trim.belt && panel !== trim.sling
    const outside = planar && bone.name.startsWith('Sleeve.')
    if (tile === FABRIC && rows.length > 5) pattern = denim
    if (tile === WEB) {
      if (bone.name.startsWith('Shoe.')) pattern = boot
      if (bone.name.startsWith('Shin.') && rows[0][0] > -.15) pattern = pad
      if (bone.name === 'Power pack' || bone.name === 'Spine' && rows.length >= 4) pattern = web
      if (bone.name === 'Helmet') pattern = rows[0][0] < 0 ? gaiter : helmet
    }
    const start = points.length / 3
    const curve = a => Math.sign(a) * Math.pow(Math.abs(a), exponent)
    const drape = tile === FABRIC && rows.length > 4
    const rings = rows.map(([y, w, d, x = 0, z = 0, , rake = 0, tilt = 0], j) => {
      const ring = []
      const spacing = drape && j && j < rows.length - 1
        ? Math.min(.045, y - rows[j - 1][0], rows[j + 1][0] - y) : 0
      for (let i = 0; i < count; i++) {
        const a = (i + 0.5) * Math.PI * 2 / count
        // Offset the cloth across each compression ring, keeping the end
        // seams fixed to the underlying joint and the existing mesh budget.
        const wave = spacing ? Math.sin(3 * a + 1.83 * j + bone.userData.paletteIndex) : 0
        const pleat = .22 * spacing * wave
        ring.push(new THREE.Vector3(x + curve(Math.sin(a)) * (w / 2 + pleat),
          y - rake * Math.cos(a) + tilt * Math.sin(a) + spacing * .37 * wave, z - curve(Math.cos(a)) * (d / 2 + pleat)))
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
        // The cloth darkens inside its own folds and along the inner thigh.
        // Bake this once, with more room for the coarse silhouette at distance.
        const point = rings[j][k]
        let shade = rows[j][5] ?? 1
        if (drape) {
          const inner = bone.name.endsWith('.L') ? n.x : -n.x
          if (bone.name.startsWith('Thigh') || bone.name.startsWith('Sleeve')) shade *= 1 - .44 * Math.max(0, inner)
          if (j > 0 && j < last) {
            const prev = rings[j - 1][k], next = rings[j + 1][k]
            const crease = (prev.x + next.x - 2 * point.x) * n.x + (prev.z + next.z - 2 * point.z) * n.z
            shade *= 1 - THREE.MathUtils.clamp(crease * 17, -.19, .51)
          }
        }
        const acrossPanel = outside ? .5+point.z/rows[j][2] : planar ? .5+(point.x-(rows[j][3]??0))/rows[j][1] : i/count
        vertex(bone, point, n, i/count, j/last, shade, acrossPanel)
        if (i < count && j < last) {
          const a = start + (count + 1) * j + i, b = a + count + 1
          faces.push(a, b, b + 1, a, b + 1, a + 1)
        }
      }
    }
    // Flat closing caps have their own normals so the last ring never
    // acquires the inflated appearance of a cylinder smoothed over its ends.
    // Skip buried caps where the plate runs under another rigid layer.
    for (const j of [0, last]) {
      if (!(caps & (j === 0 ? 1 : 2))) continue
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

  // Closed rings with non-uniform spacing let small contours share vertices
  // with the surrounding skin. The same smooth tile covers the entire surface.
  function sculpt(bone, material, rings) {
    dye(material)
    const start = points.length / 3, count = rings[0].length, last = rings.length - 1
    const smooth = new THREE.Vector3()
    for (let j = 0; j <= last; j++) {
      const row = rings[j]
      for (let i = 0; i < count; i++) {
        const next = (i + 1) % count
        const { point, tint } = row[i]
        v.subVectors(row[next].point, row[(i + count - 1) % count].point)
        p.subVectors(rings[Math.min(j + 1, last)][i].point, rings[Math.max(0, j - 1)][i].point)
        n.crossVectors(p, v).normalize()
        // Use a broader derivative across the cheek. Tightly spaced lip
        // and nose contours otherwise carry long ridges out to the ears.
        const cheek = THREE.MathUtils.smoothstep(Math.abs(point.x), .014, .031)
        if (cheek) {
          smooth.set(0, 0, 0)
          for (let k = 0; k < last; k++) {
            const a = rings[k][i].point, b = rings[k + 1][i].point
            const dy = ((a.y + b.y) * .5 - point.y) / .012
            if (Math.abs(dy) < 3) smooth.addScaledVector(p.subVectors(b, a), Math.exp(-dy * dy))
          }
          if (smooth.lengthSq()) n.lerp(smooth.cross(v).normalize(), cheek).normalize()
        }
        paint.copy(tint)
        vertex(bone, point, n, .5 + 4 * point.x, .4 + 3.7 * point.y)
        if (j === last) continue
        const a = start + count * j + i, b = start + count * j + next
        faces.push(a, a + count, b + count, a, b + count, b)
      }
    }
    const top = start + count * last
    for (let i = 1; i < count - 1; i++) {
      faces.push(start, start + i, start + i + 1, top, top + i + 1, top + i)
    }
  }

  // Build a single tapered cap from the hairline to the crown. The
  // hairline drops around each ear and leaves an exposed, curved nape.
  function scalp(bone, color, tied) {
    dye(color)
    pattern = strands
    const start = points.length / 3
    const slices = tied ? 24 : 28, bands = tied ? 8 : 10
    for (let j = 0; j <= bands; j++) {
      const v = j / bands
      for (let i = 0; i <= slices; i++) {
        const a = i * 2 * Math.PI / slices
        const s = Math.sin(a), c = Math.cos(a)
        const hairline = tied ? .038 * Math.sin(3 * a + .6) - .09 * Math.exp(-((c - .4) ** 2) * 65) : 0
        const edge = -.41 + .55 * c - .18 * s * s + hairline
        const b = THREE.MathUtils.lerp(edge, Math.PI / 2, v)
        const radius = Math.cos(b), rise = Math.sin(b)
        const texture = tied ? .31 * Math.sin(9 * a + 2.6 * b)
          : Math.sin(8 * a + 2.7 * b) * Math.cos(11 * b - 2 * a) + .43 * Math.sin(12 * a - 8 * b)
        const curls = THREE.MathUtils.smoothstep(v, .37, .63) * texture
        const r = radius * (1.045 + .085 * curls)
        const root = j === 0 ? .8 : 1
        const x = s * r * .11 * root
        const y = .081 + rise * (tied ? .113 : .139) + .011 * radius * curls
        const z = .008 - c * r * .125 * root + (tied ? .018 : .006) * rise
        n.set(s * radius, rise * .81 + curls * .12, -c * radius).normalize()
        vertex(bone, p.set(x, y, z), n, i / slices, v, .76 + .26 * curls + .15 * rise)
        if (i < slices && j < bands) {
          const left = start + (slices + 1) * j + i, right = left + slices + 1
          faces.push(left, right + 1, left + 1)
          if (j < bands - 1) faces.push(left, right, right + 1)
        }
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
        n.set(s, (q - 0.5) * 0.59, -1.15 * c).normalize()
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
    geometry.setAttribute('detail', new THREE.Uint16BufferAttribute(detail, 2, true))
    geometry.setAttribute('seam', new THREE.Float32BufferAttribute(stitches, 2))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4))
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4))
    geometry.setIndex(faces)
    fitWave(geometry, fingers)
    return geometry
  }
  return { loft, box, oval, seam, digit, visor, sculpt, scalp, finish }
}
