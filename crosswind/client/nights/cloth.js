// Something pale behind a man at a place where people fight, so that a dark coat in front of it can be
// seen: an old sail hung to dry, a tarpaulin roped over a stack, lime wash on a wall, snow driven on to
// planking. Decoration only: the face behind keeps its collision. Nothing here gives light of its own.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const clamp = THREE.MathUtils.clamp
// 0 at a, 1 at b, whichever of the two is larger (MathUtils.smoothstep only rises).
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s) }
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j)
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(i, j), hash(i + 1, j), u), THREE.MathUtils.lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v)
}
const fbm = (x, y) => .55 * noise(x, y) + .3 * noise(x * 2.3 + 5, y * 2.3 + 9) + .15 * noise(x * 5.7 + 3, y * 5.7 + 1)
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * clamp(t, 0, 1))
const shade = (c, s) => c.map(v => v * s)

// `at(x, y)` gives [r, g, b] in metres from the middle of the foot; 64 texels a metre.
function paint(width, height, at) {
  const w = Math.ceil(width * 64), h = Math.ceil(height * 64), data = new Uint8Array(w * h * 4)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = at((i + .5) / w * width - width / 2, (j + .5) / h * height)
    data.set([clamp(c[0], 0, 255), clamp(c[1], 0, 255), clamp(c[2], 0, 255), 255], (j * w + i) * 4)
  }
  const map = new THREE.DataTexture(data, w, h)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// A grid bent into shape: `point(u, v)` is [x, y, z]; cells for which `keep(x, y)` is false are left out.
function sheet(group, name, [x, y, z], turn, width, height, nx, ny, point, map, keep, roughness = .92) {
  const position = [], uv = [], index = []
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const p = point(i / nx, j / ny)
    position.push(...p)
    uv.push(p[0] / width + .5, p[1] / height)
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1
    if (keep && !keep((position[a * 3] + position[d * 3]) / 2, (position[a * 3 + 1] + position[d * 3 + 1]) / 2)) continue
    index.push(a, b, d, a, d, c)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, roughness }))
  mesh.name = 'Night / ' + name
  mesh.position.set(x, y, z)
  mesh.rotation.y = turn
  mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}

// Ropes and spars, one mesh for each colour.
function cords(mesh, color, lines) {
  const parts = lines.map(([points, radius]) => new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), Math.max(1, (points.length - 1) * 4), radius, 5))
  const rope = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color, roughness: .95 }))
  rope.receiveShadow = true
  mesh.add(rope)
  for (const part of parts) part.dispose()
}

const line = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => from + (to - from) * i / n)

