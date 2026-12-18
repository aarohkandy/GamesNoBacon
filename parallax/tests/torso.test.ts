import { describe, expect, it } from 'vitest'
import { TorsoControls } from '../src/torso'
import { Gestures } from '../src/gestures'
import type { Landmark } from '../src/tracking'

type Position = { distance?: number; sway?: number; dip?: number; width?: number; center?: number; incline?: number }

// Positive sway is the player's right. Simulate perspective from the image center,
// including an off-axis player whose image shifts when they lean closer.
function pose({ distance = 1, sway = 0, dip = 0, width = .24, center = .5, incline = 0 }: Position = {}) {
  const w = width * distance
  const x = .5 + (center - .5) * distance - sway * w
  const y = .5 - .09 * distance + .6 * w * dip
  const p: Landmark[] = Array.from({length: 33}, () => ({x: 0, y: 0, visibility: 0}))
  p[0] = { x, y: y - w * .6 }
  p[11] = { x: x + w * .5, y: y + incline * w }
  p[12] = { x: x - w * .5, y: y - incline * w }
  return p
}

function sequence(base: Position = {}, interval = 60) {
  const controls = new TorsoControls()
  let t = 0
  function frame(p: readonly Landmark[] | undefined, ms = interval) {
    t += ms
    return controls.update(p, t)
  }
  function hold(position: Position = {}, frames = 10) {
    return Array.from({length: frames}, () => frame(pose({...base, ...position})))
  }
  hold({}, 12)
  return { frame, hold, controls }
}

const stopped = {forward: 0, turn: 0, run: false, jump: false}

