import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { World } from './world'

export type Point = [number, number, number]
export const ink = 0x173148, steel = 0x38586a, sea = 0x157b85, mint = 0x50bdb4,
  pearl = 0xf0e3c8, bronze = 0xcb8553, rust = 0xd84f31, glass = 0x153e55,
  ice = 0x81fff5, amber = 0xffc370, light = 0xffefbc

const up = new T.Vector3(0, 1, 0)
const box = new T.BoxGeometry()
const cylinders = new Map<number, T.CylinderGeometry>()

/** Static pieces are sent to the world's mesh batcher. Dynamic assemblies
 * are flattened into one vertex-coloured mesh per lighting model. */
export class Yard {
  group = new T.Group()
  private colors = new Map<number, T.MeshBasicMaterial | T.MeshStandardMaterial>()

  constructor(public w: World) {
    this.group.name = 'Morrow • waterfront'
    w.static.add(this.group)
  }

  private paint(color: number, lit: boolean) {
    const key = lit ? color : color + 0x1000000
    let mat = this.colors.get(key)
    if (!mat) {
      mat = lit
        ? new T.MeshStandardMaterial({ color, roughness: 0.66, metalness: 0.13 })
        : new T.MeshBasicMaterial({ color })
      this.colors.set(key, mat)
    }
    return mat
  }

  part(geo: T.BufferGeometry, color: number, x: number, y: number, z: number, glow = false) {
    const m = new T.Mesh(geo, this.paint(color, !glow))
    m.position.set(x, y, z)
    this.group.add(m)
    return m
  }

  box(x: number, y: number, z: number, dx: number, dy: number, dz: number, color: number, glow = false) {
    const m = this.part(box, color, x, y, z, glow)
    m.scale.set(dx, dy, dz)
    return m
  }

  block(x: number, y: number, z: number, dx: number, dy: number, dz: number, color: number) {
    this.w.solid(x, z, dx, dz, y - dy / 2, y + dy / 2)
    return this.box(x, y, z, dx, dy, dz, color)
  }

  post(x: number, y: number, z: number, radius: number, height: number, color: number, glow = false, sides = 10) {
    let geo = cylinders.get(sides)
    if (!geo) {
      geo = new T.CylinderGeometry(1, 1, 1, sides)
      cylinders.set(sides, geo)
    }
    const m = this.part(geo, color, x, y, z, glow)
    m.scale.set(radius, height, radius)
    return m
  }

  beam(from: Point, to: Point, r: number, color: number, glow = false, sides = 6) {
    const a = new T.Vector3(...from), b = new T.Vector3(...to)
    const center = a.clone().lerp(b, 0.5)
    const m = this.post(center.x, center.y, center.z, r, a.distanceTo(b), color, glow, sides)
    m.quaternion.setFromUnitVectors(up, b.sub(a).normalize())
    return m
  }

  // A chamfered hull section. Positive winding in XZ is outward on the sides.
  hull(x: number, y: number, z: number, dx: number, dy: number, dz: number,
    bevel: number, color: number, keel = 1, glow = false) {
    const a = dx / 2, b = dz / 2, c = Math.min(a, b, bevel)
    const rim = [[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c],
      [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]]
    const positions: number[] = []
    for (let i = 0; i < rim.length; i++) {
      const [ax, az] = rim[i], [bx, bz] = rim[(i + 1) % rim.length]
      const topA = [ax, dy / 2, az], topB = [bx, dy / 2, bz]
      const footA = [ax * keel, -dy / 2, az * keel], footB = [bx * keel, -dy / 2, bz * keel]
      positions.push(...footA, ...topA, ...topB, ...footA, ...topB, ...footB,
        0, dy / 2, 0, ...topB, ...topA, 0, -dy / 2, 0, ...footA, ...footB)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.computeVertexNormals()
    return this.part(geo, color, x, y, z, glow)
  }

  /** Reusable moving assembly, built in local coordinates. */
  moving(name: string, build: () => void): T.Group {
    const saved = this.group
    const source = new T.Group()
    this.group = source
    try { build() } finally { this.group = saved }
    const result = new T.Group()
    result.name = name
    for (const glow of [false, true]) {
      const parts: T.BufferGeometry[] = []
      for (const item of source.children) {
        if (!(item instanceof T.Mesh) || (item.material instanceof T.MeshBasicMaterial) !== glow) continue
        item.updateMatrix()
        const geo: T.BufferGeometry = item.geometry.index ? item.geometry.toNonIndexed() : item.geometry.clone()
        geo.deleteAttribute('uv')
        geo.applyMatrix4(item.matrix)
        const count = geo.getAttribute('position').count
        const colors = new Float32Array(count * 3)
        for (let i = 0; i < count; i++) item.material.color.toArray(colors, i * 3)
        geo.setAttribute('color', new T.BufferAttribute(colors, 3))
        parts.push(geo)
      }
      if (parts.length < 1) continue
      const geometry = mergeGeometries(parts)
      if (!geometry) throw new Error('Could not merge harbor assembly ' + name)
      const material = glow ? new T.MeshBasicMaterial({ vertexColors: true })
        : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.12 })
      result.add(new T.Mesh(geometry, material))
    }
    return result
  }

  /** Powder-coated rails with two tube heights and a luminous handrail. */
  rail(x1: number, z1: number, x2: number, z2: number, y = 0, endY = y, color = pearl) {
    const count = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 2.7)
    if (!count) return
    for (let i = 0; i <= count; i++) {
      const u = i / count, x = x1 + (x2 - x1) * u, z = z1 + (z2 - z1) * u
      this.box(x, y + (endY - y) * u + .5, z, .092, 1, .092, steel)
    }
    for (const h of [.36, .71, 1]) {
      this.beam([x1, y + h, z1], [x2, endY + h, z2], h === 1 ? .065 : .027, h === 1 ? color : steel)
    }
    if (x1 === x2 || z1 === z2) {
      this.w.solid((x1 + x2) * .5, (z1 + z2) * .5, Math.abs(x2 - x1) + .11,
        Math.abs(z2 - z1) + .11, Math.min(y, endY) - .02, Math.max(y, endY) + 1.04)
    }
  }

  // Painted route boards have a simple tidal emblem and a high-contrast route number.
  sign(x: number, y: number, z: number, width: number, height: number, yaw: number,
    title: string, line: string, number: string) {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = Math.round(canvas.width * height / width)
    const c = canvas.getContext('2d')
    if (!c) throw new Error('Could not draw harbor sign')
    c.scale(1, canvas.height / 256)
    c.fillStyle = '#102939'
    c.fillRect(0, 0, 1024, 256)
    c.fillStyle = '#ffba66'
    c.fillRect(0, 0, 196, 256)
    c.fillStyle = '#142f42'
    c.textAlign = 'center'
    c.font = 'bold 113px Arial, sans-serif'
    c.fillText(number, 97, 171, 170)
    c.textAlign = 'left'
    c.fillStyle = '#fff4d3'
    c.font = 'bold 105px Arial, sans-serif'
    c.fillText(title, 232, 128, 750)
    c.font = 'bold 43px Arial, sans-serif'
    c.fillStyle = '#87eee0'
    c.fillText(line, 238, 204, 730)
    c.fillRect(224, 26, 765, 4)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    const sign = new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({ map }))
    sign.rotation.y = yaw
    sign.position.set(x, y, z)
    this.w.scene.add(sign)
  }
}