/** An old sail lashed to a spar and hung over a dark face. `at`: the middle of its foot, proud of the face; `turn`: 0 faces +z. */
export function sail(group, name, at, width, height, turn = 0) {
  const lashed = [0, .34, .66, 1]
  const scallop = u => { const i = Math.max(1, lashed.findIndex(l => l >= u)); return Math.sin(Math.PI * (u - lashed[i - 1]) / (lashed[i] - lashed[i - 1])) }
  const head = u => height - .06 * u - .09 * scallop(u)
  const foot = u => .05 + .22 * u ** 6 + .035 * Math.sin(u * 9) + .03 * fbm(u * 14, 2)
  const fold = (x, y) => .075 + .034 * Math.sin(x * 8.2 + 1.7 * Math.sin(y * 1.9 + x)) * (.45 + .55 * y / height) + .02 * Math.sin(x * 2.6 + y * 5.5) * (1 - y / height)
  const point = (u, v) => {
    const y = foot(u) + v * (head(u) - foot(u))
    const drawn = .09 * Math.sin(Math.PI * v) + .025 * Math.sin(v * 13)
    const x = (u - .5) * width + drawn * (u < .5 ? 1 : -1) * Math.abs(u - .5) * 2
    return [x, y, fold(x, y)]
  }
  // Each: x, y, half width, half height, tilt, tone.
  const patches = /** @type {[number, number, number, number, number, number[]][]} */ ([[-.62, .72, .24, .19, .12, [152, 104, 80]], [.18, .36, .3, .22, -.07, [184, 176, 156]], [-.15, 1.55, .17, .2, .2, [224, 214, 188]], [1.1, .5, .14, .11, -.25, [200, 184, 150]]])
  const map = paint(width, height, (x, y) => {
    let c = shade([242, 232, 204], .93 + .14 * fbm(x * 1.7, y * 1.7))
    const panel = x / .58 + 20
    c = shade(c, .95 + .09 * hash(Math.floor(panel), 3))
    if (Math.abs(panel % 1 - .5) > .475) c = shade(c, .72)
    if (Math.abs(y - height * .7) < .06) c = shade(c, Math.abs(y - height * .7) > .045 ? .7 : .9)
    for (const [px, py, hw, hh, a, tone] of patches) {
      const dx = (x - px) * Math.cos(a) + (y - py) * Math.sin(a), dy = (y - py) * Math.cos(a) - (x - px) * Math.sin(a)
      const out = Math.max(Math.abs(dx) - hw, Math.abs(dy) - hh)
      if (out < 0) c = shade(tone, .9 + .18 * fbm(x * 8, y * 8))
      if (out < 0 && out > -.035 && ((dx + dy) * 30 % 2 + 2) % 2 < 1.1) c = shade(c, .6)
    }
    // Weather: tide marks and mildew from the foot, tar smears, the shadow side of each fold.
    c = mix(c, [132, 122, 96], smooth(.6, .05, y + .5 * (fbm(x * 2.5, 4) - .5)) * .6)
    c = mix(c, [86, 76, 60], smooth(.7, .85, fbm(x * 3.1 + 11, y * 1.3)) * .4)
    if (fbm(x * 16, y * 16) > .72) c = shade(c, .86)
    const slope = (fold(x + .03, y) - fold(x - .03, y)) / .06
    return shade(c, 1 - clamp(slope * 1.1, 0, .26))
  })
  const mesh = sheet(group, name, at, turn, width, height, 40, 26, point, map)
  const spar = u => [(u - .5) * width, height + .035 - .06 * u, .12]
  const rim = [line(0, 1, 30).map(u => point(u, 1)), line(0, 1, 14).map(v => point(1, v)), line(0, 1, 24).map(u => point(u, 0)), line(0, 1, 14).map(v => point(0, v))]
  cords(mesh, 0x3d2c1c, [[[spar(-.07), spar(.5), spar(1.07)], .048]])
  cords(mesh, 0x8a7652, [
    ...rim.map(p => [p, .016]),
    ...lashed.map((u, i) => { const [x, y, z] = spar(clamp(u, .012, .988)); return [[point(u, 1), [x - .02, y + .06, z], [x + .02, y + .02, z - .09]], .014 + .002 * (i % 2)] }),
    // The spar's two slings, a guy to the ground, and the reef points.
    [[spar(.06), [-width * .36, height + .75, .02]], .014],
    [[spar(.94), [width * .41, height + .68, .02]], .014],
    [[point(1, 0), [width / 2 + .16, .01, .28]], .014],
    ...line(.07, .93, 11).map((u, i) => { const [x, y, z] = point(u, .7); return [[[x, y, z + .012], [x + .015 * Math.sin(i * 7), y - .16 - .03 * (i % 3), z + .035]], .009] })
  ])
  return mesh
}

