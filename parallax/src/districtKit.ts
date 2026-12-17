import * as THREE from 'three'
import type { World } from './world'
import { districtArt } from './districtArt'
import { districtLight } from './districtLight'
import { districtFoliage } from './districtFoliage'

export const ink = 0x123443
export const night = 0x122934
export const glass = 0x29616a
export const sea = 0x167b80
export const jade = 0x42a69a
export const ivory = 0xe5d5ba
export const white = 0xffedc7
export const brass = 0xde984c
export const copper = 0xb56840
export const rust = 0x954830
export const orange = 0xe85538
export const mint = 0x71f4ed
export const honey = 0xffd58e
export const gray = 0x586771
export const dark = 0x344651
export const tau = Math.PI * 2
export const west = -Math.PI / 2
export const east = Math.PI / 2
export const north = Math.PI
type Point = [number, number, number]

/** District meshes are scaled instances of a small set of shared primitives.
 * The world batcher bakes their transforms and vertex colours once at startup. */
export function kit(w: World) {
  const art = districtArt()
  const lighting = districtLight()
  const cube = new THREE.BoxGeometry()
  const sphere = new THREE.DodecahedronGeometry(1)
  const foliage = districtFoliage(w)
  const cylinders = new Map<string, THREE.CylinderGeometry>()
  const mats = new Map<string, THREE.Material>()
  const up = new THREE.Vector3(0, 1, 0)
  const dir = new THREE.Vector3()
  let seed = 70421
  const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647

  function material(color: number, glow: boolean) {
    const key = color + (glow ? 'L' : 'S')
    let m = mats.get(key)
    if (!m) {
      m = glow ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshStandardMaterial({ color, roughness: 0.78 })
      mats.set(key, m)
    }
    return m
  }

  function shape(geo: THREE.BufferGeometry, x: number, y: number, z: number,
    width: number, height: number, depth: number, color: number, glow = false) {
    const obj = new THREE.Mesh(geo, material(color, glow))
    obj.position.set(x, y, z)
    obj.scale.set(width, height, depth)
    obj.castShadow = !glow && (height > 0.4 || depth > 1.8 || width > 1.8)
    obj.receiveShadow = !glow
    w.static.add(obj)
    return obj
  }

  function box(x: number, y: number, z: number, width: number, height: number, depth: number, color: number, glow = false) {
    return shape(cube, x, y, z, width, height, depth, color, glow)
  }

  function wall(x: number, z: number, width: number, height: number, depth: number, color: number, bottom = 0) {
    w.solid(x, z, width, depth, bottom, bottom + height)
    return box(x, bottom + height / 2, z, width, height, depth, color)
  }

  function ellipse(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number, glow = false) {
    return shape(sphere, x, y, z, rx, ry, rz, color, glow)
  }

  function cyl(x: number, y: number, z: number, radius: number, height: number,
    color: number, sides = 12, glow = false, taper = 1) {
    const key = sides + '/' + taper
    let geom = cylinders.get(key)
    if (!geom) {
      geom = new THREE.CylinderGeometry(taper, 1, 1, sides)
      cylinders.set(key, geom)
    }
    return shape(geom, x, y, z, radius, height, radius, color, glow)
  }

  function beam(a: Point, b: Point, radius: number, color: number, glow = false, sides = 6) {
    dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const length = dir.length()
    const obj = cyl((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, radius, length, color, sides, glow)
    obj.quaternion.setFromUnitVectors(up, dir.normalize())
    return obj
  }

  function halo(x: number, y: number, z: number, radius: number, tube: number, color: number, glow = false, segments = 32) {
    const geo = new THREE.TorusGeometry(radius, tube, 5, segments)
    const obj = shape(geo, x, y, z, 1, 1, 1, color, glow)
    obj.rotation.x = Math.PI / 2
    return obj
  }

  function pillar(x: number, z: number, height: number, color: number, radius = 0.28) {
    w.solid(x, z, radius * 2.25, radius * 2.25, 0, height)
    cyl(x, height / 2, z, radius, height, color)
    cyl(x, 0.28, z, radius * 1.4, 0.56, ink)
    cyl(x, 0.6, z, radius * 1.3, 0.09, brass)
    cyl(x, height - 0.24, z, radius * 1.6, 0.45, brass, 12, false, 1.32)
  }

  function poster(key: 'directory' | 'poster' | 'orbits', x: number, y: number, z: number, yaw: number, width = 1.2) {
    const height = width * 1.75
    box(x, y, z, width + 0.16, height + 0.16, 0.12, brass).rotation.y = yaw
    art.panel(key, x + 0.071 * Math.sin(yaw), y, z + 0.071 * Math.cos(yaw), width, height, yaw)
  }

  // One vertex-alpha mesh keeps the furniture grounded when shadows are off.
  const shadowVerts: number[] = []
  const shadowColors: number[] = []
  const shadowIndices: number[] = []
  function shade(x: number, z: number, width: number, depth: number, y = 0.025, opacity = 0.34) {
    const base = shadowVerts.length / 3
    const rim = Math.min(width, depth, 2.5) * 0.34
    for (const scale of [0, 1]) {
      for (const [sx, sz] of [[-1, -1], [-1, 1], [1, 1], [1, -1]]) {
        shadowVerts.push(x + sx * (width / 2 + scale * rim), y, z + sz * (depth / 2 + scale * rim))
        shadowColors.push(0.02, 0.04, 0.055, scale ? 0 : opacity)
      }
    }
    shadowIndices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    for (let i = 0; i < 4; i++) {
      const n = (i + 1) % 4
      shadowIndices.push(base + i, base + i + 4, base + n + 4, base + i, base + n + 4, base + n)
    }
  }

  function finish() {
    w.scene.add(art.finish())
    lighting.finish(w.scene)
    foliage.finish()
    const ao = new THREE.BufferGeometry()
    ao.setAttribute('position', new THREE.Float32BufferAttribute(shadowVerts, 3))
    ao.setAttribute('color', new THREE.Float32BufferAttribute(shadowColors, 4))
    ao.setIndex(shadowIndices)
    const contact = new THREE.Mesh(ao, new THREE.MeshBasicMaterial({
      transparent: true, vertexColors: true, depthWrite: false,
    }))
    contact.name = 'Waterfront / contact shadows'
    w.scene.add(contact)
  }

  return { w, pane: lighting.pane, pool: lighting.pool, bulb: lighting.bulb, box, wall, ellipse, plant: foliage.plant, fallen: foliage.fallen, cyl, beam, halo, pillar, poster, panel: art.panel, finish, shade, rng }
}

export type Kit = ReturnType<typeof kit>
