import * as THREE from 'three'
import { District } from './scenery-mesh.js'
import { moorings, swellAt } from './scenery-moorings.js'
export { moorings, swellAt }

const v = (x, y, z) => new THREE.Vector3(x, y, z)
const ivory = 0xf6f2e4
const steel = 0x44545a
const teak = 0xb68a5f
const cord = 0x4e5c5c
const pane = 0x203743

// A moulded hull built from transverse station lines. Its flared bow,
// narrower waterline and sheer remain visible from the high lobby camera.
export function hull(mesh, paint) {
  const sections = /** @type {[number, number, number][]} */ ([
    [-3, .56, .67], [-2.6, .81, .63], [-1.6, .98, .59], [-.32, 1.02, .59],
    [.7, .95, .63], [1.49, .74, .68], [2.22, .43, .78], [3, .025, .92]
  ])
  const strip = (a, b, c, d, hue) => {
    mesh.triangle(a, b, c, hue)
    mesh.triangle(a, c, d, hue)
  }
  const course = (side, [z, w, y]) => [
    v(side * w * .51, -.47, z * .82), v(side * w * .91, .015, z * .962),
    v(side * w * .93, .086, z * .973), v(side * w * .982, y - .14, z * .997),
    v(side * w * 1.004, y - .09, z), v(side * w, y, z)
  ]
  const colors = [0x553f39, ivory, paint, 0x263138, ivory]
  const runs = sections.map(section => [course(-1, section), course(1, section)])
  for (let i = 1; i < runs.length; i++) {
    const [l, r] = runs[i - 1], [left, right] = runs[i]
    for (let j = 0; j < colors.length; j++) {
      strip(l[j], left[j], left[j + 1], l[j + 1], colors[j])
      strip(r[j], r[j + 1], right[j + 1], right[j], colors[j])
    }
    strip(l[5], left[5], right[5], r[5], 0xd5c4a7)
    for (const [a, b] of [[l[5], left[5]], [r[5], right[5]]]) mesh.span(a, b, .036, teak, 4)
  }
  for (const [a, b] of [runs[0], runs[runs.length - 1]]) {
    for (let j = 0; j < colors.length; j++) strip(a[j], b[j], b[j + 1], a[j + 1], colors[j])
  }
}

// The main has a convex trailing edge. The foresail is cut on the diagonal
// between the headstay and the sheets. Give both cloth panels a leeward belly
// and a slight twist at the head, with reef bands stitched into the mesh.
function sail(mesh, jib, trim, low, aspect) {
  const cols = low ? 4 : 8, rows = low ? 10 : 14
  const fabric = new THREE.PlaneGeometry(1, 1, cols, rows)
  const point = (u, t) => {
    const foot = jib ? 1.13 + .67 * u : 1.49 + .23 * u
    const y = THREE.MathUtils.lerp(foot, (jib ? 7.48 : 8.14) * aspect, t)
    const luff = jib ? 2.86 - 2.49 * t : .16 - t * .1
    const chord = (jib ? 2.31 : 2.85) * (1.02 - t) + Math.sin(t * Math.PI) * (jib ? .04 : .38)
    const camber = (.167 + .067 * t) * Math.sin(u * Math.PI)
    const x = chord * (camber + u * (.12 + .13 * t)) * (jib ? .86 : 1)
    return v(x, y, luff - u * chord)
  }
  const xyz = fabric.attributes.position
  for (let i = 0; i < xyz.count; i++) {
    const p = point((i % (cols + 1)) / cols, Math.floor(i / (cols + 1)) / rows)
    xyz.setXYZ(i, p.x, p.y, p.z)
  }
  fabric.computeVertexNormals()
  const start = mesh.colors.length
  mesh.shape(fabric, ivory, v(0, 0, 0), v(1, 1, 1))
  fabric.dispose()
  const linen = new THREE.Color(jib ? 0xe1e1d7 : 0xfdf8e9)
  const stripe = new THREE.Color(trim)
  const tint = new THREE.Color()
  for (let i = 0; i < xyz.count; i++) {
    const row = Math.floor(i / (cols + 1)), col = i % (cols + 1)
    const band = !jib && (row === 2 || row === 3) || jib && row === 0
    tint.copy(band ? stripe : linen).multiplyScalar(col === 0 || col === cols ? .73 : row % 2 ? .91 : 1)
    tint.toArray(mesh.colors, start + i * 3)
  }
  if (!low) {
    for (const t of [.34, .57, .79]) {
      for (let j = 0; j < cols; j++) {
        mesh.span(point(j / cols, t), point((j + 1) / cols, t), .012, 0xb3ac98, 3)
      }
    }
  }
  mesh.span(point(0, 0), point(0, 1), .018, cord, 4)
  if (!jib) mesh.span(v(0, 1.42, .21), point(1, 0), .049, steel)
}

