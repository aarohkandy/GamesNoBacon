import { expect, it } from 'vitest'
import { Mesh, PerspectiveCamera, Vector3 } from 'three'
import { makePerson } from '../src/actorPeople'
import type { Soundscape } from '../src/audio'
import { Encounters } from '../src/encounters'
import { World } from '../src/world'

const roles = ['pilot', 'worker', 'archivist', 'commuter'] as const
it('seats the pilot jaw in the continuous skin without a second draw', () => {
  const { root } = makePerson('pilot', 0)
  const { skinWeight, skinIndex, normal } = root.geometry.attributes
  const jaw = root.skeleton.bones.findIndex(b => b.name === 'Jaw')
  expect(jaw).toBeGreaterThan(0)
  const n = new Vector3()
  let blended = 0
  for (let i = 0; i < skinWeight.count; i++) {
    if (skinIndex.getY(i) !== jaw) continue
    expect(skinWeight.getX(i) + skinWeight.getY(i)).toBeCloseTo(1)
    expect(n.fromBufferAttribute(normal, i).length()).toBeCloseTo(1)
    if (skinWeight.getY(i) > 0 && skinWeight.getX(i) > 0) blended++
  }
  expect(blended).toBeGreaterThan(15)
  expect(root.geometry.groups).toHaveLength(0)
})

it('holds a still portrait when the local clock is stopped and pauses between phrases', () => {
  const { root, update } = makePerson('pilot',0)
  const jaw = root.getObjectByName('Jaw')!, brow = root.getObjectByName('Brows')!
  const line = 'Home. My mother is aboard.'
  const rest = brow.position.y
  update(0,.4,line,0)
  const neutral = root.skeleton.bones.map(b => [...b.quaternion.toArray(), ...b.position.toArray()])
  update(85,.4,line,0)
  expect(root.skeleton.bones.map(b => [...b.quaternion.toArray(), ...b.position.toArray()])).toEqual(neutral)
  let opening = 0, lift = 0
  for (let frame = 0; frame < 72; frame++) {
    const t = frame / 24
    update(85,.4,line,t)
    opening = Math.max(opening,jaw.rotation.x)
    lift = Math.max(lift,brow.position.y - rest)
    if (t > .58 && t < .9) expect(jaw.rotation.x).toBe(0)
  }
  expect(opening).toBeGreaterThan(.06)
  expect(lift).toBeGreaterThan(.002)
  update(85,.4,line,15)
  expect(jaw.rotation.x).toBe(0)
  update(85,0)
  expect(brow.position.y).toBe(rest)
})

it('advances the speaker alone while the port is paused', () => {
  const world = new World(), camera = new PerspectiveCamera()
  const cast = new Encounters(world, {} as Soundscape, () => {})
  const player = { x: 0, y: 0, z: 8 }
  camera.position.set(0,1.65,8)
  const pilot = cast.conversationSubject(player)!
  const passer = world.scene.children.find(child => child.name === 'Meridian / commuter')!
  const jaw = pilot.getObjectByName('Jaw')!
  cast.tick(9,0,player,camera,false,pilot,0)
  const frozen = passer.position.clone()
  expect(jaw.rotation.x).toBe(0)
  cast.tick(9,0,player,camera,false,pilot,.35)
  expect(jaw.rotation.x).toBeGreaterThan(.05)
  expect(passer.position).toEqual(frozen)
  cast.tick(9,0,player,camera,false)
  expect(jaw.rotation.x).toBe(0)
})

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
