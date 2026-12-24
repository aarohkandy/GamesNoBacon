// Shared by the two quick-match landmarks (quick-cape.js, quick-ridge.js): a vertex-coloured bag
// that can also loft a smooth skin, and the noise their shaders paint wear with.
import * as THREE from 'three'
import { District } from '../scenery-mesh.js'

const colour = new THREE.Color()

/** District that also remembers what each vertex is (`kind`), for one material to paint several things. */
export class Bag extends District {
  kinds = []
  kind = 0

  mark() {
    while (this.kinds.length < this.positions.length / 3) this.kinds.push(this.kind)
  }

  /** Everything added inside fn is of this kind. */
  as(kind, fn) {
    this.mark()
    const before = this.kind
    this.kind = kind
    fn()
    this.mark()
    this.kind = before
  }

  /** A smooth skin over rings of equal length. paint(ring, point) is a hex colour. */
  loft(rings, paint, { closed = false, flip = false, skip = null } = {}) {
    const n = rings.length, m = rings[0].length, base = this.positions.length / 3
    const du = new THREE.Vector3(), dv = new THREE.Vector3(), normal = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < m; j++) {
        const p = rings[i][j]
        du.subVectors(rings[Math.min(n - 1, i + 1)][j], rings[Math.max(0, i - 1)][j])
        const left = closed ? rings[i][(j + m - 1) % m] : rings[i][Math.max(0, j - 1)]
        const right = closed ? rings[i][(j + 1) % m] : rings[i][Math.min(m - 1, j + 1)]
        dv.subVectors(right, left)
        normal.crossVectors(du, dv)
        if (normal.lengthSq() < 1e-10) normal.set(0, 1, 0)
        normal.normalize()
        if (flip) normal.negate()
        colour.set(paint(i, j))
        this.positions.push(p.x, p.y, p.z)
        this.normals.push(normal.x, normal.y, normal.z)
        this.colors.push(colour.r, colour.g, colour.b)
      }
    }
    const last = closed ? m : m - 1
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < last; j++) {
        if (skip?.(i, j)) continue
        const a = base + i * m + j, b = base + (i + 1) * m + j
        const c = base + (i + 1) * m + (j + 1) % m, d = base + i * m + (j + 1) % m
        if (flip) this.indices.push(a, c, b, a, d, c)
        else this.indices.push(a, b, c, a, c, d)
      }
    }
    this.mark()
  }

  geometry() {
    this.mark()
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('kind', new THREE.Float32BufferAttribute(this.kinds, 1))
    geometry.setIndex(this.indices)
    geometry.computeBoundingSphere()
    return geometry
  }
}

export const noise = `
  float qHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float qNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(qHash(i), qHash(i + vec2(1, 0)), f.x), mix(qHash(i + vec2(0, 1)), qHash(i + 1.), f.x), f.y);
  }
  float qFbm(vec2 p) { return .55 * qNoise(p) + .3 * qNoise(p * 2.7 + 3.1) + .15 * qNoise(p * 7.3 + 9.4); }
  // A line of half width w at distance d, softened to the pixel so it does not crawl at range.
  float qLine(float d, float w) { float a = fwidth(d) + 1e-5; return (1. - smoothstep(w - a, w + a, d)) * min(1., (2. * w) / a + .25); }
`

/** A repeatable random stream: the same wreck and the same ship on every machine. */
export function stream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

/**
 * While a quick night is on, the sun and haze are its row's. Captured when the night comes on and put
 * back when it goes, only where nobody else has written since.
 */
export function weatherRow(scene, row) {
  let held = null, sun = null
  scene.traverse(o => { if (!sun && o.isDirectionalLight) sun = o })
  const set = {}
  return {
    on() {
      if (!scene.fog) return
      if (!held) held = { fog: scene.fog.color.clone(), near: scene.fog.near, far: scene.fog.far, key: sun?.color.clone(), power: sun?.intensity }
      const [hex, near, far] = row.fog
      scene.fog.color.set(hex)
      scene.fog.near = near
      scene.fog.far = far
      if (scene.background?.isColor) scene.background.copy(scene.fog.color)
      if (sun && row.key) {
        sun.color.set(row.key[0])
        sun.intensity = row.key[1]
      }
      set.fog = scene.fog.color.getHex()
    },
    off() {
      if (!held || !scene.fog) return
      if (scene.fog.color.getHex() === set.fog) {
        scene.fog.color.copy(held.fog)
        scene.fog.near = held.near
        scene.fog.far = held.far
        if (scene.background?.isColor) scene.background.copy(held.fog)
        if (sun && held.key) {
          sun.color.copy(held.key)
          sun.intensity = held.power
        }
      }
      held = null
    }
  }
}
