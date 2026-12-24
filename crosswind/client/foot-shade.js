// What sits things on the ground and shows that a lamp is on: a soft dark foot round cover (Blackwater, Frostline)
// and a warm pool under each of Frostline's pendants. Two meshes, two plain materials, built at load.
import * as THREE from 'three'
import { boxes as stormBoxes } from '../shared/storm.js'
import { boxes as ridgeBoxes } from '../shared/ridge.js'
import { rooms } from './ridge-light.js'
import { streetHeight } from './rainstreet-height.js'

const COVER = { storm: ['crate', 'barrier', 'counter', 'rubble'], ridge: ['bin'] }

function mesh(scene, name, points, colours, blending) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4))
  const made = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false,
    fog: false, blending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }))
  made.name = name
  scene.add(made)
}

export function footShade(scene, map) {
  if (!COVER[map]) return
  const ground = map === 'storm' ? streetHeight : () => 0
  const points = [], colours = []
  const put = ([x, z], r, g, b, a) => { points.push(x, ground(x, z) + .012, z); colours.push(r, g, b, a) }
  const reach = .5, dark = .6
  for (const box of map === 'storm' ? stormBoxes : ridgeBoxes) {
    if ((box.y || 0) > .05 || !COVER[map].includes(box.kind)) continue
    const x0 = box.x - box.w / 2, x1 = box.x + box.w / 2, z0 = box.z - box.d / 2, z1 = box.z + box.d / 2
    // Round the footprint: each step of the inner edge with its partner out on the ground.
    const rim = []
    const corners = [[x0, z0, -1, -1], [x1, z0, 1, -1], [x1, z1, 1, 1], [x0, z1, -1, 1]]
    corners.forEach(([x, z, sx, sz], i) => {
      const [nx, nz] = corners[(i + 1) % 4]
      const out = [[0, -1], [1, 0], [0, 1], [-1, 0]][i], before = [[-1, 0], [0, -1], [1, 0], [0, 1]][i]
      const turn = Math.atan2(before[1], before[0])
      for (let k = 0; k <= 3; k++) rim.push([[x, z], [x + Math.cos(turn + k * Math.PI / 6) * reach, z + Math.sin(turn + k * Math.PI / 6) * reach]])
      const steps = Math.ceil(Math.hypot(nx - x, nz - z) / .8)
      for (let k = 1; k < steps; k++) {
        const px = x + (nx - x) * k / steps, pz = z + (nz - z) * k / steps
        rim.push([[px, pz], [px + out[0] * reach, pz + out[1] * reach]])
      }
    })
    rim.forEach(([inner, outer], i) => {
      const [inner2, outer2] = rim[(i + 1) % rim.length]
      for (const [p, a] of [[inner, dark], [outer, 0], [outer2, 0], [inner, dark], [outer2, 0], [inner2, dark]]) put(p, 0, 0, 0, a)
    })
  }
  mesh(scene, 'Feet of the cover', points, colours, THREE.NormalBlending)
  if (map !== 'ridge') return
  const light = [], tint = [], sides = 24
  for (const lamp of rooms.flatMap(room => room.lamps).filter(lamp => lamp.kind === 'pendant')) {
    const ring = (r, i) => [lamp.x + Math.cos(i * Math.PI * 2 / sides) * r, .018, lamp.z + Math.sin(i * Math.PI * 2 / sides) * r]
    // bright under the shade, most of it gone by 1.2 m, nothing at 2.6 m
    const bands = [[0, .2], [.6, .15], [1.3, .07], [2.6, 0]]
    for (let b = 0; b < 3; b++) for (let i = 0; i < sides; i++) {
      const [r0, a0] = bands[b], [r1, a1] = bands[b + 1]
      for (const [r, a, k] of [[r0, a0, i], [r1, a1, i], [r1, a1, i + 1], [r0, a0, i], [r1, a1, i + 1], [r0, a0, i + 1]]) {
        light.push(...ring(r, k))
        tint.push(lamp.color[0], lamp.color[1] * .9, lamp.color[2] * .8, a)
      }
    }
  }
  mesh(scene, 'Pools under the pendants', light, tint, THREE.AdditiveBlending)
}
