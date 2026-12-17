import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createAtmosphere } from '../src/atmosphere'

function harbor() {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, .05, 850)
  const tick = createAtmosphere(scene)
  camera.position.set(0, 1.7, 27)
  tick(0, camera)
  const meshes: THREE.Mesh[] = []
  scene.traverse(obj => { if (obj instanceof THREE.Mesh) meshes.push(obj) })
  return { scene, camera, tick, meshes }
}

describe('Western Sound', () => {
  it('builds finite, indexed terrain and air traffic within a small draw budget', () => {
    const { meshes } = harbor()
    let triangles = 0
    expect(meshes.length).toBeLessThanOrEqual(8)
    for (const mesh of meshes) {
      const geometry = mesh.geometry
      const position = geometry.getAttribute('position')
      expect(position.array.every(Number.isFinite)).toBe(true)
      expect(geometry.index).not.toBeNull()
      expect(geometry.index!.array.every(i => i >= 0 && i < position.count)).toBe(true)
      triangles += (geometry.index!.count / 3) * (mesh instanceof THREE.InstancedMesh ? mesh.count : 1)
    }
    expect(triangles).toBeLessThan(45000)
  })

  it('keeps the waterline fixed while the mountain ranges move with parallax', () => {
    const { scene, camera, tick } = harbor()
    const range = scene.getObjectByName('Chorus Range')!
    const start = range.position.clone()
    const water = scene.getObjectByName('Western Sound') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
    const texture = water.material.uniforms.weather.value
    expect(texture).toBeInstanceOf(THREE.DataTexture)
    camera.position.set(-80, 17, -80)
    tick(23, camera)
    expect(range.position.x).toBeLessThan(start.x)
    expect(range.position.x).toBeGreaterThan(camera.position.x)
    expect(range.position.y).toBe(0)
    expect(water.position.y).toBe(-1.3)
    expect(water.material.uniforms.weather.value).toBe(texture)
    expect(water.material.uniforms.clockTime.value).toBe(23)
  })

  it('moves a single instanced fleet deterministically without reallocating geometry', () => {
    const { camera, tick, meshes } = harbor()
    const fleet = meshes.find(m => m instanceof THREE.InstancedMesh) as THREE.InstancedMesh
    const original = fleet.instanceMatrix.array.slice()
    const resource = fleet.geometry
    for (const time of [1, 40, 220, 3600]) {
      tick(time, camera)
      expect(fleet.instanceMatrix.array.every(Number.isFinite)).toBe(true)
      expect(fleet.instanceMatrix.array).not.toEqual(original)
      expect(fleet.geometry).toBe(resource)
    }
    tick(0, camera)
    expect(fleet.instanceMatrix.array).toEqual(original)
  })
})
