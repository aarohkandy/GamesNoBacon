import { env } from 'node:process'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { InstancedMesh, Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { buildHarbor } from './harbor'
import { Yard } from './harborKit'
import { World } from './world'

type Point = [x: number, z: number, y?: number]

describe('Morrow ferry and observation piers', () => {
  const world = new World()

  beforeAll(() => {
    // The labels use Canvas2D. Exercise all geometry and physics in Node.
    const labels = vi.spyOn(Yard.prototype, 'sign').mockImplementation(() => {})
    try { buildHarbor(world) } finally { labels.mockRestore() }
    world.bake()
  })

  function walk(...route: Point[]) {
    for (let i = 1; i < route.length; i++) {
      const [x0, z0, y0 = 0] = route[i - 1], [x1, z1, y1 = 0] = route[i]
      const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) * 8)
      for (let j = 0; j <= n; j++) {
        const t = j / n, x = x0 + t * (x1 - x0), z = z0 + t * (z1 - z0)
        const floor = world.ground(x, z)
        const detail = 'Route obstructed at ' + x + ', ' + z
        expect(floor, detail).toBeCloseTo(y0 + t * (y1 - y0), 3)
        expect(world.blocked(x, floor, z), detail).toBe(false)
      }
    }
  }

  it('reaches the deck objective and the passenger lounge from shore', () => {
    walk([-44, -74], [-62, -74], [-65, -74], [-65, -85])
    walk([-65, -74], [-65, -57])
    expect(world.blocked(-65, 0, -87.55)).toBe(true)
  })

  it('connects both shoreside entrances through the market, wheel and elevated lookout', () => {
    walk([-44, -14], [-62, -14], [-62, -38])
    walk([-44, 23], [-64, 23], [-64, -14])
    walk([-64, 23], [-78, 23], [-88, 23, 3], [-89, 23, 3], [-89, 26, 3], [-95, 26, 3])
    expect(world.ground(-50, -32)).toBe(-Infinity)
    expect(world.blocked(-92, 3, 23)).toBe(true)
  })

  it('keeps every cabin upright as the wheel revolves', () => {
    const wheel = world.scene.getObjectByName('Octant • moving frame')!
    const pods = wheel.children.find(o => o instanceof InstancedMesh) as InstancedMesh
    const transform = new Matrix4()
    expect(pods.count).toBe(22)
    for (const t of [0, 16, 80, 140]) {
      world.tick(t, .016)
      for (let i = 0; i < pods.count; i++) {
        pods.getMatrixAt(i, transform)
        const m = transform.elements
        expect(Math.hypot(m[12], m[13])).toBeCloseTo(15.11, 4)
        expect([m[4], m[5], m[6]]).toEqual([0, 1, 0])
      }
    }
  })

  it('keeps moving launches outside walkable piers and facing along their routes', () => {
    const vessels = world.scene.children.filter(node => node.name.startsWith('Harbor •'))
    expect(vessels).toHaveLength(4)
    for (const ship of vessels) {
      for (let t = 0; t < 405; t += 3) {
        world.tick(t, .016)
        const { x, z } = ship.position
        expect(world.ground(x, z)).toBe(-Infinity)
        const yaw = ship.rotation.y
        world.tick(t + .001, .001)
        const dx = ship.position.x - x, dz = ship.position.z - z
        expect((-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / Math.hypot(dx, dz)).toBeGreaterThan(.999)
      }
    }
  })

  it('matches the rendered hull, gangway, piers and ramp to their collision heights', () => {
    world.scene.updateMatrixWorld(true)
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, .18)
    const samples = [[-45, -74], [-62, -74], [-65, -85], [-62, -38], [-64, -4], [-95, 26]]
    for (let i = 0; i <= 20; i++) samples.push([-78 - i / 2, 23.27])
    for (const [x, z] of samples) {
      const surface = world.ground(x, z)
      ray.ray.origin.set(x, surface + .1, z)
      const hit = ray.intersectObjects(world.scene.children, true)[0]
      expect(hit, 'Missing visible deck at ' + x + ', ' + z).toBeDefined()
      expect(Math.abs(hit.point.y - surface)).toBeLessThan(.058)
    }
  })

  it('batches the waterfront inside the mobile geometry budget', () => {
    let triangles = 0, meshes = 0
    world.scene.traverse(node => {
      if (!(node instanceof Mesh)) return
      const g = node.geometry
      const copies = node instanceof InstancedMesh ? node.count : 1
      triangles += (g.index?.count ?? g.attributes.position.count) * copies / 3
      meshes++
      g.computeBoundingSphere()
      expect(Number.isFinite(g.boundingSphere!.radius)).toBe(true)
    })
    if (env.HARBOR_STATS) console.info({ triangles, meshes, colliders: world.solids.length })
    expect(triangles).toBeLessThan(160_000)
    expect(meshes).toBeLessThan(70)
  })
})
