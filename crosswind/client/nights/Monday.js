// Monday, "Last Tram": the company has put an arc lamp under the clock and is looking for you.
// An iron gantry off the tower face, a 1.6 m drum in its yoke, the generator that feeds it, sandbags
// and two Company men. Everything is above 8.5 m: nothing here touches collision.
// Owner: landmarks. PLACES.md has the plan.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { scannedMaterial } from '../materials.js'
import { dressMaterial } from '../dress-kit.js'
import { standing } from '../avatars.js'
import { perches } from '../nights.js'
import { rooms } from '../../shared/storm.js'

// The beam never blinds: its whole cone stays above head height everywhere a player can stand
// (tests/night-scenes.test.js). It rakes the avenue's house fronts and roof edges from side to side,
// passing over everybody's head, and now and then lifts out over one side of town or the other.
export const BEAM = { angle: .065, wide: 1.2, lift: .15, drum: 1.6 }

// A field left out keeps today's value. Dry, clear and blue-white: cold moon, far fog, the lamps turned low.
export const row = { fog: [0x223a5e, 34, 170], sky: [0x10264c, 0x54749f], key: [0xbcd6ff, .85], lampLevel: .55, rain: 0, fires: [true, false, false] }

// The deck the lamp stands on, and the tower face that holds it up (skyline-station.js, z -38.57).
const DECK = 11.3, FACE = -38.4, LIP = -35.05
const LAMP = new THREE.Vector3(0, DECK + 1.68, -35.6)
// The yoke and drum are drawn about this height, then stood at LAMP and scaled up.
const BASE = DECK + 1.15

// Parts of one material are merged into one mesh: one draw each.
function parts() {
  const by = new Map(), turn = new THREE.Quaternion(), euler = new THREE.Euler(), at = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1)
  const add = (material, geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    geometry.applyMatrix4(at.compose(new THREE.Vector3(x, y, z), turn.setFromEuler(euler.set(rx, ry, rz)), one))
    // Texture at true size: one tile of the scan over two metres.
    const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv')
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i))
      if (ay > ax && ay > az) uv.setXY(i, p.getX(i) / 2, p.getZ(i) / 2)
      else uv.setXY(i, (ax > az ? p.getZ(i) : p.getX(i)) / 2, p.getY(i) / 2)
    }
    if (!by.has(material)) by.set(material, [])
    by.get(material).push(geometry.index ? geometry.toNonIndexed() : geometry)
  }
  const finish = group => {
    for (const [material, list] of by) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), material)
      mesh.receiveShadow = true
      group.add(mesh)
      for (const g of list) g.dispose()
    }
    return group
  }
  return { add, finish }
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
const rod = (r, length, sides = 8, top = r) => new THREE.CylinderGeometry(top, r, length, sides)
const ring = (r, tube, sides = 40) => new THREE.TorusGeometry(r, tube, 6, sides)
const v = (x, y, z) => new THREE.Vector3(x, y, z)

function beamBetween(add, material, a, b, r) {
  const axis = b.clone().sub(a)
  const g = rod(r, axis.length(), 5)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()))
  const middle = a.clone().add(b).multiplyScalar(.5)
  add(material, g, middle.x, middle.y, middle.z)
}

// Soft round glow with a flat hot middle and a thin level streak, as a wet lens gives.
function glareMap() {
  const size = 128, data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + .5) / size * 2 - 1, w = (y + .5) / size * 2 - 1, d = Math.hypot(u, w)
    const glow = Math.pow(Math.max(0, 1 - d), 2.6) + .7 * Math.exp(-d * d * 90)
    const streak = .5 * Math.exp(-w * w * 900) * Math.pow(Math.max(0, 1 - Math.abs(u)), 1.5)
    const i = (y * size + x) * 4
    data.set([255, 255, 255, Math.round(Math.min(1, glow + streak) * 255)], i)
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

