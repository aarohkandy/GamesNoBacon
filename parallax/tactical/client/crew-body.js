// How a night-crew member looks: a kit human (public/models) or the old athlete rig if the file is bad,
// the tools they carry, and the poses the clips do not have. Directions are in body space: +x left, +z forward.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { retroShader } from './flash.js'
import { createAthlete } from './avatars.js'
import { makeLantern } from './lamps.js'
import { lampLit } from './blackout-light.js'
import { loadMotion, motionClips } from './crew-motion.js'
import { mapId } from '../shared/arena.js'

const steel = new THREE.MeshStandardMaterial({ color: 0x4a4e52, roughness: .36, metalness: .85 })
const rust = new THREE.MeshStandardMaterial({ color: 0x3a2318, roughness: .75, metalness: .4 })
const wood = new THREE.MeshStandardMaterial({ color: 0x4a2f1a, roughness: .7 })
const hide = new THREE.MeshStandardMaterial({ color: 0x2c1c11, roughness: .62, side: THREE.DoubleSide })
const maskShell = new THREE.MeshStandardMaterial({ color: 0x4a2a18, roughness: .42, metalness: .55, side: THREE.DoubleSide })
const nurseWool = new THREE.MeshStandardMaterial({ color: 0x485250, roughness: .92 })
const helmetShell = new THREE.MeshStandardMaterial({ color: 0x2b3236, roughness: .5, metalness: .6, side: THREE.DoubleSide })
const visorGlass = new THREE.MeshStandardMaterial({ color: 0x07120d, roughness: .04, metalness: .9 })
const canvasCloth = new THREE.MeshStandardMaterial({ color: 0x4a4330, roughness: .7, side: THREE.DoubleSide, normalMap: foldMap(), normalScale: new THREE.Vector2(.28, .28) })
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
    mesh(new THREE.CylinderGeometry(.022, .022, .5, 10), rust, 0, .16, 0),
    mesh(new THREE.CylinderGeometry(.033, .033, .07, 8), rust, 0, .43, 0)),
  lantern: makeLantern,
  // A long pole with a brass cup at the end, for putting lamps out.
  snuffer: () => group(
    mesh(new THREE.CylinderGeometry(.014, .019, 2.3, 8), wood, 0, .8, 0),
    mesh(new THREE.ConeGeometry(.075, .15, 14, 1, true), maskShell, 0, 2.02, 0),
    mesh(new THREE.CylinderGeometry(.02, .02, .1, 8), rust, 0, 1.92, 0)),
  bag: () => group(mesh(new THREE.BoxGeometry(.3, .2, .13), hide, 0, -.17, 0),
    mesh(new THREE.TorusGeometry(.08, .012, 6, 16, Math.PI), hide, 0, -.07, 0))
}

// Welding mask: a hinged curved shield with a dark window. Built around the head's centre.
function weldingMask() {
  const shell = new THREE.CylinderGeometry(.132, .108, .23, 24, 1, true, -1.3, 2.6)
  return group(
    mesh(shell, maskShell),
    mesh(new THREE.TorusGeometry(.13, .009, 6, 32, 2.6).rotateX(Math.PI / 2).rotateY(-.27), steel, 0, .112, 0),
    mesh(new THREE.SphereGeometry(.128, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .7, 1), maskShell, 0, .07, -.02),
    mesh(new THREE.BoxGeometry(.125, .07, .02), maskShell, 0, .03, .132),
    mesh(new THREE.BoxGeometry(.1, .048, .012), visorGlass, 0, .03, .142),
    ...[-1, 1].map(s => mesh(new THREE.CylinderGeometry(.022, .022, .018, 10).rotateZ(Math.PI / 2), steel, s * .132, .02, .02)))
}
// The one Osei takes off: a plain steel helmet with a rolled brim, over his wool cap.
function helmet(width) {
  return group(mesh(new THREE.SphereGeometry(width * 1.14, 28, 10, 0, Math.PI * 2, 0, Math.PI * .5).scale(1, .86, 1.1), helmetShell),
    mesh(new THREE.TorusGeometry(width * 1.17, .011, 8, 36).rotateX(Math.PI / 2).scale(1, 1, 1.1), helmetShell))
}
function apron() {
  const sheet = new THREE.CylinderGeometry(.2, .23, .74, 14, 1, true, -1.15, 2.3).scale(1, 1, .8)
  return group(mesh(sheet, hide, 0, -.22, 0), mesh(new THREE.BoxGeometry(.24, .2, .012), hide, 0, .23, .155),
    ...[-1, 1].map(s => mesh(new THREE.BoxGeometry(.03, .28, .012), hide, s * .1, .42, .13)))
}

// Worn or carried by one person, built around the bone that holds it.
const tinCup = () => group(
  mesh(new THREE.CylinderGeometry(.04, .034, .085, 18, 1, true), tin),
  mesh(new THREE.CircleGeometry(.034, 18).rotateX(-Math.PI / 2), tin, 0, -.041, 0),
  mesh(new THREE.TorusGeometry(.04, .004, 6, 24).rotateX(Math.PI / 2), tin, 0, .043, 0),
  mesh(new THREE.TorusGeometry(.024, .005, 6, 14, Math.PI * 1.3).rotateZ(-Math.PI * .65), tin, .048, 0, 0))
const clock = () => group(
  mesh(new THREE.BoxGeometry(.2, .15, .085), walnut),
  mesh(new THREE.CylinderGeometry(.1, .1, .086, 20, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), walnut, 0, .072, 0),
  mesh(new THREE.TorusGeometry(.062, .006, 6, 28), tin, 0, .045, .046),
  mesh(new THREE.CircleGeometry(.06, 28), dial, 0, .045, .0455),
  mesh(new THREE.BoxGeometry(.004, .045, .002), steel, 0, .064, .048),
  mesh(new THREE.BoxGeometry(.03, .004, .002), steel, .012, .045, .048),
  mesh(new THREE.BoxGeometry(.22, .018, .1), walnut, 0, -.083, 0))
