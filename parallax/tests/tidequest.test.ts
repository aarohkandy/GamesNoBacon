import { expect, it, vi } from 'vitest'
import { Mesh } from 'three'
import { buildDistricts } from '../src/districts'
import { buildHarbor } from '../src/harbor'
import { Navigator } from '../src/navigation'
import { buildTideQuest } from '../src/tidequest'
import { World } from '../src/world'

const plaza = { x: -5, y: 0, z: 21.5 }
const market = { x: -39, y: 0, z: -15.5 }
const light = { x: -90.5, y: 3, z: 19.5 }
const away = { x: 0, y: 0, z: 27 }

function setup(districts = false) {
  const world = new World(), cue = vi.fn(), toast = vi.fn(), note = vi.fn()
  world.floor(0, -26, 88, 148, 0)
  const context = new Proxy({}, { get: () => () => undefined })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
  try {
    if (districts) {
      buildDistricts(world)
      buildHarbor(world)
    }
    const quest = buildTideQuest({ world, cue, toast, note })
    const flock = world.scene.getObjectByName('West Light • sky ray migration')!
    return { world, quest, cue, toast, note, flock }
  } finally {
    vi.unstubAllGlobals()
  }
}

it('keeps the sequence in order, gives clues on repeat, and requires the gold beat', () => {
  const { quest, toast, note, flock } = setup()
  expect(quest.save()).toBe(0)
  expect(quest.prompt(away)).toBe('')
  expect(quest.interact(away)).toBe(false)
  expect(quest.interact(market)).toBe(true)
  expect(quest.save()).toBe(0)
  expect(toast.mock.lastCall?.[0]).toContain('Arrival Plaza')
  expect(quest.prompt(plaza)).toMatch(/1 of 3/)
  quest.interact(plaza)
  quest.interact(plaza)
  expect(quest.save()).toBe(1)
  expect(toast.mock.lastCall?.[0]).toContain('market')
  quest.interact(market)
  expect(quest.save()).toBe(2)
  expect(toast.mock.lastCall?.[0]).toContain('West Light')
  quest.interact(light)
  quest.tick(.65, .65, light)
  quest.interact(light)
  expect(quest.save()).toBe(2)
  expect(flock.visible).toBe(false)
  expect(quest.status?.()).toContain('Wait')
  quest.tick(1.1, .45, away)
  expect(quest.status?.()).toBe('')
  quest.interact(light)
  quest.tick(3, 1.9, light)
  expect(quest.prompt(light)).toContain('Ring on gold')
  quest.interact(light)
  expect(quest.save()).toBe(3)
  expect(quest.target?.()).toBeNull()
  quest.tick(3.1, .1, light)
  expect(flock.visible).toBe(true)
  expect(note.mock.calls.map(args => args[0])).toContain(78)
})

it('restores all checkpoints without preserving the timer and clears the flock on replay', () => {
  const { quest, flock, note } = setup()
  for (const step of [0, 1, 2, 3]) {
    quest.restore(step)
    expect(quest.save()).toBe(step)
    expect(flock.visible).toBe(step === 3)
    expect(quest.status?.()).toBe('')
  }
  quest.tick(1, .1, away)
  expect(note).not.toHaveBeenCalled()
  quest.restore(0)
  expect(flock.visible).toBe(false)
  for (const invalid of [-1, 4, NaN, 1.5]) {
    quest.restore(invalid)
    expect(quest.save()).toBe(0)
  }
})

it('keeps every approach to the bells open on the actual waterfront', () => {
  const { quest, world } = setup(true)
  const nav = new Navigator(world)
  let p = away
  for (const [i, stop] of [plaza, market, light].entries()) {
    quest.restore(i)
    const target = quest.target!()!
    expect(world.ground(target.x, target.z)).toBe(target.y)
    expect(world.blocked(target.x, target.y, target.z)).toBe(true)
    expect(world.blocked(stop.x, stop.y, stop.z)).toBe(false)
    const route = nav.route(p, target)
    expect(route.length).toBeGreaterThan(0)
    p = route.at(-1)!
    expect(quest.prompt(p)).toContain('Ring')
    expect(quest.interact(p)).toBe(true)
  }
  for (let x = -34; x > -56; x -= .15) expect(world.blocked(x, 0, -14)).toBe(false)
})

it('flies five articulated rays along finite paths over water within a small geometry budget', () => {
  const { quest, flock, world } = setup(true)
  quest.restore(3)
  expect(flock.children).toHaveLength(5)
  const body = flock.children[0] as Mesh
  const vertices = body.geometry.getAttribute('position')
  const initial = vertices.getY(0)
  expect(body.geometry.index!.count / 3).toBeLessThan(1200)
  for (let i = 0; i < 80; i++) {
    quest.tick(3 + i * .5, .5, light)
    for (const ray of flock.children) {
      const { x, y, z } = ray.position
      expect(Number.isFinite(x + y + z)).toBe(true)
      expect(world.ground(x, z)).toBe(-Infinity)
      expect(y).toBeGreaterThan(4)
    }
  }
  expect(vertices.getY(0)).not.toBeCloseTo(initial, 3)
  expect(Array.from(vertices.array).every(Number.isFinite)).toBe(true)
})
