import * as THREE from 'three'
import { boxes, fires, rooms } from '../shared/storm.js'
import { night } from './nights.js'

// The night's rain: 1 is the storm as it always was, 0 a dry night, 1.6 the worst of the week.
export const rainfall = () => night.row.rain ?? 1

// A fixed height field keeps precipitation on top of roofs, cars and cover.
// The GPU wraps individual drops around the camera without moving the rain field.
export function roofField(size = 256) {
  const data = new Uint8Array(size * size)
  const grid = x => Math.max(0, Math.min(size, Math.round((x + 40) * size / 80)))
  for (const b of boxes) {
    const height = Math.min(255, Math.round((b.y + b.h) * 8))
    for (let j = grid(b.z - b.d / 2); j < grid(b.z + b.d / 2); j++) {
      for (let i = grid(b.x - b.w / 2); i < grid(b.x + b.w / 2); i++) {
        const index = j * size + i
        data[index] = Math.max(data[index], height)
      }
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat)
  texture.minFilter = texture.magFilter = THREE.NearestFilter
  texture.needsUpdate = true
  return texture
}

// What the ears hear as out of the rain: a room, or any spot on a dry night.
export function sheltered(p) {
  return rainfall() === 0 || rooms.some(b => Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.z - b.z) < b.d / 2)
}

const rainVertex = /* glsl */ `
  attribute vec4 seed;
  uniform sampler2D elevation;
  uniform float clockTime;
  uniform float flash;
  uniform float drive;
  uniform vec3 origins[3];
  varying vec3 light;
  varying float alpha;
  varying vec2 st;
  void main() {
    st = uv;
    float t = clockTime;
    float speed = 15.6 + seed.w * 5.4;
    vec3 a = seed.xyz;
    a.y = mod(a.y - t * speed, 15.);
    // The wind drives it harder on the worst night, and the streaks lean with it.
    a.x += t * 2.7 * drive + seed.w * .6 + sin(.79 * t + a.z * .12) * .4;
    a.z -= t * .9 * drive;
    a.xz = mod(a.xz - cameraPosition.xz + 21., 42.) + cameraPosition.xz - 21.;
    float floorY = texture2D(elevation, (a.xz + 40.) / 80.).r * 31.875;
    float stretch = (.11 + .24 * seed.w);
    float depth = distance(a, cameraPosition);
    alpha = smoothstep(.45, 1.3, depth) * (1. - smoothstep(12., 21., depth));
    alpha *= smoothstep(floorY, floorY + .08, a.y) * (.14 + .29 * seed.w);
    vec3 local = a + vec3(-.133 * drive, 1., .046 * drive) * position.y * stretch;
    vec4 view = viewMatrix * vec4(local, 1.);
    view.x += position.x * (.006 + depth * .0011);
    gl_Position = projectionMatrix * view;
    light = vec3(.76,.98,1.34) * (.49 + flash * 2.);
    for (int i = 0; i < 3; ++i) {
      vec3 d = a - origins[i];
      light += vec3(3.3,1.16,.24) / (1. + .3 * dot(d,d));
    }
  }`
const rainFragment = /* glsl */ `
  varying vec3 light;
  varying vec2 st;
  varying float alpha;
  void main() {
    float mask = smoothstep(0.,.45,min(st.x,1.-st.x)) * smoothstep(0.,.37,st.y) * (1.-smoothstep(.52,1.,st.y));
    gl_FragColor = vec4(light, alpha * mask);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
const splashVertex = /* glsl */ `
  attribute vec4 seed;
  uniform sampler2D elevation;
  uniform float clockTime;
  varying float alpha;
  varying vec2 st;
  void main() {
    float life = fract(clockTime * (1.8 + seed.w) + seed.y);
    vec3 p = seed.xyz;
    p.xz = mod(p.xz - cameraPosition.xz + 9.,18.) + cameraPosition.xz - 9.;
    float floorY = texture2D(elevation, (p.xz+40.)/80.).r*31.875;
    p.y = floorY + .012;
    float visible = 1. - smoothstep(6.,9.,distance(p,cameraPosition));
    float span = mix(.035,.105,seed.w);
    vec4 view = viewMatrix * vec4(p,1.);
    view.x += position.x * span * (.34 + life);
    view.y += uv.y * span * life * (1. - life) * 2.5;
    gl_Position = projectionMatrix * view;
    st = uv;
    alpha = visible * (1. - smoothstep(.18,.82,life)) * (.11 + seed.x * .0017);
  }`
const splashFragment = /* glsl */ `
  varying float alpha;
  varying vec2 st;
  void main() {
    vec2 q = vec2((st.x-.5)*2.,st.y);
    float bead = 1. - smoothstep(.02,.22,length((q - vec2(.16,.64))*vec2(1.55,1.)));
    float fleck = 1. - smoothstep(.04,.28,length((q - vec2(-.32,.21))*vec2(.88,1.28)));
    float splash = exp(-5.*q.x*q.x-20.*q.y*q.y);
    gl_FragColor = vec4(.72,.84,.97,(bead + fleck + splash) * alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

export function buildWeather(scene, quality) {
  let seed = 94532
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const uniforms = {
    elevation: { value: roofField() }, clockTime: { value: 0 }, flash: { value: 0 }, drive: { value: 1 },
    origins: { value: fires.map(f => new THREE.Vector3(f.x, f.y + 1.3, f.z)) }
  }
  function drops(name, count, vertexShader, fragmentShader) {
    const source = new THREE.PlaneGeometry(1, 1)
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setIndex(source.index)
    geometry.setAttribute('position', source.attributes.position)
    geometry.setAttribute('uv', source.attributes.uv)
    // Room for the heaviest night, made once: the count only moves within it.
    count = Math.ceil(count * 1.6)
    const seeds = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      seeds.set([rng() * 42, rng() * 15, rng() * 42, rng()], i * 4)
    }
    geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4))
    const material = new THREE.ShaderMaterial({
      uniforms, vertexShader, fragmentShader, depthWrite: false, transparent: true,
      side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending
    })
    const particles = new THREE.Mesh(geometry, material)
    particles.name = name
    particles.layers.set(1)
    particles.frustumCulled = false
    particles.renderOrder = 35
    scene.add(particles)
    return { geometry, particles }
  }
  const rain = drops('Crosswind / rain', 26000, rainVertex, rainFragment)
  const splash = drops('Crosswind / splash', 2200, splashVertex, splashFragment)
  let level = q(quality), amount = 1
  function q(name) { return name === 'low' ? [6600, 320] : name === 'medium' ? [15500, 1100] : [26000, 2200] }
  function pour() {
    for (const [i, part] of [rain, splash].entries()) {
      part.geometry.instanceCount = Math.round(level[i] * amount)
      part.particles.visible = amount > 0
    }
  }
  function setQuality(name) {
    level = q(name)
    pour()
  }
  pour()
  function update(t, flash) {
    uniforms.clockTime.value = t
    uniforms.flash.value = flash
    const next = Math.max(0, Math.min(1.6, rainfall()))
    if (next !== amount) {
      amount = next
      uniforms.drive.value = 1 + Math.max(0, amount - 1) * 2
      pour()
    }
  }
  return { update, setQuality }
}
