import * as THREE from 'three'

const tile = 256
const size = 4 * tile
const tau = Math.PI * 2

/** The sixteen prints are drawn tip-up in the same coordinates as a leaf
 * spray. Keep colour in clear texels so GPU mipmaps don't give the small
 * branches a black fringe. The darker half of each blade is its folded side. */
export function foliageAtlas() {
  const pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = pixels[i + 1] = pixels[i + 2] = 215
  }
  let seed = 552773
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
  let offset = 0
  function triangle(x: number, y: number, ax: number, ay: number, bx: number, by: number, tone: number) {
    const left = Math.max(-125, Math.floor(Math.min(x, ax, bx)))
    const right = Math.min(125, Math.ceil(Math.max(x, ax, bx)))
    const bottom = Math.max(3, Math.floor(Math.min(y, ay, by)))
    const top = Math.min(252, Math.ceil(Math.max(y, ay, by)))
    const u = ax - x, v = ay - y, s = bx - x, t = by - y
    const det = u * t - s * v
    if (!det) return
    const sign = Math.sign(det)
    const value = Math.round(Math.min(255, tone))
    for (let j = bottom; j <= top; j++) {
      let i = offset + (j * size + left) * 4
      let a = (left - x) * t - (j - y) * s
      let b = (j - y) * u - (left - x) * v
      for (let k = left; k <= right; k++, i += 4, a += t, b -= v) {
        if (sign * a < 0 || sign * b < 0 || sign * (a + b - det) > 0) continue
        pixels[i] = pixels[i + 1] = pixels[i + 2] = value
        pixels[i + 3] = 255
      }
    }
  }

  // Tapered blade with an off-centre fold. The two triangles share a midrib.
  function blade(x: number, y: number, dx: number, dy: number, width: number, tone: number) {
    const n = width / Math.hypot(dx, dy)
    for (const d of [-1, 1]) {
      triangle(x, y, x + dx, y + dy, x + dx * 0.44 + d * dy * n,
        y + dy * 0.44 - d * dx * n, tone * (d < 0 ? 0.79 : 1))
    }
  }

  function maple(x: number, y: number, angle: number, r: number, tone: number) {
    const dx = Math.sin(angle), dy = Math.cos(angle)
    blade(x - dx * r * 0.52, y - dy * r * 0.52, dx * r * 0.7, dy * r * 0.7, r * 0.028, tone * 0.65)
    for (let j = -3; j <= 3; j++) {
      const a = angle + j * 0.61 + 0.06 * rnd()
      const length = r * (1 - 0.055 * j * j) * (0.91 + rnd() * 0.12)
      const u = length * Math.sin(a), v = length * Math.cos(a)
      const light = tone * (0.88 + rnd() * 0.22)
      blade(x, y, u, v, 0.2 * length, light)
      for (const d of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const f = i * 0.17
          const w = d * (0.235 - f * 0.32)
          triangle(x + u * (0.08 + f), y + v * (0.08 + f),
            x + u * (0.59 + f) + v * w, y + v * (0.59 + f) - u * w,
            x + u * (0.48 + f), y + v * (0.48 + f), light * (d < 0 ? 0.8 : 1))
        }
      }
      if (r > 50) blade(x, y, u * 0.86, v * 0.86, 1.05, tone * 1.25)
    }
  }

  function mapleSpray() {
    const lean = (rnd() - 0.5) * 53
    blade(0, 1, lean, 226, 3.2, 119)
    for (let i = 0; i < 11; i++) {
      const t = (i + 0.4) / 12
      const x = t * lean, y = t * 190 + 8
      const dx = (i % 2 ? 1 : -1) * (48 + rnd() * 41) * Math.sqrt(1 - t * 0.75)
      const dy = 26 + rnd() * 37
      blade(x, y, dx, dy, 1.7, 127)
      for (let j = 0; j < 4; j++) {
        const f = 0.14 + 0.26 * j
        const a = Math.atan2(dx, dy) + (j % 2 ? 1 : -1) * (0.56 + 0.8 * rnd())
        maple(x + dx * f, y + dy * f, a, 19 + 14 * rnd(), 160 + t * 26 + 76 * rnd())
      }
    }
    maple(lean, 216, 0, 32, 255)
  }

  function frond(cedar: boolean) {
    const lean = (rnd() - 0.5) * 43
    const count = cedar ? 15 : 10
    blade(0, 1, lean, 246, 4, 171)
    for (let i = 0; i < count; i++) {
      for (const side of [-1, 1]) {
        const t = (i + 0.63 * rnd()) / count
        const x = t * lean, y = t * 205 + 5
        const dx = side * Math.pow(1 - t, 0.69) * (67 + rnd() * 36)
        const dy = (19 + rnd() * 38) * (1 - t * 0.61)
        const tone = 162 + t * 37 + rnd() * 62
        blade(x, y, dx, dy, cedar ? 4 : 10, tone)
        if (!cedar) continue
        for (let j = 0; j < 23; j++) {
          const f = (j + 0.5) / 23
          const length = (10 + 12 * rnd()) * (1 - 0.38 * f)
          const angle = Math.atan2(dx, dy) + (j % 2 ? 1 : -1) * (0.4 + 0.65 * rnd())
          blade(x + dx * f, y + dy * f, Math.sin(angle) * length, Math.cos(angle) * length,
            1.8 + rnd(), tone * (0.87 + 0.29 * rnd()))
        }
      }
    }
    blade(lean * 0.88, 214, lean * 0.12, 36, 5, 249)
  }

  function blossom() {
    for (let i = 0; i < 7; i++) {
      const x = (rnd() - 0.5) * 187
      const y = 82 + rnd() * 144
      blade(0, 1, x, y, 1.7, 98)
      for (let j = 0; j < 8; j++) {
        const a = tau * j / 8
        blade(x, y, Math.sin(a) * 22, Math.cos(a) * 22, 7, 230 + 30 * rnd())
      }
      blade(x, y - 8, 0, 16, 8, 169)
    }
  }

  for (let i = 0; i < 16; i++) {
    offset = (Math.floor(i / 4) * tile * size + i % 4 * tile + 128) * 4
    if (i < 6) mapleSpray()
    else if (i < 13) frond(i < 10)
    else if (i === 13) blossom()
    else maple(0, 96, i === 14 ? -0.15 : 0.3, 132, 239)
  }
  const map = new THREE.DataTexture(pixels, size, size)
  map.name = 'Port Meridian / maple, cedar and fern prints'
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
