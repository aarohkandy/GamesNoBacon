// The hands at the balloon's cable (Wednesday; round2/leads/crosswind/WOW.md): long cutters and where
// each hand lies on them. weapon-view.js holds it beside the field-wire tools and poses the arms on it.
// The cable and its strands are the ones in the street (night-things.js), which he faces from the winch.
import * as THREE from 'three'
import { BOY, STRANDS } from '../shared/night-rules.js'
import { createPose } from './weapon-arms.js'
import { boyHands, CABLE } from './boy-sound.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const v = (x, y, z) => new THREE.Vector3(x, y, z)
// The pivot in view space, how far the handles are tipped toward the eye, and where a hand takes one.
// Small and low, on the cable where it leaves the drum: higher, they lay across the basket and the man.
const SIZE = .72
// The handles splay wider than the jaws, or the smaller tool brings his two fists into each other.
const SPREAD = 1.45
const PIVOT = v(0, -.215, -.55), TIP = -.75, GRIP_X = .088 * SPREAD * SIZE, GRIP_Y = -.124 * SIZE, REST = .1
// The gun stays down this long after the last strand.
const BEAT = .9

export function createCableWork() {
  const group = new THREE.Group()
  group.name = 'Cable in hand'
  group.visible = false
  const steel = new THREE.MeshStandardMaterial({ color: 0x8b9095, roughness: .3, metalness: .9 })
  const iron = new THREE.MeshStandardMaterial({ color: 0x3a3d41, roughness: .45, metalness: .85 })
  const wrap = new THREE.MeshStandardMaterial({ color: 0x1c1512, roughness: .55 })
  const mesh = (geometry, material, to = group) => {
    const m = new THREE.Mesh(geometry, material)
    m.frustumCulled = false
    to.add(m)
    return m
  }
  const tube = (points, radius, material, to, segments = 24) =>
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, radius, 7), material, to)

  // The cutters: each half is a jaw on one side of the pivot and its handle on the other.
  const cutters = new THREE.Group()
  cutters.position.copy(PIVOT)
  cutters.rotation.x = TIP
  cutters.scale.setScalar(SIZE)
  const halves = [1, -1].map(side => {
    const half = new THREE.Group()
    const jaw = new THREE.Shape()
    jaw.moveTo(0, -.008)
    for (const [x, y] of [[.016, -.01], [.03, .012], [.028, .042], [.012, .064], [.002, .06], [.001, .006]]) jaw.lineTo(-side * x, y)
    const head = mesh(new THREE.ExtrudeGeometry(jaw, { depth: .009, bevelEnabled: true, bevelSize: .0015, bevelThickness: .0015, bevelSegments: 1 }), iron, half)
    head.position.z = side * .0016 - .0045
    // The ground edge of the jaw, which catches what light there is.
    tube([v(-side * .002, .012, side * .002), v(-side * .0025, .036, side * .002), v(-side * .006, .061, side * .002)], .0024, steel, half, 8)
    const out = side * SPREAD
    tube([v(0, 0, 0), v(out * .016, -.03, 0), v(out * .048, -.074, 0), v(out * .086, -.121, 0)], .0075, iron, half)
    tube([v(out * .05, -.077, 0), v(out * .086, -.121, 0), v(out * .112, -.158, 0), v(out * .13, -.19, 0)], .0125, wrap, half, 16)
    cutters.add(half)
    return { half, side }
  })
  const pin = mesh(new THREE.CylinderGeometry(.009, .009, .022, 14).rotateX(Math.PI / 2), steel, cutters), bite_ = v(0, 0, 0)
  // Where the jaws are on the screen, for the cable in the street to pass between them (night-things.js).
  pin.onBeforeRender = (_, __, camera) => {
    bite_.set(0, .034, 0).applyMatrix4(cutters.matrixWorld).project(camera)
    Object.assign(boyHands.jaws, { x: bite_.x, y: bite_.y, at: performance.now() })
  }
  group.add(cutters)

  // Where each hand has moved from its pose, as the handles close and the tool jumps.
  const right = v(0, 0, 0), left = v(0, 0, 0)
  const grip = (side, open, to) => to.set(side * GRIP_X, GRIP_Y, 0).applyAxisAngle(v(0, 0, 1), side * open).applyEuler(cutters.rotation)
  const rest = { [1]: grip(1, REST, v(0, 0, 0)), [-1]: grip(-1, REST, v(0, 0, 0)) }
  let on = false, beat = 0, bite = 9, gone = 0, wasCut = false, clock = 0, squeeze = 0

  /** Fists over the two handles, knuckles up: one for each arm of `arms`. */
  function poses(arms) {
    const axis = v(.72, -.7, 0).applyEuler(cutters.rotation)
    const hand = (arm, side) => {
      const along = v(axis.x * side, axis.y, axis.z)
      const flat = way => way.addScaledVector(along, -way.dot(along)).normalize()
      const palm = flat(v(-side * .25, -.92, -.3)), forward = flat(v(-side * .5, .06, -.86))
      const knuckle = PIVOT.clone().add(rest[side]).addScaledVector(palm, -.022).addScaledVector(forward, .014)
      return createPose(arms.sides[arm], {
        knuckle: knuckle.toArray(), forward: forward.toArray(), palm: palm.toArray(),
        thumb: [[-side * .75, -.45, -.5], [-side * .35, -.75, -.55], [side * .05, -.9, -.45]],
        curl: [[42, 68, 50], [52, 78, 55], [58, 82, 58], [62, 84, 58]]
      })
    }
    return { right: hand('R', 1), left: hand('L', -1) }
  }

  /**
   * Once a frame, before the arms are placed. Returns the progress the hands are to be shown at:
   * held up a beat after the cut, the deed's own otherwise.
   */
  function update(state, progress, link, step) {
    clock += step
    if (progress > 0) on = BOY && state.action === CABLE
    else if (link < .02 && !beat) on = false
    if (boyHands.cut && !wasCut && on && link > .5) beat = BEAT, bite = 0
    wasCut = boyHands.cut
    beat = Math.max(0, beat - step)
    if (boyHands.strands > gone && on) bite = 0
    gone = boyHands.strands
    bite += step

    // The jaws close on the next strand as his hands go through it, spring back, and take the next.
    const marks = boyHands.boy ? STRANDS.map(s => s / STRANDS.at(-1)) : [1]
    const from = gone ? marks[gone - 1] ?? 0 : 0, to = marks[gone] ?? 1
    const near = smoothstep((progress - from) / Math.max(.01, to - from), 0, 1)
    let open = lerp(.24, .04, near)
    if (bite < .32) open = lerp(.015, open, smoothstep(bite, .06, .32))
    if (beat) open = .012
    for (const { half, side } of halves) half.rotation.z = side * open
    // The jolt of a strand going, and the shake in the arms on the slow last one.
    const jolt = bite < .4 ? Math.exp(-11 * bite) * Math.sin(bite * 55) : 0
    const strain = gone === 2 && progress > 0 && !beat ? clamp((progress - marks[1]) / (1 - marks[1]), 0, 1) : 0
    const shakeX = strain * .0022 * Math.sin(clock * 47) + jolt * .006
    const shakeY = strain * .0018 * Math.sin(clock * 61) + jolt * .012 - strain * .006
    cutters.position.set(PIVOT.x + shakeX, PIVOT.y + shakeY, PIVOT.z)
    grip(1, open, right).sub(rest[1]).add(v(shakeX, shakeY, 0))
    grip(-1, open, left).sub(rest[-1]).add(v(shakeX, shakeY, 0))
    squeeze = strain * .5 + (bite < .2 ? .6 : 0)
    return beat ? 1 : progress
  }

  return {
    group, poses, update, right, left,
    /** True while what is in the hands is this and not the field wire. */
    get active() { return on },
    get squeeze() { return squeeze }
  }
}
