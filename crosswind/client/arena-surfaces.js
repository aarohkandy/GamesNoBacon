import * as THREE from 'three'
import { boxes } from '../shared/arena.js'

// Tileable, neutral surface maps are multiplied by the masonry and paint palette.
export function makeSurfaces(low = false, skipPaving = false) {
  let seed = 19800714
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  function canvas(size) {
    const el = document.createElement('canvas')
    el.width = el.height = size
    return el.getContext('2d', { willReadFrequently: true })
  }
  function finish(ctx) {
    const tex = new THREE.CanvasTexture(ctx.canvas)
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = low ? 2 : 4
    return tex
  }
  function neutral(ctx, tone) {
    const v = Math.round(tone)
    ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
  }
  // Layer wrapped value noise over hand-laid courses. The same seed is used on
  // every machine, so broken paver edges and plaster stains stay put.
  function grain(ctx, strength, flake) {
    const size = ctx.canvas.width
    const image = ctx.getImageData(0, 0, size, size)
    const px = image.data
    const fields = new Float32Array(size * size)
    for (const period of [8, 32, 128]) {
      const noise = new Float32Array(period * period)
      for (let i = 0; i < noise.length; i++) noise[i] = rand() - .5
      const step = period / size
      for (let y = 0; y < size; y++) {
        const iy = Math.floor(y * step)
        const ty = y * step - iy
        const top = iy * period, bottom = (iy + 1) % period * period
        for (let x = 0; x < size; x++) {
          const ix = Math.floor(x * step), nx = (ix + 1) % period
          const tx = x * step - ix
          const a = noise[top + ix] * (1 - tx) + noise[top + nx] * tx
          const b = noise[bottom + ix] * (1 - tx) + noise[bottom + nx] * tx
          fields[y * size + x] += (a + (b - a) * ty)
        }
      }
    }
    for (let i = 0; i < fields.length; i++) {
      const grain = fields[i] + (rand() + rand() - 1) * 1.05
      const chip = flake && fields[i] < -.65 && rand() < .72
      const v = (grain * strength) - (chip ? 34 * rand() : 0)
      px[i * 4] += v
      px[i * 4 + 1] += v
      px[i * 4 + 2] += v - (chip ? 11 : 0)
    }
    ctx.putImageData(image, 0, 0)
    return finish(ctx)
  }
  function masonry(rows, cols, size, flagstone) {
    const ctx = canvas(size)
    const w = size / cols, h = size / rows
    neutral(ctx, flagstone ? 162 : 179)
    ctx.fillRect(0, 0, size, size)
    let previous = 0
    for (let j = 0; j < rows; j++) {
      const shift = j % 2 * .5 * w
      for (let i = 0; i < cols; i++) {
        const next = i === cols - 1 ? 0 : (rand() - .5) * w * .56
        const x = i * w - shift + previous, y = j * h
        const width = w + next - previous
        previous = next
        const tone = 215 + rand() * 34
        const inset = .4 + rand() * .85
        const corner = 1 + rand() * 2
        const crack = rand() < .15
        const a = rand(), b = rand(), c = rand(), d = rand()
        for (const xx of x < 0 ? [x, x + size] : [x]) {
          neutral(ctx, tone)
          ctx.beginPath()
          ctx.roundRect(xx + inset, y + inset, width - inset * 2, h - inset * 2, corner)
          ctx.fill()
          ctx.fillStyle = 'rgba(255,255,255,.6)'
          ctx.fillRect(xx + corner, y + inset, width - corner * 2, 1.2)
          ctx.fillStyle = 'rgba(26,25,25,.12)'
          ctx.fillRect(xx + corner, y + h - inset - 1.6, width - corner * 2, 1.6)
          if (crack) {
            ctx.strokeStyle = 'rgba(100,93,88,.28)'
            ctx.lineWidth = .7
            ctx.beginPath()
            ctx.moveTo(xx, y + h * a)
            ctx.lineTo(xx + width * .18, y + h * b)
            ctx.lineTo(xx + width * .23, y + h * (b + .06))
            ctx.lineTo(xx + width * .42, y + h * c)
            ctx.lineTo(xx + width * .51, y + h * d)
            ctx.stroke()
          }
        }
      }
    }
    return grain(ctx, 15, true)
  }
  const stucco = canvas(512)
  neutral(stucco, 240)
  stucco.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 4500; i++) {
    neutral(stucco, 160 + 95 * rand())
    stucco.fillRect(rand() * 512, rand() * 512, .25 + rand() * 2, .3 + rand() * 1.5)
  }
  const wood = canvas(512)
  for (let i = 0; i < 10; i++) {
    const x = i * 51.2
    neutral(wood, 185 + 65 * rand())
    wood.fillRect(x, 0, 52, 512)
    neutral(wood, 106)
    wood.fillRect(x, 0, 2, 512)
    neutral(wood, 246)
    wood.fillRect(x + 2, 0, 1, 512)
    for (let j = 0; j < 85; j++) {
      const u = x + 4 + rand() * 44, v = rand() * 512
      wood.strokeStyle = rand() > .5 ? 'rgba(87,55,25,.19)' : 'rgba(255,245,230,.24)'
      wood.lineWidth = rand() * 1.8
      wood.beginPath()
      wood.moveTo(u, v)
      wood.bezierCurveTo(u + rand() * 4, v + 20, u - 3, v + 55, u, v + 75 + rand() * 100)
      wood.stroke()
    }
  }
  const metal = canvas(256)
  neutral(metal, 243)
  metal.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 750; i++) {
    neutral(metal, rand() * 115 + 132)
    metal.fillRect(rand() * 256, rand() * 256, .4 + rand() * .9, rand() * 2 + .5)
  }
  return {
    plaster: grain(stucco, 14, true),
    timber: grain(wood, 11, false),
    metal: grain(metal, 10, false),
    paving: skipPaving ? null : masonry(14, 8, low ? 512 : 1024, true),
    stone: masonry(11, 6, 512, false)
  }
}

