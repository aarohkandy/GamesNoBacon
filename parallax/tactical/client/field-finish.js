import * as T from 'three'
import { relief } from './surface-relief.js'

// Ripstop, grained leather, raised palm tread and rolled webbing share one
// swatch. An 8 mm reinforcing grid runs across the sleeve.
function swatch() {
  const n = 320, data = new Uint8Array(n * n * 4)
  let seed = 2498
  function fiber() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return (seed >>> 24) / 255
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const k = 4 * (x + y * n)
      const u = 2*Math.PI*x/n, v = 2*Math.PI*y/n
      const warp = (x >> 1) + (y >> 1) & 1
      const strand = (warp ? x : y) & 1
      const repeat = Math.min(x % 16, y % 16)
      const cord = repeat === 1 ? 36 : repeat === 0 ? -77 : 0
      const twist = 15*Math.cos(4*u - 5*v) + 9*Math.sin(3*u + 7*v)
      const grain = (fiber() - .5)*55
      const nap = 174 + 27 * strand + 15 * warp + cord + .59*grain
      // A compressed vein splits the larger islands of smooth hide.
      const crease = Math.sin(26*v + 12*u + .9*Math.cos(21*u - 5*v) + .5*Math.sin(6*v))
      const hide = 191 + grain + 18*Math.cos(48*u+27*v) - 56*crease**12
      const edge = Math.min((x+y)%16,(x-y+n)%16)
      const tread = edge < 3 ? 120 : edge < 5 ? 163 : 208
      data[k] = Math.min(255, nap + twist)
      data[k+1] = Math.min(255, hide + twist)
      data[k+2] = Math.min(255, tread + .47*grain + twist)
      data[k+3] = Math.min(255, 183 + .72*grain + 41*Math.cos(80*v) + .42*twist)
    }
  }
  const texture = new T.DataTexture(data, n, n)
  texture.name = 'Field / canvas, hide, palm and webbing'
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

function shade(shader) {
  const varying = 'varying float vTextile;\n'
  shader.vertexShader = varying + 'attribute float textile;\n' + shader.vertexShader
    .replace('#include <color_vertex>', '#include <color_vertex>\nvTextile = textile;')
  shader.fragmentShader = varying + shader.fragmentShader
    .replace('#include <map_fragment>', `
      vec4 grain = texture2D(map, vMapUv);
      bool strap = vTextile > 3.5;
      bool canvas = vTextile < .5;
      bool worn = abs(vTextile - 2.) < .5;
      bool grip = abs(vTextile - 3.) < .5;
      float nap = strap ? grain.a : canvas ? grain.r : grip ? grain.b : grain.g;
      float sheen = worn ? .55 : grip ? .71 : canvas || strap ? .84 : .64;
      diffuseColor.rgb *= nap;
    `)
    .replace('#include <roughnessmap_fragment>', `
      float roughnessFactor = clamp(sheen - (nap - .72) * .41, .32, .95);
    `)
  relief(shader, 'nap * (grip ? .00135 : canvas ? .00106 : .00069)')
}

export function fieldCloth() {
  const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: .83, map: swatch() })
  cloth.onBeforeCompile = shade
  return cloth
}

// Keep each panel registered to the palm during the reload and aim poses.
export function dressGrip(mesh, material) {
  mesh.material = material
  const geometry = mesh.geometry
  if (geometry.hasAttribute('uv')) return
  const { position, color, textile } = geometry.attributes
  const uv = new T.BufferAttribute(new Float32Array(position.count * 2), 2)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const id = textile.getX(i)
    const frequency = id === 0 ? 6.25 : id === 5 ? 9 : 13
    uv.setXY(i, (x + .54 * z) * frequency, (.87 * z - .74 * y) * frequency)
    const gain = id === 0 ? 1.24 : id === 5 ? 1.71 : id === 2 ? 2.04 : 2.3
    color.setXYZ(i, color.getX(i) * gain, color.getY(i) * gain, color.getZ(i) * gain)
  }
  geometry.setAttribute('uv', uv)
}

// The same outside lights as the barrel are reflected by the shallow
// convex rear glass. Keep the centre clear when looking through the sight.
export function ocular() {
  const points = [new T.Vector2(0, .095)]
  for (let i=1; i<=5; i++) {
    const r = i/5
    points.push(new T.Vector2(r, .095 * (1 - r*r)))
  }
  const g = new T.LatheGeometry(points.reverse(), 32)
  g.rotateX(Math.PI/2)
  const glass = new T.MeshStandardMaterial({
    color: 0x375660, transparent: true, roughness: .155, metalness: .59,
    depthWrite: false, opacity: .39, envMapIntensity: 2.15,
  })
  const lens = new T.Mesh(g, glass)
  lens.name = 'Sight glass'
  return lens
}