// A knitted watch cap, pulled down: ribbed, with a turned-up band. The kit heads need one, their hair
// stops short of the crown.
const knit = [0x131920, 0x1e1d1b, 0x251611, 0x45150f].map(color => new THREE.MeshStandardMaterial({ color, roughness: .92 }))
function watchCap(width, depth, material) {
  const crown = new THREE.SphereGeometry(1, 40, 12, 0, Math.PI * 2, 0, Math.PI * .5)
  const p = crown.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rib = 1 + .022 * Math.sin(Math.atan2(z, x) * 20)
    // Low and uneven, the slack of the crown slumped to the back: wool, not a helmet.
    const slump = 1 + .08 * Math.sin(Math.atan2(z, x) * 3 + 1.3) * y
    p.setXYZ(i, x * width * rib, y * .082 * slump, (z - .16 * y * y) * depth * rib)
  }
  crown.computeVertexNormals()
  const band = new THREE.CylinderGeometry(1, 1.02, .034, 40, 1, true)
  const b = band.attributes.position
  for (let i = 0; i < b.count; i++) {
    const rib = 1.035 + .022 * Math.sin(Math.atan2(b.getZ(i), b.getX(i)) * 20)
    b.setXYZ(i, b.getX(i) * width * rib, b.getY(i) - .014, b.getZ(i) * depth * rib)
  }
  band.computeVertexNormals()
  return group(mesh(crown, material), mesh(band, material))
}
// The tarpaulin three of them hold over their heads: sagging, creased, patched.
const dripping = new THREE.LineBasicMaterial({ color: 0x9fb2c8, transparent: true, opacity: .55, depthWrite: false })
function tarpaulin() {
  const nu = 30, nv = 12, drops = 34
  const sheet = new THREE.PlaneGeometry(1, 1, nu, nv)
  const p = sheet.attributes.position
  const skin = mesh(sheet, canvasCloth)
  skin.frustumCulled = false
  const rain = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(drops * 6), 3))
  const drip = new THREE.LineSegments(rain, dripping)
  drip.frustumCulled = false
  const at = new THREE.Vector3()
  // u runs from fist to fist and on past both, v from the held edge back: a roof that sags between the
  // hands and hangs off them at the sides, creased outward from each grip.
  function point(a, b, u, v, fallen, clock) {
    const inner = THREE.MathUtils.clamp(u, 0, 1), past = Math.max(0, -u, u - 1), span = Math.sin(Math.PI * inner)
    at.lerpVectors(a, b, u)
    let crease = 0
    for (const d of [Math.abs(u), Math.abs(1 - u)]) crease += Math.sin(Math.atan2(v * .95, d * .75 + .02) * 11) * Math.exp(-Math.hypot(d * .75, v * .95) * 2.4)
    at.y += -span * (.13 + .09 * Math.sin(Math.PI * v)) + .55 * Math.sin(Math.PI * .5 * v) - past * (.4 + 1.6 * past)
      + .045 * crease + .012 * Math.sin(u * 17 + v * 7 + clock * 2.1) * (1 - .5 * span)
    at.z += .1 * span * (1 - v) - .85 * v + .008 * Math.sin(u * 11 + clock * 1.6)
    at.y = at.y * (1 - fallen) + (.05 + .05 * span + .03 * Math.sin(u * 17 + v * 7)) * fallen
    at.z += fallen * .5
    return at
  }
  return {
    group: group(skin, drip),
    shape(a, b, fallen, clock) {
      for (let i = 0; i < p.count; i++) {
        const u = i % (nu + 1) / nu, v = Math.floor(i / (nu + 1)) / nv
        point(a, b, u * 1.56 - .28, v, fallen, clock)
        p.setXYZ(i, at.x, at.y, at.z)
      }
      p.needsUpdate = true
      sheet.computeVertexNormals()
      const d = rain.attributes.position
      for (let i = 0; i < drops; i++) {
        // Water runs off the two hanging sides and the back, not onto the one sheltering.
        const u = i * .618 % 1, t = (clock * (.9 + i % 5 * .12) + i * .37) % 1
        if (i % 3) point(a, b, i % 2 ? -.28 : 1.28, u, fallen, clock)
        else point(a, b, u * 1.56 - .28, 1, fallen, clock)
        const y = at.y - t * t * 1.5
        d.setXYZ(i * 2, at.x, y, at.z)
        d.setXYZ(i * 2 + 1, at.x, y - .015 - t * .07, at.z)
      }
      d.needsUpdate = true
      drip.visible = fallen < .5
    },
    dispose() { sheet.dispose(); rain.dispose() }
  }
}

// Carried and worn things stand in the same street light as the people: patched once, never twice.
let dressed = false
function dressWorn() {
  if (dressed || mapId !== 'ridge') return
  dressed = true
  for (const soft of [canvasCloth, oilcloth, hide, maskShell, helmetShell, nurseWool, hemp, ...knit, ...scarfCloth, ...blankets]) {
    soft.onBeforeCompile = wool
    lampLit(soft, { grime: false })
  }
  band.onBeforeCompile = retroTape
  lampLit(band, { grime: false })
  for (const hard of [steel, rust, wood, tin, walnut, dial]) lampLit(hard, { grime: false })
}

// ---- kit humans ----
const files = ['work_male', 'work_female', 'coat_male', 'coat_female']
const kits = new Map()
// Captured walk and stance (public/motion). If they fail to load the bodies keep their built-in clips.
let captured = null
// The face mesh stands a centimetre proud of the hair at the crown: press its top down and lift the hair's,
// so no scalp shows through on a bare head.
function coverCrown(scene) {
  for (const [name, inner, move] of /** @type {[string, number, number][]} */ ([['body', .035, -.6], ['hair', .07, .012]])) {
    const points = /** @type {any} */ (scene.getObjectByName(name))?.geometry.attributes.position
    if (!points) continue
    let top = -Infinity
    for (let i = 0; i < points.count; i++) top = Math.max(top, points.getY(i))
    for (let i = 0; i < points.count; i++) {
      const near = Math.max(0, 1 - (top - points.getY(i)) / inner)
      if (!near) continue
      if (move < 0) points.setY(i, points.getY(i) + move * near * inner)
      else points.setXYZ(i, points.getX(i) * (1 + .04 * near), points.getY(i) + move * near, points.getZ(i))
    }
  }
}
// The skirt's two halves each follow their own thigh, so a wide stance opens it to the waist. Down to
// mid-thigh the middle follows both legs alike, and one front edge laps over the other.
function closeCoat(scene) {
  const skirt = /** @type {any} */ (scene.getObjectByName('coat_skirt')), thigh = scene.getObjectByName('thigh_l'), calf = scene.getObjectByName('calf_l')
  if (!skirt?.skeleton || !thigh || !calf) return
  scene.updateMatrixWorld(true)
  const at = new THREE.Vector3(), mid = (thigh.getWorldPosition(at).y + calf.getWorldPosition(at).y) / 2
  const names = skirt.skeleton.bones.map(b => b.name)
  const mirror = names.map((name, i) => { const other = names.indexOf(name.replace(/_([lr])$/, (_, side) => side === 'l' ? '_r' : '_l')); return other < 0 ? i : other })
  const { position, skinIndex, skinWeight } = skirt.geometry.attributes
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const high = THREE.MathUtils.smoothstep(y, mid - .2, mid)
    const share = high * (1 - THREE.MathUtils.smoothstep(Math.abs(x), .03, .17))
    if (share) {
      const weights = new Map()
      for (let k = 0; k < 4; k++) {
        const bone = skinIndex.getComponent(i, k), w = skinWeight.getComponent(i, k)
        weights.set(bone, (weights.get(bone) || 0) + w * (1 - share / 2))
        weights.set(mirror[bone], (weights.get(mirror[bone]) || 0) + w * share / 2)
      }
      const top = [...weights].sort((a, b) => b[1] - a[1]).slice(0, 4)
      const sum = top.reduce((n, [, w]) => n + w, 0) || 1
      for (let k = 0; k < 4; k++) {
        skinIndex.setComponent(i, k, top[k]?.[0] ?? 0)
        skinWeight.setComponent(i, k, (top[k]?.[1] ?? 0) / sum)
      }
    }
    if (z > .02 && x > -.001 && x < .08) {
      const lap = high * (1 - x / .08)
      position.setX(i, x - .055 * lap)
      position.setZ(i, z + .012 * lap)
    }
  }
}

export function loadBodies(base = '/models/') {
  if (typeof document === 'undefined') return Promise.resolve()
  const loader = new GLTFLoader()
  const motion = captured ? null : loadMotion(new URL('../motion/', new URL(base, location.href)), ['idle_heavy', 'walk', 'walk_slow'])
    .then(lib => { captured = lib }, error => console.warn('crew motion', error.message))
  return Promise.all([motion, ...files.map(name => kits.has(name) ? null : loader.loadAsync(base + name + '.glb')
    .then(gltf => { if (name.startsWith('coat')) { coverCrown(gltf.scene); closeCoat(gltf.scene) }
      kits.set(name, gltf) }, error => console.warn('crew body ' + name, error.message)))])
}

// Readable before you fire, in any place, lit or not: the light you carry spills a little onto whoever
// is in front of you, tape throws some of it straight back, and wet oilskin keeps an edge of sky.
const retroTape = shader => {
  retroShader(shader)
  // Tape throws back what reaches it, towards the eye. No light, no shine.
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    outgoingLight *= 1. + .9 * pow(abs(dot(normal, normalize(vViewPosition))), 2.);
    #include <opaque_fragment>`)
}
// Cloth and skin take the flash the way dark wool does (no tape glow), so a burst shows folds and faces
// instead of white paper.
const unrim = '{ float edge = 1. - abs(dot(normal, normalize(vViewPosition))); reflectedLight.directDiffuse *= 1. - .78 * edge * edge; reflectedLight.directSpecular *= .25; }\n'
const wool = shader => {
  retroShader(shader, '0.0')
  // A grazing edge from the night's fill lights reads as a plastic doll: only the street's own lamps make one.
  // The sky's sheen is only added inside that chunk, so it is turned down after it.
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', unrim + '#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= .25;')
}

