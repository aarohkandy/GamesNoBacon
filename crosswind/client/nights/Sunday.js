// Sunday, "The Broadcast": the fallen clock face.
// Owner: blackwater. PLACES.md has the plan.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildBlaze } from '../fires.js'
import { WALL } from './Tuesday.js'

// A field left out keeps today's value. fog: [colour, near, far]. sky: [zenith, horizon]. key: [colour,
// intensity, position]. exposure (times today's). rain: 0..1.6. lampTint (avenue lamps). lampLevel.
// fires: [brazier, north car, west car] lit or not.
export const row = { fog: [0x0d1a1e, 14, 100], key: [0x7fa0a8, .35], lampLevel: .6, rain: 1.6 }

// Where the dial was (skyline-station.js) and where it hangs now: low, leaning out over the court.
const SEAT = { x: 0, y: 21.11, z: -38.57, r: 3.774 }
export const FALL = { x: 2.2, y: 14.5, z: -34.6, roll: .49, pitch: .21 }
const OPAL = 0xd8eee4

let seed = 1917
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)

// The dial's triangles with a ragged wedge of the glass knocked out, from four o'clock towards six.
function broken(geometry) {
  const position = geometry.getAttribute('position'), from = geometry.index.array, keep = []
  for (let i = 0; i < from.length; i += 3) {
    let x = 0, y = 0
    for (let k = 0; k < 3; k++) { x += position.getX(from[i + k]) / 3; y += position.getY(from[i + k]) / 3 }
    const far = Math.hypot(x, y) / SEAT.r, turn = Math.atan2(x, y)
    const gone = far < 1.02 && turn > 1.9 + .13 * Math.sin(far * 11) && turn < 3.1 + .16 * Math.sin(far * 8 + 2)
    if (!gone) keep.push(from[i], from[i + 1], from[i + 2])
  }
  const made = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(geometry.attributes)) made.setAttribute(name, attribute)
  made.setIndex(keep)
  return made
}

// A copy of the clock as it stood, broken, in its iron drum.
function face(source) {
  const group = new THREE.Group()
  group.name = 'Sunday / fallen face'
  group.position.set(FALL.x, FALL.y, FALL.z)
  group.rotation.set(FALL.pitch, 0, FALL.roll)
  let glass = null
  for (const part of source?.children ?? []) {
    const mesh = /** @type {THREE.Mesh} */ (part)
    if (/hour|minute/.test(mesh.name)) {
      const hand = mesh.clone()
      hand.name = 'Sunday / ' + mesh.name.split('clock ')[1] + ' hand'
      // Stopped, and sprung off the glass.
      const hour = /hour/.test(mesh.name)
      hand.rotation.set(hour ? 0 : .14, hour ? 0 : -.06, hour ? .72 : -2.3)
      group.add(hand)
    } else {
      let material = /** @type {THREE.Material} */ (mesh.material)
      if (/dial$/.test(mesh.name)) {
        glass = /** @type {THREE.MeshBasicMaterial} */ (material.clone())
        glass.color.set(OPAL).multiplyScalar(1.5)
        material = glass
      }
      const copy = new THREE.Mesh(broken(mesh.geometry), material)
      copy.name = 'Sunday / face ' + mesh.name.split('/ ').pop()
      group.add(copy)
    }
  }
  // The drum behind: its rim, its back plate, and the bars of the works seen through the gap.
  const reach = SEAT.r * 1.16
  const rim = new THREE.CylinderGeometry(reach, reach, .62, 56, 1, true).rotateX(Math.PI / 2).translate(0, 0, -.27)
  const back = new THREE.CircleGeometry(reach, 56).translate(0, 0, -.58)
  const bars = [[0, .13], [1.25, .09], [2.45, .11], [-.8, .08]].map(([turn, thick]) =>
    new THREE.BoxGeometry(thick, reach * 1.9, thick).rotateZ(turn).translate(0, 0, -.3))
  const drum = new THREE.Mesh(mergeGeometries([rim, back, ...bars]), new THREE.MeshStandardMaterial({ color: 0x23282a, roughness: .5, metalness: .7, side: THREE.DoubleSide }))
  drum.name = 'Sunday / face drum'
  drum.castShadow = true
  group.add(drum)
  return { group, glass }
}

// Two chains from the old seat down to the drum's shoulders, link by link.
function chains(hung) {
  hung.updateMatrixWorld(true)
  const runs = [-1, 1].map(side => [new THREE.Vector3(side * 2.6, 23.9, -38.4), new THREE.Vector3(side * 2.4, 3.55, -.3).applyMatrix4(hung.matrixWorld)])
  const counts = runs.map(([a, b]) => Math.ceil(a.distanceTo(b) / .24))
  const links = new THREE.InstancedMesh(new THREE.TorusGeometry(.14, .038, 5, 10).scale(1, 1.25, 1),
    new THREE.MeshStandardMaterial({ color: 0x2b2826, roughness: .55, metalness: .75 }), counts[0] + counts[1])
  links.name = 'Sunday / chains'
  links.castShadow = true
  const at = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), along = new THREE.Vector3()
  let n = 0
  runs.forEach(([a, b], r) => {
    along.subVectors(b, a).normalize()
    for (let i = 0; i < counts[r]; i++) {
      at.position.lerpVectors(a, b, (i + .5) / counts[r])
      at.quaternion.setFromUnitVectors(up, along)
      at.rotateY(i % 2 * Math.PI / 2 + (rand() - .5) * .3)
      at.updateMatrix()
      links.setMatrixAt(n++, at.matrix)
    }
  })
  return links
}

