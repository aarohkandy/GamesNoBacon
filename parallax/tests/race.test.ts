import { beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { buildRace } from '../src/race'
import { buildUpper } from '../src/upper'
import { Navigator } from '../src/navigation'
import { Player, World, type Pos } from '../src/world'

const world = new World()
const start = { x: 70.6, y: 8, z: -38.5 }
const toast = vi.fn()
const cue = vi.fn()
let race: ReturnType<typeof buildRace>
const fleet = () => world.scene.getObjectByName('Night Mail / lantern fleet')!
const gate = () => world.scene.getObjectByName('Night Mail / delivery gate')!

beforeAll(() => {
  const context = new Proxy({}, { get: () => () => undefined })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
  try {
    world.floor(0, -26, 88, 148, 0)
    buildUpper(world)
    race = buildRace({world, toast, cue})
  } finally {
    vi.unstubAllGlobals()
  }
})
beforeEach(() => {
  race.restore(0)
  toast.mockReset()
  cue.mockReset()
})

function walk(p: Player, target: Pos, jump = false) {
  const dt = 1 / 60
  for (let i = 0; i < 450 && Math.hypot(target.x - p.x, target.z - p.z) > .07; i++) {
    p.step(world, { forward: p.z - target.z, strafe: target.x - p.x, run: false, jump: jump && i === 0 }, dt)
    race.tick(i * dt, dt, p)
  }
  expect(Math.hypot(target.x - p.x, target.z - p.z, target.y - p.y),
    `Stopped at ${p.x},${p.y},${p.z} going to ${target.x},${target.y},${target.z}`).toBeLessThan(.14)
}

it('walks all 13 gates in order on the real ramps without using sprint or navigation shortcuts', () => {
  const p = new Player()
  p.reset(start)
  const nav = new Navigator(world)
  expect(race.interact(p)).toBe(true)
  expect(gate().visible).toBe(true)
  let peak = 0
  for (let i = 0; i < 13; i++) {
    const target = race.target!()!
    expect(race.status!()).toContain(`${i + 1} of 13`)
    expect(world.ground(target.x, target.z)).toBeCloseTo(target.y)
    expect(world.blocked(target.x, target.y, target.z)).toBe(false)
    expect(nav.route(p, target).at(-1)).toMatchObject(target)
    walk(p, target)
    peak = Math.max(peak, p.y)
    p.stop()
  }
  expect(peak).toBeCloseTo(12)
  expect(race.save()).toBeGreaterThan(1600)
  expect(race.save()).toBeLessThan(4300)
  expect(cue).toHaveBeenLastCalledWith('clear')
  expect(toast).toHaveBeenLastCalledWith(expect.stringContaining('lanterns are back'), 6)
  expect(race.target!()).toBeNull()
  expect(gate().visible).toBe(false)
  expect(fleet().visible).toBe(true)
})

it('rejects wrong elevations, skipped gates, and starts away from the post', () => {
  const elsewhere = {x: 57, y: 12, z: -48}
  expect(race.interact(elsewhere)).toBe(false)
  expect(race.prompt(elsewhere)).toBe('')
  expect(race.interact(start)).toBe(true)
  const first = race.target!()!
  race.tick(1, 1, elsewhere)
  race.tick(2, 1, {...first, y: 0})
  expect(race.target!()).toBe(first)
  race.tick(3, 1, first)
  expect(race.target!()).not.toBe(first)
  expect(race.save()).toBe(0)
})

it('supports cancellation and timeout, with no stale gates or lost record', () => {
  race.restore(2531)
  expect(race.prompt(start)).toContain('25.31 s')
  expect(race.interact(start)).toBe(true)
  expect(race.prompt(start)).toContain('Cancel')
  expect(race.interact(start)).toBe(true)
  expect(race.target!()).toBeNull()
  expect(gate().visible).toBe(false)
  race.interact(start)
  race.tick(66, 66, start)
  expect(race.status!()).toBe('')
  expect(race.save()).toBe(2531)
  expect(fleet().visible).toBe(true)
  expect(gate().visible).toBe(false)
  race.restore(0)
  expect(fleet().visible).toBe(false)
  expect(race.prompt(start)).toContain('Start')
})

it('keeps the fastest successful time across replays, and ignores invalid records', () => {
  for (const n of [NaN, -1, 6501, 1.5]) {
    race.restore(n)
    expect(race.save()).toBe(0)
  }
  for (const [seconds, best] of [[2, 2600], [3, 2600], [1.75, 2275]]) {
    race.interact(start)
    for (let i = 0; i < 13; i++) race.tick(seconds * i, seconds, race.target!()!)
    expect(race.save()).toBe(best)
    race.restore(race.save())
    expect(fleet().visible).toBe(true)
    expect(race.status!()).toBe('')
  }
})

it('keeps the observatory story path open from both waterfront ramp entrances', () => {
  const nav = new Navigator(world)
  for (const z of [-20, -76]) {
    const p = new Player()
    p.reset({x: 37, y: 0, z})
    const goal = {x: 72, y: 8, z: -44}
    const route = nav.route(p, goal)
    expect(route.at(-1)).toMatchObject(goal)
    for (const target of route) {
      p.stop()
      walk(p, target)
    }
    expect(race.save()).toBe(0)
    expect(race.prompt(goal)).toBe('')
  }
})
