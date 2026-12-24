import * as THREE from 'three'
import { Kit, tau, type Point } from './upperKit'

type Light = {
  point: Point
  diameter: number
  color: number
  phase: number
}

const mint = 0x30ffeb
const gold = 0xffb349

// All the halo cards share one depth-tested, additive draw. Camera-facing
// offsets are in metres so the glow attenuates naturally down the promenade.
function halos(k: Kit, lights: Light[]) {
  const vertices: number[] = [], uv: number[] = [], colors: number[] = []
  const sizes: number[] = [], indices: number[] = []
  const color = new THREE.Color()
  for (const { point, diameter, color: tint, phase } of lights) {
    const i = vertices.length / 3
    color.setHex(tint)
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      vertices.push(...point)
      colors.push(color.r, color.g, color.b)
      sizes.push(diameter, phase)
      uv.push(u, v)
    }
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setAttribute('tint', new THREE.Float32BufferAttribute(colors, 3))
  geo.setAttribute('widthPhase', new THREE.Float32BufferAttribute(sizes, 2))
  geo.setIndex(indices)
  geo.computeBoundingSphere()
  geo.boundingSphere!.radius += 9
  const clock = { value: 0 }
  const material = new THREE.ShaderMaterial({
    uniforms: { clock },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 tint;
      attribute vec2 widthPhase;
      uniform float clock;
      varying vec2 disc;
      varying vec4 glow;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        float distanceFade = smoothstep(1.3, 5.0, -p.z) * (1.0 - smoothstep(100.0, 205.0, -p.z));
        float pulse = 0.70 + 0.25 * cos(clock * 1.65 - widthPhase.y);
        disc = uv;
        glow = vec4(tint, distanceFade * pulse);
        p.xy += disc * widthPhase.x * 0.5;
        p.z += min(0.12 * widthPhase.x, 1.85);
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      varying vec2 disc;
      varying vec4 glow;
      void main() {
        float f = max(0.0, 1.0 - length(disc));
        gl_FragColor = vec4(glow.rgb, glow.a * f * f * (0.54 + 0.46 * f * f));
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new THREE.Mesh(geo, material)
  mesh.name = 'Observatory signal lights'
  k.w.scene.add(mesh)
  k.w.animate(t => { clock.value = t })
}

// The same orbital mark crowns the tower and the two stair-free entrances.
// Its western face stays legible both from Arrival Plaza and the ferry pier.
function crest(k: Kit, lights: Light[], [x, y, z]: Point, radius: number, yaw: number, tower: boolean) {
  const at = (u: number, v: number): Point => [
    x + radius * u * Math.cos(yaw), y + radius * v, z - radius * u * Math.sin(yaw),
  ]
  const n = tower ? 64 : 32
  k.ring(x, y, z, radius, radius * 0.068, 'teal', n).rotation.set(0, yaw, 0)
  k.ring(x, y, z, radius * 0.935, radius * 0.037, 'ice', n).rotation.set(0, yaw, 0)
  k.ring(x, y, z, radius * 1.068, radius * 0.021, 'brass', n).rotation.set(0, yaw, 0)
  const orbit = k.ring(x, y, z, radius * 1.37, radius * 0.038, 'navy', n)
  orbit.rotation.set(1.25, yaw, 0.42, 'YZX')
  k.ring(x, y, z, radius * 1.414, radius * 0.024, 'warm', n).rotation.copy(orbit.rotation)
  k.stone(x, y, z, radius * 0.252, radius * 0.252, radius * 0.252, 'lamp', 2)
  k.stone(x, y, z, radius * 0.096, radius * 0.69, radius * 0.096, 'warm')
  k.stone(x, y, z, radius * 0.57, radius * 0.08, radius * 0.08, 'warm').rotation.y = yaw
  lights.push({ point: [x, y, z], diameter: radius * 1.91, color: gold, phase: 0 })
  for (const side of [-1, 1]) {
    const point = at(1.395 * Math.cos(0.42) * side, 1.395 * Math.sin(0.42) * side)
    const s = radius * (side > 0 ? 0.107 : 0.071)
    k.stone(...point, s, s, s, side > 0 ? 'ice' : 'warm', 1)
    lights.push({ point, diameter: radius * 0.92, color: side > 0 ? mint : gold, phase: side })
  }
  if (!tower) return
  for (let i = 0; i < 24; i++) {
    const a = tau * i / 24
    const s = Math.sin(a), c = Math.cos(a)
    k.bar(at(0.895 * c, 0.895 * s), at((i % 3 ? 0.84 : 0.77) * c, (i % 3 ? 0.84 : 0.77) * s),
      0.18, 0.17, i % 3 ? 'brass' : 'lamp')
    if (i % 3 === 0) lights.push({ point: at(0.92 * c, 0.92 * s), diameter: 5.9, color: mint, phase: a })
  }
  for (const side of [-1, 1]) {
    k.bar([x, 50.2, z], at(0.735 * side, -0.67), 0.67, 0.85, 'teal')
    k.bar([x, 51.05, z], at(0.66 * side, -0.744), 0.22, 0.24, 'warm')
  }
  k.drum(x, 57.19, z, 0.24, 0.63, 11.96, 'brass')
  k.drum(x, 69.47, z, 0.11, 0.27, 13.0, 'brass')
  k.stone(x, 75.95, z, 0.37, 0.56, 0.37, 'signal', 1)
  lights.push({ point: [x, 75.95, z], diameter: 4.4, color: 0xff5939, phase: 0 })
}

export function buildSignals(k: Kit) {
  const lights: Light[] = []
  crest(k, lights, [72, 63, -44], 9, -1.36, true)
  // The low collar is framed by the opening below the ferry concourse roof.
  k.drum(72, 21.38, -44, 5.51, 3.49, 0.55, 'ceramic', 32)
  k.drum(72, 21.82, -44, 5.57, 5.57, 0.35, 'ice', 32)
  k.drum(72, 22.17, -44, 3.58, 5.57, 0.36, 'teal', 32)
  for (let i = 0; i < 8; i++) {
    const a = tau * i / 8
    const point: Point = [72 + 5.54 * Math.sin(a), 21.84, -44 + 5.54 * Math.cos(a)]
    k.block(...point, 0.38, 0.7, 0.24, 'warm', a)
    lights.push({ point, diameter: 3.05, color: mint, phase: a })
  }
  for (const z of [-20, -76]) {
    crest(k, lights, [39, 6.99, z], 1.93, -Math.PI / 2, false)
    for (const side of [-1, 1]) {
      const edge = z + side * 3.6
      k.bar([39, 4.66, edge], [39, 6.34, z + side * 1.77], 0.29, 0.31, 'navy')
      k.bar([38.82, 4.67, edge], [38.82, 6.3, z + side * 1.77], 0.078, 0.13, 'warm')
      k.bar([38.2, 0.8, z + side * 3.47], [61.8, 8.67, z + side * 3.47], 0.082, 0.09, 'ice')
      for (let i = 0; i < 7; i++) {
        const x = 38.75 + 3.75 * i
        const y = (x - 38) / 3
        const point: Point = [x, y + 0.17, z + side * 2.92]
        k.block(...point, 0.38, 0.18, 0.21, 'navy').rotation.z = 0.322
        k.block(x, y + 0.25, point[2], 0.27, 0.12, 0.16, 'warm').rotation.z = 0.322
        lights.push({ point, diameter: 1.26, color: gold, phase: i * 0.95 })
      }
    }
  }
  halos(k, lights)
}