// Place diffuse contact shadows and larger cool patches under covered passages
// in one static ground light map. No dependency on dynamic shadow quality.
export function groundOcclusion() {
  const el = document.createElement('canvas')
  const size = el.width = el.height = 1024
  const ctx = el.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, size, size)
  const scale = size / 76
  for (const b of boxes) {
    const below = b.y > 0
    const x = (b.x - b.w / 2 + 38) * scale, z = (b.z - b.d / 2 + 38) * scale
    const w = b.w * scale, d = b.d * scale
    ctx.fillStyle = below ? '#a2a2a2' : '#4d4d4d'
    ctx.shadowBlur = below ? 22 : 17
    ctx.shadowColor = below ? 'rgba(0,0,0,.28)' : 'rgba(0,0,0,.45)'
    ctx.fillRect(x, z, w, d)
    if (below) {
      // The white stone at either opening bounces light into the passage.
      // Darken the sides separately so the floor meets the tiled walls.
      ctx.shadowBlur = 0
      const spill = ctx.createLinearGradient(x,z,x,z+d)
      spill.addColorStop(0, '#d8d8d8')
      spill.addColorStop(.35, '#878787')
      spill.addColorStop(.65, '#878787')
      spill.addColorStop(1, '#d8d8d8')
      ctx.fillStyle = spill
      ctx.fillRect(x,z,w,d)
      const contact = ctx.createLinearGradient(x,z,x+w,z)
      contact.addColorStop(0, 'rgba(0,0,0,.53)')
      contact.addColorStop(.1, 'rgba(0,0,0,0)')
      contact.addColorStop(.9, 'rgba(0,0,0,0)')
      contact.addColorStop(1, 'rgba(0,0,0,.53)')
      ctx.fillStyle = contact
      ctx.fillRect(x,z,w,d)
    } else {
      ctx.shadowBlur = 4
      ctx.shadowColor = 'rgba(0,0,0,.68)'
      ctx.fillRect(x, z, w, d)
    }
  }
  const tex = new THREE.CanvasTexture(el)
  tex.channel = 1
  return tex
}
