import * as THREE from 'three'
import { Kit, tau } from './upperKit'

const width = 512
const height = 128
const rows = 8
const colors = [
  ['#123443', '#fff1ce', '#71f4ed'],
  ['#f3d7a8', '#123443', '#cd4631'],
  ['#166362', '#f4ecd7', '#ffbb53'],
]

// A single atlas and a single draw for all the illuminated wayfinding panels.
export class Boards {
  private k: Kit
  private canvas = document.createElement('canvas')
  private vertices: number[] = []
  private uv: number[] = []
  private indices: number[] = []

  constructor(kit: Kit) {
    this.k = kit
    this.canvas.width = width * 2
    this.canvas.height = height * rows
  }

  label(title: string, kicker: string, x: number, y: number, z: number, span: number, yaw = 0, style = 0) {
    const offset = this.vertices.length / 3
    const index = offset / 4
    if (index >= rows * 2) throw new Error('Upper district sign atlas is full')
    const col = index % 2
    const row = Math.floor(index / 2)
    const [bg, ink, accent] = colors[style]
    const ctx = this.canvas.getContext('2d')!
    ctx.save()
    ctx.translate(col * width, row * height)
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = accent
    ctx.font = 'bold 18px "Helvetica Neue", sans-serif'
    ctx.fillText(kicker, 109, 38, 380)
    ctx.fillStyle = ink
    ctx.font = '900 56px "Arial Black", sans-serif'
    ctx.fillText(title, 106, 95, 388)
    ctx.strokeStyle = ink
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(59, 64, 32, 0, tau)
    ctx.stroke()
    ctx.strokeStyle = accent
    ctx.beginPath()
    ctx.ellipse(59, 64, 46, 10, -0.61, 0, tau)
    ctx.stroke()
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.arc(59, 64, 9, 0, tau)
    ctx.fill()
    ctx.restore()
    const cos = Math.cos(yaw)
    const sin = Math.sin(yaw)
    this.k.block(x, y, z, span + 0.13, span / 4 + 0.13, 0.15, 'brass', yaw)
    this.k.block(x, y, z, span + 0.07, span / 4 + 0.07, 0.19, 'navy', yaw)
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const dx = (u - 0.5) * span
      this.vertices.push(x + dx * cos + sin * 0.101, y + (v - 0.5) * span / 4, z - dx * sin + cos * 0.101)
      this.uv.push((col + 0.006 + u * 0.988) / 2, 1 - (row + 0.98 - v * 0.96) / rows)
    }
    for (const i of [0, 1, 2, 0, 2, 3]) this.indices.push(offset + i)
  }

  finish() {
    const map = new THREE.CanvasTexture(this.canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.vertices, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    geometry.setIndex(this.indices)
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map }))
    mesh.name = 'Sky Garden wayfinding'
    this.k.w.scene.add(mesh)
  }
}
