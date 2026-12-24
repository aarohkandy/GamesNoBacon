// Wednesday, "Lamplighters": the company's barrage balloon is moored far too low and has snagged
// between the roofs, a giant silver belly on top of the avenue. Twenty-two metres of doped fabric,
// three fat fins against the east roofs, four mooring cables, a basket with a lamp that drifts over
// Clock Court, one red lamp under the flank, and the stars of a clear night. Lowest point 11 m.
// Owner: landmarks. PLACES.md has the plan.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { scannedMaterial } from '../materials.js'
import { avenueLit, lampRank } from '../lamps.js'
import { perches, strew } from '../nights.js'
import { rider, skyward } from '../avatars.js'
import * as rules from '../../shared/night-rules.js'

// A clear cold night: moon, knee mist, no rain, and gas mantles on the avenue.
// With him up there the sky is a darker one, so that his lamp is the warmest thing in it.
const [fogTint, skyTint] = /** @type {any} */ (rules).BOY !== false ? [0x0c0f28, [0x03040c, 0x191c38]] : [0x151a44, [0x0c0a2c, 0x3a3478]]
export const row = { fog: [fogTint, 18, 130], sky: skyTint, key: [0xb4c4ff, 1.15, [-20, 50, 10]], lampTint: 0xd6e29a, rain: 0, fires: ['off', 'off', true] }

// Over the avenue, nose south-west, fins north-east against the east roofs.
const HOME = new THREE.Vector3(1.5, 18, -6), SCALE = 1.375, HEADING = .58
const LENGTH = 16, GIRTH = 6
const BASKET = new THREE.Vector3(1.5, 12.4, -6)
const v = (x, y, z) => new THREE.Vector3(x, y, z)

// The young soldier in the basket (round2 WOW). BOY false in the rules builds none of him.
const MAN = /** @type {any} */ (rules).BOY !== false
// Where the basket swings to when the first strand parts: near enough to the winch to read his face.
const LOW = v(4.1, 2.0, 8.4)
// The top of the cable, for the winch (night-things.js).
const MOORED = v(2, 14.6, -4.5)
// Where an eye at the winch is, until a frame has said.
const WINCH_EYE = v(4.5, 1.55, 10.4)
export const cableTop = MOORED.clone()
const smooth = x => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k) }

// Gores, hoop seams, patches, and the dirt that runs down to the belly. u goes round, w nose to tail.
function fabric() {
  const w = 1024, h = 512, data = new Uint8Array(w * h * 4)
  let seed = 77
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const patches = Array.from({ length: 46 }, () => [rand() * w, rand() * h, 8 + rand() * 30, 6 + rand() * 20, .8 + rand() * .36])
  const streak = Array.from({ length: w }, () => rand())
  const coarse = Array.from({ length: 33 * 17 }, () => rand())
  const stitch = x => Math.floor(x / 4) % 2
  const noise = (x, y) => {
    const gx = x / w * 32, gy = y / h * 16, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j
    const at = (a, b) => coarse[b * 33 + (a % 32)]
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const gore = (x / w * 20) % 1, hoop = (y / h * 9) % 1
    let tone = .86 + .1 * Math.sin(gore * Math.PI) - (gore < .03 ? .24 : gore < .07 && stitch(y) ? .1 : 0) - (hoop < .016 ? .18 : hoop < .034 && stitch(x) ? .09 : 0)
    // Patches glued over the tears, each with its darker hem.
    for (const [px, py, pw, ph, shade] of patches) {
      const dx = Math.abs(x - px), dy = Math.abs(y - py)
      if (dx < pw && dy < ph) tone *= dx > pw - 2.5 || dy > ph - 2.5 ? .78 : shade
    }
    tone *= .8 + .34 * noise(x, y)
    tone *= 1 - .18 * streak[x] * noise(x * 3 % w, y)
    tone += (rand() - .5) * .05
    const i = (y * w + x) * 4, c = Math.max(0, Math.min(1, tone))
    data.set([c * 236, c * 240, c * 246, 255], i)
  }
  const map = new THREE.DataTexture(data, w, h)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.wrapS = THREE.RepeatWrapping
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// An ellipsoid along x, blunt at the nose (-x) and drawn out to the tail.
function envelope() {
  const g = new THREE.SphereGeometry(1, 64, 44).rotateZ(-Math.PI / 2)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), taper = x > 0 ? 1 - .34 * x * x : 1 + .05 * -x
    // The fabric sags a little between the gores.
    const round = 1 + .016 * Math.abs(Math.sin(Math.atan2(p.getZ(i), p.getY(i)) * 10))
    p.setXYZ(i, x * LENGTH / 2, p.getY(i) * GIRTH / 2 * taper * round, p.getZ(i) * GIRTH / 2 * taper * round)
  }
  g.computeVertexNormals()
  return g
}
// One inflated tail fin, standing out from the tail at the given angle round the axis.
function fin(angle) {
  const g = new THREE.SphereGeometry(1, 20, 14).rotateZ(-Math.PI / 2)
  g.scale(2.7, 1.9, .75)
  g.translate(0, 2.35, 0)
  g.rotateX(angle)
  g.translate(LENGTH / 2 - 2.3, 0, 0)
  return g
}

// One metre of rope along +z from the origin: every rope is this, stretched.
const unit = () => new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, .5, 0).rotateX(Math.PI / 2)