// Skin as on the Crosswind players: stubble, lips, sockets and the cap's shade painted into the vertices,
// a crooked jaw, matte, and lit only by the street. Keep in step with crosswind/client/avatar-cloth.js.
const skins = [[.6, .55, .52], [.42, .35, .3], [.52, .45, .39]]
const speck = (x, y) => Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1
const faces = new Map()
// The eye texture's irises are as pale as its whites, so from a few metres nobody has any. Both circles,
// where they sit in the texture, are stained brown.
function irises(shader) {
  wool(shader)
  shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  float iris = min(distance(vMapUv, vec2(.705, .295)), distance(vMapUv, vec2(.293, .699)));
  diffuseColor.rgb *= mix(vec3(.2, .12, .07), vec3(1.), smoothstep(.106, .122, iris));`)
}

function weather(source, eye, variant, male, capped) {
  const geometry = source.clone(), p = geometry.getAttribute('position')
  const colour = new Float32Array(p.count * 3).fill(1)
  const side = variant % 2 ? 1 : -1
  const near = (x, y, z, cx, cy, r) => Math.max(0, 1 - Math.hypot(x - cx, y - cy) / r) * (z > eye.z - .075 ? 1 : 0)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    if (y < eye.y - .19) continue
    const rgb = [1, 1, 1]
    const mix = (amount, ...to) => to.forEach((c, k) => { rgb[k] *= 1 + (c - 1) * amount })
    mix(Math.min(1, near(x, y, z, 0, eye.y - .095, .085) * 1.8) * (male ? [1, .55, .85][variant] : 0), .56, .56, .6)
    mix(Math.max(near(x, y, z, .048, eye.y - .04, .038), near(x, y, z, -.048, eye.y - .04, .038)), 1.02, .86, .83)
    mix(Math.max(near(x, y, z, .032, eye.y - .004, .032), near(x, y, z, -.032, eye.y - .004, .032)), .72, .64, .66)
    mix(Math.min(1, near(x, y, z, side * .04, eye.y - .055, .05) * 1.6), .5, .47, .45)
    if (capped) mix(THREE.MathUtils.smoothstep(y, eye.y - .022, eye.y + .004), .36, .36, .4)
    // Bare: the crown of the face mesh can stand proud of the hair, so it is painted as hair.
    else mix(THREE.MathUtils.smoothstep(y, eye.y + .062, eye.y + .085), .2, .16, .13)
    const grain = 1 - .16 * speck(Math.round(x * 420), Math.round((y + z) * 420))
    colour.set(rgb.map(c => c * grain), i * 3)
    const low = THREE.MathUtils.smoothstep(eye.y - y, .015, .09) * THREE.MathUtils.smoothstep(y, eye.y - .19, eye.y - .13)
    const wide = 1 + low * ([.05, -.07, .01][variant] + (x * side > 0 ? .045 : 0))
    p.setXYZ(i, x * wide + low * side * .0045, y - low * (x * side > 0 ? .003 : 0), z)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3))
  geometry.computeVertexNormals()
  return geometry
}
// ---- the night crew's own clothes: long coats in whatever colour the household had ----
const linear = (r, g, b) => new THREE.Color(r, g, b)
// rust, moss, slate, ochre, wine, faded drab
const dull = c => { const grey = c.r * .2126 + c.g * .7152 + c.b * .0722; return c.setRGB(grey + (c.r - grey) * .65, grey + (c.g - grey) * .65, grey + (c.b - grey) * .65) }
const coats = [linear(.105, .034, .018), linear(.036, .05, .024), linear(.03, .042, .06), linear(.125, .078, .024), linear(.062, .014, .022), linear(.078, .072, .06)].map(dull)
const scarves = [linear(.15, .125, .085), linear(.12, .016, .012), linear(.15, .078, .012), linear(.012, .045, .055)].map(dull)
const scarfCloth = scarves.map(color => new THREE.MeshStandardMaterial({ color, roughness: .93 }))
const hemp = new THREE.MeshStandardMaterial({ color: 0x57452a, roughness: .95 })
const blankets = [0x6d4a3c, 0x4e5a66].map(color => new THREE.MeshStandardMaterial({ color, roughness: .95 }))
const band = new THREE.MeshStandardMaterial({ color: 0x6d7072, roughness: .42, side: THREE.DoubleSide })
// Weave and wet patches, so a flat colour reads as cloth.
const cloth = shader => {
  wool(shader)
  shader.vertexShader = 'attribute float matte;\nvarying vec3 vCloth;\nvarying float vUp;\nvarying float vMatte;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCloth = position;\n  vUp = normal.y;\n  vMatte = matte;')
  shader.fragmentShader = `varying vec3 vCloth;
  varying float vUp;
  varying float vMatte;
  float grain(vec3 p) { return fract(sin(dot(floor(p), vec3(12.9, 78.2, 37.7))) * 43758.5); }
  float mottle(vec3 p) { vec3 f = fract(p); f = f * f * (3. - 2. * f); vec3 i = floor(p);
    return mix(mix(mix(grain(i), grain(i + vec3(1,0,0)), f.x), mix(grain(i + vec3(0,1,0)), grain(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(grain(i + vec3(0,0,1)), grain(i + vec3(1,0,1)), f.x), mix(grain(i + vec3(0,1,1)), grain(i + vec3(1,1,1)), f.x), f.y), f.z); }
  // Rain settles on the shoulders and wicks up from the hem.
  float close = 1.; // how much of the finest weave one pixel can still hold
  float soaked() { return (1. - min(vMatte, 1.)) * max(smoothstep(-.1, .5, vUp) * smoothstep(1.15, 1.35, vCloth.y), 1. - smoothstep(.55, .95, vCloth.y)); }
  // Height of the cloth in metres: long upright folds, creases, then the weave.
  float nap() { return .016 * mottle(vCloth * vec3(17., 3.5, 17.)) * (1. - min(vMatte, 1.)) + .006 * mottle(vCloth * vec3(9., 24., 9.)) + .0022 * close * mottle(vCloth * 130.) + .006 * step(1.5, vMatte) * mottle(vCloth * 60.); }
` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  close = 1. - smoothstep(.003, .009, length(fwidth(vCloth)));
  diffuseColor.rgb *= (.72 + .38 * mottle(vCloth * 14.) + .24 * mix(.5, grain(vCloth * 190.), close)) * (1. - .55 * soaked());
  diffuseColor.rgb *= 1. - .48 * (1. - min(vMatte, 1.)) * (1. - smoothstep(.28, .68, mottle(vCloth * vec3(17., 3.5, 17.))));
  diffuseColor.rgb *= 1. + step(1.5, vMatte) * (mottle(vCloth * 75.) - .5) * 1.1 * close;`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(roughnessFactor * (.82 + .3 * mottle(vCloth * 23.)) * (1. - .3 * soaked()) + .12 * min(vMatte, 1.), 0., 1.);')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    float h = nap();
    vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition);
    vec3 r1 = cross(down, normal), r2 = cross(normal, across);
    float det = dot(across, r1);
    normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
  }`)
}
// Everything woven or hard that a person wears is one mesh in this one material, its colours in the vertices.
let worsted
function worstedCloth() {
  if (worsted) return worsted
  worsted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .84, side: THREE.DoubleSide, envMapIntensity: .2 })
  worsted.onBeforeCompile = cloth
  worsted.customProgramCacheKey = () => 'crew-cloth'
  if (mapId === 'ridge') lampLit(worsted, { grime: false })
  return worsted
}
// A texture's mean colour where a vertex sits, so a textured part can join the one mesh.
const painted = new Map()
function sampler(map) {
  const image = map?.image
  if (!image || image.data) return null
  if (!painted.has(image)) {
    const size = 128, context = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true })
    context.drawImage(image, 0, 0, size, size)
    const data = context.getImageData(0, 0, size, size).data
    const wrap = v => Math.min(size - 1, Math.floor((v - Math.floor(v)) * size))
    painted.set(image, (u, v) => { const i = (wrap(v) * size + wrap(u)) * 4; return [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255] })
  }
  return painted.get(image)
}
// One part in the body mesh's own bind space, with skin weights: cloth keeps its own, a thing worn hangs
// wholly on its bone.
function part(node, base, skeleton, bone, keepUv) {
  const source = node.geometry, count = source.attributes.position.count
  const geometry = new THREE.BufferGeometry(), toBase = base.bindMatrix.clone().invert()
  if (node.isSkinnedMesh) toBase.multiply(node.bindMatrix)
  else {
    const at = skeleton.bones.indexOf(bone)
    toBase.multiply(skeleton.boneInverses[at].clone().invert()).multiply(bone.matrixWorld.clone().invert()).multiply(node.matrixWorld)
  }
  const turn = new THREE.Matrix3().getNormalMatrix(toBase), v = new THREE.Vector3(), tint = new THREE.Color(), texel = new THREE.Color()
  const material = node.material, look = keepUv ? null : sampler(material.map), uv = source.attributes.uv
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), color = new Float32Array(count * 3)
  const index = new Uint16Array(count * 4), weight = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(source.attributes.position, i).applyMatrix4(toBase).toArray(position, i * 3)
    v.fromBufferAttribute(source.attributes.normal, i).applyMatrix3(turn).normalize().toArray(normal, i * 3)
    tint.copy(material.color)
    if (material.vertexColors && source.attributes.color) tint.multiply(texel.fromBufferAttribute(source.attributes.color, i))
    if (look && uv) {
      const [r, g, b] = look(uv.getX(i), uv.getY(i))
      tint.multiply(texel.setRGB(r, g, b, THREE.SRGBColorSpace))
    }
    tint.toArray(color, i * 3)
    if (node.isSkinnedMesh) for (let k = 0; k < 4; k++) {
      index[i * 4 + k] = skeleton.bones.indexOf(node.skeleton.bones[source.attributes.skinIndex.getComponent(i, k)])
      weight[i * 4 + k] = source.attributes.skinWeight.getComponent(i, k)
    } else { index[i * 4] = skeleton.bones.indexOf(bone); weight[i * 4] = 1 }
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
  const matte = knit.includes(material) ? 2 : scarfCloth.includes(material) || /^(skin|hair|eyes)_/.test(material.name) ? 1 : 0
  geometry.setAttribute('matte', new THREE.BufferAttribute(new Float32Array(count).fill(matte), 1))
  if (keepUv) geometry.setAttribute('uv', uv.clone())
  geometry.setIndex(source.index ? Array.from(source.index.array) : Array.from({ length: count }, (_, i) => i))
  return geometry
}
// Folds one person's meshes into a few: all the cloth and kit into one, both eyes into one. Faces, brows,
// hair, hands, the reflective band, the mask and anything held stay as they are. Geometry is shared by
// everyone dealt the same clothes, so only the first of them uploads it.
const wardrobe = new Map()
function merge(model, key, skip) {
  /** @type {any} */
  let base = null
  model.traverse((/** @type {any} */ n) => { if (!base && n.isSkinnedMesh && n.name === 'outfit' || !base && n.isSkinnedMesh && /outfit/.test(n.parent?.name)) base = n })
  if (!base) model.traverse((/** @type {any} */ n) => { if (!base && n.isSkinnedMesh) base = n })
  if (!base) return []
  const skeleton = base.skeleton, home = base.parent, groups = { cloth: [], eyes: [] }
  const walk = (node, bone) => {
    if (!node.visible || skip.includes(node)) return
    if (node.isBone) bone = node
    if (node.isMesh && !node.morphTargetDictionary && !Array.isArray(node.material)) {
      const m = node.material
      if (/^eyes_/.test(m.name)) groups.eyes.push([node, bone])
      else if (m !== band && m.isMeshStandardMaterial && !m.transparent && !/^(skin|hair|brows|lashes)_/.test(m.name) && !(m.emissiveIntensity && m.emissive.getHex())
        && (node.isSkinnedMesh ? node.skeleton.bones.every(b => skeleton.bones.includes(b)) : bone && skeleton.bones.includes(bone))) groups.cloth.push([node, bone])
    }
    for (const child of node.children) walk(child, bone)
  }
  model.updateMatrixWorld(true)
  walk(model, null)
  const out = []
  // The wet ground gets one plain copy of the whole person instead: layer 1 is seen only by the mirror.
  const whole = []
  const gather = (node, bone) => {
    if (!node.visible || skip.includes(node) || node.material === band) return
    if (node.isBone) bone = node
    if (node.isMesh && !Array.isArray(node.material) && node.material.isMeshStandardMaterial && !node.material.transparent && !/^(brows|lashes)_/.test(node.material.name)
      && (node.isSkinnedMesh ? node.skeleton.bones.every(b => skeleton.bones.includes(b)) : bone && skeleton.bones.includes(bone))) whole.push([node, bone])
    for (const child of node.children) gather(child, bone)
  }
  gather(model, null)
  const id = key + 'whole' + whole.length
  if (!wardrobe.has(id)) wardrobe.set(id, mergeGeometries(whole.map(([node, bone]) => part(node, base, skeleton, bone, false))))
  const copy = new THREE.SkinnedMesh(wardrobe.get(id), worstedCloth())
  copy.name = 'mirror_copy'
  copy.frustumCulled = false
  copy.layers.set(1)
  copy.receiveShadow = true
  copy.bind(skeleton, base.bindMatrix)
  model.parent.add(copy)
  model.userData.skipDeckReflection = true
  out.push(copy)
  for (const [name, list] of Object.entries(groups)) {
    if (!list.length) continue
    const id = key + name + list.length
    if (!wardrobe.has(id)) wardrobe.set(id, mergeGeometries(list.map(([node, bone]) => part(node, base, skeleton, bone, name === 'eyes'))))
    const mesh = new THREE.SkinnedMesh(wardrobe.get(id), name === 'eyes' ? list[0][0].material : worstedCloth())
    mesh.name = name === 'eyes' ? 'eye_both' : 'outfit_all'
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.castShadow = name === 'cloth'
    home.add(mesh)
    mesh.position.copy(base.position); mesh.quaternion.copy(base.quaternion); mesh.scale.copy(base.scale)
    mesh.bind(skeleton, base.bindMatrix)
    for (const [node] of list) node.removeFromParent()
    out.push(mesh)
  }
  return out
}
// What they carry, chosen to read from the front.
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
const builds = [[1, 1], [1.075, .96], [.91, 1.1], [1.04, 1.09], [.94, .92]]

/** @type {Record<string, any>} */
const looks = {
  prybar: { file: 'coat', tool: 'prybar', crew: true },
  visor: { file: 'coat_male', crew: true, slow: true, tool: 'hammer', mask: true, apron: true, scale: [1.08, 1.02, 1.08] },
  thrower: { file: 'coat_female', crew: true, tool: 'lantern' },
  stripped: { file: 'coat', crew: true, tool: 'pipe', bare: true },
  snuffer: { file: 'coat_female', crew: true, tool: 'snuffer', scale: [1.05, 1.06, 1.05] },
  line: { file: 'coat_male', crew: true },
  tarpline: { file: 'coat_male' },
  bearer: { file: 'coat_male', crew: true },
  torch: { file: 'coat_female', crew: true, tool: 'lantern' },
  child: { file: 'coat_female', scale: [.66, .64, .66], head: 1.24, hide: /^(cap_|belt_|coat_(buttons|belt))/, knit: 3, brim: .055, held: tinCup },
  oldman: { file: 'coat_male', scale: [.95, .94, .95], hide: /^(cap_|coat_buttons|belt_)/, knit: 1, hair: 0x737577, held: clock },
  nurse: { file: 'coat_female', scale: [1, 1, 1], tool: 'bag', hide: /^(cap_|coat_buttons)/, knit: nurseWool }
}

const v = () => new THREE.Vector3()
const from = v(), to = v(), want = v(), local = v()
const q = new THREE.Quaternion(), world = new THREE.Quaternion(), parent = new THREE.Quaternion(), turn = new THREE.Quaternion()
const UP = v().set(0, 1, 0), identity = new THREE.Quaternion()
let dealt = 0
const clipped = new Map()
function underHat(geometry, file, brim) {
  const id = file + brim.toFixed(3)
  if (!clipped.has(id)) {
    const cut = geometry.clone(), p = cut.attributes.position, index = cut.index, keep = []
    for (let i = 0; i < index.count; i += 3) {
      const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
      if (tri.every(v => p.getY(v) < brim - .022)) keep.push(...tri)
    }
    cut.setIndex(keep)
    clipped.set(id, cut)
  }
  return clipped.get(id)
}
function oneDraw(tool, key) {
  const lots = new Map()
  tool.updateMatrixWorld(true)
  tool.traverse(node => { if (node.isMesh && !node.name && !node.children.length && !Array.isArray(node.material) && !node.material.transparent) lots.set(node.material, [...lots.get(node.material) || [], node]) })
  const back = tool.matrixWorld.clone().invert()
  let n = 0
  for (const [material, list] of lots) {
    const id = `tool ${key} ${n++}`
    if (list.length < 2) continue
    if (!wardrobe.has(id)) wardrobe.set(id, mergeGeometries(list.map(node => node.geometry.clone().applyMatrix4(back.clone().multiply(node.matrixWorld)))))
    const whole = new THREE.Mesh(wardrobe.get(id), material)
    whole.castShadow = list.some(node => node.castShadow)
    whole.receiveShadow = list.some(node => node.receiveShadow)
    tool.add(whole)
    for (const node of list) node.removeFromParent()
  }
  return tool
}

// `roam` is a member of the night crew, dealt what comes next. Anyone else is a person the story names: always
// the same clothes, a cap that fits, and a face that turns to the player when they are close.
const DEALS = { visor: 4, stripped: 9, prybar: 24, thrower: 9, torch: 19 }
export function createBody(kind, look = looks[kind] || looks.prybar, roam = false) {
  const story = !roam
  if (kits.size) dressWorn()
  // 'tarpline' is the crew's three under one sheet; 'line' alone is one of them (the story's Marek).
  if (kind === 'tarpline' && kits.size) return tarpLine()
  const root = new THREE.Group()
  root.name = 'crew ' + kind
  const deal = look.crew ? (look.deal ?? (roam ? dealt++ : DEALS[kind] ?? 4)) : -1
  const tool = look.tool ? deal >= 0 ? oneDraw(tools[look.tool](), look.tool) : tools[look.tool]() : null
  if (tool) root.add(tool)
  const file = look.file === 'coat' ? (deal % 3 === 1 ? 'coat_female' : 'coat_male') : look.file
  const gltf = kits.get(file)
  if (!gltf) return fallback(kind, look, root, tool)

  const model = clone(gltf.scene)
  const materials = [], bones = {}, morphs = []
  // Height, build, coat, head, scarf and load are dealt round the crew, so neighbours differ.
  const build = deal < 0 ? [1, 1] : builds[deal % 5]
  const scale = (look.scale || [1, 1, 1]).map((n, i) => n * build[i === 1 ? 0 : 1])
  const coat = deal < 0 ? null : coats[(deal + (look.hue || 0)) % coats.length]
  const variant = (deal < 0 ? kind.length : deal) % 3
  const capped = deal >= 0 || !look.hide?.test('cap_crown')
  gltf.scene.updateMatrixWorld(true)
  const eye = gltf.scene.getObjectByName('eye_L')?.getWorldPosition(new THREE.Vector3())
  model.scale.fromArray(scale)
  // Where this head is: the face mesh gives the crown and nose, the hair the back and sides.
  const skull = { top: 0, nose: 0, wide: .085, back: -.05, front: .155 }
  const facing = /** @type {any} */ (gltf.scene.getObjectByName('body'))?.geometry.attributes.position
  const mop = /** @type {any} */ (gltf.scene.getObjectByName('hair'))?.geometry.attributes.position
  if (facing) {
    let out = -Infinity
    for (let i = 0; i < facing.count; i++) {
      skull.top = Math.max(skull.top, facing.getY(i))
      if (facing.getZ(i) > out) { out = facing.getZ(i); skull.nose = facing.getY(i) }
    }
  }
  if (mop) {
    let wide = 0, back = Infinity, front = -Infinity
    for (let i = 0; i < mop.count; i++) {
      if (mop.getY(i) < skull.top - .09) continue
      wide = Math.max(wide, Math.abs(mop.getX(i))); back = Math.min(back, mop.getZ(i)); front = Math.max(front, mop.getZ(i))
    }
    Object.assign(skull, { wide, back, front })
  }
  // A story head is measured from the skull itself, for a cap that sits on it.
  const hatted = story && (deal >= 0 || look.knit !== undefined), brim = (eye?.y ?? skull.top - .1) + (look.brim ?? .066)
  if (hatted && facing) {
    let wide = .074, back = Infinity, front = -Infinity
    for (let i = 0; i < facing.count; i++) {
      if (facing.getY(i) < skull.top - .075) continue
      wide = Math.max(wide, Math.abs(facing.getX(i))); back = Math.min(back, facing.getZ(i)); front = Math.max(front, facing.getZ(i))
    }
    Object.assign(skull, { wide: wide * 1.08, back: back - .008, front: front + .004 })
  }
  model.traverse((/** @type {any} */ node) => {
    if (node.isBone) bones[node.name] = node
    if (!node.isMesh) return
    if (node.morphTargetDictionary) morphs.push(node)
    // Hair under the hat is cut away, or it pokes through as shards.
    if (hatted && node.name === 'hair') node.geometry = underHat(node.geometry, file, brim)
    node.frustumCulled = false
    // Only the big shapes throw a shadow: each caster is drawn again in every shadow pass.
    node.receiveShadow = true
    node.castShadow = /^(outfit|coat_skirt|shoes|body)/.test(node.name)
    node.visible = !(look.hide?.test(node.name) || /^(teeth|tongue|lashes)$/.test(node.name) || (story && node.name === 'coat_belt') ||
      (deal >= 0 && /^(cap_|belt_buckle|coat_buttons)/.test(node.name)))
    const material = node.material = node.material.clone()
    materials.push(material)
    material.onBeforeCompile = wool
    material.customProgramCacheKey = () => 'crew-wool'
    // Hair cards with soft edges instead of saw teeth.
    if (/hair|lashes/.test(material.name)) material.alphaToCoverage = true
    if (coat && /^(wool_|trim_)/.test(material.name)) {
      material.map = null
      material.color.copy(coat).multiplyScalar(/^trim_/.test(material.name) ? .45 : 1)
      material.roughness = .82
      material.onBeforeCompile = cloth
      material.customProgramCacheKey = () => 'crew-cloth'
    } else if (coat && /^(trousers|boots)_/.test(material.name)) material.color.multiplyScalar(.5)
    else if (!coat && !/skin|eyes|teeth|tongue|hair|brows|lashes/.test(material.name)) material.color.multiplyScalar(.45)
    if (coat && /^hair_/.test(material.name)) material.color.multiplyScalar(.45 + (deal * .37 % 1) * .7)
    if (node.name === 'body' || node.name === 'hands') {
      material.color.setRGB(skins[variant][0], skins[variant][1], skins[variant][2])
      material.roughnessMap = null
      material.roughness = 1
      material.envMapIntensity = .15
      material.normalScale.setScalar(.9)
    }
    if (node.name === 'body' && eye) {
      const key = file + variant + capped
      if (!faces.has(key)) faces.set(key, weather(node.geometry, eye, variant, file === 'coat_male', capped))
      node.geometry = faces.get(key)
      material.vertexColors = true
    }
    // Eyes sit in the shade of the cap.
    if (/^eyes_/.test(material.name)) {
      material.color.multiplyScalar(capped ? .55 : .7)
      material.onBeforeCompile = irises
      material.customProgramCacheKey = () => 'crew-eyes'
    }
    if (look.hair && /hair|brows/.test(material.name)) {
      material.map = null
      material.color.set(look.hair)
      // Pale hair lit from the side draws a bright line round the face: no sheen and no edge light on it.
      material.roughness = 1
      material.envMapIntensity = .1
      material.onBeforeCompile = shader => {
        wool(shader)
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { float edge = 1. - abs(dot(normal, normalize(vViewPosition)));
            reflectedLight.directDiffuse *= 1. - edge; reflectedLight.indirectDiffuse *= 1. - .6 * edge;
            reflectedLight.directSpecular *= 0.; reflectedLight.indirectSpecular *= 0.; }`)
      }
      material.customProgramCacheKey = () => 'crew-pale-hair'
    }
    if (look.cap && /cap_/.test(material.name)) { material.map = null; material.color.set(look.cap) }
    // The street's lamps are baked, not lights: without this a person is a black hole beside a lit wall.
    if (mapId === 'ridge') lampLit(material, { grime: false })
  })
  root.add(model)
  root.updateMatrixWorld(true)
  // Things worn are placed in the bind pose, then handed to their bone.
  // Geometry made for this one body. Materials are never disposed: that frees their shader programs, and
  // the next spawn stalls while they compile again.
  const made = []
  const keep = object => object?.traverse(n => { if (n.isMesh) made.push(n.geometry) })
  if (tool && tool.name !== 'Lantern') keep(tool)
  const wear = (object, bone, x, y, z) => {
    keep(object)
    bones[bone].getWorldPosition(object.position)
    object.position.x += x; object.position.y += y; object.position.z += z
    object.scale.fromArray(scale)
    root.add(object)
    object.updateMatrixWorld(true)
    bones[bone].attach(object)
  }
  // The mask is pushed up: the face under it is what you are fighting for.
  if (look.mask && !story) {
    // Flipped up about the ears, the way a welder rests it.
    const mask = weldingMask()
    mask.rotation.x = -1.15
    mask.scale.setScalar(.86)
    mask.userData.mask = true
    wear(mask, 'head', 0, .1, 0)
  }
  if (look.apron) wear(apron(), 'spine_01', 0, -.02, .015)
  if (skull.top && (deal >= 0 || look.knit !== undefined)) {
    const size = (skull.top - skull.nose) / .178
    if (story || look.knit !== undefined || !look.mask) {
      const head = bones.head.getWorldPosition(from)
      const wide = skull.wide + .006, depth = (skull.front - skull.back) / 2 + .006, z = (skull.front + skull.back) / 2 * scale[2] - head.z
      const cap = knit[typeof look.knit === 'number' ? look.knit : (deal + 1) % knit.length]
      const up = (story ? brim : skull.top - .064 * size) * scale[1] - head.y
      wear(watchCap(wide * .99, depth, look.knit?.isMaterial ? look.knit : cap), 'head', 0, up, z)
      if (story && look.mask) {
        const hat = helmet(wide)
        hat.name = 'helmet'
        hat.userData.mask = true
        wear(hat, 'head', 0, up + .018, z)
      }
    }
    if (deal >= 0) {
      // A scarf, wound once, one end down the front.
      const scarf = scarfCloth[(deal + (look.hue || 0)) % scarfCloth.length]
      const chin = (skull.nose - .62 * (skull.top - skull.nose)) * scale[1]
      bones.neck_01.getWorldPosition(from)
      wear(mesh(new THREE.TorusGeometry(.07 * size, .033 * size, 10, 28).rotateX(Math.PI / 2 + .24), scarf), 'neck_01', 0, chin - from.y - .012, .05 - from.z)
      bones.spine_03.getWorldPosition(from)
      const end = mesh(new THREE.CylinderGeometry(.034 * size, .043 * size, .23 * size, 10, 6).scale(1, 1, .34), scarf)
      end.rotation.z = .12
      // Up close the loose end reads as a strip of paper, so a named person goes without.
      if (!story) wear(end, 'spine_03', .04, chin - .14 * size - from.y, .15 * scale[2] - from.z)
    }
  }
  if (deal >= 0) {
    // One narrow band on one sleeve for some: enough to catch a burst, not a uniform.
    if (!look.bare && deal % 2 === 0 && bones.lowerarm_l && bones.hand_l) {
      bones.lowerarm_l.getWorldPosition(from)
      bones.hand_l.getWorldPosition(to)
      const ring = mesh(new THREE.CylinderGeometry(.052, .047, .032, 18, 1, true), band)
      ring.quaternion.setFromUnitVectors(UP, want.copy(to).sub(from).normalize())
      to.lerp(from, .42).sub(from)
      wear(ring, 'lowerarm_l', to.x, to.y, to.z)
    }
    let kindOf = look.load !== undefined ? look.load : loads[deal % loads.length]
    // One lamp is enough for someone already holding theirs.
    if (kindOf === 'lamp' && look.tool === 'lantern') kindOf = 'blanket'
    const load = kindOf && carried[kindOf]()
    if (load) {
      load.object.rotation.z = load.tilt || 0
      bones[load.bone].getWorldPosition(load.object.position)
      load.object.position.x += load.at[0] * scale[0]; load.object.position.y += load.at[1] * scale[1]; load.object.position.z += load.at[2] * scale[2]
      load.object.scale.setScalar(load.size || 1)
      if (kindOf !== 'lamp') keep(load.object)
      root.add(load.object)
      load.object.updateMatrixWorld(true)
      bones[load.bone].attach(load.object)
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
  if (look.head) bones.head.scale.setScalar(look.head)

  const mixer = new THREE.AnimationMixer(model)
  // One skeleton for the whole body: the clone gave every mesh its own, each recomputed and uploaded a frame.
  let shared = null
  model.traverse((/** @type {any} */ node) => {
    if (!node.isSkinnedMesh) return
    const own = node.skeleton
    if (!shared) shared = own
    else if (own.bones.length === shared.bones.length && own.bones.every((bone, i) => bone === shared.bones[i] && own.boneInverses[i].equals(shared.boneInverses[i]))) node.skeleton = shared
  })
  let far = null
  const masks = []
  if (deal >= 0) {
    // The welder's mask stays its own group: the story takes it off a head.
    root.traverse((/** @type {any} */ n) => { if (n.isGroup && n.userData.mask) masks.push(n) })
    far = merge(model, `${file}|${kind}|${deal % 30}|${look.hue || 0}|${look.load ?? ''}|${story ? 'story' : ''}|`, masks).find(m => m.name === 'mirror_copy')
  }
  const clips = captured ? motionClips(model, captured) : gltf.animations
  const clip = name => THREE.AnimationClip.findByName(clips, name) || THREE.AnimationClip.findByName(gltf.animations, name)
  // Heavy men plod; the quick ones stride.
  const gait = clip(look.slow && captured ? 'walk_slow' : 'walk'), pace = /** @type {any} */ (gait.userData).speed || 1.3
  const actions = { idle: mixer.clipAction(clip(captured ? 'idle_heavy' : 'idle')), walk: mixer.clipAction(gait) }
  actions.idle.play(); actions.walk.play()
  mixer.setTime(Math.random() * 6)
  // Nobody keeps step with their neighbour.
  const hurry = deal < 0 ? 1 : .82 + (deal * .29 % 1) * .42
  const turned = []
  const mate = deal >= 0 && deal % 3 === 2 ? (deal % 2 ? .6 : -.6) : 0
  // What the far copy stands in for. Without one, only the smallest things go.
  const detail = [], worn = node => masks.some(mask => { let n = node; while (n && n !== mask) n = n.parent; return !!n })
  model.traverse((/** @type {any} */ node) => { if (node.isMesh && node.visible && (far ? node.material !== band && !worn(node) : /^(brows|eye_)/.test(node.name))) detail.push(node) })
  let close = true
  let odd = false, owed = 0

  // Turn a bone so that it points at its child along `dir` (body space), by weight w.
  // Sets `to` to the way this hand's fingers point and `palm` to the way it faces, measured from the bones.
  const palm = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3()
  function palmOf(side, sign) {
    for (const name of ['hand_', 'middle_01_', 'index_01_', 'pinky_01_']) bones[name + side].updateWorldMatrix(true, false)
    to.setFromMatrixPosition(bones['middle_01_' + side].matrixWorld).sub(a.setFromMatrixPosition(bones['hand_' + side].matrixWorld)).normalize()
    a.setFromMatrixPosition(bones['index_01_' + side].matrixWorld).sub(b.setFromMatrixPosition(bones['pinky_01_' + side].matrixWorld))
    palm.copy(a).cross(to).multiplyScalar(sign)
    palm.addScaledVector(to, -palm.dot(to)).normalize()
  }
  function point(bone, child, dir, w) {
    const b = bones[bone], c = bones[child]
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

  // pose: { speed, drop (metres), spine, head, armR:[upper,lower], armL, legs:[thigh,calf], w: {arms, body}, toolDir }
  function apply(pose, dt) {
    // Past twelve metres nobody can tell that the bones move every other frame.
    if (watched && deal >= 0 && (odd = !odd) && bones.head && seen.distanceTo(bones.head.getWorldPosition(from)) > 12) { owed += dt; return }
    dt += owed
    owed = 0
    const walking = Math.min(1, pose.speed / .5)
    actions.walk.setEffectiveWeight(walking)
    actions.idle.setEffectiveWeight(1 - walking)
    actions.walk.timeScale = (pose.speed / pace || 1) * hurry
    for (const [bone, was] of turned) bone.quaternion.copy(was)
    turned.length = 0
    mixer.update(dt)
    model.position.y = -(pose.drop || 0) * scale[1]
    root.updateMatrixWorld(true)
    if (pose.spine) { point('spine_01', 'spine_02', pose.spine, pose.body); point('spine_02', 'spine_03', pose.spine, pose.body) }
    if (pose.head) point('neck_01', 'head', pose.head, pose.body)
    if (pose.legs) for (const [side, x] of /** @type {[string, number][]} */ ([['l', 1], ['r', -1]])) {
      const [thigh, calf] = /** @type {number[][]} */ (pose.legs)
      point('thigh_' + side, 'calf_' + side, [thigh[0] * x, thigh[1], thigh[2]], pose.body)
      point('calf_' + side, 'foot_' + side, [calf[0] * x, calf[1], calf[2]], pose.body)
      point('foot_' + side, 'ball_' + side, [0, -.45, 1], pose.body)
    }
    // Sitting: the hips go to the ground, whatever the clip left them at.
    const down = Math.min(1, ((pose.drop || 0) - .62) / .2)
    if (down > 0 && bones.pelvis) {
      root.updateMatrixWorld(true)
      from.setFromMatrixPosition(bones.pelvis.matrixWorld)
      model.position.y += (.16 * scale[1] - root.worldToLocal(from).y) * down
    }
    for (const [side, arm, weight] of [['r', pose.armR, pose.wR], ['l', pose.armL, pose.wL]]) {
      if (!arm) continue
      point('upperarm_' + side, 'lowerarm_' + side, arm[0], weight)
      point('lowerarm_' + side, 'hand_' + side, arm[1], weight)
    }
    // Hands: cupped palms-up with the fingers toward each other, or closed into fists on a corner.
    if ((pose.hands || pose.fist) && bones.middle_01_r && bones.index_01_r && bones.pinky_01_r) {
      for (const [side, sign, weight] of /** @type {[string, number, number][]} */ ([['r', 1, pose.wR ?? 1], ['l', -1, pose.wL ?? 1]])) {
        if (pose.hands) point('hand_' + side, 'middle_01_' + side, [pose.hands[0] * sign, pose.hands[1], pose.hands[2]], weight)
        const hand = bones['hand_' + side]
        if (pose.hands) {
          // Roll the wrist until the palm faces up.
          palmOf(side, sign)
          want.set(0, 1, 0).applyQuaternion(root.getWorldQuaternion(world))
          // Tipped a little toward each other, so the two make one bowl.
          want.addScaledVector(a.set(-sign, 0, 0).applyQuaternion(world), .45)
          want.addScaledVector(to, -want.dot(to)).normalize()
          const angle = Math.atan2(local.copy(palm).cross(want).dot(to), palm.dot(want))
          hand.rotateOnWorldAxis(to, angle * weight)
        }
        palmOf(side, sign)
        const curl = local.copy(to).cross(palm).normalize()
        for (const finger of ['index', 'middle', 'ring', 'pinky']) for (const joint of ['_01_', '_02_', '_03_']) {
          const bone = bones[finger + joint + side]
          if (!bone) continue
          turned.push([bone, bone.quaternion.clone()])
          bone.updateWorldMatrix(true, false)
          bone.rotateOnWorldAxis(curl, (pose.fist ? 1.1 : .55) * (joint === '_03_' ? .7 : 1))
        }
      }
    }
    // Heads turn to the player, or to the neighbour, when nothing else is asking for them.
    if (!story && deal >= 0 && watched && (!pose.head || pose.gaze || pose.yaw) && (pose.drop || 0) < .2 && bones.neck_01) {
      root.updateMatrixWorld(true)
      root.worldToLocal(local.copy(seen))
      bones.neck_01.getWorldPosition(from)
      root.worldToLocal(from)
      const yaw = THREE.MathUtils.clamp(pose.yaw || mate || Math.atan2(local.x - from.x, local.z - from.z), -.8, .8)
      for (const bone of [bones.neck_01, bones.head]) {
        turned.push([bone, bone.quaternion.clone()])
        bone.updateWorldMatrix(true, false)
        bone.rotateOnWorldAxis(UP, yaw * .5)
        // Level, or the walkers stare over the player's head.
        bone.rotateOnWorldAxis(want.set(1, 0, 0).applyQuaternion(root.getWorldQuaternion(world)), pose.nod ?? (pose.yaw ? .04 : .015))
      }
    }
    // Close by, a named person lifts their face to the player, both eyes in view; further off they may bow.
    if (story && watched && bones.head && bones.neck_01 && eyes[0]?.bone.parent === bones.head) {
      bones.head.updateWorldMatrix(true, false)
      bones.head.getWorldPosition(from)
      if (from.distanceTo(seen) < 5) for (const [bone, share] of /** @type {[any, number][]} */ ([[bones.neck_01, .5], [bones.head, 1]])) {
        turned.push([bone, bone.quaternion.clone()])
        bones.head.updateWorldMatrix(true, false)
        // The resting eyes say which way the face points.
        to.set(0, 1, 0).applyQuaternion(eyes[0].rest).applyQuaternion(bones.head.getWorldQuaternion(q)).normalize()
        bones.head.getWorldPosition(from)
        want.copy(seen).sub(from).normalize()
        // Yaw and pitch apart, so the head stays level: one arc between the two would roll it.
        const yaw = Math.atan2(want.x, want.z) - Math.atan2(to.x, to.z), swing = Math.atan2(Math.sin(yaw), Math.cos(yaw))
        if (Math.abs(swing) > 2.2) break
        const nod = THREE.MathUtils.clamp(Math.asin(want.y) - Math.asin(THREE.MathUtils.clamp(to.y, -1, 1)), -.8, .8)
        const step = new THREE.Quaternion().setFromAxisAngle(UP, THREE.MathUtils.clamp(swing, -1, 1) * share)
          .multiply(q.setFromAxisAngle(from.crossVectors(to, UP).normalize(), nod * share))
        const frame = bone.parent.getWorldQuaternion(new THREE.Quaternion())
        bone.quaternion.premultiply(frame.clone().invert().multiply(step).multiply(frame))
      }
    }
    root.updateMatrixWorld(true)
    if (watched) {
      root.getWorldPosition(from)
      const near = from.distanceToSquared(seen) < (close ? 72 : 60)
      if (near !== close) {
        close = near
        for (const node of detail) node.visible = near
        if (far) {
          far.layers.set(1)
          if (!near) far.layers.enable(0)
          far.castShadow = !near
        }
      }
    }
    const held = root.getObjectByName('held')
    // Only when the arms are posed to hold it: a standing crowd is not forty people with clocks.
    if (held) held.visible = (pose.wR || 0) > .5
    if (held?.visible) {
      bones.hand_r.getWorldPosition(from)
      bones.hand_l.getWorldPosition(to)
      // Between both hands when they are together, else in the left one (the right holds a lamp).
      const together = from.distanceTo(to) < .35
      root.worldToLocal(together ? from.add(to).multiplyScalar(.5) : from.copy(to))
      held.position.set(from.x, from.y + (together ? .02 : -.05), from.z + .06)
    }
    face(dt)
  }

  // Eyes and lids. Within 8 m they find the camera by themselves; a caller can override with
  // body.expression = { look (world point), blink 0..1, brow -1..1, mouth 0..1 }.
  const expression = {}
  const eyes = ['eye_L', 'eye_R'].map(name => bones[name]).filter(Boolean).map(bone => ({ bone, rest: bone.quaternion.clone() }))
  const seen = new THREE.Vector3()
  let watched = false, life = Math.random() * 4
  const every = 2.4 + Math.random() * 2.4
  const noticed = (_r, _s, camera) => { if (camera.name !== 'Deck reflection') { camera.getWorldPosition(seen); watched = true } }
  model.traverse((/** @type {any} */ node) => { if (node.isMesh && node.name === 'body') node.onBeforeRender = noticed })
  if (far) far.onBeforeRender = noticed
  const morph = (name, value) => {
    for (const m of morphs) {
      const i = m.morphTargetDictionary[name]
      if (i !== undefined) m.morphTargetInfluences[i] = value
    }
  }
  function face(dt) {
    life += dt
    const blink = Math.max(expression.blink || 0, life % every < .11 ? 1 : 0), brow = expression.brow || 0
    morph('blinkL', blink); morph('blinkR', blink)
    morph('browUp', Math.max(0, brow)); morph('browDown', Math.max(0, -brow))
    morph('jawOpen', expression.mouth || 0)
    let look = expression.look
    // The crew keep their eyes as the Crosswind players do; only the named people look back.
    if (look === undefined && watched && deal < 0) {
      bones.head.getWorldPosition(from)
      if (from.distanceTo(seen) < 8) look = seen
    }
    for (const { bone, rest } of eyes) {
      bone.quaternion.copy(rest)
      if (!look) continue
      bone.updateWorldMatrix(true, false)
      bone.getWorldPosition(from)
      bone.getWorldQuaternion(q)
      to.set(0, 1, 0).applyQuaternion(q)
      want.copy(look).sub(from).normalize()
      const angle = to.angleTo(want)
      // A few degrees of eye, never a rolled one.
      if (angle > .9 || angle < 1e-3) continue
      turn.setFromUnitVectors(to, want)
      if (angle > .3) turn.slerp(identity, 1 - .3 / angle)
      q.premultiply(turn)
      bone.parent.getWorldQuaternion(parent).invert()
      bone.quaternion.copy(q.premultiply(parent))
    }
  }

  // Where two hands held together would carry something.
  function cup(out) {
    out.set(0, 0, 0)
    let n = 0
    for (const name of ['hand_r', 'hand_l', 'middle_01_r', 'middle_01_l']) if (bones[name]) { out.add(bones[name].getWorldPosition(local)); n++ }
    return out.multiplyScalar(1 / (n || 1))
  }
  function grip(out, side) {
    return (bones['middle_01_' + side] || bones['hand_' + side]).getWorldPosition(out)
  }
  function hand(out) {
    const bone = bones.hand_r, tip = bones.middle_01_r
    bone.getWorldPosition(out)
    if (tip) out.lerp(tip.getWorldPosition(local), .8)
    return out
  }
  return {
    group: root, tool, hand, cup, grip, apply, expression, fallback: false, head: out => bones.head.getWorldPosition(out),
    fade(opacity) {
      for (const m of materials) { if (!m.transparent) { m.transparent = true; m.needsUpdate = true } m.opacity = opacity }
    },
    // Materials are left to the garbage collector: disposing them frees their shaders, and the next body would stall the game.
    dispose() { mixer.stopAllAction(); for (const geometry of made) geometry.dispose() }
  }
}

// Three neighbours under one wet tarpaulin: one body to the crew, three to the eye. Two hold its corners,
// each their own way; the third crouches underneath, keeping the lamp dry.
const bearers = [
  { file: 'coat_male', deal: 1, hue: 4, load: null, at: [-1.15, .1], turn: .55,
    pose: { drop: .06, fist: 1, yaw: .8, nod: .24, spine: [.08, .96, .26], head: [.2, .82, .52], legs: [[.1, -.97, .2], [.03, -.99, -.1]],
      armL: [[.25, -.3, .92], [.5, .62, .6]], armR: [[-.14, -.99, .04], [-.06, -.98, .18]] } },
  { file: 'coat_female', deal: 8, hue: 0, load: null, tool: 'lantern', at: [-.02, .1], turn: -.1,
    pose: { drop: .46, spine: [0, .9, .44], head: [0, .95, -.3], legs: [[.2, -.2, .96], [.03, -.99, -.14]],
      armR: [[-.28, -.72, .63], [.12, .2, .97]], armL: [[.34, -.74, .58], [-.45, -.1, .89]] } },
  { file: 'coat_male', deal: 2, hue: 1, load: 'rope', at: [1.12, .08], turn: -.55,
    pose: { drop: .02, fist: 1, yaw: -.8, nod: .24, spine: [-.08, .96, .26], head: [-.2, .82, .52], legs: [[.1, -.97, .2], [.03, -.99, -.1]],
      armR: [[-.3, .18, .93], [-.45, .76, .46]], armL: [[.14, -.99, .04], [.06, -.98, .18]] } }
]
function tarpLine() {
  const root = new THREE.Group()
  root.name = 'crew line'
  const three = bearers.map(one => {
    const body = createBody('bearer', { file: one.file, crew: true, deal: one.deal, hue: one.hue, load: one.load, tool: one.tool }, true)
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
    group: root, tool: null, lamp: three[1].tool, fallback: false,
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

// The athlete rig faces -z and poses itself; it only walks, crouches and aims.
function fallback(kind, look, root, tool) {
  const athlete = createAthlete('a', () => new THREE.Group(), kind.length)
  athlete.group.rotation.y = Math.PI
  root.add(athlete.group)
  if (look.mask) { const m = weldingMask(); m.position.set(0, 1.62, .04); root.add(m) }
  if (look.scale) athlete.group.scale.fromArray(look.scale)
  return {
    group: root, tool, fallback: true, expression: {}, head: out => root.localToWorld(out.set(0, 1.6, 0)),
    hand: out => root.localToWorld(out.set(-.28, 1, .2)),
    apply(pose, dt) {
      athlete.update({ alive: true, speed: pose.speed, crouch: (pose.drop || 0) > .1 }, dt)
      root.updateMatrixWorld(true)
      if (tool && (pose.wR ?? 0) > .5 && pose.armR[0][1] > .3) root.localToWorld(tool.position.set(0, 0, 0))
    },
    fade: opacity => { athlete.group.visible = opacity > .5 },
    dispose: () => athlete.dispose()
  }
}

// Put the tool in the hand, pointing along `dir` (body space).
export function holdTool(body, dir, ease = 1) {
  if (!body.tool) return
  body.hand(local)
  body.group.worldToLocal(local)
  body.tool.position.copy(local)
  q.setFromUnitVectors(UP, want.fromArray(dir).normalize())
  body.tool.quaternion.slerp(q, ease)
}
