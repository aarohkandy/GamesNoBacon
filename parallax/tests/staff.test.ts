import { expect, it } from 'vitest'
import { Mesh, Vector3 } from 'three'
import { makePerson } from '../src/actorPeople'

const roles = ['pilot', 'worker', 'archivist', 'commuter'] as const
it('keeps adult scale, a single textured skin and a sub-4,000 triangle silhouette for every wardrobe', () => {
  const outfits = new Set()
  for (const role of roles) {
    for (let seed = 0; seed < 6; seed++) {
      const { root } = makePerson(role, seed)
      const g = root.geometry
      if (outfits.has(g)) continue
      outfits.add(g)
      g.computeBoundingBox()
      const span = g.boundingBox!.getSize(new Vector3())
      expect(span.y).toBeGreaterThan(1.72)
      expect(span.y).toBeLessThan(1.83)
      expect(span.x).toBeLessThan(.646)
      expect(g.index!.count / 3).toBeLessThan(4000)
      expect(g.groups).toHaveLength(0)
      expect(root.material.map?.channel).toBe(1)
      expect(root.material.roughnessMap).toBe(root.material.metalnessMap)
      expect(root.material.bumpMap?.channel).toBe(1)
      const tiles = new Set<number>(), uv = g.getAttribute('uv1')
      expect(uv.count).toBe(g.getAttribute('position').count)
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i), v = uv.getY(i)
        if (!(u > 0 && u < 1 && v > 0 && v < 1)) throw Error('Invalid fabric UV')
        tiles.add(Math.floor(u * 4) + 4 * Math.floor(v * 2))
      }
      expect(tiles.size).toBeGreaterThanOrEqual(5)
    }
  }
  expect(outfits.size).toBe(11)
})

it('plants alternating feet at promenade speed and weights each contact by its lift', () => {
  for (const [index, role] of roles.entries()) {
    const { root, update } = makePerson(role, index * 3)
    const patch = root.getObjectByName('Meridian / boot contacts') as Mesh
    const { position, color } = patch.geometry.attributes
    const ankles = root.skeleton.bones.filter(b => Math.abs(b.position.y + .418) < .001)
    expect(ankles).toHaveLength(2)
    const point = new Vector3()
    const still = [0, 0], moving = [0, 0], prev = [NaN, NaN]
    for (let frame = 0; frame < 130; frame++) {
      const t = frame / 60
      root.position.z = t * 1.3
      update(t, 1)
      root.updateMatrixWorld(true)
      let grounded = false
      for (const [i, ankle] of ankles.entries()) {
        ankle.getWorldPosition(point)
        const height = point.y / root.scale.y - .07
        const vertex = 4 * (i + 1)
        if (height < .0001) {
          grounded = true
          expect(color.getW(vertex)).toBeGreaterThan(.96)
          const centerZ = (position.getZ(vertex) + position.getZ(vertex + 2)) * .5
          expect(centerZ - .054 + root.position.z).toBeCloseTo(point.z, 3)
          if (Math.abs(prev[i] - point.z) < .001) still[i]++
          prev[i] = point.z
        } else {
          prev[i] = NaN
          if (height > .075) {
            expect(color.getW(vertex)).toBeLessThan(.45)
            moving[i]++
          }
        }
      }
      expect(grounded).toBe(true)
    }
    expect(Math.min(...still)).toBeGreaterThan(45)
    expect(Math.min(...moving)).toBeGreaterThan(10)
  }
})
