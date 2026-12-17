import { expect, it } from 'vitest'
import { Vector3 } from 'three'
import { makeCrystal, makeDrone, makePerson, makeRelay } from '../src/actors'

it('places each crew member on the pavement through a full stride and conversation', () => {
  for (const role of ['archivist', 'pilot', 'worker', 'commuter'] as const) {
    const { root, update } = makePerson(role, 1)
    for (let frame = 0; frame < 14; frame++) {
      update(frame * Math.PI / 48, frame < 12 ? 1 : (frame - 12) / 2)
      root.updateMatrixWorld(true)
      root.computeBoundingBox()
      const { min, max } = root.boundingBox!
      expect(Math.abs(min.y), role + ' feet').toBeLessThan(0.025)
      expect(max.y).toBeGreaterThan(1.68)
      expect(max.y).toBeLessThan(2.01)
    }
  }
})

it('shares geometry and finish per wardrobe without sharing a pose or changing the scene transform', () => {
  const a = makePerson('worker', 1)
  const b = makePerson('worker', 4)
  expect(a.root.geometry).toBe(b.root.geometry)
  expect(a.root.material).toBe(b.root.material)
  expect(a.root.skeleton).not.toBe(b.root.skeleton)
  for (const actor of [a, b, makeDrone(2), makeCrystal(3), makeRelay(4)]) {
    const { root, update } = actor
    root.position.set(2, 1, -73)
    root.rotation.y = 1.25
    update(0.6, 1)
    expect(root.position.toArray()).toEqual([2, 1, -73])
    expect(root.rotation.y).toBe(1.25)
    expect(root.geometry.index!.count / 3).toBeLessThan(4000)
    expect(root.geometry.groups).toHaveLength(0)
    expect(Array.isArray(root.material)).toBe(false)
  }
})

it('replaces the amber relay beacon with mint at full power', () => {
  const { root, update } = makeRelay(0)
  const uv = root.geometry.getAttribute('uv')
  const vertex = new Vector3()
  const visible = (activity: number) => {
    update(1, activity)
    root.updateMatrixWorld(true)
    const lamps = new Set<number>()
    for (let i = 0; i < uv.count; i++) {
      const slot = Math.floor(uv.getX(i) * 8)
      if (slot && root.getVertexPosition(i, vertex).y > 1.5) lamps.add(slot)
    }
    return lamps
  }
  expect(visible(0)).toEqual(new Set([2]))
  expect(visible(1)).toEqual(new Set([4]))
})