function sloop(spec, low, index) {
  const mesh = new District()
  hull(mesh, spec.paint)
  const aspect = [1, .86, .96, .92, .89][index]
  const top = 8.4 * aspect
  mesh.post(0, .61, .23, .049, top - .61, 0x67747a, .035, 6)
  mesh.span(v(0, top - .07, .23), v(0, .76, -2.94), .014, cord, 4)
  mesh.span(v(0, top - .39, .23), v(0, .89, 2.94), .014, cord, 4)
  mesh.triangle(v(0, top, .23), v(0, top - .28, .23), v(.09, top - .18, -.68), 0xe45c39)
  mesh.box(0, .775, -.1, 1.41, .38, 2.44, ivory)
  mesh.box(0, .946, -.11, 1.34, .261, 2.09, pane)
  mesh.box(0, 1.102, -.11, 1.39, .091, 2.22, ivory)
  mesh.box(0, 1.164, -.32, .84, .068, .81, 0x8a9ea0)
  mesh.box(0, .72, -2.13, 1.12, .16, 1.3, teak)
  mesh.box(0, .792, -2.05, .81, .053, 1, 0x505d61)
  for (const side of [-1, 1]) {
    mesh.span(v(side * .88, .63, -.26), v(0, top - .36, .23), .013, cord, 4)
    mesh.span(v(0, top * .6, .21), v(side * .54, top * .61, .21), .029, steel, 4)
    for (const z of [-1.1, -.36, .39, .9]) mesh.box(.677 * side, 1.008, z, .05, .17, .072, ivory)
    mesh.box(.625 * side, .801, -2.05, .19, .275, 1.39, ivory)
    if (low) continue
    const rail = [[.56, -.01, -2.88], [.92, -.06, -1.58], [.976, -.06, -.12], [.72, .015, 1.44], [.06, .22, 2.88]]
    let last
    for (const [x, h, z] of rail) {
      const p = v(side * x, .98 + h, z)
      mesh.post(p.x, p.y - .36, z, .018, .36, steel, .018, 4)
      if (last) mesh.span(last, p, .012, 0xb3b2a0, 3)
      last = p
    }
    for (const z of [-1.43, -.74]) {
      mesh.post(side * 1.02, .25, z, .068, .42, 0xe5dec8, .065, 5)
      mesh.post(side * 1.02, .59, z, .071, .09, spec.trim, .071, 5)
    }
  }
  sail(mesh, false, spec.trim, low, aspect)
  sail(mesh, true, spec.trim, low, aspect)
  return mesh
}

export function buildAnchorage(scene, seaLevel, quality) {
  const boats = moorings.map((spec, i) => {
    const boat = sloop(spec, quality === 'low', i).finish(scene, 'Solis / sloop ' + (i + 1), false, 0x8c909a)
    boat.position.set(spec.x, seaLevel, spec.z)
    boat.scale.setScalar(spec.length / 6)
    return boat
  })
  const update = time => {
    for (const [i, boat] of boats.entries()) {
      const { x, z, yaw } = moorings[i]
      boat.position.y = seaLevel + swellAt(x, z, time)
      const t = time + 7.2 * i
      const heel = .047 * Math.sin(1.61 * t) + .018 * Math.sin(2.16 * t)
      boat.rotation.set(.024 * Math.sin(1.38 * t), yaw + .027 * Math.sin(t * .46), heel, 'YXZ')
    }
  }
  update(0)
  return update
}
