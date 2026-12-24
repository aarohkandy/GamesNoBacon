// The hands at the balloon's cable (Wednesday; round2/leads/crosswind/WOW.md): long cutters, the three
// strands they are working through, and where each hand lies on them. weapon-view.js holds it beside
// the field-wire tools and poses the arms on it.
import * as THREE from 'three'
import { BOY, STRANDS } from '../shared/night-rules.js'
import { createPose } from './weapon-arms.js'
import { boyHands } from './boy-sound.js'

export const CABLE = 'Cut the balloon cable'
const { clamp, lerp, smoothstep } = THREE.MathUtils
const v = (x, y, z) => new THREE.Vector3(x, y, z)
// The pivot in view space, how far the handles are tipped toward the eye, and where a hand takes one.
const PIVOT = v(0, -.14, -.55), TIP = -.75, GRIP_X = .088, GRIP_Y = -.124, REST = .1
// The gun stays down this long after the last strand.
const BEAT = .9

export function createCableWork() {
  const group = new THREE.Group()
  group.name = 'Cable in hand'
  group.visible = false
  const steel = new THREE.MeshStandardMaterial({ color: 0x8b9095, roughness: .3, metalness: .9 })
  const iron = new THREE.MeshStandardMaterial({ color: 0x3a3d41, roughness: .45, metalness: .85 })
  const wrap = new THREE.MeshStandardMaterial({ color: 0x1c1512, roughness: .55 })
  const rope = new THREE.MeshStandardMaterial({ color: 0x74291b, roughness: .55, metalness: .25 })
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
  const halves = [1, -1].map(side => {
    const half = new THREE.Group()
    const jaw = new THREE.Shape()
    jaw.moveTo(0, -.008)
    for (const [x, y] of [[.016, -.01], [.03, .012], [.028, .042], [.012, .064], [.002, .06], [.001, .006]]) jaw.lineTo(-side * x, y)
    const head = mesh(new THREE.ExtrudeGeometry(jaw, { depth: .009, bevelEnabled: true, bevelSize: .0015, bevelThickness: .0015, bevelSegments: 1 }), iron, half)
    head.position.z = side * .0016 - .0045
    // The ground edge of the jaw, which catches what light there is.
    tube([v(-side * .002, .012, side * .002), v(-side * .0025, .036, side * .002), v(-side * .006, .061, side * .002)], .0024, steel, half, 8)
    tube([v(0, 0, 0), v(side * .016, -.03, 0), v(side * .048, -.074, 0), v(side * .086, -.121, 0)], .0075, iron, half)
    tube([v(side * .05, -.077, 0), v(side * .086, -.121, 0), v(side * .112, -.158, 0), v(side * .13, -.19, 0)], .0125, wrap, half, 16)
    cutters.add(half)
    return { half, side }
  })
  mesh(new THREE.CylinderGeometry(.009, .009, .022, 14).rotateX(Math.PI / 2), steel, cutters)
  group.add(cutters)

  // The cable through the jaws: up out of the winch at the lower right and away to the left.
  const mouth = PIVOT.clone().add(v(0, .036, 0).applyEuler(cutters.rotation))
  const run = new THREE.CatmullRomCurve3([v(.34, -.4, -.5), v(.13, -.22, -.55), mouth, v(-.2, -.085, -.63), v(-.48, -.075, -.68), v(-.95, -.09, -.76)])
  // Where along it the jaws are.
  let cutAt = 0
  for (let i = 0, best = 9; i <= 200; i++) {
    const d = run.getPointAt(i / 200).distanceTo(mouth)
    if (d < best) best = d, cutAt = i / 200
  }
  const strands = [0, 1, 2].map(i => {
    const at = (u, peel = 0, away = 1) => {
      const p = run.getPointAt(clamp(u, 0, 1)), angle = i * Math.PI * 2 / 3 + u * 58
      const reach = .0072 + peel * .03
      return p.add(v(Math.cos(angle) * reach * .5 + peel * .012 * (i - 1), Math.sin(angle) * reach + peel * .02 * (i === 1 ? -1 : 1), Math.cos(angle) * reach + peel * .008 * away))
    }
    const stretch = (from, to, fray) => Array.from({ length: 30 }, (_, k) => {
      const u = lerp(from, to, k / 29)
      return at(u, fray == null ? 0 : Math.max(0, 1 - Math.abs(u - fray) / .075) ** 2)
    })
    const whole = tube(stretch(0, 1), .0062, rope, group, 110)
    const broken = new THREE.Group()
    group.add(broken)
    // Each strand gives a little apart from its neighbours, its ends sprung into bright threads.
    const gap = .014 + i * .006
    for (const [from, to, end, way] of [[0, cutAt - gap, cutAt - gap, 1], [cutAt + gap, 1, cutAt + gap, -1]]) {
      tube(stretch(from, to, end), .0062, rope, broken, 60)
      const tip = at(end, 1), inward = run.getTangentAt(clamp(end, 0, 1)).multiplyScalar(way)
      for (let k = 0; k < 5; k++) {
        const a = k * 1.9 + i
        tube([tip, tip.clone().addScaledVector(inward, .01).add(v(Math.cos(a) * .006, Math.sin(a) * .006, 0)),
          tip.clone().addScaledVector(inward, .02).add(v(Math.cos(a) * .016, Math.sin(a) * .016, Math.sin(a * 2) * .006))], .0011, steel, broken, 6)
      }
    }
    broken.visible = false
    return { whole, broken }
  })

  // Where each hand has moved from its pose, as the handles close and the tool jumps.
  const right = v(0, 0, 0), left = v(0, 0, 0)
  const grip = (side, open, to) => to.set(side * GRIP_X, GRIP_Y, 0).applyAxisAngle(v(0, 0, 1), side * open).applyEuler(cutters.rotation)
  const rest = { [1]: grip(1, REST, v(0, 0, 0)), [-1]: grip(-1, REST, v(0, 0, 0)) }
  let on = false, beat = 0, bite = 9, gone = 0, wasCut = false, clock = 0, squeeze = 0

  /** Fists over the two handles, knuckles up: one for each arm of `arms`. */
  function poses(arms) {
    const axis = v(.57, -.82, 0).applyEuler(cutters.rotation)
    return Object.fromEntries([['right', 'R', 1], ['left', 'L', -1]].map(([name, arm, side]) => {
      const along = v(axis.x * side, axis.y, axis.z)
      const flat = way => way.addScaledVector(along, -way.dot(along)).normalize()
      const palm = flat(v(-side * .25, -.92, -.3)), forward = flat(v(-side * .5, .06, -.86))
      const knuckle = PIVOT.clone().add(rest[side]).addScaledVector(palm, -.022).addScaledVector(forward, .014)
      return [name, createPose(arms.sides[arm], {
        knuckle: knuckle.toArray(), forward: forward.toArray(), palm: palm.toArray(),
        thumb: [[-side * .75, -.45, -.5], [-side * .35, -.75, -.55], [side * .05, -.9, -.45]],
        curl: [[42, 68, 50], [52, 78, 55], [58, 82, 58], [62, 84, 58]]
      })]
    }))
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
    for (const [i, strand] of strands.entries()) {
      strand.whole.visible = i >= gone
      strand.broken.visible = i < gone
    }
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