/** A faded tarpaulin thrown over a stack and roped down. */
export function tarp(group, name, at, width, height, turn = 0) {
  // The two ropes, as heights across the sheet.
  const ropes = [u => height * (.79 - .12 * Math.sin(Math.PI * u) + .06 * u), u => height * (.14 + .46 * u - .07 * Math.sin(Math.PI * u))]
  const head = u => height - .07 * fbm(u * 7, 1) - .32 * smooth(.86, 1, u) - .14 * smooth(.1, 0, u)
  const foot = u => .03 + .12 * fbm(u * 5, 8) + .34 * smooth(.2, 0, u) ** 2
  const pinch = (x, y) => Math.max(...ropes.map(r => Math.exp(-(((y - r(x / width + .5)) / .09) ** 2))))
  const fold = (x, y) => .07 + (.042 * Math.sin(x * 4.6 + 2.2 * Math.sin(y * 2.4) + y) + .022 * Math.sin(x * 11 - y * 6) * fbm(x, y)) * (1 - .8 * pinch(x, y)) - .03 * pinch(x, y)
  const point = (u, v) => {
    const y = foot(u) + v * (head(u) - foot(u))
    const x = (u - .5) * width * (1 + .06 * (fbm(v * 4, u * 2) - .5) - .03 * (1 - v))
    return [x, y, Math.max(.012, fold(x, y))]
  }
  const map = paint(width, height, (x, y) => {
    let c = shade([236, 228, 204], .9 + .2 * fbm(x * 1.3, y * 1.3))
    // Creases from lying folded in a shed.
    for (const d of [(x + .03 * Math.sin(y * 3)) / .74 + 9, (y + .03 * Math.sin(x * 2)) / .62 + .4]) {
      const off = (d % 1 - .5) * .7
      if (Math.abs(off) < .012) c = shade(c, 1.09)
      else if (off > 0 && off < .05) c = shade(c, .86)
    }
    c = mix(c, [150, 138, 114], smooth(.55, .75, fbm(x * 9 + 3, y * .7)) * .45)
    c = mix(c, [124, 112, 90], smooth(.45, 0, y + .4 * (fbm(x * 3, 2) - .5)) * .65)
    c = mix(c, [156, 120, 86], smooth(.66, .82, fbm(x * 2.2 + 30, y * 2.2)) * .6)
    if (Math.abs(y - foot(x / width + .5) - .07) < .025 && Math.abs((x / .34 + 40) % 1 - .5) < .07) c = [52, 46, 38]
    const slope = (fold(x + .03, y) - fold(x - .03, y)) / .06
    return shade(c, (1 - clamp(slope, 0, .28)) * (1 - .14 * pinch(x, y)))
  })
  const mesh = sheet(group, name, at, turn, width, height, 44, 30, point, map, null, .82)
  const along = r => line(0, 1, 22).map(u => { const x = (u - .5) * (width + .14), y = r(u); return [x, y, Math.max(.012, fold(x, y)) + .022] })
  const peg = (u, dx) => [[point(u, 0)[0], point(u, 0)[1] + .03, point(u, 0)[2]], [point(u, 0)[0] + dx, .01, .24]]
  cords(mesh, 0x59482f, [
    ...ropes.map(r => [along(r), .02]),
    ...[[.21, -.1], [.53, .08], [.84, .13]].map(([u, dx]) => [peg(u, dx), .013]),
    [[along(ropes[0])[0], [-width / 2 - .2, .01, .2]], .02],
    [[along(ropes[1])[22], [width / 2 + .18, .01, .2]], .02]
  ])
  return mesh
}

// Grid points pushed about, so that a ragged edge does not step along the cells.
const rough = (width, height, nx, ny, depth) => (u, v) => {
  const i = Math.round(u * nx), j = Math.round(v * ny), cell = width / nx
  const x = (u - .5) * width + (hash(i, j) - .5) * cell * .8, y = v * height + (j && j < ny ? (hash(j, i + 7) - .5) * cell * .8 : 0)
  return [x, y, depth(x, y)]
}

