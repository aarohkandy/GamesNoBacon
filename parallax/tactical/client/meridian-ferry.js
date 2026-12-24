// The Morrow: a small harbour ferry with forty windows and someone behind most of them.
// Local origin = waterline amidships; the bow points to +Z.
import * as THREE from 'three'
import { batch, at, rand, metalMaterial } from './meridian-stone.js'
import { textured } from './blackout-textures.js'

const L = 22, B = 2.8, DECK = 1.5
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

export function createMorrow() {
  const group = new THREE.Group()
  group.name = 'Morrow'
  const random = rand(90211)
  const paint = batch(), wood = batch(), dark = batch()
  const I = new THREE.Matrix4()
  paint.add(hullGeometry(0, .46, 0)[0], I, 0x4a170f)
  paint.add(hullGeometry(.46, .5, 0)[0], I, 0x9a958a)
  paint.add(hullGeometry(.5, 1, 0)[0], I, 0x14181a)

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
  const house = (w, h, d, y, z, tint = 0x67645b) => {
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

  const { map, normalMap, roughnessMap } = textured('planks')
  group.add(
    paint.mesh(metalMaterial(0xffffff, { metalness: .18, roughness: .55, tarnish: 0x341607, amount: .62 }), 'Morrow / paint'),
    dark.mesh(metalMaterial(0x1b1917, { roughness: .45 }), 'Morrow / iron'),
    wood.mesh(new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, vertexColors: true, roughness: .7 }), 'Morrow / deck'))

  // Forty windows: 24 saloon, 4 wheelhouse, 12 portholes. Glass, frame and whoever is behind it.
  const places = []
  for (const side of [-1, 1]) for (let i = 0; i < 12; i++) places.push([side * 1.87, DECK + 1.18, -4.66 + i * .775, side * Math.PI / 2, .46, .6])
  for (let i = 0; i < 4; i++) places.push([-.9 + i * .6, DECK + 3.05, 3.37, 0, .42, .5])
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
    const z = -6.4 + i * 2.3, t = z / L + .5
    places.push([side * (half(t) * .995 + .025), .95, z, side * Math.PI / 2, .3, .3])
  }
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
  const cabin = new THREE.PointLight(0xffaa60, 0, 11, 1.8)
  cabin.position.set(0, DECK + 2.9, -6.6)
  group.add(masthead, cabin)

  const colour = new THREE.Color()
  // glow 0 = no harbour light left aboard .. 1 = every window lit
  function setWindows(glow) {
    warmth.forEach((k, i) => {
      colour.setRGB(1, .55, .22).multiplyScalar(.006 + glow * k * 1.25)
      glass.setColorAt(i, colour)
    })
    glass.instanceColor.needsUpdate = true
    masthead.material.color.setRGB(1, .8, .55).multiplyScalar(.3 + glow * 5)
    cabin.intensity = 14 * glow
  }
  setWindows(.12)

  return { group, setWindows }
}