function stars(seen, looked) {
  const n = 600, at = new Float32Array(n * 3), colour = new Float32Array(n * 3)
  let seed = 9001
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  for (let i = 0; i < n; i++) {
    const azimuth = rand() * Math.PI * 2, up = .08 + .92 * rand(), flat = Math.sqrt(1 - up * up)
    at.set([Math.cos(azimuth) * flat * 300, up * 300, Math.sin(azimuth) * flat * 300], i * 3)
    // Few bright ones, many faint; fainter low in the haze.
    const bright = (.08 + 1.3 * rand() ** 5) * Math.min(1, up * 2.5), warm = rand()
    colour.set([bright * (.85 + .2 * warm), bright * .92, bright * (1.1 - .25 * warm)], i * 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3))
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  points.renderOrder = 99
  points.frustumCulled = false
  // They come with the eye, so no walking brings them nearer.
  points.onBeforeRender = (_, __, camera) => {
    points.position.setFromMatrixPosition(camera.matrixWorld); points.updateMatrixWorld()
    // Not the puddles' eye, which is under the road.
    if (points.position.y > 0) seen.copy(points.position), camera.getWorldDirection(looked)
  }
  return points
}

// Torn cloud: noise that goes round without a join, ragged where it thins, silvered along its upper
// edges by the moon. `shape` says how much of it there may be at each point.
function cloudTexture(wide, high, cells, shape, seed = 41) {
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const octaves = Array.from({ length: 5 }, (_, o) => {
    const nx = cells << o, ny = Math.max(2, nx >> 1)
    return { nx, ny, at: Float32Array.from({ length: nx * (ny + 1) }, rand) }
  })
  const value = ({ nx, ny, at }, u, w) => {
    const x = u * nx, y = w * (ny - 1), i = Math.floor(x), j = Math.floor(y), a = smooth(x - i), b = smooth(y - j)
    const get = (p, q) => at[((p % nx) + nx) % nx + Math.min(ny, q) * nx]
    return (get(i, j) * (1 - a) + get(i + 1, j) * a) * (1 - b) + (get(i, j + 1) * (1 - a) + get(i + 1, j + 1) * a) * b
  }
  const density = new Float32Array(wide * high)
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) {
    const u = x / wide, w = y / high, drag = value(octaves[1], u, w) * .09
    let sum = 0, weight = .5
    for (let o = 0; o < 5; o++, weight *= .55) sum += weight * value(octaves[o], u + drag, w + drag * .6)
    density[y * wide + x] = smooth((sum - .5) / .26) * shape(u, w)
  }
  const data = new Uint8Array(wide * high * 4), lift = Math.round(high / 40)
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) {
    const i = y * wide + x, d = density[i], rim = Math.max(0, d - density[Math.min(high - 1, y + lift) * wide + x])
    data.set([96 + 140 * rim, 104 + 148 * rim, 150 + 105 * rim, 255 * Math.min(1, d)], i * 4)
  }
  const texture = new THREE.DataTexture(data, wide, high)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

// The cloud he goes up into: a torn deck over the roofs that comes with the eye, as the stars do, and
// a few rags of it lying low enough across his way to take him in. After the stars, so it hides them.
function clouds() {
  const here = new THREE.Group()
  const paint = (map, opacity) => ({ map, opacity, transparent: true, depthWrite: false, fog: false, color: 0x8e96c4 })
  // v runs from the zenith (1) down to just under the roofs (0).
  const deck = new THREE.Mesh(new THREE.SphereGeometry(250, 48, 16, 0, Math.PI * 2, 0, Math.PI * .46), new THREE.MeshBasicMaterial({
    ...paint(cloudTexture(768, 256, 9, (u, w) => smooth((w - .02) / .2) * smooth((.97 - w) / .25) * (.55 + .6 * smooth(1 - Math.abs(w - .42) / .35))), .72), side: THREE.BackSide
  }))
  deck.renderOrder = 100
  deck.frustumCulled = false
  deck.onBeforeRender = (_, __, camera) => { deck.position.setFromMatrixPosition(camera.matrixWorld); deck.updateMatrixWorld() }
  here.add(deck)
  const rag = cloudTexture(256, 128, 5, (u, w) => smooth(1 - Math.hypot((u - .5) / .48, (w - .5) / .46)) * 1.5, 77)
  const rags = [[-6, 27, -6, 17], [7, 36, -15, 22], [-4, 45, -21, 24], [11, 31, -3, 16], [-14, 52, -26, 34], [3, 64, -36, 40]].map(([x, y, z, size], i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial(paint(rag, .6)))
    sprite.position.set(x, y, z)
    sprite.scale.set(size, size * .42, 1)
    sprite.renderOrder = 100
    here.add(sprite)
    return { sprite, x, speed: .25 + .09 * i }
  })
  // The one that stands behind him at the last, brighter than the rest: the moon is in it.
  const moonlit = new THREE.Sprite(new THREE.SpriteMaterial({ ...paint(rag, 0), color: 0xc8d2ff }))
  moonlit.scale.set(34, 19, 1)
  moonlit.renderOrder = 100
  here.add(moonlit)
  here.userData.moonlit = moonlit
  here.userData.tick = time => {
    deck.rotation.y = time * .004
    for (const { sprite, x, speed } of rags) sprite.position.x = x + 7 * Math.sin(time * speed / 7)
  }
  return here
}

// A rigging band of rope along each flank, scalloped between its toggles.
function band() {
  const parts = []
  for (const side of [-1, 1]) {
    const points = Array.from({ length: 49 }, (_, i) => {
      const x = -.86 + i / 48 * 1.6, taper = x > 0 ? 1 - .34 * x * x : 1 + .05 * -x
      const angle = 1.95 + .09 * Math.abs(Math.sin(i / 48 * Math.PI * 8))
      return v(x * LENGTH / 2, Math.cos(angle) * GIRTH / 2 * taper * 1.025, side * Math.sin(angle) * GIRTH / 2 * taper * 1.025)
    })
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 96, .035, 4))
    for (let i = 6; i < 48; i += 6) parts.push(new THREE.TorusGeometry(.1, .025, 4, 10).translate(points[i].x, points[i].y, points[i].z))
  }
  return mergeGeometries(parts.map(g => g.toNonIndexed()))
}

