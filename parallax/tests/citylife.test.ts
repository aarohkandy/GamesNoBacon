import { beforeAll, expect, it, vi } from 'vitest'
import { Mesh, Points, SkinnedMesh, Vector3 } from 'three'
import { buildCityLife } from '../src/citylife'
import { buildDistricts } from '../src/districts'
import { World } from '../src/world'

const w = new World()
const plaza = () => w.scene.getObjectByName('Arrival Plaza / street life')!
const courier = () => plaza().getObjectByName('Night Mail / parcel courier')!
let before: number

beforeAll(() => {
  const draw = () => undefined
  const context = {
    save: draw, restore: draw, translate: draw, rotate: draw, scale: draw, fillRect: draw,
    fillText: draw, beginPath: draw, arc: draw, lineTo: draw, closePath: draw, fill: draw,
    rect: draw, clip: draw, ellipse: draw, stroke: draw, strokeRect: draw,
  }
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
  try {
    w.floor(0, -26, 88, 148, 0)
    buildDistricts(w)
  } finally {
    vi.unstubAllGlobals()
  }
  before = w.solids.length
  buildCityLife(w)
})

it('clears the station, west benches, lamp posts and both center lanes for a full delivery loop', () => {
  expect(w.solids).toHaveLength(before)
  const faces = plaza().children.filter(m => m.name.startsWith('Meridian / '))
  expect(faces).toHaveLength(3)
  for (const person of faces) {
    const { x, y, z } = person.position
    expect(x).toBeLessThan(-3)
    expect(w.blocked(x, y, z, 0.52)).toBe(false)
    expect(Math.abs(w.ground(x, z) - y)).toBeLessThan(0.03)
  }
  const bot = courier()
  const start = bot.position.clone()
  const last = start.clone()
  let closest = Infinity
  for (let step = 1; step <= 400; step++) {
    w.tick(step / 20, 0.05)
    const { x, y, z } = bot.position
    expect(x).toBeGreaterThan(3)
    expect(w.blocked(x, y, z, 0.52), 'courier at ' + x + ',' + z).toBe(false)
    expect(y).toBe(w.ground(x, z))
    expect(last.distanceTo(bot.position)).toBeLessThan(0.14)
    last.copy(bot.position)
    closest = Math.min(closest, z)
  }
  expect(closest).toBeLessThan(11)
  expect(start.distanceTo(bot.position)).toBeLessThan(0.001)
})

it('animates the lanterns, hand gestures and courier without exceeding the scene budget', () => {
  const fish = plaza().getObjectsByProperty('name', 'Lantern koi')
  expect(fish).toHaveLength(3)
  const artist = plaza().getObjectByName('Meridian / commuter') as SkinnedMesh
  const shoulders = artist.skeleton.bones.filter(b => Math.abs(b.position.x) > 0.23)
  expect(shoulders).toHaveLength(2)
  w.tick(0, 0)
  const a = shoulders[0].rotation.x
  const fishStart = fish[0].getWorldPosition(new Vector3())
  w.tick(0.92, 0.05)
  expect(Math.abs(a - shoulders[0].rotation.x)).toBeGreaterThan(0.3)
  expect(fishStart.distanceTo(fish[0].getWorldPosition(new Vector3()))).toBeGreaterThan(1)
  let calls = 0
  let triangles = 0
  plaza().traverse(obj => {
    if (obj instanceof Mesh || obj instanceof Points) {
      calls++
      expect(Array.isArray(obj.material)).toBe(false)
      if (obj instanceof Mesh) triangles += (obj.geometry.index?.count ?? obj.geometry.attributes.position.count) / 3
    }
  })
  expect(calls).toBeLessThanOrEqual(15)
  expect(triangles).toBeLessThan(20000)
})
