import * as THREE from 'three'
import { fires } from '../shared/storm.js'
import { visible } from '../shared/physics.js'
import { turbulentField, flameVertex, flameFragment } from './fires-field.js'
import {
  smokeVertex, smokeFragment, hazeVertex, hazeFragment, sparksVertex, sparksFragment
} from './fires-plume.js'

const profiles = {
  low: { steps: 11, reflected: 6, clouds: 12, sparks: 39, opacity: .73, noise: 32 },
  medium: { steps: 19, reflected: 9, clouds: 18, sparks: 86, opacity: .61, noise: 64 },
  high: { steps: 28, reflected: 13, clouds: 24, sparks: 128, opacity: .49, noise: 64 }
}

function parcels(count, seed, radius) {
  const geometry = new THREE.InstancedBufferGeometry()
  const plane = new THREE.PlaneGeometry(1, 1)
  geometry.setIndex(plane.index)
  geometry.setAttribute('position', plane.getAttribute('position'))
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const values = new Float32Array(4 * count)
  for (let i = 0; i < count; ++i) {
    // Every prefix is well distributed when the graphics preset changes.
    values[i * 4] = (i * .61803398875 + random() * .036) % 1
    values[i * 4 + 1] = random()
    values[i * 4 + 2] = random()
    values[i * 4 + 3] = random()
  }
  geometry.setAttribute('parcel', new THREE.InstancedBufferAttribute(values, 4))
  geometry.instanceCount = count
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(-1, radius * .6, 0), radius)
  return geometry
}

function shaders(vertexShader, fragmentShader, uniforms, settings = {}) {
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms, transparent: true,
    depthTest: true, depthWrite: false, side: THREE.DoubleSide, ...settings
  })
  material.forceSinglePass = true
  return material
}

function source(scene, spec, index, profile, flow, clock) {
  const center = new THREE.Vector3(spec.x, spec.y, spec.z)
  const group = new THREE.Group()
  group.name = 'Hotspot ' + (index + 1)
  group.position.copy(center)
  group.scale.setScalar(spec.size)
  let active = profile
  const flicker = { value: 1 }
  const steps = { value: profile.steps }
  const uniforms = {
    uTime: clock, uFlow: flow, uSeed: { value: 1.327 + 2.37 * index },
    uCenter: { value: center }, uSize: { value: spec.size }, uFlicker: flicker,
    uOpacity: { value: profile.opacity }, uSteps: steps
  }
  function add(name, geo, mat, layer) {
    const mesh = new THREE.Mesh(geo, mat)
    mesh.name = 'Fire / ' + name
    mesh.renderOrder = layer
    group.add(mesh)
    return mesh
  }
  const bounds = new THREE.BoxGeometry(3.88, 4.84, 4.06).translate(0, 2.30, 0)
  const flame = add('hot vapour', bounds, shaders(flameVertex, flameFragment, uniforms,
    { defines: { STEPS: profiles.high.steps } }), 21)
  flame.onBeforeRender = (_renderer, _scene, camera) => {
    steps.value = camera.name === 'Blackwater reflected view' ? active.reflected : active.steps
  }
  const smoke = add('billowing smoke', parcels(profiles.high.clouds, 37121 + index, 12.4),
    shaders(smokeVertex, smokeFragment, uniforms), 20)
  const quad = new THREE.PlaneGeometry(1, 1)
  quad.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.55, 0), 5.2)
  const additive = { blending: THREE.AdditiveBlending }
  add('illuminated drizzle', quad, shaders(hazeVertex, hazeFragment, uniforms, additive), 22)
  const sparks = add('cinders', parcels(profiles.high.sparks, 1337 + index, 7.7),
    shaders(sparksVertex, sparksFragment, uniforms, additive), 23)
  sparks.layers.set(1)
  scene.add(group)
  function configure(next) {
    active = next
    steps.value = next.steps
    uniforms.uOpacity.value = next.opacity
    smoke.geometry.instanceCount = next.clouds
    sparks.geometry.instanceCount = next.sparks
  }
  configure(profile)
  return { flicker, configure }
}

export function buildFires(scene, quality = 'medium') {
  const profile = profiles[quality]
  const flow = { value: turbulentField(profile.noise) }
  const root = new THREE.Group()
  root.name = 'Blackwater / firelight'
  const clock = { value: 0 }
  const sources = fires.map((fire, i) => source(root, fire, i, profile, flow, clock))
  const lights = fires.slice(0, 3).map((fire, i) => {
    const light = new THREE.PointLight(0xff7723, 0, 13.2 * fire.size, 2)
    light.name = 'Fire / local bounce ' + (i + 1)
    root.add(light)
    return light
  })
  scene.add(root)

  function tick(time, _camera) {
    clock.value = time
    for (let i = 0; i < fires.length; ++i) {
      const fire = fires[i]
      const t = time + i * 12.31
      const value = 1.02 + .117 * Math.sin(t * 5.95) + .104 * Math.sin(t * 10.17 + .23) +
        .047 * Math.sin(t * 17.4) + .031 * Math.cos(t * 26.93 - .19)
      sources[i].flicker.value = value
      const light = lights[i]
      if (!light) continue
      light.position.set(fire.x + fire.size * .19 * Math.sin(2.945 * t),
        fire.y + fire.size * (1.12 + .18 * Math.sin(4.75 * t) + .18 * value),
        fire.z + fire.size * .28 * Math.cos(3.16 * t))
      light.intensity = 121 * fire.size * fire.size * value
    }
  }
  tick.setQuality = preset => {
    const next = profiles[preset]
    if (next.noise !== flow.value.image.width) {
      const previous = flow.value
      flow.value = turbulentField(next.noise)
      previous.dispose()
    }
    for (const item of sources) item.configure(next)
  }
  tick.lights = lights
  tick(0, null)
  return tick
}

// The first-person rig has a separate camera. Transform just the dominant
// local source into its space, rejecting sources through building walls.
export function syncFireLight(overlayLight, camera, lights) {
  const eye = camera.position
  let closest, power = 0
  for (const light of lights) {
    const d2 = eye.distanceToSquared(light.position)
    if (d2 > light.distance ** 2) continue
    const value = light.intensity * (1 - (d2 / light.distance ** 2) ** 2) ** 2 / (d2 + .01)
    if (value > power && visible(eye.x, eye.z, light.position.x, light.position.z, eye.y, light.position.y)) {
      power = value
      closest = light
    }
  }
  if (!closest) {
    overlayLight.intensity = 0
    return
  }
  overlayLight.position.copy(closest.position).applyMatrix4(camera.matrixWorldInverse)
  overlayLight.color.copy(closest.color)
  overlayLight.distance = closest.distance
  overlayLight.decay = 2
  overlayLight.intensity = closest.intensity * .62
}