// Where the beam points t seconds in: a yaw from due south and a climb, both in radians.
export function sweep(t) {
  const x = 9.5 * Math.sin(t * .34 + .8), y = 13.8 + 2.6 * Math.sin(t * .53), z = 4 + 13 * Math.sin(t * .21 + .3)
  const u = Math.max(0, t % 40 - 31) / 9, out = Math.sin(Math.PI * u) ** 2, side = Math.floor(t / 40) % 2 ? -1 : 1
  const yaw = Math.atan2(x, z - LAMP.z), climb = Math.atan2(y - LAMP.y, Math.hypot(x, z - LAMP.z))
  return { yaw: yaw + (side * BEAM.wide - yaw) * out, climb: climb + (BEAM.lift - climb) * out }
}

// How far a ray from the lamp goes before it lands on a house, or `reach` if it goes on into the sky.
function lands(boxes, from, dir, reach) {
  let near = reach
  for (const b of boxes) {
    if (b.y + b.h < 8) continue
    let lo = 0, hi = near
    for (const [o, d, min, max] of [[from.x, dir.x, b.x - b.w / 2, b.x + b.w / 2], [from.y, dir.y, b.y, b.y + b.h], [from.z, dir.z, b.z - b.d / 2, b.z + b.d / 2]]) {
      const t0 = (min - o) / (d || 1e-9), t1 = (max - o) / (d || 1e-9)
      lo = Math.max(lo, Math.min(t0, t1))
      hi = Math.min(hi, Math.max(t0, t1))
    }
    if (lo < hi && lo > 1) near = lo
  }
  return near
}

