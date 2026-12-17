import { beforeAll, expect, it, vi } from 'vitest'
import { Box3, Mesh, Points, Raycaster, Vector3 } from 'three'
import { buildDistricts } from '../src/districts'
import { World } from '../src/world'
import { echoes, flights, places } from '../src/story'
import { Navigator } from '../src/navigation'

const world = new World()
// Keep the small primitive bounds for line-of-sight checks. A ray covering one
// sign frame shouldn't scan a whole district's triangles in the GPU batches.
const solids: { mesh: Mesh, bounds: Box3 }[] = []
function firstHit(ray: Raycaster) {
  const end = ray.ray.at(ray.far, new Vector3())
  const box = new Box3().expandByPoint(ray.ray.origin).expandByPoint(end)
  const candidates: Mesh[] = []
  for (const { mesh, bounds } of solids) {
    if (box.intersectsBox(bounds) && ray.ray.intersectsBox(bounds)) candidates.push(mesh)
  }
  return ray.intersectObjects(candidates, false)[0]
}

beforeAll(() => {
  // Exercise the same atlas packing and scene construction as the browser.
  // Only pixel drawing is omitted in the Node physics suite.
  const draw = () => undefined
  const context = {
    save: draw, restore: draw, translate: draw, rotate: draw, scale: draw, fillRect: draw,
    fillText: draw, beginPath: draw, arc: draw, lineTo: draw, closePath: draw, fill: draw,
    rect: draw, clip: draw, ellipse: draw, stroke: draw, strokeRect: draw,
  }
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
  try {
    world.floor(0, -26, 88, 148, 0)
    buildDistricts(world)
    world.static.updateMatrixWorld(true)
    world.static.traverse(mesh => {
      if (!(mesh instanceof Mesh)) return
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
      solids.push({ mesh, bounds: mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld) })
    })
    world.bake()
  } finally {
    vi.unstubAllGlobals()
  }
})

function clear(x: number, z: number, x2: number, z2: number) {
  const samples = Math.ceil(Math.hypot(x2 - x, z2 - z) * 10)
  for (let i = 0; i <= samples; i++) {
    const xx = x + (x2 - x) * i / samples
    const zz = z + (z2 - z) * i / samples
    if (world.blocked(xx, 0, zz, 0.41)) throw new Error('Blocked at ' + xx + ', ' + zz)
  }
}

it('keeps both promenade lanes, all three piers and both uphill ramps accessible', () => {
  for (const x of [0, -34]) clear(x, 47, x, -99)
  for (const z of [-74, -14, 23]) clear(-34, z, -44, z)
  for (const z of [-20, -76]) clear(0, z, 38, z)
  clear(0, -74, -44, -74)
  expect(world.blocked(-43.71, 0, -63)).toBe(true)
})

it('keeps the market cross aisle and both archive doors open, with walls and counters solid', () => {
  clear(0, -16, -34, -16)
  clear(-26, -4, -26, -28)
  clear(0, -46, 33, -46)
  clear(23, -30, 23, -54)
  expect(world.blocked(-20.5, 0, -10.47)).toBe(true)
  expect(world.blocked(9.3, 0, -38)).toBe(true)
  expect(world.blocked(31.39, 0, -40.12)).toBe(true)
  expect(world.blocked(12.2, 0, 7.8)).toBe(true)
})

it('routes from the arrival point to every ground district objective and echo', () => {
  const nav = new Navigator(world)
  const spawn = { x: 0, y: 0, z: 27 }
  for (const goal of [...Object.values(places), ...echoes.map(([place]) => place)]) {
    if (goal.y !== 0 || Math.abs(goal.x) > 44) continue
    expect(world.blocked(goal.x, goal.y, goal.z), goal.label).toBe(false)
    const path = nav.route(spawn, goal)
    expect(path.at(-1), goal.label).toMatchObject({ x: goal.x, y: goal.y, z: goal.z })
  }
})

it('leaves room for the drifting surveyors', () => {
  for (const flight of Object.values(flights)) {
    for (const [x, y, z] of flight) {
      if (x < -44) continue
      for (let i = 0; i < 48; i++) {
        const a = i * Math.PI / 24
        const xx = x + 1.15 * Math.sin(a)
        const zz = z + 0.83 * Math.cos(a)
        expect(world.blocked(xx, y + 1.2, zz, 0.56), 'Flight at ' + x + ', ' + z).toBe(false)
      }
    }
  }
})