/** Lime wash brushed on a wall long ago and flaking off it. */
export function limewash(group, name, at, width, height, turn = 0) {
  const nx = Math.ceil(width / .035), ny = Math.ceil(height / .035)
  // How far inside the wash a spot is, in metres: brush ends along the top, a ragged run at each side.
  const inside = (x, y) => Math.min(
    height - .02 - y - .2 * fbm(x * 2.4, 6) - .08 * hash(Math.floor(x / .13 + 90), 4),
    width / 2 - Math.abs(x) - .45 * fbm(y * 4.5, x > 0 ? 12 : 21))
  const flaked = (x, y) => fbm(x * 3.4 + 2, y * 4.6) + .3 * smooth(.28, 0, inside(x, y)) + .14 * smooth(.4, 0, y)
  const map = paint(width, height, (x, y) => {
    let c = shade([255, 252, 238], .9 + .16 * fbm(x * 1.6, y * 1.6))
    c = shade(c, .93 + .13 * noise(x * 3 + y * 7, y * 38 - x * 5))
    // The courses of the masonry read through it.
    const course = Math.floor(y / .31), stagger = x / .66 + (course % 2) * .5 + 40
    if (y % .31 < .022 || Math.abs(stagger % 1 - .5) < .016) c = shade(c, .76)
    c = shade(c, .92 + .14 * hash(Math.floor(stagger - .5), course))
    c = mix(c, [164, 160, 144], smooth(.7, .85, flaked(x, y)) * .7)
    // Green and black creeping up from the quay, and rust run down from two old irons.
    c = mix(c, [92, 106, 74], smooth(.3, .0, y - .4 * (fbm(x * 4, 3) - .4)) * .55)
    for (const [px, top] of [[-1.35, .98], [1.7, 1.1]]) {
      const run = Math.exp(-(((x - px - .03 * Math.sin(y * 9)) / .045) ** 2)) * smooth(top + .02, top - .02, y) * smooth(.1, top, y)
      c = mix(c, [128, 76, 42], run * .85)
    }
    return mix(c, [92, 92, 84], smooth(.68, .84, fbm(x * 7 + 9, y * 1.1)) * .4)
  })
  return sheet(group, name, at, turn, width, height, nx, ny, rough(width, height, nx, ny, (x, y) => .045 + .006 * fbm(x * 9, y * 9)),
    map, (x, y) => inside(x, y) > 0 && flaked(x, y) < .87)
}

/** Snow driven by the wind on to planking: lying along the joints, torn into streaks, banked at the foot. */
export function snow(group, name, at, width, height, turn = 0) {
  const nx = Math.ceil(width / .045), ny = Math.ceil(height / .022)
  const bank = x => .34 + .26 * fbm(x * 1.6, 9)
  // Above the drift: how much has stuck, more than nothing where it is over .5. The wind draws it out
  // sideways, and each board's lower joint holds a ledge of it.
  const stuck = (x, y) => {
    const high = height * (.9 + .55 * (noise(x * 1.7, 3) - .5) - .12 * x / width)
    const side = smooth(0, .7, width / 2 - Math.abs(x) - .35 * noise(y * 3, x > 0 ? 7 : 17))
    const ledge = 1 - ((y / .19) % 1)
    return (smooth(high + .2, high - .45, y) * .55 + .24 * ledge + 1.35 * (fbm(x * 1.9, y * 13) - .5) + .24) * (.35 + .65 * side)
  }
  const inside = (x, y) => y < bank(x) * smooth(0, .5, width / 2 - Math.abs(x)) || stuck(x, y) > .5
  const depth = (x, y) => .016 + .008 * fbm(x * 8, y * 8) + .3 * Math.sqrt(Math.max(0, 1 - y / bank(x))) * smooth(0, .7, width / 2 - Math.abs(x))
  const map = paint(width, height, (x, y) => {
    let c = shade([224, 231, 242], .92 + .11 * fbm(x * 2.2, y * 2.2))
    c = shade(c, .95 + .08 * noise(x * 7, y * 40))
    if (y > bank(x)) {
      // Each ledge is lit on top and shaded under the one above; thin snow takes the colour of the wood.
      c = shade(c, 1 - .2 * smooth(.6, 1, (y / .19) % 1))
      c = mix(c, [150, 150, 165], smooth(.62, .5, stuck(x, y)) * .7)
    }
    return mix(c, [160, 178, 206], smooth(.55, .75, fbm(x * 1.4 + 8, y * 5)) * .3)
  })
  return sheet(group, name, at, turn, width, height, nx, ny, rough(width, height, nx, ny, depth), map, inside, .96)
}
