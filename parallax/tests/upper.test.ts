import { beforeAll, expect, it, vi } from 'vitest'
import { Mesh } from 'three'
import { Player, World } from '../src/world'
import { buildUpper } from '../src/upper'

const world = new World()
beforeAll(() => {
  // Lettering is rendered by the browser. The movement tests only need a canvas surface.
  const draw = () => undefined
  const context = { save: draw, restore: draw, translate: draw, fillRect: draw, fillText: draw,
    beginPath: draw, arc: draw, stroke: draw, ellipse: draw, fill: draw }
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
  try {
    world.floor(0, -30, 88, 160, 0)
    buildUpper(world)
  } finally {
    vi.unstubAllGlobals()
  }
})

type Waypoint = [x: number, y: number, z: number]
function walk([x, y, z]: Waypoint, ...points: Waypoint[]) {
  const player = new Player()
  player.reset({ x, y, z })
  for (const [tx, ty, tz] of points) {
    player.stop()
    for (let frame = 0; frame < 600 && Math.hypot(tx - player.x, tz - player.z) > 0.1; frame++) {
      player.step(world, { forward: player.z - tz, strafe: tx - player.x, run: true, jump: false }, 1 / 60)
    }
    expect(Math.hypot(tx - player.x, tz - player.z), `from ${player.x},${player.y},${player.z} to ${tx},${ty},${tz}`).toBeLessThan(0.12)
    expect(player.y).toBeCloseTo(ty, 1)
    expect(player.grounded).toBe(true)
  }
}

it('connects both waterfront ascents to the central observatory and transit room', () => {
  walk([37, 0, -20], [72, 8, -20], [72, 8, -44], [72, 8, -61], [90, 8, -61],
    [72, 8, -61], [66, 8, -69], [66, 8, -76], [37, 0, -76])
})

it('crosses the lookout and rejoins the sky garden via the far ramp', () => {
  walk([64, 8, -27], [56, 8, -27], [56, 12, -48], [54, 12, -48],
    [56, 12, -48], [56, 8, -69], [64, 8, -69])
  expect(world.blocked(50, 12, -48)).toBe(true)
  expect(world.blocked(50, 4, -23.6)).toBe(true)
})

it('keeps geometry and animated draws in budget', () => {
  let triangles = 0
  let draws = 0
  world.static.traverse(mesh => {
    if (mesh instanceof Mesh) triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3
  })
  world.scene.traverse(mesh => { if (mesh instanceof Mesh) draws++ })
  expect(triangles).toBeGreaterThan(5000)
  expect(triangles).toBeLessThan(180000)
  expect(draws).toBeLessThanOrEqual(40)
})

it('animates the suspended tram above the dispatch room while leaving the route unobstructed', () => {
  const cabin = world.scene.getObjectByName('Sound Loop overhead tram')!
  world.tick(0, 0)
  const start = cabin.position.clone()
  world.tick(2.5, 1 / 60)
  expect(cabin.position.distanceTo(start)).toBeGreaterThan(5)
  expect(cabin.position.y).toBeGreaterThan(19)
  expect(world.blocked(90, 8, -61)).toBe(false)
  expect(world.blocked(54, 12, -48)).toBe(false)
  expect(world.blocked(91, 8, -61)).toBe(true)
  expect(world.blocked(53, 12, -48)).toBe(true)
})

it('keeps the sky garden pedestrian lane clear across the gallery', () => {
  for (let z = -30; z >= -61; z -= 0.2) {
    expect(world.blocked(70.35, 8, z, 0.5)).toBe(false)
  }
})

it('preserves the courier post footprint and batches all pulsing wayfinding lights', () => {
  expect(world.blocked(69, 8, -38.5, 1.3)).toBe(false)
  const lights = world.scene.getObjectByName('Observatory signal lights') as Mesh
  expect(lights.geometry.boundingSphere?.radius).toBeGreaterThan(40)
  const points = lights.geometry.getAttribute('position')
  const heights = Array.from({ length: points.count }, (_, i) => points.getY(i))
  expect(Math.max(...heights)).toBeGreaterThan(73)
  expect(Math.min(...heights)).toBeLessThan(1)
})
