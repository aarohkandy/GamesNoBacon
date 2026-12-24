import * as THREE from 'three'
import type { World } from './world'
import { batchGeometry } from './batch'

const palette = {
  navy: 0x123443, shadow: 0x0c2636, teal: 0x167b80, patina: 0x378e8a,
  ceramic: 0xe5d5ba, cloud: 0xf8ead4, clay: 0xc18156, brass: 0xde984c,
  vermilion: 0xe85538, glass: 0x25576c, pane: 0x559ba4, stone: 0x9faaa4,
  tile: 0xc8c5ad, seam: 0x6e817e, wood: 0xa36844, umber: 0x533b3c,
  jade: 0x316f58, moss: 0x74975d, leaf: 0xb0bf64, pink: 0xf99488,
  blossom: 0xffc9a5, rose: 0xd55560, warm: 0xffd58e, ice: 0x71f4ed,
  lamp: 0xfff1ce, signal: 0xff6234,
}
export type Paint = keyof typeof palette
export type Point = [number, number, number]
export const tau = 2 * Math.PI
const full = new Set<Paint>(['ice', 'warm', 'lamp', 'signal'])

export class Kit {
  w: World
  private shapes = new Map<string, THREE.BufferGeometry>()
  private finishes = new Map<Paint, THREE.Material>()
  private parent: THREE.Object3D
  private seed = 927271
  private contactVertices: number[] = []
  private contactColors: number[] = []
  private contactIndices: number[] = []

  constructor(world: World) {
    this.w = world
    this.parent = world.static
  }

  random() {
    this.seed = (1664525 * this.seed + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  private shape(key: string, make: () => THREE.BufferGeometry) {
    if (!this.shapes.has(key)) this.shapes.set(key, make())
    return this.shapes.get(key)!
  }

  private put(geometry: THREE.BufferGeometry, x: number, y: number, z: number, color: Paint) {
    if (!this.finishes.has(color)) {
      const params = { color: palette[color] }
      this.finishes.set(color, full.has(color) ? new THREE.MeshBasicMaterial(params)
        : new THREE.MeshStandardMaterial({ ...params, roughness: 0.72, metalness: 0.1 }))
    }
    const mesh = new THREE.Mesh(geometry, this.finishes.get(color))
    mesh.position.set(x, y, z)
    this.parent.add(mesh)
    return mesh
  }

  block(x: number, y: number, z: number, width: number, height: number, depth: number, color: Paint, yaw = 0) {
    const mesh = this.put(this.shape('box', () => new THREE.BoxGeometry()), x, y, z, color)
    mesh.scale.set(width, height, depth)
    mesh.rotation.y = yaw
    return mesh
  }

  wall(x: number, y: number, z: number, width: number, height: number, depth: number, color: Paint) {
    this.w.solid(x, z, width, depth, y - height / 2, y + height / 2)
    return this.block(x, y, z, width, height, depth, color)
  }

  bar(a: Point, b: Point, width: number, height: number, color: Paint) {
    const delta = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const mesh = this.block(a[0] + delta.x / 2, a[1] + delta.y / 2, a[2] + delta.z / 2,
      width, height, delta.length(), color)
    mesh.rotation.set(-Math.atan2(delta.y, Math.hypot(delta.x, delta.z)),
      Math.atan2(delta.x, delta.z), 0, 'YXZ')
    return mesh
  }

  drum(x: number, y: number, z: number, top: number, bottom: number, height: number, color: Paint, sides = 16) {
    const radius = Math.max(top, bottom)
    const shape = this.shape(`drum/${top / radius}/${bottom / radius}/${sides}`,
      () => new THREE.CylinderGeometry(top / radius, bottom / radius, 1, sides))
    const mesh = this.put(shape, x, y, z, color)
    mesh.scale.set(radius, height, radius)
    return mesh
  }

  ring(x: number, y: number, z: number, radius: number, thickness: number, color: Paint, sides = 48) {
    const shape = this.shape(`ring/${radius}/${thickness}/${sides}`,
      () => new THREE.TorusGeometry(radius, thickness, 6, sides))
    const mesh = this.put(shape, x, y, z, color)
    mesh.rotation.x = Math.PI / 2
    return mesh
  }

  stone(x: number, y: number, z: number, width: number, height: number, depth: number, color: Paint, detail = 0) {
    const shape = this.shape(`stone/${detail}`, () => new THREE.IcosahedronGeometry(1, detail))
    const mesh = this.put(shape, x, y, z, color)
    mesh.scale.set(width, height, depth)
    return mesh
  }

  // Vertex alpha keeps soft contact shadows visible on low graphics settings.
  contact(x: number, y: number, z: number, rx: number, rz: number, strength = 0.35) {
    const base = this.contactVertices.length / 3
    const n = 16
    this.contactVertices.push(x, y, z)
    this.contactColors.push(0.011, 0.037, 0.054, strength)
    for (let i = 0; i < n; i++) {
      const a = i * tau / n
      this.contactVertices.push(x + rx * Math.cos(a), y, z + rz * Math.sin(a))
      this.contactColors.push(0.011, 0.037, 0.054, 0)
      this.contactIndices.push(base, base + 1 + (i + 1) % n, base + 1 + i)
    }
  }

  finishContacts() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.contactVertices, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.contactColors, 4))
    geometry.setIndex(this.contactIndices)
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })
    const mesh = new THREE.Mesh(geometry, mat)
    mesh.name = 'Sky Garden contact shade'
    this.w.scene.add(mesh)
  }

  // Animated objects stay separate from the city's static geometry batches.
  moving(x: number, y: number, z: number, build: () => void) {
    const source = new THREE.Group()
    const batches = new THREE.Scene()
    const previous = this.parent
    this.parent = source
    build()
    this.parent = previous
    batchGeometry(source, batches)
    // The city's shadow map is captured once. Moving cars must not leave a frozen silhouette.
    for (const mesh of batches.children) mesh.castShadow = false
    const group = new THREE.Group()
    group.add(...batches.children)
    group.position.set(x, y, z)
    this.w.scene.add(group)
    return group
  }
}