// The shaft itself, seen in the smoke: a thin cone of added light from the glass to wherever it lands.
// A narrow hot core, edges that melt into the sky, brightest at the lamp, smoke drifting through it in
// bands, and gone before a house front it only passes. One draw; a few noise lookups a pixel.
function shaft() {
  const geometry = new THREE.CylinderGeometry(1, 1, 1, 40, 24, true).translate(0, .5, 0).rotateX(Math.PI / 2)
  const material = new THREE.ShaderMaterial({
    uniforms: { reach: { value: 80 }, wide: { value: .05 }, mouth: { value: 1.05 }, seconds: { value: 0 }, glow: { value: new THREE.Color(0xcfe4ff) } },
    vertexShader: `
      uniform float reach, wide, mouth;
      varying vec3 at, out_, along; varying float h;
      void main() {
        along = normalize(mat3(modelMatrix) * vec3(0., 0., 1.));
        h = position.z * reach;
        float r = mouth + h * wide;
        vec4 world = modelMatrix * vec4(position.xy * r, h, 1.);
        at = world.xyz;
        out_ = mat3(modelMatrix) * normalize(vec3(position.xy, -wide));
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform float reach, seconds; uniform vec3 glow;
      varying vec3 at, out_, along; varying float h;
      float grain(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float smoke(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(mix(grain(i), grain(i + vec3(1, 0, 0)), f.x), mix(grain(i + vec3(0, 1, 0)), grain(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(grain(i + vec3(0, 0, 1)), grain(i + vec3(1, 0, 1)), f.x), mix(grain(i + vec3(0, 1, 1)), grain(i + 1.), f.x), f.y), f.z);
      }
      void main() {
        // One on the axis, nothing at the silhouette, however slanted the view: a soft body round a
        // narrow core, a little thicker the more the eye looks along it.
        vec3 eye = normalize(cameraPosition - at);
        float slant = max(.2, length(eye - along * dot(eye, along)));
        float through = min(1., abs(dot(normalize(out_), eye)) / slant);
        float body = (.26 * pow(through, 2.5) + 1.15 * pow(through, 14.)) * min(1.7, 1. / slant);
        float band = smoke(vec3(h * .23 - seconds * .6, at.y * .4, at.x * .4));
        float wisp = smoke(at * .75 + vec3(.21, -.1, .13) * seconds);
        float mist = .25 + 1.5 * band * band + .55 * wisp * wisp;
        // Denser where it crosses the columns over the brazier and the burnt car.
        vec2 lean = at.xz - vec2(.5, -.3) * (at.y - 3.) * .2;
        float column = exp(-dot(lean - vec2(-3.5, 19.55), lean - vec2(-3.5, 19.55)) / 9.) + exp(-dot(lean - vec2(3., -8.7), lean - vec2(3., -8.7)) / 9.);
        mist += 1.6 * column * wisp;
        float fade = (.2 + .8 * exp(-h / 30.)) * smoothstep(reach, reach * .8, h);
        // It melts away beside the avenue's house fronts, except where it is about to strike one.
        float clear = max(smoothstep(8.9, 6.4, abs(at.x)), smoothstep(14., 19., at.y));
        if (reach < 129.) clear = max(clear, smoothstep(reach - 7., reach - 2., h));
        gl_FragColor = vec4(glow * body * mist * fade * clear * .9, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 119
  return mesh
}

// The strikers' red poster, torn, with the Company's white notice pasted crooked over it.
function poster() {
  if (typeof document === 'undefined') return null
  const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 384 })
  const g = canvas.getContext('2d')
  let seed = 7
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const sheet = (x, y, w, h, colour, rag) => {
    g.beginPath()
    for (const [ax, ay, bx, by] of [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]]) {
      for (let i = 0; i < 12; i++) g.lineTo(ax + (bx - ax) * i / 12 + (rand() - .5) * rag, ay + (by - ay) * i / 12 + (rand() - .5) * rag)
    }
    g.fillStyle = colour
    g.fill()
  }
  const say = (text, x, y, size, colour, width) => {
    g.font = '900 ' + size + 'px "Arial Narrow", Arial, sans-serif'
    g.fillStyle = colour
    g.textAlign = 'center'
    g.fillText(text, x, y, width)
  }
  sheet(10, 8, 236, 366, '#7a241c', 16)
  say('STRIKE', 128, 82, 76, '#e6d9bb', 214)
  say('ALL OUT MONDAY', 128, 118, 28, '#e6d9bb', 200)
  say('BLACKWATER CARMEN', 128, 356, 24, '#e6d9bb', 200)
  g.save()
  g.translate(132, 232)
  g.rotate(-.09)
  sheet(-104, -92, 208, 188, '#cfc8b4', 9)
  say('NOTICE', 0, -46, 48, '#171512', 180)
  g.fillRect(-84, -36, 168, 4)
  say('BY ORDER OF THE COMPANY', 0, -10, 19, '#171512', 186)
  say('MEN NOT AT WORK', 0, 24, 27, '#171512', 186)
  say('BY NINE ARE', 0, 52, 27, '#171512', 186)
  say('DISMISSED', 0, 86, 34, '#7a140e', 186)
  g.restore()
  // Rain streaks and grime, only where there is paper.
  g.globalCompositeOperation = 'source-atop'
  for (let i = 0; i < 260; i++) {
    g.fillStyle = 'rgba(20,16,10,' + (.03 + rand() * .09) + ')'
    g.fillRect(rand() * 256, rand() * 384, 1 + rand() * 5, 8 + rand() * 60)
  }
  // Two corners torn away.
  g.globalCompositeOperation = 'destination-out'
  for (const [x, y] of [[256, 0], [0, 384]]) sheet(x - 44 - rand() * 20, y - 40, 96, 80, '#000', 30)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// The same sheet all over town, so every street says whose night it is. On bare wall, door and pillar:
// indoors the broad walls carry paintings, coats and photographs, so only the narrow pillar and jamb
// faces take one there, and none goes near the gallery's busts. Never two within 3 m, none hung
// straight, a quarter of them torn short and a few dangling from one corner. All one mesh.
const BUSTS = [[15.9, -17.6], [28.1, -17.6], [28.05, -4.45]]
function pasted(boxes, material) {
  let seed = 11
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const indoors = (x, z) => rooms.some(r => Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2)
  const solid = (x, z) => boxes.some(b => b.y < 1.6 && b.y + b.h > 1.6 && Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2)
  const found = []
  // The gallery's two tall display cases, one sheet each on the side toward the doors.
  for (const b of boxes) if (b.room === 'gallery' && b.kind === 'counter' && b.h > 1.05) found.push({ x: b.x - b.w / 2, y: .56, z: b.z, nx: -1, nz: 0, most: .8 })
  for (const b of boxes) {
    if (b.y > .5 || b.y + b.h < 3.9) continue
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const wide = nx ? b.d : b.w, x = b.x + nx * b.w / 2, z = b.z + nz * b.d / 2
      if (wide < .65 || wide > 1.75 || !indoors(x + nx * .2, z + nz * .2) || solid(x + nx * .4, z + nz * .4) || BUSTS.some(([u, w]) => Math.hypot(x - u, z - w) < 1.3)) continue
      found.push({ x, y: 1.55 + .35 * rand(), z, nx, nz, most: (wide - .04) / .64 })
    }
  }
  found.push(...perches(boxes, { height: [1.4, 2.1], every: 3.6, chance: .6, seed: 11 }).filter(p => !indoors(p.x + p.nx * .2, p.z + p.nz * .2)))
  const kept = []
  for (const p of found) if (kept.every(q => Math.hypot(p.x - q.x, p.z - q.z) > 3)) kept.push(p)
  const sheets = kept.map((p, i) => {
    const g = new THREE.PlaneGeometry(.64, .96, 8, 1), at = g.getAttribute('position'), uv = g.getAttribute('uv')
    if (i % 4 === 1) for (let k = 9; k < 18; k++) {
      const gone = .3 + .25 * rand()
      at.setY(k, -.48 + .96 * gone)
      uv.setY(k, gone)
    }
    const side = rand() < .5 ? -1 : 1
    if (i % 9 === 4) g.translate(-side * .32, -.48, 0).rotateZ(side * (.45 + .3 * rand())).translate(side * .32, .48, 0)
    else g.rotateZ(side * (.035 + .07 * rand()))
    const size = Math.min(1 + .25 * rand(), p.most ?? 9)
    return g.scale(size, size, 1).rotateY(Math.atan2(p.nx, p.nz)).translate(p.x + p.nx * .11, p.y, p.z + p.nz * .11)
  })
  const mesh = new THREE.Mesh(mergeGeometries(sheets), material)
  mesh.name = 'Night / strike sheets'
  mesh.userData.count = sheets.length
  return mesh
}

export function build(ctx) {
  const group = new THREE.Group()
  const paint = scannedMaterial('rust', { roughness: .62, metalness: .45 })
  paint.color.setRGB(.2, .25, .24)
  const iron = scannedMaterial('rust', { roughness: .7, metalness: .55 })
  iron.color.setRGB(.11, .11, .12)
  const brass = new THREE.MeshStandardMaterial({ color: 0x8c7040, roughness: .38, metalness: .85 })
  const sacking = dressMaterial('hessian_230', { vertexColors: false, roughness: .95 })
  sacking.color.setRGB(.55, .5, .4)

  // The gantry: plank-and-plate deck, joists, raking struts back to the masonry, a pipe rail.
  const fixed = parts()
  const depth = LIP - FACE, middle = (LIP + FACE) / 2
  for (let x = -3.45; x <= 3.46; x += .3) fixed.add(iron, box(.27, .06, depth), x, DECK - .03, middle)
  for (const x of [-3.5, -1.75, 0, 1.75, 3.5]) {
    fixed.add(iron, box(.14, .24, depth), x, DECK - .18, middle)
    beamBetween(fixed.add, iron, v(x, DECK - 2.5, FACE), v(x, DECK - .3, LIP - .35), .08)
    beamBetween(fixed.add, iron, v(x, DECK - 2.5, FACE), v(x, DECK - .3, FACE + .9), .05)
  }
  fixed.add(iron, box(7.14, .3, .1), 0, DECK - .15, LIP)
  // The rail stands open in front of the lamp.
  for (const side of [-1, 1]) {
    for (const x of [1.15, 1.75, 2.45, 3, 3.5]) fixed.add(iron, rod(.028, 1.05, 6), side * x, DECK + .525, LIP - .05)
    for (const y of [1.05, .55]) fixed.add(iron, rod(.035, 2.4, 6), side * 2.33, DECK + y, LIP - .05, 0, 0, Math.PI / 2)
    fixed.add(iron, rod(.035, depth, 6), side * 3.5, DECK + 1.05, middle, Math.PI / 2)
  }
  // Pedestal and turntable under the yoke.
  fixed.add(iron, rod(.55, .12, 20), 0, DECK + .06, LAMP.z)
  fixed.add(paint, rod(.2, .2, 12), 0, DECK + .2, LAMP.z)
  fixed.add(brass, ring(.5, .025), 0, DECK + .13, LAMP.z, Math.PI / 2)
  // The generator: engine block, fuel tank, flywheel, exhaust with its cap.
  const gx = -2.2, gz = -37.3
  fixed.add(paint, box(1.25, .62, .72), gx, DECK + .43, gz)
  fixed.add(iron, box(1.45, .12, .85), gx, DECK + .06, gz)
  fixed.add(paint, rod(.24, .9, 14), gx - .1, DECK + .98, gz, 0, 0, Math.PI / 2)
  fixed.add(brass, ring(.34, .055), gx + .72, DECK + .5, gz, 0, Math.PI / 2)
  for (let k = 0; k < 6; k++) fixed.add(iron, box(.03, .66, .04), gx + .72, DECK + .5, gz, k * Math.PI / 6)
  fixed.add(iron, rod(.07, 1.5, 8), gx - .75, DECK + 1.1, gz - .2)
  fixed.add(iron, rod(.13, .1, 8, .02), gx - .75, DECK + 1.92, gz - .2)
  // Cables: out of the generator, along the deck, up into the drum's trunnion.
  for (const [dz, r] of [[0, .035], [.14, .028]]) {
    const path = new THREE.CatmullRomCurve3([v(gx + .55, DECK + .62, gz + .3 + dz), v(-1.55, DECK + .06, -36.6 + dz), v(-.6, DECK + .05, -36.35 + dz), v(-.98, DECK + .5, -35.85 + dz), v(-1, DECK + 1.12, LAMP.z + dz * .3)])
    fixed.add(iron, new THREE.TubeGeometry(path, 40, r, 5))
  }
  // Sandbags laid in two courses at the lip, either side of the lamp.
  let seed = 41
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const bag = (x, y, z) => {
    const g = new THREE.CapsuleGeometry(.15, .34, 3, 10)
    g.rotateZ(Math.PI / 2)
    g.scale(1, .68, 1.05)
    fixed.add(sacking, g, x + (rand() - .5) * .06, y, z + (rand() - .5) * .08, (rand() - .5) * .2, (rand() - .5) * .25, (rand() - .5) * .08)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) bag(side * (1.2 + i * .6), DECK + .1, LIP - .2)
    for (let i = 0; i < 3; i++) bag(side * (1.5 + i * .6), DECK + .28, LIP - .2)
  }
  group.add(fixed.finish(new THREE.Group()))

  // The yoke turns with the drum about the upright; the drum also tips in it.
  const yoke = parts()
  for (const side of [-1, 1]) {
    yoke.add(paint, box(.1, 1.02, .22), side * .94, DECK + .76 - BASE, 0)
    yoke.add(paint, rod(.17, .18, 12), side * .94, 0, 0, 0, 0, Math.PI / 2)
    yoke.add(paint, rod(.07, .24, 10), side * .98, 0, 0, 0, 0, Math.PI / 2)
  }
  yoke.add(paint, box(1.98, .14, .26), 0, DECK + .32 - BASE, 0)
  yoke.add(paint, ring(.23, .022, 24), 1.1, 0, 0, 0, Math.PI / 2)
  for (let k = 0; k < 4; k++) yoke.add(paint, box(.02, .46, .025), 1.1, 0, 0, k * Math.PI / 4)
  const fork = yoke.finish(new THREE.Group())
  fork.position.copy(LAMP)
  fork.scale.setScalar(BEAM.drum)

  // The drum, its axis along +z so that lookAt() aims the lens.
  const drum = parts()
  drum.add(paint, new THREE.CylinderGeometry(.8, .8, 1.1, 40, 1, true).rotateX(Math.PI / 2))
  const back = new THREE.SphereGeometry(.8, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2)
  back.scale(1, 1, .42)
  drum.add(paint, back, 0, 0, -.55)
  for (const [z, r, tube] of [[.56, .82, .065], [.3, .815, .022], [-.12, .815, .022], [-.54, .82, .04]]) drum.add(z > .4 ? brass : iron, ring(r, tube, 48), 0, 0, z)
  // Rivets, the hood over the vent, the sighting tube.
  for (let k = 0; k < 36; k++) {
    const a = k / 36 * Math.PI * 2
    drum.add(brass, new THREE.SphereGeometry(.022, 6, 4), Math.cos(a) * .83, Math.sin(a) * .83, .46)
  }
  drum.add(iron, rod(.2, .24, 14), 0, .9, -.12)
  drum.add(paint, rod(.31, .12, 14, .14), 0, 1.07, -.12)
  drum.add(iron, rod(.07, .7, 10), .52, .72, -.05, Math.PI / 2)
  drum.add(brass, rod(.085, .06, 10), .52, .72, .31, Math.PI / 2)
  // Iron shutter slats across the glass, open.
  for (let i = -3; i <= 3; i++) {
    const x = i * .2
    drum.add(iron, box(.022, 2 * Math.sqrt(.76 * .76 - x * x), .09), x, 0, .6)
  }
  const head = drum.finish(new THREE.Group())
  const lens = new THREE.Mesh(new THREE.CircleGeometry(.76, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xeaf4ff).multiplyScalar(6), fog: false }))
  lens.position.z = .555
  head.add(lens)
  head.position.copy(LAMP)
  head.scale.setScalar(BEAM.drum)

  // What the eye does with a lamp this bright, strongest straight down the beam. It hangs well
  // above the street: nobody at head height is hidden by it.
  const glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glareMap(), color: 0xcfe4ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  glare.renderOrder = 4
  const map = poster()
  group.add(pasted(ctx.boxes, new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0x8a8478, alphaTest: .5, roughness: .85 })))

  // Off the avenue its light is caught on walls, a cold pool in the Square, the Market and the Dock
  // that swells as the beam goes by: [x, y, z] a little out from the wall it lies on.
  const pools = [[-17.5, 6.5, -6.4], [-12.4, 6.8, 25.1], [-22.5, 6.5, -15.7], [-19.5, 6, 29.9], [24.2, 6.5, 12.5]]
  ctx.night.addLamps(pools.map(([x, y, z], i) => ({ x, y, z, color: [30, 44, 66], radius: 6.5, soft: .5, night: 'Monday', mark: 'monday-pool-' + i })))
  // Two lanterns on brackets down the Distillery's back alley, which had no light at all: dim, so the
  // wall beside you is a wall and not a black half of the screen.
  const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa85a).multiplyScalar(3), fog: false })
  const alley = parts()
  for (const z of [10.4, 16]) {
    alley.add(iron, box(.6, .05, .05), -31.3, 3.22, z)
    alley.add(iron, box(.24, .05, .24), -31.6, 3.17, z)
    alley.add(glass, box(.14, .2, .14), -31.6, 3.04, z)
  }
  group.add(alley.finish(new THREE.Group()))
  ctx.night.addLamps([10.4, 16].map((z, i) => ({ x: -31.7, y: 3, z, color: [26, 16, 8], radius: 6.5, soft: .5, night: 'Monday', mark: 'monday-alley-' + i })))
  const beam = shaft()
  const aim = v(0, 13, 4), dir = v(0, 0, 1), to = v(0, 0, 0)
  glare.onBeforeRender = (_, __, camera) => {
    to.setFromMatrixPosition(camera.matrixWorld).sub(glare.position)
    const distance = to.length()
    const facing = Math.max(0, to.divideScalar(distance).dot(dir))
    glare.material.opacity = Math.min(.8, .25 + .6 * facing ** 12) * Math.min(1, Math.max(.25, (distance - 8) / 40))
  }
  group.add(fork, head, glare, beam)

  // Two watchers, one shading his eyes down the beam, one with both hands on the rail.
  const men = [{ x: -2.35, pose: 'beam' }, { x: 2.35, pose: 'parapet' }].map(({ x, pose }, variant) => {
    const man = standing('company', pose, { variant, rail: 1.05 })
    man.group.position.set(x, DECK, LIP - .42)
    man.group.rotation.y = Math.PI
    group.add(man.group)
    return man
  })

  let last = null, hands, trimmed = false
  function update(time, game) {
    const step = last === null ? 0 : Math.min(.05, Math.max(0, time - last))
    last = time
    const { yaw, climb } = sweep(time)
    dir.set(Math.sin(yaw) * Math.cos(climb), Math.sin(climb), Math.cos(yaw) * Math.cos(climb))
    aim.copy(dir).multiplyScalar(42).add(LAMP)
    head.lookAt(aim)
    fork.rotation.y = yaw
    glare.position.copy(LAMP).addScaledVector(dir, 1.5)
    glare.scale.setScalar(10.5 + .4 * Math.sin(time * 23) * Math.sin(time * 7.3))
    beam.position.copy(LAMP).addScaledVector(dir, 1.1)
    beam.lookAt(aim)
    beam.material.uniforms.reach.value = lands(ctx.boxes, beam.position, dir, 130)
    beam.material.uniforms.wide.value = .033
    beam.material.uniforms.seconds.value = time
    const spot = ctx.lights.spot1
    spot.position.copy(LAMP).addScaledVector(dir, 1.3)
    spot.target.position.copy(aim)
    spot.color.set(0xcfe4ff)
    Object.assign(spot, { intensity: 20000, distance: 130, decay: 2, angle: BEAM.angle, penumbra: .12 })
    // Its shaft is drawn here, so light's own cone of mist is left off for it.
    spot.userData.beam = 0
    pools.forEach((_, i) => ctx.night.level('monday-pool-' + i, .35 + .65 * Math.max(0, Math.sin(time * .55 + i * 2.1)) ** 3))
    for (const man of men) man.update(step)
    // They arrive once the people are loaded. Up there their shadows fall on nothing a player sees:
    // fewer draws. Their white belts and cap covers stay, or they do not read as the Company.
    if (!trimmed && men.every(m => m.group.children.length)) {
      trimmed = true
      for (const man of men) man.group.traverse(o => { o.castShadow = false })
    }
    // The clock creeps from five to nine up to nine over the first round (blackwater's hands).
    hands ??= { minute: ctx.b.find('Blackwater / clock minute'), hour: ctx.b.find('Blackwater / clock hour') }
    const minutes = 540 - 5 * (game ? (game.round === 1 ? Math.max(0, 1 - (game.time || 0) / 90) : 0) : 1)
    if (hands.minute) hands.minute.rotation.z = -(minutes % 60) / 60 * Math.PI * 2
    if (hands.hour) hands.hour.rotation.z = -(minutes % 720) / 720 * Math.PI * 2
  }
  // The Company has cut the city's power: the lamp behind the clock is out and the dial is only a pale
  // face in the moon, so the searchlight is the one bright thing. All put back when the night is over.
  let dials
  function shown(on) {
    if (!dials) {
      dials = []
      ctx.b.find('Blackwater / clock face')?.traverse(mesh => {
        if (!/dial$/.test(mesh.name)) return
        const moonlit = mesh.material.clone()
        moonlit.color.setRGB(.17, .22, .34)
        dials.push({ mesh, lit: mesh.material, moonlit })
      })
    }
    for (const d of dials) d.mesh.material = on ? d.moonlit : d.lit
    if (on || !hands) return
    if (hands.hour) hands.hour.rotation.z = 1.03
    if (hands.minute) hands.minute.rotation.z = -1.13
  }
  return { group, update, shown }
}
