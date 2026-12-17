import { beforeAll, expect, it } from 'vitest'
import * as THREE from 'three'
import { districtFoliage } from '../src/districtFoliage'
import { World } from '../src/world'

const world = new World()
let canopy: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
beforeAll(() => {
  const plants = districtFoliage(world)
  plants.plant(-10.46, 19.79, 'maple')
  plants.plant(-20.38, 5.48, 'pine')
  plants.plant(-16.18, 6.17, 'pine')
  plants.plant(-28.63, 16.32, 'pine')
  plants.plant(7.62, 23.3, 'herbs')
  plants.fallen(0, 0, 0, 0.2, 0xce5323)
  plants.finish()
  canopy = world.scene.children[0] as typeof canopy
})

it('gives each leaf print clear edges, tonal detail, and enough coverage to survive mipmapping', () => {
  const map = canopy.material.map as THREE.DataTexture
  expect(map.generateMipmaps).toBe(true)
  expect(map.minFilter).toBe(THREE.LinearMipmapLinearFilter)
  const { data, width, height } = map.image
  if (!data) throw new Error('Generated foliage atlas has no pixels.')
  expect(width).toBe(height)
  const size = width / 4
  for (let n = 0; n < 16; n++) {
    let covered = 0, edge = 0, low = 255, high = 0
    const first = Math.floor(n / 4) * width * size + n % 4 * size
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = 4 * (first + x + y * width)
        if (!data[i + 3]) continue
        if (Math.min(x, y, size - x - 1, size - y - 1) < 2) edge++
        covered++
        low = Math.min(low, data[i])
        high = Math.max(high, data[i])
      }
    }
    expect(edge).toBe(0)
    expect(high - low).toBeGreaterThan(83)
    expect(covered / size ** 2).toBeGreaterThan(n < 10 ? 0.22 : 0.08)
    expect(covered / size ** 2).toBeLessThan(0.4)
  }
})

it('shares one opaque leaf batch and keeps roots at the planter soil without adding collision', () => {
  expect(world.scene.children).toEqual([canopy])
  expect(world.solids).toHaveLength(0)
  expect(world.static.children).toHaveLength(4)
  for (const wood of world.static.children as THREE.Mesh[]) {
    const box = new THREE.Box3().setFromObject(wood)
    expect(box.min.y).toBeGreaterThan(0.66)
    expect(box.min.y).toBeLessThan(0.79)
    expect(box.max.y).toBeGreaterThan(3)
    expect(wood.geometry.attributes.normal.array.every(Number.isFinite)).toBe(true)
  }
  expect(canopy.material).toMatchObject({ transparent: false, depthWrite: true, side: THREE.DoubleSide })
  expect(canopy.castShadow).toBe(true)
  const g = canopy.geometry
  expect(g.index!.count / 3).toBeLessThan(6500)
  for (const name of ['position', 'flex', 'uv', 'color']) {
    expect(g.attributes[name].array.every(Number.isFinite)).toBe(true)
    expect(g.attributes[name].count).toBe(g.attributes.position.count)
  }
  expect(g.attributes.uv.array.every(c => c > 0 && c < 1)).toBe(true)
  expect(g.index!.array.every(i => i < g.attributes.position.count)).toBe(true)
})

it('keeps actual foliage cards clear of the Public Market lettering and the player at spawn', () => {
  const origin = new THREE.Vector3(0, 1.64, 27)
  const ray = new THREE.Raycaster()
  for (let x = -25.4; x <= -14.6; x += 0.72) {
    const lettering = new THREE.Vector3(x, 6.25, -4.69)
    ray.far = origin.distanceTo(lettering)
    ray.set(origin, lettering.sub(origin).normalize())
    expect(ray.intersectObject(canopy)).toHaveLength(0)
  }
  const p = canopy.geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    const dx = p.getX(i) + 10.46, dz = p.getZ(i) - 19.79
    if (Math.hypot(dx, dz) >= 4 || p.getY(i) < 1.5) continue
    expect(p.getY(i)).toBeGreaterThan(1.93)
  }
})

it('moves leaf tips with a shared clock, leaving the stems and fallen leaves fixed', () => {
  const flex = canopy.geometry.attributes.flex
  expect(flex.getX(0)).toBe(0)
  expect(flex.getX(4)).toBeGreaterThan(0)
  expect(Array.from(flex.array.slice(-6))).toEqual([0, 0, 0, 0, 0, 0])
  const shader = { uniforms: {} as Record<string, { value: number }>, vertexShader: THREE.ShaderLib.basic.vertexShader }
  canopy.material.onBeforeCompile(shader as Parameters<typeof canopy.material.onBeforeCompile>[0], {} as THREE.WebGLRenderer)
  expect(shader.vertexShader).toContain('transformed.xz += flex')
  world.tick(34.5, 0.016)
  expect(shader.uniforms.quayTime.value).toBe(34.5)
})
