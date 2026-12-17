import * as THREE from 'three'
import { boxes } from '../shared/storm.js'
import { blocks } from './rainstreet-height.js'

function randomizer(seed) {
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
}
// One immutable field backs the rendered rain and the sound of a boot splash.
const grainSize = 256
let streetPixels
function grainData() {
  if (streetPixels) return streetPixels
  const rng = randomizer(264852)
  const size = grainSize, pixels = new Uint8Array(size * size * 4)
  const layer = new Float32Array(size * size)
  const fade = x => x * x * (3 - 2 * x)
  let power = 1, sum = 0
  for (let n = 4; n <= size; n *= 2) {
    const noise = Float32Array.from({length:n*n}, rng)
    for (let j = 0; j < size; j++) {
      const y = j * n / size, a = Math.floor(y), b = (a + 1) % n, fy = fade(y - a)
      for (let i = 0; i < size; i++) {
        const x = i * n / size, c = Math.floor(x), d = (c + 1) % n, fx = fade(x - c)
        const top = noise[a*n+c] * (1-fx) + noise[a*n+d] * fx
        const bottom = noise[b*n+c] * (1-fx) + noise[b*n+d] * fx
        layer[j*size+i] += power * ((1-fy) * top + fy * bottom)
      }
    }
    sum += power
    power *= .63
  }
  for (let i = 0; i < layer.length; i++) {
    pixels[i*4] = Math.max(0, Math.min(255, 128 + (layer[i] / sum - .5) * 347))
    pixels[i*4+1] = rng() * 255
    pixels[i*4+2] = rng() * 255
    pixels[i*4+3] = 255
  }
  streetPixels = pixels
  return pixels
}

// Match linear filtering and repeat wrapping without reading pixels from the GPU.
export function sampleGrain(u, v, channel = 0) {
  const pixels = grainData()
  const x = u * grainSize - .5, y = v * grainSize - .5
  const i = Math.floor(x), j = Math.floor(y), mask = grainSize - 1
  const a = (i & mask) * 4 + channel, b = ((i + 1) & mask) * 4 + channel
  const top = (j & mask) * grainSize * 4, bottom = ((j + 1) & mask) * grainSize * 4
  const fx = x - i, fy = y - j
  return ((pixels[top + a] * (1 - fx) + pixels[top + b] * fx) * (1 - fy) +
    (pixels[bottom + a] * (1 - fx) + pixels[bottom + b] * fx) * fy) / 255
}

export function grain() {
  const tex = new THREE.DataTexture(grainData(), grainSize, grainSize)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

function chart(px, name, paint, srgb = true) {
  const paper = document.createElement('canvas')
  paper.width = paper.height = px
  const ctx = paper.getContext('2d')
  ctx.setTransform(px / 80, 0, 0, px / 80, px / 2, px / 2)
  paint(ctx)
  const tex = new THREE.CanvasTexture(paper)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  tex.name = name
  tex.anisotropy = 4
  return tex
}

export function surfaceMaps(quality) {
  const rng = randomizer(29478)
  const cavity = chart(640, 'Blackwater ambient contact', ctx => {
    ctx.fillStyle = '#fff'
    ctx.fillRect(-40, -40, 80, 80)
    for (const b of boxes) {
      if (b.y > 0) continue
      const width = Math.min(2.5, .33 + b.h * .24)
      const car = b.kind === 'car' || b.kind === 'van' || b.kind === 'tram'
      for (const [m, opacity] of [[1,.055], [.68,.075], [.42,.115], [.19,.17], [.045,.36], [-.06,.45]]) {
        const k = width * m - (car ? .24 : 0)
        ctx.fillStyle = 'rgba(0,0,0,' + opacity + ')'
        ctx.fillRect(b.x - b.w/2-k, b.z - b.d/2-k, b.w + 2*k, b.d + 2*k)
      }
    }
    for (const s of [-1, 1]) {
      for (const [start,end] of blocks) {
        const edge = s * 6.5
        for (let i = 1; i <= 7; i++) {
          ctx.fillStyle = 'rgba(0,0,0,.09)'
          ctx.fillRect(edge - .05*i, start, .1*i, end - start)
        }
      }
    }
  }, false)
  const paint = chart(quality === 'low' ? 1024 : 2048, 'Blackwater road wear', ctx => {
    // Long tar-sealed cracks and repaired patches, broken very slightly by
    // mica and the road scan during shading.
    ctx.lineCap = 'round'
    for (let i = 0; i < 440; i++) {
      let x = (rng() - .5) * 13, z = (rng() - .5) * 73
      const a = rng() * 2 * Math.PI
      ctx.beginPath()
      ctx.moveTo(x, z)
      for (let j = 0; j < rng()*10+4; j++) {
        x += (Math.cos(a) + rng()*2.45-1.225)*.21
        z += (Math.sin(a) + rng()*2.45-1.225)*.21
        ctx.lineTo(x,z)
      }
      ctx.strokeStyle = 'rgba(8,10,13,' + (.17 + rng()*.45) + ')'
      ctx.lineWidth = .009 + rng() * .037
      ctx.stroke()
    }
    for (let i = 0; i < 43; i++) {
      const x = rng() * 11-5.5, z = rng()*70-35, w = .46+rng()*1.73, h = .6+rng()*1.8
      ctx.strokeStyle = '#10141587'
      ctx.lineWidth = .018 + rng() * .027
      ctx.fillStyle = rng() < .55 ? '#11171c41' : '#73716a19'
      ctx.fillRect(x,z,w,h)
      ctx.strokeRect(x,z,w,h)
    }
    for (const s of [-1, 1]) {
      for (const [a,b] of blocks) {
        ctx.fillStyle = '#b4985e8e'
        ctx.fillRect(s*5.93-.04, a+.28, .08, b-a-.56)
        ctx.fillRect(s*6.10-.035, a+.28, .07, b-a-.56)
        for (let i = a+1.2; i < b-3; i += 5.75) {
          ctx.fillStyle = '#bbb8a37e'
          ctx.fillRect(s*1.62-.044,i,.088,2.1)
        }
      }
    }
    for (const s of [-1,1]) {
      const z = s * 5 + .5
      ctx.fillStyle = '#bcc0ad7f'
      for (let i = 0; i < 18; i++) ctx.fillRect(-5.96 + i*.676,z-.73,.31,1.46)
      ctx.fillStyle = '#e3e1c78f'
      ctx.fillRect(s > 0 ? -6 : 1.24,z+s*1.52,4.76,.17)
    }
    // Chipped paint and grit within the markings only.
    ctx.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 13500; i++) {
      ctx.fillStyle = 'rgba(0,0,0,' + (.24+.76 * rng()) + ')'
      ctx.fillRect(-6.43+rng()*12.86,-36+72*rng(),.015+rng()*.065,.023+rng()*.18)
    }
  })
  return { cavity, paint }
}
