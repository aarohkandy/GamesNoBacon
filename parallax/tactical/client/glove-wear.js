import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// All points are in the local millimetre frame of a single phalanx. Run the
// leather under the nail guard, then draw it in tight at the bending crease.
const section = [
  [1, .1], [.98, .7], [.83, 1.12], [.52, 1.23], [0, 1.29],
  [-.52, 1.23], [-.83, 1.12], [-.98, .7], [-1, .1],
  [-.96, -.46], [-.65, -.88], [-.23, -1.05], [.32, -1.03], [.74, -.81], [.97, -.38]
]
const sizes = [10.5, 10.7, 10.1, 8.9, 13.5]

// The soft inserts between guards collect grime where they fold. The exposed
// leading edges of the index and thumb polish up against the charge cell.
function burnish({ skinIndex, color, position }) {
  for (let i = 0; i < color.count; i++) {
    const bone = skinIndex.getX(i)
    if (bone < 3) continue
    const digit = Math.floor((bone - 3) / 3)
    const y = position.getY(i), x = Math.abs(position.getX(i)) / sizes[digit]
    const r = color.getX(i), g = color.getY(i), b = color.getZ(i)
    if (r > 3 * g) continue
    const soft = b > g * 1.8
    const edge = Math.max(0, (x - .55) * 2)
    const light = (y < 1 ? .52 : 1) * (soft ? .76 : 1 - edge * .53)
    const buff = (digit === 0 || digit === 4) && y > 4 ? .037 * edge : 0
    color.setXYZ(i, r * light + buff, g * light + buff, b * light + buff)
  }
}

export function tailorFingers(mesh, left) {
  const original = mesh.geometry
  burnish(original.attributes)
  const position = [], color = [], index = [], bone = [], weight = []

  // Loft a band over the actual padded profile. Each point carries the same
  // rigid skin weight as the segment underneath, including on a full pinch.
  function band(id, radius, centre, tilt, rows, tint, fray = 0) {
    const n = section.length
    for (const [j, [height, scale, shade]] of rows.entries()) {
      const base = position.length / 3
      for (const [i, [x,z]] of section.entries()) {
        const lip = fray && j === rows.length - 1 ? fray * (i === 4 ? -1.1 : i === 5 ? .8 : 0) : 0
        const y = centre + height + tilt * x + lip
        const w = radius * scale
        position.push(x * w, y, z * w)
        const k = shade * (z > 0 ? 1 : .63)
        color.push(tint[0] * k, tint[1] * k, tint[2] * k)
        bone.push(id, 0, 0, 0)
        weight.push(1, 0, 0, 0)
        if (j) {
          const a = base + i, b = base + (i + 1) % n
          index.push(a - n, a, b - n, b - n, a, b)
        }
      }
    }
  }
  // Rolled binding on the folded knuckles, pinched into the sides of the
  // fingers. Keep clear of the right index emitter and its tracking point.
  for (const [digit, radius] of sizes.entries()) {
    const next = 4 + digit * 3
    band(next, radius * .91, 3.7, digit === 4 ? -1 : .4, [
      [-4,.87,.25], [-2.1,1.06,.68], [-.3,1.1,1.2], [.8,1.075,.54],
      [1.6,1.08,.91], [2.5,.96,.32]
    ], [.05,.062,.121])
  }
  if (left) {
    // Two overlapping turns of cloth tape over a split support glove. The
    // last torn edge crosses the first at an angle and leaves a dark lip.
    band(3, sizes[0], 21, 1.8, [
      [-6,.95,.17], [-5.5,1.047,.43], [-4.6,1.061,1.1], [3.6,1.013,.7], [4.7,.95,.28]
    ], [.34,.249,.142])
    band(3, sizes[0], 25, -2.7, [
      [-3.8,.99,.15], [-3.2,1.07,.32], [-2.3,1.08,1.03], [2.8,1.022,.8], [3.4,1.02,1.3], [3.7,.9,.32]
    ], [.44,.327,.193], 1)
  }
  const binding = new THREE.BufferGeometry()
  binding.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  binding.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  binding.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bone, 4))
  binding.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4))
  binding.setIndex(index)
  binding.computeVertexNormals()
  mesh.geometry = mergeGeometries([original, binding])
  original.dispose()
  binding.dispose()
}