describe('hands-free torso navigation', () => {
  it('stays still through warm-up, everyday breathing, tracking noise and shoulder asymmetry', () => {
    const s = sequence({width: .4, center: .55, incline: .1})
    for (let i = 0; i < 100; i++) {
      const f = Math.sin(i * .46)
      expect(s.hold({distance: 1 + .035 * f, dip: .09 * f, sway: .045 * f}, 1)[0]).toMatchObject(stopped)
    }
  })
  it.each([42, 85, 140])('walks, runs, brakes and backs up with no visible wrists or hips at %i ms', ms => {
    const s = sequence({width: .18, center: .4}, ms)
    const walk = s.hold({distance: 1.125}).at(-1)!
    expect(walk.forward).toBeGreaterThan(.75)
    expect(walk.run).toBe(false)
    expect(walk.turn).toBe(0)
    expect(s.hold({distance: 1.2}).at(-1)).toMatchObject({run: true, turn: 0})
    expect(s.hold({}, 1)[0]).toMatchObject(stopped)
    const retreat = s.hold({distance: .87}).at(-1)!
    expect(retreat.forward).toBeLessThan(-.6)
    expect(retreat.run).toBe(false)
    expect(retreat.turn).toBe(0)
  })
  it('filters isolated depth noise and does not confuse swiveling shoulders with retreat', () => {
    const s = sequence()
    expect(s.hold({distance: 1.17}, 1)[0]).toMatchObject(stopped)
    expect(s.hold({}, 1)[0]).toMatchObject(stopped)
    const twist = pose()
    twist[11].x -= .018
    twist[12].x += .018
    twist[11].z = -.08
    twist[12].z = .08
    for (let i = 0; i < 10; i++) expect(s.frame(twist).forward).toBe(0)
  })
  it('walks on a small seated lean, accelerates into a run and stops on release', () => {
    const s = sequence({width: .42, center: .56}, 50)
    const walk = s.hold({distance: 1.06}, 4)
    expect(walk[1]).toMatchObject(stopped)
    expect(walk[3].forward).toBeGreaterThan(.2)
    expect(walk[3].run).toBe(false)
    const run = s.hold({distance: 1.155}).at(-1)!
    expect(run.forward).toBeGreaterThan(.95)
    expect(run.run).toBe(true)
    expect(s.hold({distance: 1.03}, 1)[0]).toMatchObject(stopped)
  })
  it('keeps the first resting pose when a long lean starts during warm-up', () => {
    const controls = new TorsoControls()
    expect(controls.update(pose(), 0)).toMatchObject(stopped)
    for (let t = 60; t <= 12000; t += 60) {
      const state = controls.update(pose({distance: 1.105}), t)
      if (t >= 600) expect(state.forward).toBeGreaterThan(.45)
    }
    for (let t = 12060; t <= 12600; t += 60) expect(controls.update(pose(), t)).toMatchObject(stopped)
  })
  it.each([11, 12])('ignores one-sided reaches with shoulder %i while the head stays still', shoulder => {
    const s = sequence()
    for (const drift of [-.024, .024]) {
      const reach = pose()
      reach[shoulder].x += drift
      reach[shoulder + 4] = {x: reach[shoulder].x, y: .32}
      for (let i = 0; i < 8; i++) expect(s.frame(reach)).toMatchObject(stopped)
      expect(s.frame(pose())).toMatchObject(stopped)
    }
  })
  it('allows a seated lean while aiming and turning when the head moves closer too', () => {
    const controls = new TorsoControls()
    const sample = (t: number, reach = false, lean = 1) => {
      const p = pose({distance: lean, width: .42, sway: reach ? .18 : 0})
      if (t > 0) {
        p[2] = {x: p[0].x + .034 * lean, y: p[0].y - .03}
        p[5] = {x: p[0].x - .034 * lean, y: p[0].y - .03}
      }
      if (reach) {
        p[16] = {x: p[12].x, y: .31}
        p[12].x -= .036
        p[0].x += .012
        p[0].y = p[11].y - .42 * .6
      }
      return controls.update(p, t)
    }
    for (let t = 0; t < 600; t += 60) sample(t)
    for (let t = 600; t < 1200; t += 60) expect(sample(t, true).forward).toBe(0)
    for (let t = 1200; t < 1800; t += 60) sample(t, true, 1.06)
    const aiming = sample(1800, true, 1.06)
    expect(aiming.turn).toBeGreaterThan(.4)
    expect(aiming.forward).toBeGreaterThan(.5)
    expect(sample(1860, true).forward).toBe(0)
    expect(sample(1920)).toMatchObject(stopped)
  })
  it('times the first step using webcam captures even when delivery stalls', () => {
    const s = sequence()
    const lean = pose({distance: 1.1})
    expect(s.controls.update(lean, 800, 790)).toMatchObject(stopped)
    expect(s.controls.update(lean, 970, 830)).toMatchObject(stopped)
    expect(s.controls.update(lean, 1010, 940).forward).toBeGreaterThan(0)
  })
  it('steers smoothly in mirror space and combines turning with forward movement', () => {
    const s = sequence()
    const right = s.hold({sway: .26, distance: 1.12})
    expect(right[0].turn).toBeLessThan(right.at(-1)!.turn)
    expect(right.at(-1)!.turn).toBeGreaterThan(.65)
    expect(right.at(-1)!.forward).toBeGreaterThan(.6)
    expect(s.hold({}, 1)[0]).toMatchObject(stopped)
    expect(s.hold({sway: -.26}).at(-1)!.turn).toBeLessThan(-.65)
  })
  it('emits one jump for a deliberate dip and rise, never for a nod or a held crouch', () => {
    const s = sequence()
    const nod = pose()
    nod[0].y += .06
    for (let i = 0; i < 6; i++) expect(s.frame(nod).jump).toBe(false)
    expect(s.hold({}, 1)[0].jump).toBe(false)
    const hop = [...s.hold({dip: .21}, 2), ...s.hold({dip: .39}, 3), ...s.hold({dip: .18}, 1), ...s.hold()]
    expect(hop.filter(state => state.jump)).toHaveLength(1)
    const crouch = [...s.hold({dip: .42}, 23), ...s.hold()]
    expect(crouch.some(state => state.jump)).toBe(false)
  })
  it('stops immediately on loss and waits for neutral before allowing an old command to resume', () => {
    const s = sequence()
    const moving = {distance: 1.2, sway: .26}
    expect(s.hold(moving).at(-1)!.run).toBe(true)
    expect(s.frame(undefined)).toMatchObject(stopped)
    for (const state of s.hold(moving)) expect(state).toMatchObject(stopped)
    s.hold()
    expect(s.hold(moving).at(-1)!.run).toBe(true)
    expect(s.frame(pose(moving), 400)).toMatchObject(stopped)
    expect(s.frame([])).toMatchObject(stopped)
    expect(s.frame(pose(), 0)).toMatchObject(stopped)
    const invalid = pose(moving)
    invalid[0].x = Number.NaN
    expect(s.frame(invalid)).toMatchObject(stopped)
  })
  it('clears jump and movement history when switching posture or recalibrating', () => {
    const s = sequence()
    s.hold({dip: .4}, 4)
    s.controls.reset()
    for (const state of s.hold({width: .35, center: .44})) expect(state).toMatchObject(stopped)
    expect(s.hold({width: .35, center: .44, distance: .87}).at(-1)!.forward).toBeLessThan(-.6)
  })
})

it('keeps ordinary torso movements inside the player lock and brakes on a lost pose', () => {
  const tracker = new Gestures()
  const torso = new TorsoControls()
  let time = 0
  const tick = (position: Position | null) => {
    const p = position ? pose(position) : undefined
    time += 65
    const tracking = tracker.update({time, poses: p ? [p] : [], hands: []})
    return torso.update(tracking.status === 'locked' ? p : undefined, time)
  }
  for (let i = 0; i < 25; i++) expect(tick({})).toMatchObject(stopped)
  for (let i = 0; i < 9; i++) tick({distance: 1 + i * .021, sway: i * .024})
  expect(tick({distance: 1.2, sway: .2}).run).toBe(true)
  for (let i = 9; i >= 0; i--) tick({distance: 1 + i * .021, sway: i * .024})
  const jumps = [.1,.2,.33,.4,.35,.21,.1,0].map(dip => tick({dip}))
  expect(jumps.filter(command => command.jump)).toHaveLength(1)
  for (let i = 1; i <= 8; i++) tick({distance: 1 - i * .016})
  expect(tick({distance: .87}).forward).toBeLessThan(-.5)
  expect(tick(null)).toMatchObject(stopped)
})
