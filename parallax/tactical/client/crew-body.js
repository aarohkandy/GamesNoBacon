// How a person in Parallax looks and moves. Everyone is a member of the shared cast (kit/people: Rocketbox bodies,
// captured acting); this file casts them, hands them their tools, and lays the poses the director asks for
// (crew.js, lamp-set.js) over the clips. Directions are in body space: +x left, +z forward.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { retroShader } from './flash.js'
import { makeLantern } from './lamps.js'
import { lampLit } from './blackout-light.js'
import { mapId } from '../shared/arena.js'
import { stand } from './tones.js'

// Dark worn iron. The thin cold edge is the sky on it: what keeps a black bar readable against a black street.
function rimmed(material) {
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(.035, .048, .07) * pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.);`)
  }
  material.customProgramCacheKey = () => 'iron'
  return material
}
const steel = rimmed(new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: .52, metalness: .75 }))
const rust = rimmed(new THREE.MeshStandardMaterial({ color: 0x24140d, roughness: .72, metalness: .45 }))
const wood = new THREE.MeshStandardMaterial({ color: 0x4a2f1a, roughness: .7 })
const hide = new THREE.MeshStandardMaterial({ color: 0x2c1c11, roughness: .62, side: THREE.DoubleSide })
const wool = new THREE.MeshStandardMaterial({ color: 0x1c1f26, roughness: 1, metalness: .9, side: THREE.DoubleSide }) // no sheen of the lamp's colour
const maskShell = new THREE.MeshStandardMaterial({ color: 0x1d1a17, roughness: .55, metalness: .4, side: THREE.DoubleSide })
const helmetShell = new THREE.MeshStandardMaterial({ color: 0x2b3236, roughness: .5, metalness: .6, side: THREE.DoubleSide })
const visorGlass = new THREE.MeshStandardMaterial({ color: 0x07120d, roughness: .04, metalness: .9 })
function foldMap() {
  const n = 128, data = new Uint8Array(n * n * 4), tau = Math.PI * 2
  const height = (x, y) => Math.sin(tau * (x * 3 + y * 2)) * .5 + Math.sin(tau * (x * 5 - y * 3) + 1.7) * .3 + Math.sin(tau * (y * 7 + Math.sin(tau * x * 2) * .5)) * .25
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n, y = j / n, e = 1 / n
    const v = new THREE.Vector3((height(x - e, y) - height(x + e, y)) * 6, (height(x, y - e) - height(x, y + e)) * 6, 1).normalize()
    data.set([(v.x * .5 + .5) * 255, (v.y * .5 + .5) * 255, (v.z * .5 + .5) * 255, 255], (j * n + i) * 4)
  }
  const map = new THREE.DataTexture(data, n, n)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
const oilcloth = new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: .46, side: THREE.DoubleSide })
const tin = new THREE.MeshStandardMaterial({ color: 0x4c5254, roughness: .68, metalness: .35, side: THREE.DoubleSide })
const walnut = new THREE.MeshStandardMaterial({ color: 0x3b2012, roughness: .34 })
const dial = new THREE.MeshStandardMaterial({ color: 0xcbbf9d, roughness: .3 })
const mesh = (geometry, material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geometry, material)
  m.position.set(x, y, z)
  m.castShadow = true
  return m
}
const group = (...children) => { const g = new THREE.Group(); g.add(...children); return g }
const tube = (points, radius, segments = 40) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), segments, radius, 8)

// Tools point along +y from the grip.
const tools = {
  prybar: () => group(
    mesh(tube([[0, -.16, 0], [0, .2, 0], [0, .56, 0], [0, .66, .025], [0, .69, .085], [0, .645, .125]], .019), steel),
    mesh(new THREE.BoxGeometry(.038, .08, .009), steel, 0, -.19, 0),
    mesh(new THREE.BoxGeometry(.042, .045, .016), rust, 0, .63, .133),
    mesh(new THREE.CylinderGeometry(.024, .024, .17, 10), rust, 0, -.02, 0)),
  hammer: () => group(
    mesh(new THREE.CylinderGeometry(.018, .023, .46, 8), wood, 0, .13, 0),
    mesh(new THREE.CylinderGeometry(.056, .056, .2, 8).rotateX(Math.PI / 2), steel, 0, .38, 0),
    mesh(new THREE.CylinderGeometry(.064, .064, .026, 8).rotateX(Math.PI / 2), rust, 0, .38, .09),
    mesh(new THREE.CylinderGeometry(.064, .064, .026, 8).rotateX(Math.PI / 2), rust, 0, .38, -.09)),
  pipe: () => group(
    mesh(new THREE.CylinderGeometry(.024, .024, .72, 10), rust, 0, .26, 0),
    mesh(new THREE.CylinderGeometry(.04, .04, .09, 8), rust, 0, .63, 0)),
  lantern: makeLantern,
  // A long pole with a brass cup at the end, for putting lamps out.
  snuffer: () => group(
    mesh(new THREE.CylinderGeometry(.014, .019, 2.3, 8), wood, 0, .8, 0),
    // The bell hangs off a crook at the top, mouth down: a lamp-snuffer, not a spear.
    mesh(tube([[0, 1.9, 0], [0, 2.06, 0], [.06, 2.12, 0], [.15, 2.09, 0], [.17, 2.02, 0]], .014, 24), rust),
    mesh(new THREE.ConeGeometry(.14, .2, 18, 1, true), maskShell, .17, 1.92, 0),
    mesh(new THREE.TorusGeometry(.14, .012, 6, 24).rotateX(Math.PI / 2), steel, .17, 1.82, 0)),
  bag: () => group(mesh(new THREE.BoxGeometry(.3, .2, .13), hide, 0, -.17, 0),
    mesh(new THREE.TorusGeometry(.08, .012, 6, 16, Math.PI), hide, 0, -.07, 0))
}

// Welding mask: one curved shield over the whole face with a dark window, hinged at the temples so the
// light can knock it up. Built around the head's centre; `hinge` turns about the temple line.
function weldingMask() {
  const plate = mesh(new THREE.CylinderGeometry(.125, .105, .27, 20, 1, true, -1.15, 2.3), maskShell, 0, -.02, .02)
  const frame = mesh(new THREE.BoxGeometry(.13, .07, .016), steel, 0, .01, .142)
  const glass = mesh(new THREE.BoxGeometry(.105, .046, .006), visorGlass, 0, .01, .152)
  const hinge = group(plate, frame, glass)
  // No shadow from a thin shell onto itself: it stripes.
  for (const part of [plate, frame, glass]) part.castShadow = false
  const whole = group(hinge,
    mesh(new THREE.TorusGeometry(.105, .009, 6, 32).rotateX(Math.PI / 2), hide, 0, .075, -.01),
    ...[-1, 1].map(s => mesh(new THREE.CylinderGeometry(.022, .022, .022, 10).rotateZ(Math.PI / 2), steel, s * .12, .045, .02)))
  hinge.name = 'visor'
  return whole
}
// The one Osei takes off: a plain steel helmet with a rolled brim, over his wool cap.
function helmet(width) {
  return group(mesh(new THREE.SphereGeometry(width * 1.14, 28, 10, 0, Math.PI * 2, 0, Math.PI * .5).scale(1, .86, 1.1), helmetShell),
    mesh(new THREE.TorusGeometry(width * 1.17, .011, 8, 36).rotateX(Math.PI / 2).scale(1, 1, 1.1), helmetShell))
}
// Worn or carried by one person, built around the bone that holds it.
// Pia's: an old food tin, dark, no handle. A white mug is what a bright one reads as, with a flame two fingers away.
const cupTin = new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: .62, metalness: .5, side: THREE.DoubleSide })
const tinCup = () => group(
  mesh(new THREE.CylinderGeometry(.04, .036, .085, 18, 1, true), cupTin),
  mesh(new THREE.CircleGeometry(.036, 18).rotateX(-Math.PI / 2), cupTin, 0, -.041, 0),
  mesh(new THREE.TorusGeometry(.04, .0035, 6, 24).rotateX(Math.PI / 2), cupTin, 0, .043, 0))
const clock = () => group(
  mesh(new THREE.BoxGeometry(.2, .15, .085), walnut),
  mesh(new THREE.CylinderGeometry(.1, .1, .086, 20, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), walnut, 0, .072, 0),
  mesh(new THREE.TorusGeometry(.062, .006, 6, 28), tin, 0, .045, .046),
  mesh(new THREE.CircleGeometry(.06, 28), dial, 0, .045, .0455),
  mesh(new THREE.BoxGeometry(.004, .045, .002), steel, 0, .064, .048),
  mesh(new THREE.BoxGeometry(.03, .004, .002), steel, .012, .045, .048),
  mesh(new THREE.BoxGeometry(.22, .018, .1), walnut, 0, -.083, 0))
const hemp = new THREE.MeshStandardMaterial({ color: 0x57452a, roughness: .95 })
const blankets = [0x6d4a3c, 0x4e5a66].map(color => new THREE.MeshStandardMaterial({ color, roughness: .95 }))
const band = new THREE.MeshStandardMaterial({ color: 0x6d7072, roughness: .42, side: THREE.DoubleSide })
const teams = { a: new THREE.MeshStandardMaterial({ color: 0x9a5a1e, roughness: .9 }), b: new THREE.MeshStandardMaterial({ color: 0x2c5668, roughness: .9 }) }

// The tarpaulin three of them hold over their heads: heavy proofed canvas, seamed, patched, soaked. Where it is
// wet it shines in broad patches and runs.
function tarpMaps() {
  const n = 256, colour = new Uint8Array(n * n * 4), rough = new Uint8Array(n * n * 4)
  const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h) }
  const noise = (x, y, cell) => {
    const u = x / cell, v = y / cell, i = Math.floor(u), j = Math.floor(v), a = (u - i) * (u - i) * (3 - 2 * (u - i)), b = (v - j) * (v - j) * (3 - 2 * (v - j))
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(i, j), hash(i + 1, j), a), THREE.MathUtils.lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b)
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const wet = THREE.MathUtils.smoothstep(noise(x, y, 34) * .65 + noise(x * 3.5, y, 26) * .35, .42, .68)
    const seam = Math.abs((x % 86) - 43) < 1.3 || Math.abs(y - 128) < 1.3 || x < 4 || x > n - 5 || y < 4 || y > n - 5
    const patch1 = x > 46 && x < 92 && y > 150 && y < 196 || x > 170 && x < 204 && y > 40 && y < 82
    const tone = (.82 + .24 * noise(x, y, 9) + .14 * noise(x, y, 2.5) - .25 * wet) * (seam ? .62 : 1)
    const base = patch1 ? [92, 66, 46] : [84, 86, 70]
    colour.set([base[0] * tone, base[1] * tone, base[2] * tone, 255], (y * n + x) * 4)
    const r = 255 * (seam ? .85 : .82 - .5 * wet + .12 * noise(x, y, 3))
    rough.set([r, r, r, 255], (y * n + x) * 4)
  }
  return [colour, rough].map((data, i) => {
    const map = new THREE.DataTexture(data, n, n)
    if (!i) map.colorSpace = THREE.SRGBColorSpace
    map.magFilter = THREE.LinearFilter
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.needsUpdate = true
    return map
  })
}
const [sailColour, sailRough] = tarpMaps()
// Always able to fade, so that fading builds nothing new.
const sail = new THREE.MeshStandardMaterial({ map: sailColour, roughnessMap: sailRough, roughness: 1, side: THREE.DoubleSide, transparent: true,
  normalMap: foldMap(), normalScale: new THREE.Vector2(.55, .55) })
function tarpaulin() {
  const nu = 40, nv = 18
  const sheet = new THREE.PlaneGeometry(1, 1, nu, nv)
  const p = sheet.attributes.position
  const skin = mesh(sheet, sail)
  skin.frustumCulled = false
  const at = new THREE.Vector3(), middle = new THREE.Vector3(), eye = new THREE.Vector3()
  // It never hangs in your face: it goes as you come within three metres of its middle.
  skin.onBeforeRender = (_r, _s, camera) => {
    if (camera.name === 'Deck reflection') return
    skin.localToWorld(middle.set(0, 1.6, 0))
    camera.getWorldPosition(eye)
    sail.opacity = THREE.MathUtils.smoothstep(Math.hypot(eye.x - middle.x, eye.z - middle.z), 2.3, 3.8)
  }
  // u runs from fist to fist and on past both, v from the held edge back: a roof that sags between the
  // hands and hangs off them at the sides, creased outward from each grip.
  function point(a, b, u, v, fallen, clock) {
    const inner = THREE.MathUtils.clamp(u, 0, 1), past = Math.max(0, -u, u - 1), span = Math.sin(Math.PI * inner)
    at.lerpVectors(a, b, u)
    let crease = 0
    for (const d of [Math.abs(u), Math.abs(1 - u)]) crease += Math.sin(Math.atan2(v * .95, d * .75 + .02) * 11) * Math.exp(-Math.hypot(d * .75, v * .95) * 2.4)
    at.y += -span * (.16 + .13 * Math.sin(Math.PI * v)) + .55 * Math.sin(Math.PI * .5 * v) - past * (.4 + 1.6 * past)
      + .065 * crease + .022 * Math.sin(u * 23 + v * 3) * Math.sin(Math.PI * v) + .012 * Math.sin(u * 17 + v * 7 + clock * 2.1) * (1 - .5 * span)
    at.z += .1 * span * (1 - v) - .85 * v + .014 * Math.sin(u * 11 + v * 9 + clock * 1.6)
    at.y = at.y * (1 - fallen) + (.05 + .05 * span + .03 * Math.sin(u * 17 + v * 7)) * fallen
    at.z += fallen * .5
    return at
  }
  return {
    group: group(skin),
    shape(a, b, fallen, clock) {
      for (let i = 0; i < p.count; i++) {
        const u = i % (nu + 1) / nu, v = Math.floor(i / (nu + 1)) / nv
        point(a, b, u * 1.56 - .28, v, fallen, clock)
        p.setXYZ(i, at.x, at.y, at.z)
      }
      p.needsUpdate = true
      sheet.computeVertexNormals()
    },
    dispose() { sheet.dispose() }
  }
}

// Carried and worn things stand in the same street light as the people: patched once, never twice.
let dressed = false
function dressWorn() {
  if (dressed || mapId !== 'ridge') return
  dressed = true
  for (const soft of [sail, oilcloth, hide, maskShell, helmetShell, hemp, ...blankets, ...Object.values(teams)]) lampLit(soft, { grime: false })
  for (const hard of [wood, tin, cupTin, walnut, dial, band]) lampLit(hard, { grime: false })
  // The baked lamps' highlight turns a thin bar into a white tube: iron takes a fraction of it.
  for (const iron of [steel, rust, maskShell]) lampLit(iron, { grime: false, gain: 4 })
}

// The dark a body presses into the ground: a wide soft pool under the hips and a tight one at each thing that
// touches (two feet, two knees). One mesh and one draw a person; its corners follow the bones.
/** @type {[string, number, number, number, number][]} */
const CONTACT = [['Pelvis', .34, .34, .5, 1.2], ['L Foot', .14, .2, .85, .3], ['R Foot', .14, .2, .85, .3], ['L Calf', .15, .15, .8, .3], ['R Calf', .15, .15, .8, .3]]
const pool = (() => {
  const n = 64, data = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const near = Math.max(0, 1 - Math.hypot(x - n / 2 + .5, y - n / 2 + .5) / (n / 2))
    data.set([255, 255, 255, Math.round(255 * near * near * (3 - 2 * near))], (y * n + x) * 4)
  }
  const map = new THREE.DataTexture(data, n, n)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return new THREE.MeshBasicMaterial({ color: 0x000000, map, transparent: true, depthWrite: false, vertexColors: true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
})()
function contactMesh() {
  const g = new THREE.BufferGeometry(), n = CONTACT.length
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(CONTACT.flatMap(() => [0, 0, 1, 0, 1, 1, 0, 1])), 2))
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 16), 4))
  g.setIndex(CONTACT.flatMap((_, i) => [0, 2, 1, 0, 3, 2].map(k => i * 4 + k)))
  const m = new THREE.Mesh(g, pool)
  m.name = 'contact'
  m.frustumCulled = false
  m.renderOrder = 1
  return m
}

// What somebody is busy with before they see you. Geometry and materials are shared and already in play (a tool's
// wood, a coil's hemp, a clock's face, a lamp's wick), so nothing new is built.
const crateShape = () => {
  const bits = []
  const add = (w, h, d, x, y, z) => bits.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z))
  for (const x of [-.18, .18]) for (const z of [-.15, .15]) add(.045, .42, .045, x, .21, z)
  for (let i = 0; i < 4; i++) add(.094, .03, .34, -.147 + i * .098, .405, 0)
  for (const y of [.09, .22, .34]) { for (const z of [-.17, .17]) add(.4, .085, .018, 0, y, z); for (const x of [-.2, .2]) add(.018, .085, .33, x, y, 0) }
  return mergeGeometries(bits)
}
const sackShape = () => {
  const g = new THREE.SphereGeometry(.2, 18, 12), at = g.attributes.position
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i), lump = 1 + .09 * Math.sin(x * 31 + z * 17) * Math.sin(y * 23 + x * 11)
    // Flat where it stands, gathered at the neck.
    const neck = y > .13 ? .35 : 1
    at.setXYZ(i, x * lump * neck * 1.15, y < -.12 ? -.12 + (y + .12) * .15 : y * (y > .13 ? 1.5 : 1), z * lump * neck)
  }
  g.translate(0, .14, 0)
  g.computeVertexNormals()
  return g
}
const coil = () => mergeGeometries([0, 1, 2, 3].map(i => new THREE.TorusGeometry(.1 + i % 2 * .018, .009, 6, 28)
  .rotateX(Math.PI / 2 + (i % 3 - 1) * .18).translate((i % 2) * .03 - .015, i * .012, (i % 3) * .02 - .02)))
const slip = () => mergeGeometries([new THREE.PlaneGeometry(.15, .2), new THREE.PlaneGeometry(.15, .2).rotateY(Math.PI)])
const ash = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, .75, .12) })
const PROPS = { crate: [crateShape(), wood], sack: [sackShape(), hemp], rope: [coil(), hemp], paper: [slip(), dial], smoke: [new THREE.SphereGeometry(.009, 8, 6), ash] }

// ---- the cast ----
const sizes = [1, 1.04, .95, 1.02, .975]
// `who` is a kit/people cast name. `crew: true` takes the night crew in turn instead.
/** @type {Record<string, any>} */
const looks = {
  // `pool`: who can be that kind at night. Each kind has its own people, so no two kinds read as one man, and
  // as many as it sends into one street, so nobody meets himself.
  prybar: { who: 'striker_1', pool: ['company_4', 'teo', 'oda'], tool: 'prybar', crew: true, load: null },
  visor: { who: 'striker_2', pool: ['crew_3', 'sil'], crew: true, slow: true, tool: 'hammer', mask: true, scale: 1.08, load: null },
  thrower: { who: 'striker_3', pool: ['striker_4', 'crew_4', 'sil'], crew: true, tool: 'lantern', load: null },
  stripped: { who: 'townsfolk_5', pool: ['teo', 'oda', 'sil'], crew: true, tool: 'pipe', bare: true, load: null },
  snuffer: { who: 'company_3', pool: ['company_3', 'crew_3'], crew: true, tool: 'snuffer', scale: 1.05, load: null },
  line: { who: 'striker_1', crew: true },
  tarpline: { who: 'teo' },
  torch: { who: 'townsfolk_1', crew: true, tool: 'lantern' },
  // Pia is a child; the cast is all adults, so hers is the youngest-looking face (freckles, light eyes), small,
  // with a larger head.
  child: { who: 'sil', scale: .77, head: 1.22, short: .85, held: tinCup },
  oldman: { who: 'old_man', scale: .97, held: clock },
  nurse: { who: 'townsfolk_2', tool: 'bag' }
}
// The night crew: plain faces that are nobody in the story, and the story's own only when those have run out, so a
// street never holds Marek twice. crew_1 (a printed skull mask), crew_2 and townsfolk_3 and _4 (knitted-wig kit
// faults) are out.
const GENERIC = ['crew_3', 'crew_4', 'striker_4', 'teo', 'sil', 'oda', 'company_3', 'company_4']
// (townsfolk_6 is nobody in the story; she is listed here so that the plain faces go first)
const STORY = ['striker_1', 'striker_2', 'striker_3', 'townsfolk_1', 'townsfolk_5', 'townsfolk_6']
// The knitted scarves over the mouth read as tubes: faces stay open under hood and cap.
const HIDDEN = /scarf/i
const CAST = [...new Set([...GENERIC, 'townsfolk_6', ...Object.values(looks).flatMap(l => [l.who, ...l.pool || []])])]

// What the coals in people's hands light: their own face, chest and fingers from below, and a neighbour
// close by. xyz world, w power. Only people's shaders carry it, so six coals cost the street nothing.
export const coals = Array.from({ length: 6 }, () => new THREE.Vector4())

// The cold lamp of whoever comes against you: blue-white glass in the same black cage. What it lights of its own
// carrier is in `coldLights` (like the coals, only people's shaders carry it).
export const coldLights = Array.from({ length: 4 }, () => new THREE.Vector4())
const coldGlass = new THREE.MeshStandardMaterial({ color: 0x1b2633, emissive: 0x4d8dff, emissiveIntensity: 2.4, roughness: .08, transparent: true, opacity: .85 })
const coldWick = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 2.6, 7) })
const deadGlass = coldGlass.clone()
deadGlass.emissiveIntensity = 0
const deadWick = new THREE.MeshBasicMaterial({ color: 0x06080a })
const DRESS = { cold: [coldGlass, coldWick], dead: [deadGlass, deadWick] }
/** Turns a lantern's flame cold, puts it out, or (no state) gives it back its own. */
export function chill(lamp, state) {
  for (const part of lamp.children) {
    if (!part.isMesh) continue
    const warm = part.userData.warm ??= part.material, [glass, wick] = DRESS[state] || []
    part.material = state && warm.emissive?.getHex() ? glass : state && warm.isMeshBasicMaterial ? wick : warm
  }
}
export const coldLamp = () => oneDraw(makeLantern(), 'lantern')
// The kinds that come against you stand a head over your friends.
const FOE = ['prybar', 'visor', 'thrower', 'stripped', 'snuffer', 'line']

// The camera's exposure, so that skin and cloth can have their own limits after it: skin is never white.
const film = { value: 2 }
/** 1 at night. The sunrise on the deck (close-up.js) sets 0: there faces take the sun as it comes. */
export const nightLook = { value: 1 }

// Cloth and skin take the flash the way dark wool does, so a burst shows folds and faces instead of white paper.
function street(material) {
  if (material.userData.crew) return
  material.userData.crew = true
  const before = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    retroShader(shader, '0.0')
    shader.uniforms.coalAt = { value: coals }
    shader.uniforms.coldAt = { value: coldLights }
    shader.uniforms.crewFilm = film
    shader.uniforms.crewNight = nightLook
    shader.uniforms.crewStand = stand
    // Only the shared cast's skin, hair and cloth shaders say which pixel is what.
    const has = (name, or) => shader.fragmentShader.includes('float ' + name) || shader.fragmentShader.includes(', ' + name + ' = ') ? name : or
    const skin = has('kitSkin', '0.'), hair = has('kitHair', '0.'), eye = has('kitEye', '0.')
    // Cloth over skin, where a mesh says so (`coat`, below): x coat, y scarf, z stockings and boots.
    // (no aDye on a mesh reads as black: Pia's navy coat and red scarf; a foe's coat has its own colour and dull wool)
    shader.vertexShader = 'attribute vec3 aCoat, aDye;\nvarying vec3 vCoat, vDye;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoat = aCoat; vDye = aDye;')
    // A lamp held beside a face or hung over it lit the whole head past its limit: a flat glowing orange ball. One lamp
    // is never more on a person than a good key light, so the side turned to it and the side turned away stay apart.
    const key = 'getPointLightInfo( pointLight, geometryPosition, directLight );'
    shader.fragmentShader = `uniform vec4 coalAt[6], coldAt[4];