it('bakes finite district geometry within the laptop rendering budget', () => {
  let tris = 0
  let draws = 0
  world.scene.traverse(mesh => {
    if (mesh instanceof Points) draws++
    if (!(mesh instanceof Mesh)) return
    draws++
    const geometry = mesh.geometry
    tris += (geometry.index?.count ?? geometry.attributes.position.count) / 3
    geometry.computeBoundingSphere()
    expect(Number.isFinite(geometry.boundingSphere!.radius)).toBe(true)
  })
  if (process.env.PROFILE_DISTRICTS) console.info({ tris, draws, solids: world.solids.length })
  expect(tris).toBeGreaterThan(15000)
  expect(tris).toBeLessThan(180000)
  expect(draws).toBeLessThanOrEqual(40)
})

it('lets visitors read the illustrated panels clear of the masonry', () => {
  world.scene.updateMatrixWorld()
  const panels = world.scene.getObjectByName('Waterfront / illustrated signs') as Mesh
  expect(solids.length).toBeGreaterThan(0)
  const verts = panels.geometry.attributes.position
  const normal = panels.geometry.attributes.normal
  const ray = new Raycaster()
  ray.far = 0.31
  const hidden: string[] = []
  for (let i = 0; i < verts.count; i += 6) {
    const a = new Vector3().fromBufferAttribute(verts, i)
    const b = new Vector3().fromBufferAttribute(verts, i + 1).sub(a)
    const c = new Vector3().fromBufferAttribute(verts, i + 2).sub(a)
    const face = new Vector3().fromBufferAttribute(normal, i)
    let occluded = 0
    for (const u of [0.17, 0.5, 0.83]) {
      const v = 0.5
      const target = a.clone().addScaledVector(b, u).addScaledVector(c, v)
      ray.set(target.addScaledVector(face, 0.315), face.clone().negate())
      if (firstHit(ray)) occluded++
    }
    if (occluded) hidden.push(a.clone().addScaledVector(b, 0.5).addScaledVector(c, 0.5).toArray().map(x => x.toFixed(2)).join(', ') + ': ' + occluded)
  }
  expect(hidden).toEqual([])
})

it('keeps the market, clock blade and surveyor clear of foreground scenery', () => {
  world.scene.updateMatrixWorld()
  const ray = new Raycaster()
  function view(from: Vector3, to: Vector3) {
    ray.far = from.distanceTo(to) - 0.015
    ray.set(from, to.clone().sub(from).normalize())
    const hit = firstHit(ray)
    if (hit) throw new Error('View from ' + from.toArray() + ' to ' + to.toArray() + ' occluded at ' + hit.point.toArray())
  }
  const spawn = new Vector3(0, 1.64, 27)
  for (let x = -25.4; x <= -14.6; x += 1.35) {
    const lettering = new Vector3(x, 6.25, -4.69)
    view(spawn, lettering)
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2
      view(new Vector3(-17 + Math.cos(a) * 3, 6.5 + Math.sin(a) * 0.37, 32 + Math.sin(a) * 1.6), lettering)
    }
  }
  for (const y of [6, 7.36, 8.7, 10.06]) {
    const letter = new Vector3(7.89, y, 12.617)
    expect(Math.atan2(letter.y - spawn.y, spawn.z - letter.z)).toBeLessThan(35 * Math.PI / 180)
    view(spawn, letter)
  }
  view(new Vector3(0, 1.64, 8.25), new Vector3(-7, 2.05, -6))
})

it('turns the tide clocks and keeps the moving orrery above the archive floor', () => {
  const origin = new Vector3(23, 4.63, -46)
  const point = new Vector3()
  const dial = world.scene.getObjectByName('Tide Tower / clock')!
  const spindle = dial.children[0]
  world.tick(0, 0)
  const initial = spindle.rotation.z
  for (let t = 0; t < 30; t += 0.5) {
    world.tick(t, 0.5)
    for (let i = 0; i < 3; i++) {
      const orbit = world.scene.getObjectByName('Archive / orbit ' + i)!
      orbit.children[0].getWorldPosition(point)
      expect(point.distanceTo(origin)).toBeCloseTo(1.47 + i * 0.44)
      expect(point.y).toBeGreaterThan(3.15)
    }
  }
  expect(spindle.rotation.z).not.toBe(initial)
})

it('shares a single window map and a single depth-tested lighting wash across the district', () => {
  const windows = world.scene.getObjectByName('Waterfront / window recesses') as Mesh
  const lights = world.scene.getObjectByName('Waterfront / radiance') as Mesh
  const uv = windows.geometry.attributes.uv
  expect(uv.count / 6).toBeGreaterThan(140)
  const coords = Array.from(uv.array)
  expect(Math.min(...coords)).toBeGreaterThan(0)
  expect(Math.max(...coords)).toBeLessThan(1)
  expect(lights.geometry.attributes.color.itemSize).toBe(4)
  expect(lights.material).toMatchObject({ transparent: true, depthWrite: false, depthTest: true })
})