// The hole the face left: black to the back, its stone lip broken, a fire behind it.
function seat(group) {
  const hole = new THREE.Mesh(new THREE.CircleGeometry(3.9, 48), new THREE.MeshBasicMaterial({ color: 0x040302 }))
  hole.position.set(SEAT.x, SEAT.y, SEAT.z + .2)
  hole.name = 'Sunday / empty seat'
  group.add(hole)
  const stones = new THREE.InstancedMesh(new THREE.BoxGeometry(.44, .24, .3), new THREE.MeshStandardMaterial({ color: 0x8a8479, roughness: .9 }), 90)
  stones.name = 'Sunday / broken lip'
  const at = new THREE.Object3D(), tone = new THREE.Color()
  for (let i = 0; i < stones.count; i++) {
    const a = i / stones.count * Math.PI * 2 + rand() * .1, r = 3.7 + rand() * .75
    at.position.set(SEAT.x + Math.cos(a) * r, SEAT.y + Math.sin(a) * r, SEAT.z + .2 + rand() * .3)
    at.rotation.set((rand() - .5) * .8, (rand() - .5) * .8, a + (rand() - .5))
    at.scale.set(.6 + rand() * rand() * 2, .6 + rand(), .6 + rand())
    at.updateMatrix()
    stones.setMatrixAt(i, at.matrix)
    stones.setColorAt(i, tone.setScalar(rand() < .4 ? .3 : .7 + rand() * .4))
  }
  group.add(stones)
  const fire = buildBlaze({ x: SEAT.x, z: SEAT.z + .55, size: 1.5 }, [
    [0, .9, 0, 2.6, 3.4, 1.05], [-1.5, .5, 0, 1.6, 2.4, 1], [1.6, .6, 0, 1.7, 2.6, 1], [-.6, 1.6, -.02, 1.5, 3, .96],
    [.9, 1.5, -.02, 1.3, 2.6, .95], [-2.3, 1.2, 0, 1, 1.6, .9], [2.3, 1.4, 0, .9, 1.5, .9], [0, 0, .05, 3.4, 1.2, .92]
  ], [[0, 0, 0, .01, .01, 0]])
  fire.root.name = 'Sunday / fire in the tower'
  fire.root.position.y = SEAT.y - 3.1
  fire.root.getObjectByName('Fire / burning bed').visible = false
  group.add(fire.root)
  return fire
}

// Tuesday's hole, boarded over with whatever the Corporation had.
function boards(group) {
  const planks = Array.from({ length: 11 }, (_, i) => {
    const plank = new THREE.BoxGeometry(4.4 + rand() * 1.6, .4, .07)
    plank.rotateZ((rand() - .5) * (i > 8 ? 1.5 : .12))
    return plank.translate(WALL.x + (rand() - .5) * .5, WALL.y - 2.4 + (i % 9) * .58, WALL.z + .06 + (i > 8 ? .08 : 0))
  })
  const mesh = new THREE.Mesh(mergeGeometries(planks), new THREE.MeshStandardMaterial({ color: 0x5c4a38, roughness: .88 }))
  mesh.name = 'Sunday / boarded hole'
  group.add(mesh)
}

/** ctx: { scene, map, quality, b: { ground(x, z), find(name) }, lights: { spot1, spot2, point }, row, night, card(), cone() } */
export function build(ctx) {
  const group = new THREE.Group()
  const real = ctx.b.find('Blackwater / clock face')
  const { group: hung, glass } = face(real)
  group.add(hung, chains(hung))
  const fire = seat(group)
  boards(group)
  const { spot1, spot2, point } = ctx.lights
  return {
    group,
    shown(on) {
      if (real) real.visible = !on
    },
    update(time, _game) {
      // It swings a little on its chains in the wind, and its current comes and goes.
      hung.rotation.z = FALL.roll + .035 * Math.sin(time * 1.1) + .008 * Math.sin(time * 4.7)
      const stutter = Math.sin(time * 31) + Math.sin(time * 9.7) + Math.sin(time * 2.3) > 1.7 ? .2 : 1
      glass?.color.set(OPAL).multiplyScalar(1.5 * (.4 + .6 * stutter))
      fire.tick(time)
      point.color.set(0xff6a1e)
      point.position.set(SEAT.x, SEAT.y - .4, SEAT.z + 1.2)
      point.distance = 25
      point.intensity = 600 * (1 + .2 * Math.sin(time * 6.3) + .14 * Math.sin(time * 13.9))
      spot1.color.set(OPAL)
      spot1.position.set(FALL.x, FALL.y - 1, FALL.z + .6)
      spot1.target.position.set(FALL.x, 0, -28)
      spot1.distance = 42
      spot1.angle = .55
      spot1.penumbra = .6
      spot1.intensity = 900 * stutter
      spot1.userData.beam = .3 * stutter
      // The searchlight that was looking for the strikers lies broken, pointing at the cloud.
      const spark = Math.sin(time * 17) + Math.sin(time * 5.3) > .4 ? 1 : .08
      spot2.color.set(0xcfe4ff)
      spot2.position.set(-13, 12.6, -37)
      spot2.target.position.set(-24, 42, -26)
      spot2.distance = 60
      spot2.angle = .09
      spot2.penumbra = .4
      spot2.intensity = 260 * spark
      spot2.userData.beam = .45 * spark
    }
  }
}