uniform float crewFilm, crewNight, crewStand;
varying vec3 vCoat, vDye;
void crewKey( inout vec3 light ) {
  float m = max( light.r, max( light.g, light.b ) ), knee = .5;
  if ( crewNight > .5 && m > knee ) light *= ( knee + ( m - knee ) / ( 1. + ( m - knee ) / ( 1.3 - knee ) ) ) / m;
}
` + shader.fragmentShader
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin)
      .replaceAll(key, key + ' crewKey( directLight.color );')
      .replace('#include <lights_physical_fragment>', `
      if (vCoat.x + vCoat.y + vCoat.z > .5) {
        float fold = .7 + .6 * sqrt(clamp(dot(diffuseColor.rgb, vec3(.3, .6, .1)), 0., 1.));
        ${skin === '0.' ? '' : 'fold *= .65 + .7 * texture2D(kitDetail, vMapUv * 26.).b; kitSkin = 0.; // felted wool'}
        bool dyed = vDye.r > 0.;
        diffuseColor.rgb = fold * (vCoat.y > .35 ? (dyed ? vec3(.07, .058, .045) : vec3(.2, .022, .018)) : vCoat.z > vCoat.x ? vec3(.016, .013, .012) : dyed ? vDye : vec3(.018, .048, .092));
        roughnessFactor = .93;
      }
      #include <lights_physical_fragment>`)
      // Little light from everywhere, and what there is has the night's colour: the side away from a flame falls into it.
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n      reflectedLight.indirectDiffuse *= mix(vec3(1.), vec3(.45, .55, .8), crewNight);')
      // A soft top on the light that lands on them, not on the colour that comes back: under a strong lamp skin, cloth
      // and hair stay apart instead of all being pressed to one brightness. Then the place's own sky on one edge, so
      // a dark figure stands off a dark street with no outline.
      .replace('#include <opaque_fragment>', `
      {
        float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) * crewFilm;
        if (crewNight > .5) { // eyes too: left out, their whites shone like lamps
          float soft = max(${skin}, ${eye});
          float lit = peak / max(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), .08);
          float knee = mix(.5, .4, soft), top = mix(1.3, 1., soft);
          if (lit > knee) {
            float kept = (knee + (lit - knee) / (1. + (lit - knee) / (top - knee))) / lit;
            outgoingLight *= kept;
            peak *= kept;
          }
          // and pale things are never chalk
          knee = mix(.3, .2, soft);
          top = mix(.55, .38, soft);
          if (peak > knee) outgoingLight *= (knee + (peak - knee) / (1. + (peak - knee) / (top - knee))) / peak;
        }
        #ifdef USE_FOG
        vec3 rimN = inverseTransformDirection(normal, viewMatrix);
        float rimEdge = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
        outgoingLight += rimEdge * smoothstep(-.25, .75, dot(rimN, vec3(-.6, .7, .2))) * (1. - ${hair}) * (fogColor * 1.3 + vec3(.008, .014, .028));
        #endif
        // In the dark places they stand in a light: a floor under what would be black, shaped by the side turned up
        // and toward you, and a warm edge on the other side from the sky's. What a lamp already lights is left alone.
        if (crewStand > 0.) {
          float shown = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) * crewFilm;
          float shape = clamp(dot(normal, normalize(vec3(.3, .55, .75))), 0., 1.);
          float warmEdge = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.5) * smoothstep(-.3, .7, dot(normal, vec3(.8, .5, .1)));
          vec3 floorLight = (min(diffuseColor.rgb, vec3(.06)) * .7 + vec3(.01, .0085, .0075)) // never more for pale cloth: not chalk
             * (.3 + .7 * shape) * (1. - smoothstep(0., .2, shown));
          outgoingLight += crewStand * (floorLight + warmEdge * vec3(.24, .15, .08)) / crewFilm;
        }
      }
      #include <opaque_fragment>`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        vec3 coalN = inverseTransformDirection(normal, viewMatrix);
        for (int i = 0; i < 6; i++) {
          vec3 to = coalAt[i].xyz - vRetroPos;
          float d2 = dot(to, to);
          float facing = clamp(dot(coalN, to * inversesqrt(d2 + 1e-4)) * 1.05 - .05, 0., 1.);
          // near things only: face, chest and fingers. Legs and boots stay in the night.
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., .6, .32) * (coalAt[i].w * facing / (d2 + .05)) * smoothstep(.75, .25, d2);
        }
        for (int i = 0; i < 4; i++) {
          vec3 to = coldAt[i].xyz - vRetroPos;
          float d2 = dot(to, to);
          float facing = clamp(dot(coalN, to * inversesqrt(d2 + 1e-4)) * .8 + .2, 0., 1.);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(.4, .66, 1.) * (coldAt[i].w * facing / (d2 + .1)) * smoothstep(1.7, .5, d2);
        }
        // No lamp paints a person orange: what lands on them is never redder than candlelight looks to an eye that
        // is used to it, so a red scarf, a blue coat and dark hair stay themselves beside any flame. Skin is warm
        // already and takes it paler still, and so does the wet shine on it, which is the lamp's own colour.
        vec3 warm = mix(vec3(1., .6, .36), vec3(1., .74, .54), ${skin});
        const vec3 LUMA = vec3(.21, .72, .07);
        vec3 onThem = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(.004));
        vec3 soft = mix(onThem, max(onThem, onThem.r * warm), crewNight);
        reflectedLight.directDiffuse = soft * (dot(onThem, LUMA) / max(dot(soft, LUMA), 1e-5)) * diffuseColor.rgb;
        vec3 shine = reflectedLight.directSpecular;
        soft = mix(shine, max(shine, shine.r * warm), crewNight);
        reflectedLight.directSpecular = soft * (dot(shine, LUMA) / max(dot(soft, LUMA), 1e-5));
      }`)
  }
  material.customProgramCacheKey = () => key + '|crew'
  // The street's lamps are baked, not lights: without this a person is a black hole beside a lit wall.
  if (mapId === 'ridge') lampLit(material, { grime: false })
}

// Pia's body is a grown woman's in a bare-shouldered dress of nearly her skin's colour. She is a child out on a cold
// night: everything but head and hands gets a long coat, a scarf at the neck and dark stockings, a finger proud of the
// body so that it hangs like cloth. Marked once on the shared geometry, by which bone each point follows.
// A jacket in their own colour (over their own trousers and shoes) for those who come against you in too little for
// the night. The constable's is near his own coat's black: it only hides the tie.
const COATS = { teo: [.062, .043, .022], oda: [.058, .026, .042], crew_4: [.07, .036, .018], company_3: [.012, .011, .01], townsfolk_6: [.095, .03, .016] }
// `long`: down over the legs too, for the one in a short dress.
function coat(person, dye, long = !dye) {
  for (const { geometry, skeleton, bindMatrix, material } of person.meshes) {
    if (!/^(body|head)$/.test(material.name) || geometry.attributes.aCoat) continue // never the hair, eyes or teeth
    const { position, normal, skinIndex, skinWeight } = geometry.attributes
    const units = new THREE.Vector3().setFromMatrixColumn(new THREE.Matrix4().multiplyMatrices(skeleton.bones[0].matrixWorld, skeleton.boneInverses[0]).multiply(bindMatrix), 0).length()
    const part = skeleton.bones.map(({ name }) => /Neck/.test(name) ? 1 : !long && /Thigh|Calf|Foot|Toe/.test(name) ? -1 : /Calf|Foot|Toe/.test(name) ? 2 : /Pelvis|Spine|Thigh|Clavicle|UpperArm|Fore/.test(name) ? 0 : -1)
    const cloth = new Float32Array(position.count * 3), at = new Float32Array(position.count * 3)
    for (let i = 0; i < position.count; i++) {
      for (let k = 0; k < 4; k++) {
        const p = part[skinIndex.getComponent(i, k)]
        if (p >= 0) cloth[i * 3 + p] += skinWeight.getComponent(i, k)
      }
      const [x, y, z] = cloth.subarray(i * 3, i * 3 + 3), out = (x * .012 + y * .014 + z * .003) / units
      at.set([position.getX(i) + normal.getX(i) * out, position.getY(i) + normal.getY(i) * out, position.getZ(i) + normal.getZ(i) * out], i * 3)
    }
    geometry.setAttribute('aCoat', new THREE.BufferAttribute(cloth, 3))
    if (dye) geometry.setAttribute('aDye', new THREE.BufferAttribute(new Float32Array(Array.from({ length: position.count }, () => dye).flat()), 3))
    geometry.setAttribute('position', new THREE.BufferAttribute(at, 3))
  }
}

// Pia wears her own long coat over a face another of the cast also has: her own cut of the same meshes, so that
// the other keeps their jacket. (The points and their movement are shared; only what `coat` writes is hers.)
const cut = new Map()
export function coatPia(person) {
  for (const mesh of person.meshes) {
    const whole = mesh.geometry
    let hers = cut.get(whole)
    if (!hers) {
      hers = new THREE.BufferGeometry()
      const { index, morphAttributes, morphTargetsRelative, groups, boundingBox, boundingSphere } = whole
      Object.assign(hers, { index, morphAttributes, morphTargetsRelative, groups, boundingBox, boundingSphere })
      Object.assign(hers.attributes, whole.attributes)
      cut.set(whole, hers)
      cut.set(hers, hers)
    }
    mesh.geometry = hers
  }
  coat(person)
}

let loading = null, loaded = false
// Loaded on first use: the kit needs the page's own three, and the tests have no page.
let kit = null
export function loadBodies() {
  if (typeof document === 'undefined') return Promise.resolve()
  return loading ??= import('../../../kit/people/people.js').then(async module => {
    kit = module
    await kit.preload(CAST, { lod: 'near' })
    kit.setWet(.7)
    for (const name of CAST) {
      const p = kit.createPerson(name)
      for (const mesh of p.meshes) for (const m of [mesh.material].flat()) street(m)
      // hers first: it is cut from the mesh before anyone's jacket is written on it
      if (name === looks.child.who) {
        const pia = kit.createPerson(name)
        coatPia(pia)
        pia.dispose()
      }
      if (COATS[name]) coat(p, COATS[name], name === 'townsfolk_6')
      p.dispose()
    }
    loaded = true
  }, error => { loading = null; console.warn('people', error.message) })
}

const carried = {
  lamp: () => ({ bone: 'pelvis', at: [.2, -.02, .15], object: group(makeLantern()), size: .62 }),
  rope: () => ({ bone: 'spine_02', at: [.01, .04, .16], tilt: .68, object: group(...[0, 1, 2, 3, 4, 5].map(i =>
    mesh(new THREE.TorusGeometry(.19, .0105, 6, 40).scale(.56 + i % 3 * .035, 1.28 - i % 2 * .03, 1), hemp, (i % 3 - 1) * .014, (i % 2) * .012, (i % 4) * .006))) }),
  crate: () => ({ bone: 'pelvis', at: [.29, .12, .07], object: group(mesh(new THREE.BoxGeometry(.24, .25, .34), wood),
    ...[-.09, .09].map(y => mesh(new THREE.BoxGeometry(.255, .035, .355), rust, 0, y, 0))) }),
  blanket: () => ({ bone: 'spine_03', at: [.13, .05, .03], object: group(mesh(new THREE.BoxGeometry(.17, .06, .32), blankets[0], 0, .06, .02),
    mesh(new THREE.BoxGeometry(.175, .4, .05), blankets[0], .005, -.13, .165), mesh(new THREE.BoxGeometry(.182, .05, .058), blankets[1], .005, -.27, .165),
    mesh(new THREE.BoxGeometry(.175, .34, .05), blankets[0], .005, -.11, -.13)) })
}
const loads = ['rope', 'crate', 'blanket', 'lamp', null]

const merged = new Map()
function oneDraw(tool, key) {
  const lots = new Map()
  tool.updateMatrixWorld(true)
  tool.traverse(node => { if (node.isMesh && !node.name && !node.children.length && !Array.isArray(node.material) && !node.material.transparent) lots.set(node.material, [...lots.get(node.material) || [], node]) })
  const back = tool.matrixWorld.clone().invert()
  let n = 0
  for (const [material, list] of lots) {
    const id = `tool ${key} ${n++}`
    if (list.length < 2) continue
    if (!merged.has(id)) merged.set(id, mergeGeometries(list.map(node => node.geometry.clone().applyMatrix4(back.clone().multiply(node.matrixWorld)))))
    const whole = new THREE.Mesh(merged.get(id), material)
    whole.castShadow = list.some(node => node.castShadow)
    whole.receiveShadow = list.some(node => node.receiveShadow)
    tool.add(whole)
    for (const node of list) node.removeFromParent()
  }
  return tool
}

const v = () => new THREE.Vector3()
const from = v(), to = v(), want = v(), local = v()
const q = new THREE.Quaternion(), world = new THREE.Quaternion(), parent = new THREE.Quaternion(), turn = new THREE.Quaternion()
const UP = v().set(0, 1, 0), SIDE = v().set(1, 0, 0)
// How far each kind tips into its stride (radians); .38 unless said.
const LEAN = { stripped: .52, visor: .24, snuffer: .26, thrower: .3 }
const dealt = {}
/** Who stands in the street now, and when each was last dealt. @type {Record<string, { here: number, last: number }>} */
const about = {}
// Pia's face is hers: as if already in the street, so it is dealt to another only when nobody else is left.
about[looks.child.who] = { here: 1, last: 0 }
let deals = 0
// The two constables wear one uniform: together they read as twins, so they count as one.
const present = who => about[String(who).replace(/^company_\d$/, 'company')] ??= { here: 0, last: 0 }
/** Whoever is not in the street: among equals a plain face before a story one, this kind's own before another's,
 *  and then the one longest away. */
function deal1(pool) {
  const rank = who => [present(who).here, STORY.includes(who) ? 1 : 0, pool.includes(who) ? 0 : 1, present(who).last]
  return [...new Set([...pool, ...GENERIC, ...STORY])].reduce((a, b) => {
    const x = rank(a), y = rank(b), i = x.findIndex((n, k) => n !== y[k])
    return i >= 0 && y[i] < x[i] ? b : a
  })
}
const enters = who => { present(who).here++; present(who).last = ++deals; return who }

// Outside code finds joints by these names.
const ALIAS = { hand_l: 'L Hand', hand_r: 'R Hand', spine_01: 'Spine1', spine_02: 'Spine2', neck_01: 'Neck' }
// Kneeling on one knee, left foot planted: [thigh, shin] per side.
const KNEEL = { L: [[.14, -.12, 1], [.02, -1, .04]], R: [[-.3, -.94, .16], [.04, -.04, -1]] }

// `roam` is a member of the night crew, dealt what comes next. Anyone else is a person the story names: always
// the same person, and a face that turns to the player when they are close.
const DEALS = { visor: 4, stripped: 9, prybar: 24, thrower: 9, torch: 19 }
// `as` names the cast member outright (the first foe of a place, crew.js).
export function createBody(kind, look = looks[kind] || looks.prybar, roam = false, as = '') {
  const story = !roam
  // 'tarpline' is the crew's three under one sheet; 'line' alone is one of them (the story's Marek).
  if (kind === 'tarpline') return loaded ? tarpLine() : standLine()
  const deal = look.crew ? (look.deal ?? (roam ? (dealt[kind] = (dealt[kind] ?? -1) + 1) : DEALS[kind] ?? 4)) : -1
  const tool = look.tool ? deal >= 0 ? oneDraw(tools[look.tool](), look.tool) : tools[look.tool]() : null
  const who = enters(as || (roam && deal >= 0 && look.deal === undefined ? deal1(look.pool || []) : look.who))
  if (!loaded) return standIn(kind, tool, who)
  // Where in the stride this one starts, so two who set off together are never in step.
  const beat = deals * .618 % 1
  dressWorn()
  const person = kit.createPerson(who)
  if (look === looks.child) coatPia(person)
  const root = person.root, model = person.model
  root.name = 'crew ' + kind
  if (tool) root.add(tool)
  const foe = roam && FOE.includes(kind)
  const scale = Math.min(1.18, (look.scale || 1) * (deal < 0 ? 1 : sizes[deal % 5]) * (foe ? 1.1 : 1))
  root.scale.setScalar(scale)
  root.updateMatrixWorld(true)
  const bone = name => person.bones['Bip01 ' + name]
  for (const [alias, name] of Object.entries(ALIAS)) if (bone(name)) bone(name).name = alias
  const fingers = side => [0, 1, 2, 3, 4].map(f => [bone(`${side} Finger${f}`), bone(`${side} Finger${f}1`), bone(`${side} Finger${f}2`)])
  const hands = { L: fingers('L'), R: fingers('R') }
  const made = [], morphs = []
  for (const mesh of person.meshes) {
    const name = mesh.name + ' ' + (mesh.parent?.name ?? '')
    // crew_2's knit cap draws as a burst white bag on this build of the kit: he goes bareheaded.
    // Whoever comes against you wears no constable's cap: a long coat and a bare head, cold like the rest.
    if (HIDDEN.test(name) || who === 'crew_2' && /knit/i.test(name) || foe && [mesh.material].flat()[0].name === 'cap') mesh.visible = false
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.castShadow = !/hair|lash/i.test(name)
    if (mesh.morphTargetDictionary) morphs.push(mesh)
  }

  // ---- things worn, placed from the head and handed to their bone
  const keep = object => object?.traverse(n => { if (n.isMesh) made.push(n.geometry) })
  if (tool && tool.name !== 'Lantern') keep(tool)
  const wear = (object, onto, x, y, z) => {
    keep(object)
    onto.getWorldPosition(object.position)
    object.position.x += x * scale; object.position.y += y * scale; object.position.z += z * scale
    object.scale.multiplyScalar(scale)
    root.worldToLocal(object.position)
    object.scale.divideScalar(scale)
    root.add(object)
    object.updateMatrixWorld(true)
    onto.attach(object)
  }
  // Down while they are coming at you; the light knocks it up and there is a face under it.
  let visor = null
  if (look.mask && roam) {
    const mask = weldingMask()
    mask.userData.mask = true
    visor = mask.getObjectByName('visor')
    wear(mask, bone('Head'), 0, .085, .012)
  }
  // Without his constable's cap the crown is bare: a wool one, tipped back off his eyes. Dead matt: in the straps'
  // brown leather it took a lamp like a lit ball and read as a glowing orange head.
  if (foe && who === 'company_4') wear(mesh(new THREE.SphereGeometry(.099, 24, 10, 0, Math.PI * 2, 0, Math.PI * .56).scale(1, .95, 1.14).rotateX(-.3), wool), bone('Head'), 0, .112, .002)
  // The one Osei takes off.
  if (look.mask && story) {
    const hat = helmet(.092)
    hat.name = 'helmet'
    wear(hat, bone('Head'), 0, .135, .012)
  }
  if (look.team) {
    const ring = mesh(new THREE.CylinderGeometry(.062, .058, .07, 18, 1, true), teams[look.team])
    ring.material.side = THREE.DoubleSide
    keep(ring)
    const a = bone('L UpperArm'), b = bone('L Forearm')
    a.getWorldPosition(from); b.getWorldPosition(to)
    ring.position.copy(from).lerp(to, .5)
    ring.quaternion.setFromUnitVectors(UP, want.copy(to).sub(from).normalize())
    root.worldToLocal(ring.position)
    root.add(ring)
    ring.updateMatrixWorld(true)
    a.attach(ring)
  }
  if (deal >= 0 && !look.team) {
    // One narrow band on one sleeve for some: enough to catch a burst, not a uniform.
    if (!look.bare && deal % 2 === 0) {
      bone('L Forearm').getWorldPosition(from)
      bone('L Hand').getWorldPosition(to)
      const ring = mesh(new THREE.CylinderGeometry(.052, .047, .032, 18, 1, true), band)
      keep(ring)
      ring.quaternion.setFromUnitVectors(UP, want.copy(to).sub(from).normalize())
      ring.position.copy(from).lerp(to, .58)
      root.worldToLocal(ring.position)
      root.add(ring)
      ring.updateMatrixWorld(true)
      bone('L Forearm').attach(ring)
    }
    let kindOf = look.load !== undefined ? look.load : loads[deal % loads.length]
    // One lamp is enough for someone already holding theirs, and whoever comes against you carries no warm one.
    if (kindOf === 'lamp' && (foe || look.tool === 'lantern')) kindOf = 'blanket'
    const load = kindOf && carried[kindOf]()
    if (load) {
      load.object.rotation.z = load.tilt || 0
      load.object.scale.setScalar(load.size || 1)
      const onto = bone({ pelvis: 'Pelvis', spine_02: 'Spine1', spine_03: 'Spine2' }[load.bone])
      if (kindOf === 'lamp') {
        onto.getWorldPosition(from)
        from.x += load.at[0] * scale; from.y += load.at[1] * scale; from.z += load.at[2] * scale
        load.object.position.copy(root.worldToLocal(from))
        root.add(load.object)
        load.object.updateMatrixWorld(true)
        onto.attach(load.object)
      } else wear(load.object, onto, ...load.at)
    }
  }
  if (look.held) {
    // In the hands, wherever the cupped pose puts them.
    const held = look.held()
    held.traverse(n => { if (n.isMesh) n.castShadow = false })
    held.name = 'held'
    keep(held)
    root.add(held)
  }
  if (look.head) bone('Head').scale.multiplyScalar(look.head)
  // A child from a small woman: legs and arms shorter, shoulders narrower. Bones below inherit it.
  if (look.short) for (const side of 'LR') for (const part of ['Thigh', 'Clavicle']) bone(side + ' ' + part)?.scale.multiplyScalar(look.short)
  const contact = contactMesh()
  made.push(contact.geometry)
  root.add(contact)
  const joint = name => bone(name) || root.getObjectByName(name)

  // The soles, the knees and the seat: how far the lowest of them is above the ground (body space, metres at scale 1).
  /** @type {[string, number][]} */
  const REST = [['L Calf', .065], ['R Calf', .065], ['L Foot', .085], ['R Foot', .085], ['L Toe0', .02], ['R Toe0', .02], ['Pelvis', .13]]
  const low = () => Math.min(...REST.map(([name, thick]) => joint(name) ? root.worldToLocal(at(joint(name), from)).y - thick : Infinity))
  function press() {
    const position = contact.geometry.attributes.position, colour = contact.geometry.attributes.color
    CONTACT.forEach(([name, wide, long, dark, high], i) => {
      const b = joint(name)
      if (!b) return
      root.worldToLocal(at(b, from))
      // A foot's pool sits under the middle of the sole, between ankle and toe.
      if (name.endsWith('Foot')) from.lerp(root.worldToLocal(at(joint(name.replace('Foot', 'Toe0')), to)), .5)
      const near = 1 - THREE.MathUtils.smoothstep(from.y, high * .3, high)
      const spread = 1 + Math.max(0, from.y) * .7
      const x = wide * spread, z = long * spread
      ;[[-x, -z], [x, -z], [x, z], [-x, z]].forEach(([dx, dz], k) => {
        position.setXYZ(i * 4 + k, from.x + dx, .012 + i * .0006, from.z + dz)
        colour.setXYZW(i * 4 + k, 0, 0, 0, dark * (name === 'Pelvis' ? .6 + .4 * near : near))
      })
    })
    position.needsUpdate = colour.needsUpdate = true
  }

  // The camera that draws them: eyes find it, and far-off bodies move every other frame.
  const seen = v()
  let camera = null, odd = false, owed = 0
  const face = person.meshes.find(m => m.morphTargetDictionary) || person.meshes[0]
  face.onBeforeRender = (r, _s, cam) => { film.value = r.toneMappingExposure; if (cam.name !== 'Deck reflection') { camera = cam; cam.getWorldPosition(seen) } }

  // Turn a bone so that it points at its child along `dir` (body space), by weight w.
  function point(b, c, dir, w) {
    if (!b || !c || w <= 0) return
    b.updateWorldMatrix(true, false)
    c.updateWorldMatrix(false, false)
    from.setFromMatrixPosition(b.matrixWorld)
    to.setFromMatrixPosition(c.matrixWorld).sub(from).normalize()
    want.fromArray(dir).normalize().applyQuaternion(root.getWorldQuaternion(world))
    turn.setFromUnitVectors(to, want)
    b.getWorldQuaternion(q).premultiply(turn)
    b.parent.getWorldQuaternion(parent).invert()
    b.quaternion.slerp(q.premultiply(parent), Math.min(1, w))
  }
  const at = (b, out) => { b.updateWorldMatrix(true, false); return out.setFromMatrixPosition(b.matrixWorld) }
  // Two bones: the wrist to a point given in body space from `origin`, the elbow bent out and down.
  const shoulder = v(), goal = v(), bend = v(), elbow = v(), pole = v()
  function reach(side, origin, x, y, z, w, out = .7, down = -.7, ahead = .1) {
    const upper = bone(side + ' UpperArm'), fore = bone(side + ' Forearm'), hand = bone(side + ' Hand')
    at(upper, shoulder)
    const a = at(fore, elbow).distanceTo(shoulder), b = at(hand, goal).distanceTo(elbow)
    root.getWorldQuaternion(world)
    at(origin, goal).add(bend.set(x, y, z).multiplyScalar(scale).applyQuaternion(world))
    goal.sub(shoulder)
    const d = Math.min(goal.length(), (a + b) * .99)
    goal.normalize()
    pole.set(side === 'L' ? out : -out, down, ahead).applyQuaternion(world)
    pole.addScaledVector(goal, -pole.dot(goal)).normalize()
    const near = (a * a - b * b + d * d) / (2 * d)
    elbow.copy(goal).multiplyScalar(near).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - near * near)))
    const back = world.clone().invert()
    bend.copy(goal).multiplyScalar(d).sub(elbow).applyQuaternion(back)
    const lower = bend.toArray()
    point(upper, fore, elbow.applyQuaternion(back).toArray(), w)
    point(fore, hand, lower, w)
  }
  // Turn a bone about a world axis. (Object3D.rotateOnWorldAxis assumes an unturned parent.)
  const spun = new THREE.Quaternion(), frame = new THREE.Quaternion()
  function spin(b, about, angle) {
    b.parent.getWorldQuaternion(frame)
    spun.setFromAxisAngle(about, angle).multiply(frame)
    b.quaternion.premultiply(frame.invert().multiply(spun))
  }
  const along = v(), across = v(), palm = v(), axis = v()
  // The way the fingers point and the way the palm faces, measured from the bones.
  function palmOf(side) {
    const f = hands[side]
    at(f[2][0], along).sub(at(bone(side + ' Hand'), from)).normalize()
    at(f[1][0], across).sub(at(f[4][0], from))
    palm.crossVectors(across, along).multiplyScalar(side === 'R' ? 1 : -1).normalize()
  }
  function curl(side, amount) {
    palmOf(side)
    axis.crossVectors(along, palm).normalize()
    for (let f = 1; f < 5; f++) for (let j = 0; j < 3; j++) {
      const b = hands[side][f][j]
      b.updateWorldMatrix(true, false)
      spin(b, axis, amount * (j === 2 ? .7 : 1))
    }
  }

  // Eyes, lids and mouth. A caller can set body.expression = { look (world point), blink 0..1, brow -1..1, mouth 0..1 }.
  const expression = {}
  let felt = '', gait = '', reeling = false, stagger = 0
  function mood(name) { if (name !== felt) person.feel(felt = name, 1, .25) }
  function morph(part, value) {
    for (const m of morphs) for (const [name, i] of Object.entries(m.morphTargetDictionary)) {
      if (name.includes(part)) m.morphTargetInfluences[i] = Math.max(m.morphTargetInfluences[i], value)
    }
  }

  // In a hurry: arms bent at the elbow and pumping against the legs, the trunk tipped forward and turning with
  // each step. The beat is read off the feet, so it holds with any captured walk at any speed.
  let hurried = 0
  const sideways = v()
  function hurry(h) {
    const ahead = name => root.worldToLocal(at(bone(name), from)).z
    // 1: the left foot is out in front, -1: the right.
    const step = THREE.MathUtils.clamp((ahead('L Foot') - ahead('R Foot')) / .55, -1, 1)
    sideways.set(1, 0, 0).applyQuaternion(root.getWorldQuaternion(world))
    const lean = h * ((LEAN[kind] ?? .38) + .06 * Math.abs(step))
    spin(bone('Spine1'), sideways, lean * .55)
    spin(bone('Spine2'), sideways, lean * .45)
    spin(bone('Spine2'), UP, .17 * step * h)
    // The head stays on where they are going.
    spin(bone('Neck'), sideways, -lean * .6)
    spin(bone('Neck'), UP, -.13 * step * h)
    for (const [side, sign] of /** @type {[string, number][]} */ ([['L', 1], ['R', -1]])) {
      // 1: this arm is forward, with the other side's leg.
      const forward = -sign * step
      const upper = bone(side + ' UpperArm'), fore = bone(side + ' Forearm')
      // Both hands on the sledge: the grip stays and rides the step.
      if (look.tool === 'hammer') spin(upper, sideways, (.07 - .14 * Math.abs(step)) * h)
      // A pole or a lamp is carried steady, only nudged by the step.
      else if (side === 'R' && look.tool === 'snuffer') spin(upper, sideways, -.2 * forward * h)
      // A foe's cold lamp is held out before them, steady, where it can be seen: in the left hand, or a thrower's
      // own in the right.
      else if (foe && side === (look.tool === 'lantern' ? 'R' : 'L')) {
        point(upper, fore, [sign * .42, -.78, .46 + .08 * forward], h)
        point(fore, bone(side + ' Hand'), [0, .3, .95], h)
        curl(side, .9 * h)
      }
      else if (side === 'R' && look.tool === 'lantern') spin(upper, sideways, -.2 * forward * h)
      else {
        const a = -.1 + .7 * forward, b = a + 1.4 + .3 * forward
        point(upper, fore, [sign * .25, -Math.cos(a), Math.sin(a)], h)
        point(fore, bone(side + ' Hand'), [-sign * .22 * Math.max(0, forward), -Math.cos(b), Math.sin(b)], h)
        if (!tool || side === 'L') curl(side, .7 * h)
      }
    }
    // What the right hand carries swings with it (holdTool).
    body.swing = h * step * (look.tool === 'hammer' ? 0 : look.tool === 'snuffer' || look.tool === 'lantern' ? .2 : .45)
  }

  // pose: { speed, hurry, drop (metres), spine, head, armR:[upper,lower], armL, legs:[thigh,calf], wR, wL, body, hands, fist }
  function apply(pose, dt) {
    // Past fifteen metres nobody can tell that the bones move every other frame.
    if (camera && roam && (odd = !odd) && seen.distanceTo(root.position) > 15) { owed += dt; return }
    dt += owed
    owed = 0
    hurried += ((pose.hurry ? 1 : 0) - hurried) * Math.min(1, dt * 7)
    if (hurried < .01) hurried = body.swing = 0
    // A stoop that was posed for standing gives way to the lean of the stride.
    const drop = (pose.drop || 0) * (1 - hurried), speed = pose.speed || 0
    // Walking and running are captured; the clip keeps step with how fast the game moves them.
    // The captured run is made for 3 m/s: any slower and it floats or slides, so below 2.4 they stride out instead.
    const next = drop > .3 ? 'idle' : speed > 2.4 ? 'run' : speed > 1.35 ? 'walk_fast' : speed > .15 ? (look.slow || speed < .95 ? 'walk_slow' : 'walk') : 'idle'
    stagger -= dt
    if (next !== gait && stagger <= 0) person.play(gait = next, { fade: .25, at: beat * 1.1 })

    // The head turned hard aside is the arm going over the eyes (the arm itself is in the pose); then a stagger.
    const shielding = !!(pose.head && pose.head[0] < -.5 && drop < .3)
    // A hit the light did not finish is a flinch; one that did is real steps backwards (the kit's stagger).
    const jolted = !!(pose.recoil || pose.jolt)
    if (jolted && !reeling) {
      person.hit(want.set(0, 0, -1).applyQuaternion(root.quaternion), pose.recoil ? 1.3 : .7)
      if (pose.recoil) { stagger = .8; gait = '' }
    }
    reeling = jolted
    // Once it is up it is gone: pushed back it stood over their head as a lit slab. (Scale, not visibility, so
    // that its shader is still built with everyone else's.)
    if (visor) {
      visor.rotation.x = -1.95 * (pose.up || 0)
      for (const part of visor.parent.children) part.scale.setScalar((pose.up || 0) < .5 ? 1 : 0)
    }

    const e = expression
    mood(shielding ? 'fear' : (e.brow || 0) < -.3 ? 'anger' : (e.brow || 0) > .35 ? 'fear' : drop > .6 ? 'grief' : story ? 'warm' : 'neutral')
    const gaze = e.look ?? (camera && drop < .3 && seen.distanceTo(root.position) < 8 ? seen : null)
    person.look(gaze, shielding ? 0 : 1)

    model.position.y = 0
    person.update(dt, camera)
    if (e.blink) morph('EyeBlink', e.blink)
    if (e.mouth) morph('JawOpen', e.mouth)
    root.updateMatrixWorld(true)

    const weight = (pose.body || 0) * (1 - hurried)
    if (pose.spine) {
      point(bone('Spine1'), bone('Spine2'), pose.spine, weight)
      point(bone('Spine2'), bone('Neck'), pose.spine, weight)
    }
    if (pose.head && !shielding) point(bone('Neck'), bone('Head'), pose.head, weight)
    if (shielding) {
      // Turned away and chin down, behind the arm.
      const neck = bone('Neck')
      neck.updateWorldMatrix(true, false)
      spin(neck, UP, -.4)
      spin(neck, want.set(1, 0, 0).applyQuaternion(root.getWorldQuaternion(world)), .35)
    }
    // Anyone brought to the ground goes down on one knee.
    const sat = pose.way === 'sat', perch = pose.way === 'crate', knelt = sat || perch || (story && drop < .6) ? 0 : THREE.MathUtils.smoothstep(drop, .45, .8)
    // Legs follow the pose unless the captured walk is carrying them.
    if (pose.legs && !(speed > .5 && drop < .3)) for (const [side, x] of /** @type {[string, number][]} */ ([['L', 1], ['R', -1]])) {
      // Two bones for both legs, or four: left then right, for a stance with one foot back.
      const legs = /** @type {number[][]} */ (pose.legs), at0 = side === 'R' && legs.length > 2 ? 2 : 0
      const thigh = legs[at0], calf = legs[at0 + 1]
      const other = pose.way === 'left', onKnee = side === (other ? 'L' : 'R')
      const down = KNEEL[onKnee ? 'R' : 'L'].map(([a, b, c]) => [other ? -a : a, b, c])
      point(bone(side + ' Thigh'), bone(side + ' Calf'), [thigh[0] * x, thigh[1], thigh[2]].map((n, i) => n + (down[0][i] - n) * knelt), weight)
      point(bone(side + ' Calf'), bone(side + ' Foot'), [calf[0] * x, calf[1], calf[2]].map((n, i) => n + (down[1][i] - n) * knelt), weight)
      point(bone(side + ' Foot'), bone(side + ' Toe0'), [0, knelt && onKnee ? -1 : -.45, knelt && onKnee ? -.3 : 1], weight)
    }
    // The hips go where the legs can reach: a little for a crouch, to the knee for someone brought down.
    let sink = drop * scale
    const down = THREE.MathUtils.smoothstep(drop, .6, .84)
    if (down > 0) {
      const hips = root.worldToLocal(at(bone('Pelvis'), from)).y
      sink += ((hips - (sat ? .13 : perch ? .55 : .52)) * scale - sink) * down
    }
    model.position.y = -sink / scale
    // Whatever is lowest rests on the ground, in every way of coming down: nothing floats, no shin goes under it.
    if (look.short || drop > .05 || (pose.legs && speed <= .5)) {
      model.updateMatrixWorld(true)
      const gap = low()
      // Walking with a crouch they are only kept from going under: the stride keeps its lift.
      if (Number.isFinite(gap) && (gap < 0 || speed <= .5)) model.position.y -= gap
      model.updateMatrixWorld(true)
    }

    // Down on one knee they bow over what they hold.
    const holding = !!pose.hands && drop > .6
    if (holding) {
      spin(bone('Neck'), want.set(1, 0, 0).applyQuaternion(root.getWorldQuaternion(world)), .1)
      spin(bone('Head'), want.set(1, 0, 0).applyQuaternion(world), .06)
    }
    for (const [side, arm, w] of /** @type {[string, any, number][]} */ ([['R', pose.armR, pose.wR], ['L', pose.armL, pose.wL]])) {
      if (!arm) continue
      point(bone(side + ' UpperArm'), bone(side + ' Forearm'), arm[0], w)
      point(bone(side + ' Forearm'), bone(side + ' Hand'), arm[1], w)
    }
    // The forearm up across the face, the flat of the hand out against the light.
    if (shielding && pose.armL) {
      // The wrist past the far temple and the elbow up in front: the forearm itself is what covers the eyes.
      reach('L', bone('Head'), -.13, .1, .15, pose.wL ?? 1, .7, -.12, .75)
      point(bone('L Hand'), hands.L[2][0], [-.9, .1, -.4], pose.wL ?? 1)
    }
    if (hurried && !shielding && !pose.hands) hurry(hurried)
    if (pose.hands) {
      // Cupped, palms up, the fingers toward each other, so the two make one bowl.
      for (const [side, sign, w] of /** @type {[string, number, number][]} */ ([['R', 1, pose.wR ?? 1], ['L', -1, pose.wL ?? 1]])) {
        const hand = bone(side + ' Hand')
        // Kneeling, the two are held side by side below the face.
        if (drop > .6) reach(side, bone('Neck'), -sign * .1, -.27, .25, w)
        point(hand, hands[side][2][0], [(drop > .6 ? .4 : pose.hands[0]) * sign, pose.hands[1], drop > .6 ? .9 : pose.hands[2]], w)
        palmOf(side)
        want.set(-sign * .45, 1, 0).applyQuaternion(root.getWorldQuaternion(world))
        want.addScaledVector(along, -want.dot(along)).normalize()
        const angle = Math.atan2(local.copy(palm).cross(want).dot(along), palm.dot(want))
        hand.updateWorldMatrix(true, false)
        spin(hand, along, angle * Math.min(1, w))
        curl(side, .5)
      }
    } else {
      if (pose.fist) { curl('R', 1.15); curl('L', 1.15) }
      else if (tool && root.getObjectById(tool.id)) curl('R', 1.15)
    }

    press()
    // A sitter on a crate may have a coil in their lap as well.
    busy(pose.prop === 'mend' ? 'rope' : pose.prop)
    if (pose.way === 'crate' && drop > .3) seat()

    const held = root.getObjectByName('held')
    // Only when the arms are posed to hold it.
    // In either hand: Pia keeps her tin in the left one while the right points (ferry-pia.js).
    if (held) held.visible = Math.max(pose.wR || 0, pose.wL || 0) > .5
    if (held?.visible) {
      at(bone('R Hand'), from)
      at(bone('L Hand'), to)
      // Between both hands when they are together, else in the left one (the right holds a lamp).
      // (eased, so that it does not jump across as one hand leaves the other)
      const together = (pose.wR ?? 0) * (1 - THREE.MathUtils.smoothstep(from.distanceTo(to), .3, .45))
      root.worldToLocal(from.add(to).multiplyScalar(.5).lerp(to, 1 - together))
      held.position.set(from.x, from.y - .05 + .07 * together, from.z + .06)
    }
  }

  // The thing in hand or underfoot, made the first time it is wanted.
  const props = {}
  const made1 = name => { const prop = mesh(...PROPS[name]); root.add(prop); return prop }
  function seat() {
    const crate = props.crate ??= made1('crate')
    crate.visible = true
    root.worldToLocal(at(bone('Pelvis'), from))
    crate.position.set(from.x, 0, from.z - .03)
    crate.scale.y = THREE.MathUtils.clamp((from.y - .11) / .42, .6, 1.25)
  }
  function busy(name) {
    for (const key in props) props[key].visible = key === name
    if (!name) return
    const prop = props[name] ??= made1(name)
    prop.visible = true
    if (name === 'sack') prop.position.set(.02, 0, .52)
    else {
      root.worldToLocal(name === 'smoke' ? at(hands.R[1][2], from) : cup(from))
      if (name === 'paper') { from.y += .07; prop.rotation.x = -.45 }
      prop.position.copy(from)
    }
  }
  // They get up and go; the crate or the sack stays where it was.
  function leave() {
    const left = ['crate', 'sack'].map(key => props[key]).filter(prop => prop?.visible)
    for (const key of ['crate', 'sack']) delete props[key]
    return left
  }

  // Where two hands held together would carry something.
  function cup(out) {
    out.set(0, 0, 0)
    for (const side of ['L', 'R']) out.add(at(bone(side + ' Hand'), local)).add(at(hands[side][2][0], local))
    return out.multiplyScalar(.25)
  }
  const grip = (out, side) => at(hands[side.toUpperCase()][2][0], out)
  const hand = out => at(bone('R Hand'), out).lerp(at(hands.R[2][0], local), .8)
  const off = out => at(bone('L Hand'), out).lerp(at(hands.L[2][0], local), .8)
  const body = {
    group: root, person, who, whos: [who], tool, swing: 0, hand, off, cup, grip, apply, expression, fallback: false, leave, head: out => at(bone('Head'), out),
    fade(opacity) { root.visible = opacity > .4 },
    // Kit geometry and materials are shared and stay; only what was made for this body goes.
    dispose() { present(who).here--; person.dispose(); for (const geometry of made) geometry.dispose() }
  }
  return body
}

// Three neighbours under one wet tarpaulin: one body to the crew, three to the eye. Two hold its corners,
// each their own way; the third crouches underneath, keeping the lamp dry.
const bearers = [
  { who: 'teo', deal: 1, load: null, at: [-1.15, .1], turn: .55,
    pose: { drop: .06, fist: 1, yaw: .8, nod: .24, spine: [.08, .96, .26], head: [.2, .82, .52], legs: [[.1, -.97, .2], [.03, -.99, -.1]],
      armL: [[.25, -.3, .92], [.5, .62, .6]], armR: [[-.14, -.99, .04], [-.06, -.98, .18]] } },
  { who: 'crew_4', deal: 8, load: null, tool: 'lantern', at: [-.02, .1], turn: -.1,
    pose: { drop: .46, spine: [0, .9, .44], head: [0, .95, -.3], legs: [[.2, -.2, .96], [.03, -.99, -.14]],
      armR: [[-.28, -.72, .63], [.12, .2, .97]], armL: [[.34, -.74, .58], [-.45, -.1, .89]] } },
  { who: 'crew_3', deal: 2, load: 'rope', at: [1.12, .08], turn: -.55,
    pose: { drop: .02, fist: 1, yaw: -.8, nod: .24, spine: [-.08, .96, .26], head: [-.2, .82, .52], legs: [[.1, -.97, .2], [.03, -.99, -.1]],
      armR: [[-.3, .18, .93], [-.45, .76, .46]], armL: [[.14, -.99, .04], [.06, -.98, .18]] } }
]
function tarpLine() {
  const root = new THREE.Group()
  root.name = 'crew line'
  const three = bearers.map(one => {
    // Somebody already in the street does not also hold the sheet: the next who is not takes that corner.
    const who = deal1([one.who])
    const body = createBody('bearer', { who, crew: true, deal: one.deal, load: one.load, tool: one.tool }, true)
    body.group.position.set(one.at[0], 0, one.at[1])
    body.group.rotation.y = one.turn
    root.add(body.group)
    return body
  })
  const tarp = tarpaulin()
  root.add(tarp.group)
  const corners = [new THREE.Vector3(), new THREE.Vector3()]
  let clock = 0, fallen = 0
  return {
    group: root, tool: null, lamp: three[1].tool, fallback: false, cup: three[1].cup, whos: three.map(b => b.who),
    hand: out => root.localToWorld(out.set(0, 1.9, .5)),
    head: out => root.localToWorld(out.set(0, 1.62, .1)),
    expression: {},
    apply(pose, dt) {
      const down = (pose.drop || 0) > .1
      three.forEach((body, i) => {
        // Their own way of holding it, until the light gets them.
        const held = { speed: pose.speed, body: 1, wR: 1, wL: 1, ...bearers[i].pose }
        body.apply(down ? pose : held, dt * (1 + i * .13))
      })
      holdTool(three[1], [0, 1, 0])
      clock += dt
      fallen += ((down ? 1 : 0) - fallen) * Math.min(1, dt * 5)
      root.updateMatrixWorld(true)
      // The inner fist of each of the two, over the one between them.
      root.worldToLocal(three[0].grip(corners[0], 'l'))
      root.worldToLocal(three[2].grip(corners[1], 'r'))
      tarp.shape(corners[0], corners[1], fallen, clock)
    },
    fade(opacity) {
      three.forEach(b => b.fade(opacity))
      tarp.group.visible = opacity > .35
    },
    dispose() { three.forEach(b => b.dispose()); tarp.dispose() }
  }
}

// Before the cast has loaded, and in tests without a page: nothing to see, hands and head where a person's are.
function standLine() {
  const three = bearers.map(one => enters(deal1([one.who])))
  const one = standIn('tarpline', null, three[0])
  return Object.assign(one, { whos: three, dispose() { for (const who of three) present(who).here-- } })
}
function standIn(kind, tool, who) {
  const root = new THREE.Group()
  root.name = 'crew ' + kind
  if (tool) root.add(tool)
  return {
    group: root, tool, fallback: true, who, whos: [who], expression: {}, head: out => root.localToWorld(out.set(0, 1.6, 0)),
    hand: out => root.localToWorld(out.set(-.28, 1, .2)),
    off: out => root.localToWorld(out.set(.28, 1, .2)),
    apply(pose) {
      root.updateMatrixWorld(true)
      if (tool && (pose.wR ?? 0) > .5 && pose.armR[0][1] > .3) root.localToWorld(tool.position.set(0, 0, 0))
    },
    fade: opacity => { root.visible = opacity > .5 },
    dispose() { present(who).here-- }
  }
}

// Put the tool in the hand, pointing along `dir` (body space).
export function holdTool(body, dir, ease = 1) {
  if (!body.tool) return
  body.hand(local)
  body.group.worldToLocal(local)
  body.tool.position.copy(local)
  // Swung about the body's sideways axis with the arm that holds it, and then it may not lag behind.
  q.setFromUnitVectors(UP, want.fromArray(dir).normalize().applyAxisAngle(SIDE, -(body.swing || 0)))
  body.tool.quaternion.slerp(q, body.swing ? Math.max(ease, .7) : ease)
}


// ---- the other side in 5v5 ----
/** Same interface as the old operator: {group (faces -z), update(state, dt)}. */
export function createPlayerAvatar(team, id = 0) {
  const group = new THREE.Group()
  group.name = `Operator ${team}/${id}`
  let body = null, gait = '', fallen = false
  function build() {
    const who = team === 'a' ? ['teo', 'crew_3', 'crew_4'][id % 3] : ['striker_1', 'striker_2', 'striker_3'][id % 3]
    body = createBody('player', { who, team }, false)
    body.group.rotation.y = Math.PI
    group.add(body.group)
  }
  return {
    group,
    update(state, dt) {
      if (!body) { if (!loaded) return void loadBodies(); build() }
      const p = body.person
      if (!state.alive) {
        if (!fallen) { fallen = true; p.fall(want.set(Math.sin(group.rotation.y), 0, Math.cos(group.rotation.y))) }
        return p.update(dt)
      }
      if (fallen) { group.remove(body.group); body.dispose(); fallen = false; gait = ''; build(); return }
      const next = state.crouch ? 'crouch' : state.speed > 2.5 ? 'run' : state.speed > .2 ? 'walk' : 'idle'
      if (next !== gait) p.play(gait = next, { fade: .2 })
      p.update(dt)
    },
    dispose() { body?.dispose(); group.removeFromParent() }
  }
}

// ---- faces at arm's length, for the dawn ending ----
const CLOSE = { iri: 'mara', mum: 'ines' }
/** Iri and her mother. Same interface the ending has always used: {group, apply, head, lamp, dispose}. */
export async function createCloseUp(name) {
  const who = CLOSE[name]
  await loadBodies()
  await kit.preload([who], { lod: 'hero' })
  const p = kit.createPerson(who, { lod: 'hero' })
  for (const mesh of p.meshes) {
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    for (const m of [mesh.material].flat()) street(m)
  }
  let clip = '', mood = ''
  return {
    group: p.root,
    apply({ look = undefined, mouth = 0, mood: feeling = 'dawn', clip: asked = 'idle' } = {}, dt = 0) {
      const next = asked === 'rail' ? 'lean_rail' : 'idle'
      if (next !== clip) p.play(clip = next, { fade: .6 })
      const felt = { grief: 'grief', warm: 'warm', dawn: 'warm', hush: 'tired' }[feeling] || 'neutral'
      if (felt !== mood) p.feel(mood = felt, .7, 1)
      p.look(look ?? null)
      p.update(dt)
      if (mouth) for (const m of p.morphs) for (const [key, i] of Object.entries(m.morphTargetDictionary)) if (key.includes('JawOpen')) m.morphTargetInfluences[i] = mouth
    },
    head: out => p.bones['Bip01 Head'].getWorldPosition(out),
    lamp: _at => {},
    dispose: () => p.dispose()
  }
}
