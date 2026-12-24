// The Morrow: a small harbour ferry with forty windows and someone behind most of them.
// Local origin = waterline amidships; the bow points to +Z.
import * as THREE from 'three'
import { batch, at, rand, metalMaterial } from './meridian-stone.js'
import { textured } from './blackout-textures.js'
import { glows } from './meridian-folk.js'

const L = 22, B = 2.8, DECK = 1.5
/** Her deck's height over the waterline, and where the brow goes ashore: at `z` along her, out to `reach` abeam (+X). */
export const BROW = Object.freeze({ deck: DECK, z: -6.3, reach: 5.7 })
// Half beam and sheer height along the hull, t = 0 stern .. 1 bow.
const half = t => B * (t < .18 ? .72 + .28 * Math.sin(t / .18 * Math.PI / 2) : t > .62 ? Math.max(.02, Math.cos((t - .62) / .38 * Math.PI / 2)) ** .8 : 1)
const sheer = t => DECK + .75 * Math.pow(Math.abs(t - .42) / .58, 2.2)

function hullGeometry(from, to, tint) {
  // Sides between two heights, as fractions of the section from keel (0) to rail (1).
  const stations = 48, positions = [], indices = []
  for (const side of [-1, 1]) {
    const base = positions.length / 3
    for (let i = 0; i <= stations; i++) {
      const t = i / stations, z = (t - .5) * L
      for (let k = 0; k <= 4; k++) {
        const f = from + (to - from) * k / 4
        const y = -.9 + (sheer(t) + .9) * f
        const x = side * half(t) * (.55 + .45 * Math.min(1, f * 1.5) ** .5)
        positions.push(x, y, z + (t > .9 ? (f - .55) * (t - .9) * 6 : 0))
      }
    }
    for (let i = 0; i < stations; i++) for (let k = 0; k < 4; k++) {
      const a = base + i * 5 + k, b = a + 5
      if (side > 0) indices.push(a, b, a + 1, b, b + 1, a + 1)
      else indices.push(a, a + 1, b, b, a + 1, b + 1)
    }
  }
  // Transom.
  const n = positions.length / 3
  for (let k = 0; k <= 4; k++) {
    const f = from + (to - from) * k / 4, x = half(0) * (.55 + .45 * Math.min(1, f * 1.5) ** .5)
    const y = -.9 + (sheer(0) + .9) * f
    positions.push(-x, y, -L / 2, x, y, -L / 2)
  }
  for (let k = 0; k < 4; k++) { const a = n + k * 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return [g, tint]
}

// Her horn: low reeds swelling and dying over the water, at the settings' own volume.
let air = null
export function horn(level = 1) {
  const Context = globalThis.AudioContext
  if (!Context) return
  let volume = .65
  try { volume = JSON.parse(localStorage.getItem('parallax.tactical.preferences.v1'))?.volume ?? volume } catch { /* the default */ }
  air ||= new Context()
  air.resume?.()
  const now = air.currentTime, out = air.createGain(), soft = air.createBiquadFilter()
  soft.type = 'lowpass'
  soft.frequency.value = 520
  out.gain.setValueAtTime(0, now)
  out.gain.linearRampToValueAtTime(.16 * level * volume, now + .35)
  out.gain.setValueAtTime(.16 * level * volume, now + 2.1)
  out.gain.exponentialRampToValueAtTime(.0004, now + 4.2)
  soft.connect(out).connect(air.destination)
  for (const [hz, type] of /** @type {[number, OscillatorType][]} */ ([[92, 'sawtooth'], [92.7, 'sawtooth'], [116, 'sawtooth'], [46, 'sine']])) {
    const reed = air.createOscillator()
    reed.type = type
    reed.frequency.setValueAtTime(hz * .96, now)
    reed.frequency.linearRampToValueAtTime(hz, now + .4)
    reed.connect(soft)
    reed.start(now)
    reed.stop(now + 4.4)
  }
}

export function createMorrow() {
  const group = new THREE.Group()
  group.name = 'Morrow'
  const random = rand(90211)
  const paint = batch(), wood = batch(), dark = batch()
  const I = new THREE.Matrix4()
  paint.add(hullGeometry(0, .46, 0)[0], I, 0x4a170f)
  paint.add(hullGeometry(.46, .54, 0)[0], I, 0x191512)
  paint.add(hullGeometry(.54, 1, 0)[0], I, 0xb4ae9e)

  // Planked deck, plank by plank.
  for (let x = -B + .14; x < B; x += .22) {
    let z0 = null, z1 = null
    for (let i = 0; i <= 80; i++) {
      const t = i / 80
      if (half(t) - .12 > Math.abs(x)) { z0 ??= (t - .5) * L; z1 = (t - .5) * L }
    }
    if (z0 === null || z1 - z0 < .5) continue
    wood.add(new THREE.BoxGeometry(.205, .06, z1 - z0), at(x, DECK - .03, (z0 + z1) / 2), new THREE.Color().setScalar(.5 + random() * .35))
  }

  // Saloon and wheelhouse, riveted white paint gone grey.
  const house = (w, h, d, y, z, tint = 0x8f8a7c) => {
    paint.add(new THREE.BoxGeometry(w, h, d), at(0, y + h / 2, z), tint)
    paint.add(new THREE.BoxGeometry(w + .34, .09, d + .34), at(0, y + h + .045, z), 0x35332f)
    paint.add(new THREE.BoxGeometry(w + .08, .11, d + .08), at(0, y + .06, z), 0x4f4a42)
    for (let k = -d / 2; k <= d / 2 + .01; k += d / 12) for (const side of [-1, 1])
      paint.add(new THREE.BoxGeometry(.05, h, .07), at(side * (w / 2 + .012), y + h / 2, z + k), 0x77736a)
  }
  house(3.7, 1.95, 9.4, DECK, -.4)
  house(2.5, 1.7, 2.5, DECK + 2.04, 2.1)
  paint.add(new THREE.CylinderGeometry(.56, .66, 2.3, 20), at(0, DECK + 3.1, -2.6, 0, -.1), 0x5d1d12)
  dark.add(new THREE.CylinderGeometry(.6, .6, .34, 20), at(0, DECK + 4.3, -2.72, 0, -.1))

  // Mast, rigging, rails, lifebuoys, a lifeboat under canvas.
  const rod = (a, b, r, into = dark, tint) => {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), mid = from.clone().add(to).multiplyScalar(.5)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())
    into.add(new THREE.CylinderGeometry(r, r, from.distanceTo(to), 6), new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)), tint)
  }
  rod([0, DECK + 3.8, 3], [0, DECK + 8.2, 2.6], .07)
  rod([-1, DECK + 6.6, 2.75], [1, DECK + 6.6, 2.75], .04)
  rod([0, DECK + 8.2, 2.6], [0, sheer(1), L / 2 - .3], .015)
  rod([0, DECK + 8.2, 2.6], [0, DECK + 2.1, -5], .015)
  for (const side of [-1, 1]) {
    let last = null
    for (let i = 0; i <= 26; i++) {
      const t = i / 26 * .97, p = [side * (half(t) - .04), sheer(t), (t - .5) * L]
      const top = [p[0], p[1] + .72, p[2]]
      // Open where the brow goes out, on the side the pier sees.
      if (side > 0 && Math.abs(p[2] - BROW.z) < .8) { last = null; continue }
      rod(p, top, .022)
      if (last) { rod(last[1], top, .035); rod([last[0][0], last[0][1] + .36, last[0][2]], [p[0], p[1] + .36, p[2]], .016) }
      last = [p, top]
    }
    for (const z of [-3.6, 1.4]) paint.add(new THREE.TorusGeometry(.3, .075, 8, 20), at(side * 1.93, DECK + 1.5, z, Math.PI / 2), 0x8a2f14)
  }
  paint.add(new THREE.SphereGeometry(1, 20, 12), at(0, DECK + 2.3, -3.9, 0, 0, 0, .7, .34, 1.5), 0x565c4c)
  for (const z of [-7.6, -8.8]) {
    wood.add(new THREE.BoxGeometry(2.6, .07, .42), at(0, DECK + .45, z), 0x6d5a45)
    wood.add(new THREE.BoxGeometry(2.6, .34, .05), at(0, DECK + .78, z - .22, 0, -.12), 0x6d5a45)
    for (const x of [-1.1, 1.1]) rod([x, DECK, z], [x, DECK + .45, z], .035)
  }

  paint.add(new THREE.CylinderGeometry(.04, .05, 2.5, 8), at(2.5, DECK + 1.25, BROW.z + 1), 0x1b1917)
  const { map, normalMap, roughnessMap } = textured('planks')
  // The brow: planks and two rope rails, stowed until she is alongside. It is always drawn (only folded away), so
  // nothing of it is built in front of the player.
  const brow = new THREE.Group(), planked = batch(), ropes = batch(), span = BROW.reach - 2.5
  for (let i = 0; i < 24; i++) planked.add(new THREE.BoxGeometry(span / 24 - .02, .07, 1.25), at((i + .5) * span / 24, -.035, 0), new THREE.Color().setScalar(.7 + random() * .4))
  for (const z of [-.62, .62]) {
    for (let x = .3; x < span; x += 1.4) ropes.add(new THREE.CylinderGeometry(.025, .025, .9, 6), at(x, .45, z), 0xffffff)
    ropes.add(new THREE.CylinderGeometry(.03, .03, span - .3, 6), at(span / 2, .9, z, 0, 0, Math.PI / 2), 0xffffff)
  }
  brow.position.set(2.5, DECK + .1, BROW.z)
  brow.scale.x = .001
  group.add(brow)
  group.add(
    paint.mesh(metalMaterial(0xffffff, { metalness: .18, roughness: .55, tarnish: 0x341607, amount: .62 }), 'Morrow / paint'),
    dark.mesh(metalMaterial(0x1b1917, { roughness: .45 }), 'Morrow / iron'),
    wood.mesh(new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, vertexColors: true, roughness: .7 }), 'Morrow / deck'))
  const deckWood = /** @type {THREE.Mesh} */ (group.getObjectByName('Morrow / deck')).material
  const iron = /** @type {THREE.Mesh} */ (group.getObjectByName('Morrow / iron')).material
  brow.add(planked.mesh(/** @type {THREE.Material} */ (deckWood), 'Morrow / brow'), ropes.mesh(/** @type {THREE.Material} */ (iron), 'Morrow / brow rails'))

  // Forty windows: 24 saloon, 4 wheelhouse, 12 portholes. Glass, frame and whoever is behind it.
  const places = []
  for (const side of [-1, 1]) for (let i = 0; i < 12; i++) places.push([side * 1.87, DECK + 1.18, -4.66 + i * .775, side * Math.PI / 2, .46, .6])
  for (let i = 0; i < 4; i++) places.push([-.9 + i * .6, DECK + 3.05, 3.37, 0, .42, .5])
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
    const z = -6.4 + i * 2.3, t = z / L + .5
    places.push([side * (half(t) * .995 + .025), .95, z, side * Math.PI / 2, .3, .3])
  }
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) places.push([side * 1.27, DECK + 3.05, 1.4 + i * .7, side * Math.PI / 2, .5, .55])
  const glass = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ fog: false }), places.length)
  const heads = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14), new THREE.MeshBasicMaterial({ color: 0x0a0604 }), places.length * 2)
  const frames = batch(), dummy = new THREE.Object3D()
  const warmth = places.map(() => .45 + random() * .75)
  let h = 0
  places.forEach(([x, y, z, ry, w, ht], i) => {
    dummy.position.set(x, y, z)
    dummy.rotation.set(0, ry, 0)
    dummy.scale.set(w, ht, 1)
    dummy.updateMatrix()
    glass.setMatrixAt(i, dummy.matrix)
    const nx = Math.sin(ry), nz = Math.cos(ry), ux = Math.cos(ry), uz = -Math.sin(ry)
    for (const [du, dv, fw, fh] of [[0, ht / 2, w + .1, .05], [0, -ht / 2, w + .14, .07], [-w / 2, 0, .05, ht], [w / 2, 0, .05, ht], [0, 0, .025, ht]])
      frames.add(new THREE.BoxGeometry(fw, fh, .05), at(x + ux * du + nx * .02, y + dv, z + uz * du + nz * .02, ry), 0x2a241c)
    if (random() < .72) {
      const slide = (random() - .5) * w * .5, r = w * (.16 + random() * .05)
      const head = (dv, sx, sy) => {
        dummy.position.set(x + ux * slide + nx * .006, y + dv, z + uz * slide + nz * .006)
        dummy.scale.set(sx, sy, 1)
        dummy.updateMatrix()
        heads.setMatrixAt(h++, dummy.matrix)
      }
      head(-ht * .06 + random() * .05, r, r * 1.2)
      head(-ht * .36, r * 1.9, ht * .15)
    }
  })
  heads.count = h
  group.add(glass, heads, frames.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 }), 'Morrow / frames'))

  const masthead = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshBasicMaterial())
  masthead.position.set(0, DECK + 8.3, 2.6)
  // The lamp on its post at the brow: it lights whoever stands at the rail and whoever comes across.
  const cabin = new THREE.PointLight(0xffaa60, 0, 16, 1.7)
  cabin.position.set(3.1, DECK + 2.7, BROW.z + 1)
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.8, 1), fog: false }))
  lantern.position.set(2.5, DECK + 2.55, BROW.z + 1)
  group.add(masthead, cabin, lantern)

  // Deck lamps: strung from the masthead to stem and stern, and hung along the rails.
  const string = []
  for (const [a, b, n] of /** @type {[number[], number[], number][]} */ ([
    [[0, DECK + 8.1, 2.6], [0, sheer(1) + .75, L / 2 - .3], 11], [[0, DECK + 8.1, 2.6], [0, DECK + 2.6, -8.6], 13]])) {
    for (let i = 1; i <= n; i++) {
      const u = i / (n + 1)
      string.push(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - Math.sin(u * Math.PI) * .45, a[2] + (b[2] - a[2]) * u)
    }
  }
  for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {
    const t = .08 + i * .14
    string.push(side * (half(t) + .04), sheer(t) + .5, (t - .5) * L)
  }
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.07, 8, 6), new THREE.MeshBasicMaterial({ fog: false }), string.length / 3)
  for (let i = 0; i < bulbs.count; i++) bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(string[i * 3], string[i * 3 + 1], string[i * 3 + 2]))
  const halos = glows(string, .18, 0xffa850)
  // Her red and green, and the one light seen long before the ship is: it keeps its size however far off she is.
  for (const [x, colour] of [[-1.55, 0x1cff6a], [1.55, 0xff2a18]]) {
    const side = new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(3), fog: false }))
    side.position.set(x, DECK + 3.55, 3.4)
    group.add(side)
  }
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: /** @type {THREE.PointsMaterial} */ (glows([], 1).material).map,
    color: new THREE.Color(3, 2.1, 1.1), sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  flare.position.set(0, DECK + 8.3, 2.6)
  flare.scale.setScalar(.018)
  group.add(bulbs, halos, flare)

  const colour = new THREE.Color()
  // glow 0 = no harbour light left aboard .. 1 = every window lit
  function setWindows(glow) {
    warmth.forEach((k, i) => {
      // The wheelhouse (24 to 27) is the brightest thing aboard: someone is steering.
      colour.setRGB(1, .55, .22).multiplyScalar(.006 + glow * k * (i >= 24 && i < 28 || i >= 40 ? 2.6 : 1.25))
      glass.setColorAt(i, colour)
    })
    glass.instanceColor.needsUpdate = true
    masthead.material.color.setRGB(1, .8, .55).multiplyScalar(.3 + glow * 5)
    cabin.intensity = 30 * glow
    for (let i = 0; i < bulbs.count; i++) bulbs.setColorAt(i, colour.setRGB(1, .62, .26).multiplyScalar(.05 + glow * glow * 4.5))
    bulbs.instanceColor.needsUpdate = true
    halos.material.opacity = glow * glow
  }
  setWindows(.12)

  return {
    group, setWindows,
    /** 0 stowed .. 1 across to the pier. */
    brow(k) { brow.scale.x = Math.max(.001, THREE.MathUtils.clamp(k, 0, 1)) },
    /** 1: all there is to see of her is one light; 0: she is near enough to be a ship. */
    flare(k) { flare.material.opacity = THREE.MathUtils.clamp(k, 0, 1) }
  }
}