// A length of mooring rope that came over a gutter: a slack loop along the wall and one loose end.
function slackRope() {
  const run = (points, segments) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => v(...p))), segments, .045, 4)
  return mergeGeometries([
    run([[-2.6, .06, -.1], [-2.2, .05, .03], [-1.1, -.85, .06], [.3, -1.25, .05], [1.5, -.6, .06], [2.1, .05, .03], [2.6, .08, -.1]], 36),
    run([[1.7, .06, .02], [1.9, -.7, .06], [1.75, -1.5, .04], [2.05, -2.15, .05]], 12)
  ])
}

// A rag of the envelope, torn off and hanging by its top edge: ragged below, creased all over.
function shred() {
  const g = new THREE.PlaneGeometry(1.15, .95, 9, 6).translate(0, -.475, 0), p = g.getAttribute('position')
  let seed = 23
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), low = -y / .95
    p.setXYZ(i, x * (1 - .45 * low * low) + (rand() - .5) * .09, y * (1 - .55 * rand() * (low > .8 ? 1 : .15)), .05 + .045 * Math.sin(x * 11 + y * 6) * low + (rand() - .5) * .03)
  }
  g.computeVertexNormals()
  return g
}

// The belly takes the street: a warm, uneven patch above every lamp post that is alight, soft at its
// edge and dying up the flanks into the cold, and the red lamp's spill on the cloth round it. Worked
// out here from where the lamps stand, so no light is added. `skin` holds the uniforms.
const POSTS = [-25, -10, 4.9, 21.6]
function silverSkin(map, skin) {
  const material = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.6, color: 0xc6cedb, roughness: .45, metalness: .6, fog: false })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, skin)
    shader.vertexShader = 'varying vec3 skinAt;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  skinAt = (modelMatrix * vec4(transformed, 1.)).xyz;')
    shader.fragmentShader = 'varying vec3 skinAt;\nuniform float postLit[4], redOn;\nuniform vec3 redAt;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float under = smoothstep(-.3, .95, -inverseTransformDirection(normal, viewMatrix).y);
      float warm = 0.;
      ${POSTS.map((z, i) => `for (float x = -6.65; x < 7.; x += 13.3) warm += postLit[${i}] * exp(-dot(skinAt.xz - vec2(x, ${z.toFixed(2)}), skinAt.xz - vec2(x, ${z.toFixed(2)})) / 17.);`).join('\n      ')}
      float patchy = .78 + .34 * sin(skinAt.x * 1.9 + 2. * sin(skinAt.z * .9)) * sin(skinAt.z * 1.6 + sin(skinAt.x * .7));
      totalEmissiveRadiance += diffuseColor.rgb * under * vec3(.95, .68, .26) * min(warm, 1.2) * patchy * .62;
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.5, .09, .05) * redOn * exp(-dot(skinAt - redAt, skinAt - redAt) / 3.5);`)
  }
  material.customProgramCacheKey = () => 'balloon-belly'
  return material
}

// The sky light the balloon takes from the setts under it: a soft dark patch lying on the street.
function shade(ground) {
  const g = new THREE.PlaneGeometry(27, 14, 54, 28).rotateX(-Math.PI / 2), p = g.getAttribute('position')
  const dark = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) {
    const r = Math.min(1, Math.max(0, (Math.hypot(p.getX(i) / 13.5, p.getZ(i) / 7) - .35) / .65))
    dark[i * 4 + 3] = .5 * (1 - r * r * (3 - 2 * r))
  }
  g.setAttribute('color', new THREE.BufferAttribute(dark, 4))
  g.rotateY(HEADING).translate(HOME.x, 0, HOME.z)
  for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)) + .035)
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))
  mesh.renderOrder = 1
  return mesh
}

// A lamplighter's ladder standing flat to a wall: two rails and its rungs, 3.4 m, origin at its foot.
function wallLadder() {
  const parts = [-.2, .2].map(x => new THREE.BoxGeometry(.05, 3.4, .04).translate(x, 1.7, 0))
  for (let i = 0; i < 10; i++) parts.push(new THREE.BoxGeometry(.4, .035, .03).translate(0, .3 + i * .31, 0))
  return mergeGeometries(parts)
}

// Wicker: rods woven in and out of upright stakes, every one its own shade.
function weave() {
  const n = 128, data = new Uint8Array(n * n * 4)
  let seed = 5
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const rod = Array.from({ length: 16 }, () => .75 + .45 * rand())
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const row = Math.floor(y / 8), over = (Math.floor(x / 32) + row) % 2
    const round = Math.sin((y % 8 + .5) / 8 * Math.PI), bulge = Math.sin((x % 32 + .5) / 32 * Math.PI)
    const stake = !over && Math.abs(x % 32 - 16) < 4 ? .25 : 0
    const c = rod[row] * (.28 + .62 * round * (over ? .6 + .4 * bulge : .62) + stake) * (.9 + .2 * rand())
    data.set([Math.min(255, c * 186), Math.min(255, c * 134), Math.min(255, c * 76), 255], (y * n + x) * 4)
  }
  const map = new THREE.DataTexture(data, n, n)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(30, 3)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// An open basket a man stands in: its floor .5 below the origin, the padded rim .86 above that. A
// rounded oblong drawn in towards its foot, woven on upright stakes that show through.
function openBasket() {
  const around = 64, rows = 8, FOOT = -.52, TOP = .3
  const at = (i, y, out = 0) => {
    const turn = i / around * Math.PI * 2, c = Math.cos(turn), s = Math.sin(turn)
    const k = .86 + .14 * Math.sqrt(Math.max(0, (y - FOOT) / (TOP - FOOT)))
    return v(Math.sign(c) * Math.sqrt(Math.abs(c)) * (.55 * k + out), y, Math.sign(s) * Math.sqrt(Math.abs(s)) * (.42 * k + out))
  }
  const position = [], uv = [], index = []
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= around; i++) {
    position.push(...at(i, FOOT + j / rows * (TOP - FOOT), i % 4 < 2 ? .012 : -.004).toArray())
    uv.push(i / around, j / rows)
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) {
    const a = j * (around + 1) + i, b = a + around + 1
    index.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const walls = new THREE.BufferGeometry()
  walls.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  walls.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  walls.setIndex(index)
  walls.computeVertexNormals()
  const hoop = (y, radius, out) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: around / 2 }, (_, i) => at(i * 2, y, out)), true), 96, radius, 8, true)
  const trim = [hoop(TOP, .058, .01), hoop(FOOT, .05, .01), hoop(-.1, .018, .02), new THREE.BoxGeometry(.9, .06, .66).translate(0, FOOT, 0)]
  for (let i = 0; i < around; i += 4) trim.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 1, 2, 3, 4].map(j => at(i + .5, FOOT + j / 4 * (TOP - FOOT), .016))), 8, .013, 5))
  return [walls, mergeGeometries(trim)]
}

// His hurricane lamp, origin at the flame, and the point of light it makes among the stars.
function handLamp(cord) {
  const lamp = new THREE.Group()
  const glass = new THREE.CylinderGeometry(.052, .062, .13, 12)
  const tin = mergeGeometries([new THREE.ConeGeometry(.1, .08, 12).translate(0, .105, 0), new THREE.CylinderGeometry(.075, .085, .045, 12).translate(0, -.088, 0),
    new THREE.TorusGeometry(.075, .008, 5, 16).translate(0, .2, 0), ...[-.062, .062].map(x => new THREE.CylinderGeometry(.006, .006, .19, 5).translate(x, 0, 0))])
  const size = 32, data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot(x + .5 - size / 2, y + .5 - size / 2) / (size / 2)
    data.set([255, 255, 255, 255 * Math.max(0, 1 - r) ** 2.4], (y * size + x) * 4)
  }
  const soft = new THREE.DataTexture(data, size, size)
  soft.magFilter = soft.minFilter = THREE.LinearFilter
  soft.needsUpdate = true
  const spark = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3))
  const glow = new THREE.Points(spark, new THREE.PointsMaterial({ map: soft, color: 0xffa648, size: 34, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  glow.frustumCulled = false
  glow.renderOrder = 102
  // The flame is drawn after the blackout, as he is.
  const flame = new THREE.Mesh(glass, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 1.7, .5), fog: false, transparent: true }))
  flame.renderOrder = 102
  lamp.add(flame, new THREE.Mesh(tin, cord), glow)
  return { lamp, glow }
}

export function build(ctx) {
  const group = new THREE.Group()
  const skin = { postLit: { value: [0, 0, 0, 0] }, redOn: { value: 0 }, redAt: { value: new THREE.Vector3() } }
  // It takes no fog: the mist lies below it and the moon must pick out its back.
  const cloth = fabric()
  const silver = silverSkin(cloth, skin)
  const cord = new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: .75, metalness: .35, fog: false })
  const wood = scannedMaterial('timber', { roughness: .8 })

  const balloon = new THREE.Group()
  balloon.position.copy(HOME)
  balloon.scale.setScalar(SCALE)
  balloon.rotation.y = HEADING
  balloon.add(new THREE.Mesh(mergeGeometries([envelope(), fin(0), fin(Math.PI * 2 / 3), fin(-Math.PI * 2 / 3)]), silver))
  balloon.add(new THREE.Mesh(band(), cord))
  // The red lamp, a third of a metre under the belly's east flank.
  const red = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, .3, .16).multiplyScalar(MAN ? 1 / 3 : 1), fog: false }))
  red.position.set(2.2, -2.72, 1.45)
  balloon.add(red)
  const patch = shade(ctx.b.ground)
  group.add(balloon, patch)

  // The basket goes up with her when her cable is cut, so it is a group of its own, about its middle.
  const gondola = new THREE.Group()
  gondola.position.copy(BASKET)
  gondola.rotation.y = HEADING
  gondola.rotation.order = 'YXZ'
  group.add(gondola)
  if (MAN) {
    const [walls, rim] = openBasket()
    const wicker = weave()
    gondola.add(new THREE.Mesh(walls, new THREE.MeshStandardMaterial({ map: wicker, bumpMap: wicker, bumpScale: 1, color: 0xc4b498, roughness: 1, envMapIntensity: .3, side: THREE.DoubleSide })),
      new THREE.Mesh(rim, new THREE.MeshStandardMaterial({ color: 0x4a3420, roughness: 1, envMapIntensity: .3 })))
  } else {
    gondola.add(new THREE.Mesh(mergeGeometries([
      new THREE.BoxGeometry(1.9, .95, 1.3).translate(0, 0, 0),
      new THREE.BoxGeometry(2.04, .09, 1.44).translate(0, .5, 0),
      new THREE.BoxGeometry(2.04, .09, 1.44).translate(0, -.5, 0)
    ]), wood))
  }
  const iron = [new THREE.CylinderGeometry(.34, .42, .4, 20, 1, true).translate(0, -.75, 0), new THREE.TorusGeometry(.43, .035, 5, 24).rotateX(Math.PI / 2).translate(0, -.96, 0)]
  // His lamp is a smaller one, and hangs closer under the floor.
  if (MAN) for (const g of iron) g.scale(.7, .7, .7).translate(0, -.1, 0)
  const [wide, deep] = MAN ? [.47, .36] : [.95, .65]
  for (const x of [-wide, wide]) for (const z of [-deep, deep]) iron.push(new THREE.CylinderGeometry(.03, .03, 1.5, 6).translate(x, .2, z))
  gondola.add(new THREE.Mesh(mergeGeometries(iron.splice(0)), cord))
  // Every flame of the night, the gondola's lens among them, is one mesh with its colour per vertex.
  const painted = (g, r, gr, b) => {
    const flat = g.toNonIndexed(), colours = new Float32Array(flat.getAttribute('position').count * 3)
    for (let i = 0; i < colours.length; i += 3) colours.set([r, gr, b], i)
    return flat.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  }
  const white = new THREE.Color(0xdfe8ff).multiplyScalar(5)
  const lens = painted(new THREE.CircleGeometry(MAN ? .25 : .36, 24).rotateX(Math.PI / 2).translate(0, MAN ? -.75 : -.93, 0), white.r, white.g, white.b)
  const glass = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })
  gondola.add(new THREE.Mesh(lens, glass))
  const lights = []
  // Him, crouched under the rim until a strand parts, and his lamp on the post beside his head.
  const man = MAN ? rider({ rim: .88, front: .26 }) : null
  const hung = v(.43, .66, .45)
  const { lamp, glow } = handLamp(cord)
  lamp.position.copy(hung)
  if (man) {
    man.group.position.set(0, -.5, .13)
    man.group.visible = false
    gondola.add(man.group, lamp)
  }
  // His legs are never to be seen, and stooped in so shallow a basket a knee stood out through the
  // front of the wicker: each is drawn up into his hip once he is posed.
  const legs = man ? ['L', 'R'].map(side => man.group.getObjectByName(`Bip01_${side}_Thigh`)) : []

  // Every rope in one batch: four mooring cables that sag and pull taut, and the basket's rigging.
  const moorings = [
    { skin: v(-5.2, -1.3, -2.3), roof: v(-8.5, 14.3, 6.3), sag: .5 }, { skin: v(-4.4, -1.2, 2.45), roof: v(8.5, 14.3, 7.5), sag: .7 },
    { skin: v(4.6, -1.3, -2.1), roof: v(-8.5, 17.6, -15), sag: .65 }, { skin: v(4.2, -1.1, 2.2), roof: v(8.5, 14.3, -5.5), sag: .5 }
  ]
  const rigging = []
  for (const x of [-4.2, -1.6, 1.2, 3.6]) for (const z of [-1, 1]) {
    const taper = x > 0 ? 1 - .34 * (x / 8) ** 2 : 1
    rigging.push({ skin: v(x, -2.62 * taper, z * 1.45 * taper), foot: v(Math.sign(x) * .95, .55, z * .65) })
  }
  const PIECES = 10, WHIP = 28
  // Steel wire, pale enough under the moon to be followed all the way to the roofs.
  const wire = new THREE.MeshStandardMaterial({ color: 0x9a9ea8, roughness: .38, metalness: .5, emissive: 0x14171f, fog: false })
  const ropes = new THREE.InstancedMesh(unit(), wire, moorings.length * PIECES + rigging.length + WHIP)
  ropes.frustumCulled = false
  group.add(ropes)
  const a = v(0, 0, 0), b = v(0, 0, 0), top = v(0, 0, 0), along = v(0, 0, 1), turn = new THREE.Quaternion(), size = v(1, 1, 1), matrix = new THREE.Matrix4()
  const span = (i, from, to, radius) => {
    const length = along.copy(to).sub(from).length()
    turn.setFromUnitVectors(b.set(0, 0, 1), along.divideScalar(length))
    ropes.setMatrixAt(i, matrix.compose(from, turn, size.set(radius, radius, length)))
  }
  const from = v(0, 0, 0), to = v(0, 0, 0)
  // A point a share u of the way up a cable from the roof to the envelope, hanging slack by `sag`.
  const hang = (out, roof, u, sag) => { out.copy(roof).lerp(top, u).y -= 4 * u * (1 - u) * sag }
  function rig(time, rise, since) {
    let n = 0
    // Cut loose, the mooring cables are gone and only the basket's rigging goes up with her.
    for (const [k, m] of (rise ? [] : moorings).entries()) {
      top.copy(m.skin).applyMatrix4(balloon.matrixWorld)
      const sag = m.sag * (.65 + .35 * Math.sin(time * Math.PI / 10 + k * 2))
      for (let i = 0; i < PIECES; i++, n++) {
        hang(from, m.roof, i / PIECES, sag)
        hang(to, m.roof, (i + 1) / PIECES, sag)
        span(n, from, to, .075)
      }
    }
    for (const r of rigging) {
      top.copy(r.skin).applyMatrix4(balloon.matrixWorld)
      a.copy(r.foot)
      if (MAN) a.x *= .5, a.z *= .56, a.y = .95
      span(n++, a.applyMatrix4(gondola.matrixWorld), top, .022)
    }
    if (since != null) for (let i = 0; i < WHIP; i++) span(n++, loose(from, i / WHIP, since), loose(to, (i + 1) / WHIP, since), .024)
    ropes.count = n
    ropes.instanceMatrix.needsUpdate = true
  }

  const eye = v(WINCH_EYE.x, WINCH_EYE.y, WINCH_EYE.z), looked = v(0, 0, -1)
  group.add(stars(eye, looked))
  const rack = MAN ? clouds() : null
  if (rack) group.add(rack)

  // The cut: the loose cable goes up after her from the winch, lashing and shedding sparks.
  const { WINCH } = /** @type {any} */ (rules)
  const foot = v(WINCH.x, ctx.b.ground(WINCH.x, WINCH.z) + .95, WINCH.z), under = v(0, 0, 0), end = v(0, 0, 0)
  // A point a share u up the loose cable (0 its free end), t seconds after the cut.
  function loose(out, u, t) {
    under.set(0, -.58, 0).applyMatrix4(gondola.matrixWorld)
    end.copy(under).y -= 6.5
    end.lerp(foot, 1 - smooth(t / 1.8))
    out.lerpVectors(end, under, u)
    const lash = 2.4 * Math.exp(-.8 * t) * (1 - u) * smooth(t / .12)
    out.x += Math.sin(u * 11 - t * 19) * lash
    out.y += Math.abs(Math.sin(u * 8 - t * 13)) * lash * .6
    out.z += Math.cos(u * 9 - t * 16) * lash * .6
    // and it still sways when the lash has gone out of it
    out.x += Math.sin(u * 5 - t * 2.6) * .8 * (1 - u) * smooth(t / 1.2)
    return out
  }
  // Sparks: a burst off the jaws, then more shed by the free end. The stars' own kind of point, so
  // that it is one shader with theirs; always drawn, the dead ones black and under the road.
  const SPARKS = 160, sparkAt = new Float32Array(SPARKS * 3).fill(-9), sparkIs = new Float32Array(SPARKS * 3)
  const sparkGeometry = new THREE.BufferGeometry()
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkAt, 3).setUsage(THREE.DynamicDrawUsage))
  sparkGeometry.setAttribute('color', new THREE.BufferAttribute(sparkIs, 3).setUsage(THREE.DynamicDrawUsage))
  const sparks = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({ size: 6, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  sparks.frustumCulled = false
  group.add(sparks)
  let fleck = 77, burning = false
  const chance = () => (fleck = fleck * 16807 % 2147483647) / 2147483647
  const flecks = Array.from({ length: SPARKS }, (_, i) => ({
    born: i < 70 ? chance() * .35 : .15 + (i - 70) / (SPARKS - 70) * 2.4, life: .35 + .75 * chance(),
    vx: (chance() - .5) * 5, vy: chance() * 4.5, vz: (chance() - .5) * 5
  }))
  const from_ = v(0, 0, 0)
  function burn(t) {
    const on = t != null && t < 3.8
    if (!on && !burning) return
    burning = on
    flecks.forEach((f, i) => {
      const age = on ? t - f.born : -1, left = age < 0 || age > f.life ? 0 : 1 - age / f.life
      if (left) {
        if (i < 70) from_.copy(foot)
        else loose(from_, .02, f.born)
        sparkAt.set([from_.x + f.vx * age, from_.y + f.vy * age - 4.9 * age * age, from_.z + f.vz * age], i * 3)
      } else sparkAt.set([0, -9, 0], i * 3)
      sparkIs.set([16 * left, 8 * left * left, 2.4 * left * left], i * 3)
    })
    sparkGeometry.attributes.position.needsUpdate = sparkGeometry.attributes.color.needsUpdate = true
  }
  // Where she stands over him as they go up.
  const moonlit = rack?.userData.moonlit, over = v(.6, 9.5, -2.5), ahead = v(0, 0, 0)

  // The lamplighter's ladder, flat against the post at (6.65, 4.9): two rails and eleven rungs.
  const rungs = []
  for (const z of [-.19, .19]) rungs.push(new THREE.BoxGeometry(.045, 3.6, .035).translate(6.43, 1.8, 4.9 + z))
  for (let i = 0; i < 11; i++) rungs.push(new THREE.CylinderGeometry(.018, .018, .38, 6).rotateX(Math.PI / 2).translate(6.43, .28 + i * .31, 4.9))
  const timber = new THREE.Mesh(mergeGeometries(rungs), wood)
  timber.castShadow = timber.receiveShadow = true
  group.add(timber)

  // Hurricane lamps hung at the doors, flush to the walls.
  const doors = [[-8.45, 13.85, 1], [-8.45, 18.05, 1], [8.45, 12.95, -1]]
  for (const [x, z] of doors) {
    lights.push(painted(new THREE.CylinderGeometry(.045, .055, .12, 10).translate(x, 2.02, z), 3.4, 2, .8))
    iron.push(new THREE.ConeGeometry(.095, .09, 10).translate(x, 2.14, z), new THREE.CylinderGeometry(.08, .08, .04, 10).translate(x, 1.94, z),
      new THREE.TorusGeometry(.07, .007, 4, 12).translate(x, 2.23, z))
  }
  group.add(new THREE.Mesh(mergeGeometries(lights), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })), new THREE.Mesh(mergeGeometries(iron), cord))

  // What it dragged off on its way down, all over town: rope slack across the gutters, and rags of
  // its silver skin caught on gutters and lamp posts. Flat on the walls or well overhead.
  const roofs = perches(ctx.boxes, { gutters: true, every: 7, chance: .75, seed: 5 })
  const posts = []
  for (const x of [-6.65, 6.65]) for (const z of [-25, -10, 4.9, 21.6]) posts.push({ x: x - Math.sign(x) * .2, y: 4.65, z, nx: -Math.sign(x), nz: 0 })
  strew(group, roofs.filter((_, i) => i % 2), slackRope(), new THREE.MeshStandardMaterial({ color: 0x9a8862, roughness: .9 }), { lift: .06, size: [.8, 1.2] })
  const caught = roofs.filter((_, i) => i % 2 === 0)
  const rags = strew(group, [...caught, ...posts], shred(),
    new THREE.MeshStandardMaterial({ map: cloth, color: 0xc6cedb, roughness: .42, metalness: .45, side: THREE.DoubleSide }), { lift: .05, tilt: .3, size: [.75, 1.25] })
  // Those on the posts hang a hand from the mantle, which would burn them out to flat white.
  const bright = new THREE.Color(1, 1, 1), sooted = new THREE.Color(.1, .1, .11)
  for (let i = 0; i < rags.count; i++) rags.setColorAt(i, i < caught.length ? bright : sooted)
  strew(group, perches(ctx.boxes, { height: [.02, .02], every: 9, chance: .17, seed: 31 }), wallLadder(), wood, { lift: .09, tilt: .012 })
  ctx.night.addLamps(doors.map(([x, z, out]) => ({ x: x + out * .1, y: 2.02, z, color: [26, 14, 5], radius: 6, soft: .3, mark: 'wednesday-doors' })))

  const aim = v(0, 0, -39), at = v(0, 0, 0), swept = v(0, 0, -39), hand = v(0, 0, 0)
  let last = null, litAt = -10, was = true, dropAt = null, twoAt = null, riding = false
  function update(time, game) {
    // The cable cut (shared/night-rules.js): slowly at first, then away over the roofs.
    // The cut is on the match's clock; `time` here is the picture's own.
    const deed = game?.deed?.rule === 'cable' ? game.deed : null
    const cut = deed?.cut ?? null, now = game?.time ?? 0
    // A round with him in it, or after him: deed.boy is only there when the rules have him.
    const his = !!man && deed?.boy !== undefined
    riding = his && (!!deed.boy || riding && cut != null)
    const strands = his ? deed.strands ?? 0 : 0, spared = his ? deed.spared ?? null : null
    if (!strands && cut == null) dropAt = twoAt = null
    else if (strands) {
      dropAt ??= strands === 1 ? deed.strandAt ?? now : now - 9
      if (strands > 1) twoAt ??= strands === 2 ? deed.strandAt ?? now : now - 9
    }
    const drop = dropAt == null ? 0 : smooth((now - dropAt) / 1.15)
    // Spared, the winch takes him back up; cut after that, he goes from wherever he had got to.
    const haul = spared == null ? 0 : smooth(((cut ?? now) - spared - .5) / 3.5)
    const low = drop * (1 - haul)
    const since = cut == null ? 0 : Math.max(0, now - cut)
    const rise = cut == null ? 0 : riding ? Math.min(90, .26 * since ** 1.85 + 40 * smooth((since - 6) / 5)) : Math.min(70, 2.2 * since ** 1.6)
    // Away from the man at the winch, so he stays in front of him all the way up.
    const driftX = riding ? -.05 : .18, driftZ = riding ? -.6 : -.3
    const k = dropAt == null ? 9 : Math.max(0, now - dropAt), swing = Math.exp(-1.25 * k) * Math.sin(3.1 * k) * drop
    gondola.position.lerpVectors(BASKET, LOW, low)
    gondola.position.x += .35 * swing + driftX * rise
    gondola.position.y += rise
    gondola.position.z += 1.1 * swing + driftZ * rise
    // Cut loose, she swings like a pendulum, and her lamp with her.
    const loosed = cut == null ? 0 : Math.sin(since * 2.3) * Math.exp(-.4 * since)
    gondola.position.x += 1.7 * loosed
    // His front is turned to whoever is looking.
    const facing = Math.atan2(eye.x - gondola.position.x, eye.z - gondola.position.z)
    const turned = Math.atan2(Math.sin(facing - HEADING), Math.cos(facing - HEADING))
    gondola.rotation.y = HEADING + turned * drop + .05 * Math.sin(time * .7) * low
    gondola.rotation.z = .09 * swing + .018 * Math.sin(time * 1.3) * low + .17 * loosed
    // Going up, the basket heels towards the street, so he is not lost behind its rim from below.
    gondola.rotation.x = riding ? .5 * smooth((rise - 2) / 8) : 0
    gondola.updateMatrixWorld()
    cableTop.copy(MOORED)
    if (his) cableTop.lerp(at.set(0, -.58, 0).applyMatrix4(gondola.matrixWorld), drop)
    patch.visible = !rise
    const step = last === null ? 0 : Math.min(.1, Math.max(0, time - last))
    last = time
    // It breathes and yaws three degrees over twenty seconds.
    const yaw = Math.sin(time * Math.PI / 10)
    // The envelope outruns him at the last, and leaves his lamp alone among the stars.
    const away = riding ? 150 * smooth((since - 6.5) / 3.5) : 0
    ropes.visible = !away
    balloon.position.set(HOME.x + driftX * rise + 1.1 * low, HOME.y + rise + .12 * Math.sin(time * .5) - 2.2 * low, HOME.z + driftZ * rise + 3.4 * low)
    // Going up, she comes to stand over him: one dark shape with his lamp under it.
    if (riding && rise) balloon.position.lerp(at.copy(gondola.position).add(over), smooth(rise / 9))
    balloon.position.y += away
    balloon.rotation.y = HEADING + .05 * yaw + .16 * low
    balloon.position.x += loosed
    balloon.rotation.z = .012 * Math.sin(time * .31) + .05 * low + .05 * swing + .1 * loosed
    balloon.scale.setScalar(SCALE * (1 + .005 * Math.sin(time * 1.3)))
    balloon.updateMatrixWorld()
    // Going up out of the town's light it sinks into the night, and leaves his lamp.
    silver.color.setHex(0xc6cedb).multiplyScalar(riding ? 1 - .82 * smooth(rise / 45) : 1)
    rig(time, rise, cut == null ? null : since)
    burn(cut == null ? null : since)
    // The street's lamps stay on, low, once her cable has taken the current with it.
    row.avenueLow = cut == null ? 0 : .6
    // Dark stays dark: the belly is warmed only by lamps that are alight, with a swell as they return.
    // Dark stays dark: only lamps that are alight warm the belly, pair by pair as they return.
    const lit = avenueLit()
    if (lit && !was) litAt = time
    was = lit
    const posts = skin.postLit.value
    POSTS.forEach((z, i) => {
      const goal = lit ? THREE.MathUtils.clamp((time - litAt - .25 * lampRank(z)) / .12, 0, 1) : 0
      posts[i] += (goal - posts[i]) * (step ? Math.min(1, step * 8) : 1)
    })
    const on = (time % 2.4) < 1.3
    red.visible = on
    skin.redOn.value = on ? MAN ? 1 / 3 : 1 : 0
    red.getWorldPosition(skin.redAt.value)

    // Him: up as the first strand goes, his eyes on the man at the winch.
    const spot = ctx.lights.spot1, point = ctx.lights.point
    if (man) {
      man.group.visible = riding
      lamp.visible = riding
      const held = cut != null && since > .6
      if (riding) {
        const two = twoAt == null || cut != null ? -1 : now - twoAt
        for (const leg of legs) leg.scale.setScalar(1)
        man.update(step || .016, {
          stand: strands || cut != null ? 1 : 0, look: eye, grab: strands > 0 && cut == null,
          open: strands === 2 && cut == null && spared == null && two > 1.5, shake: spared == null ? two - .3 : -1, hold: held
        })
        for (const leg of legs) leg.scale.setScalar(.001)
        gondola.updateMatrixWorld(true)
        if (held) gondola.worldToLocal(man.leftHand.getWorldPosition(hand)).y -= .17
        // It stays by his face through the snap, then goes to his hand, never down behind the rim.
        lamp.position.copy(hung)
        if (held) lamp.position.lerp(hand, smooth((since - 1.3) / 1)).setY(Math.max(lamp.position.y, .52))
        lamp.rotation.z = -gondola.rotation.z + .08 * Math.sin(time * 2.1)
        lamp.updateMatrixWorld()
        // Far off the lamp itself is drawn larger, one small hard flame with no bloom of colour round it.
        const far = smooth((rise - 4) / 14)
        lamp.scale.setScalar(1 + 1.6 * far)
        glow.material.size = 34 - 8 * far
        // And no floor of wicker puts it out.
        glow.material.depthTest = rise < 7
        lamp.getWorldPosition(point.position)
        // Every man in the street watches him go, for as long as they hold their fire.
        skyward.on = cut != null && since < 6
        skyward.at.copy(point.position)
        // A little to the viewer's side of the glass, so his face takes it.
        point.position.lerp(eye, .025).y += .04
        point.color.setRGB(1, .6, .3)
        // And it must still find him when he is small.
        point.distance = 4.5 + 3 * far
        point.intensity = 1.2 * (strands || cut != null ? drop : 0) * (1 + 3 * far) * (1 - smooth((rise - 22) / 14))
        // Behind him as seen from the street, a torn cloud with the moon in it.
        if (moonlit) {
          moonlit.material.opacity = .65 * smooth((rise - 5) / 10) * (1 - smooth((since - 14) / 5))
          moonlit.visible = moonlit.material.opacity > 0
          moonlit.position.copy(point.position).sub(eye).normalize().multiplyScalar(45).add(point.position)
        }
      } else {
        point.intensity = 0, skyward.on = false
        if (moonlit) moonlit.visible = false
      }
    }

    if (rack) {
      rack.userData.tick(time)
    }

    aim.x = 6 * Math.sin(time * .2)
    aim.set(aim.x, 0, -39)
    // On the man at the winch while he hangs there; spared, he swings it to the far end.
    if (low > 0 || spared != null) {
      if (spared != null) aim.set(gondola.position.x * .5, 0, eye.z > gondola.position.z ? -30 : 30)
      else aim.set(eye.x - .5, 0, eye.z - .6)
      swept.lerp(aim, step ? 1 - Math.exp(-2.5 * step) : 1)
      aim.copy(swept)
    } else swept.copy(aim)
    at.set(0, -1.05, 0).applyMatrix4(gondola.matrixWorld)
    spot.position.copy(at)
    spot.target.position.copy(aim)
    spot.color.set(0xdfe8ff)
    // Close to, the same lamp is turned down: it must show him, not burn the street out.
    const near = riding ? drop : 0, reach = at.distanceTo(aim)
    // Cut, her searchlight swings loose over the house fronts before whoever cut her, then is gone.
    const flung = cut == null ? 0 : 1 - smooth((since - 2.6) / 1.6)
    if (flung) {
      ahead.set(looked.x, 0, looked.z).normalize()
      const across = 12 * Math.sin(since * 2.5 + .5)
      spot.target.position.set(eye.x + ahead.x * 17 - ahead.z * across, 6.5 + 3.5 * Math.sin(since * 3.9), eye.z + ahead.z * 17 + ahead.x * across)
    }
    Object.assign(spot, { intensity: cut != null ? 1400 * flung : THREE.MathUtils.lerp(1500, Math.min(1500, 2.2 * reach * reach), near), distance: 55, decay: 2, angle: THREE.MathUtils.lerp(.12, .2, near), penumbra: .6 })
    spot.userData.beam = cut != null ? .8 * flung : THREE.MathUtils.lerp(.8, .12, near)
    glass.color.setScalar(cut != null ? Math.max(flung, riding ? .002 : .03) : 1 - .85 * near)
  }
  const shown = on => { ctx.night.level('wednesday-doors', on ? 1 : 0); if (!on) skyward.on = false }
  return { group, update, shown }
}
