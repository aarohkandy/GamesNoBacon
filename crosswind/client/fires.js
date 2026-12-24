import * as THREE from 'three'
import { fires, vehicles } from '../shared/storm.js'
import { visible } from '../shared/physics.js'
import { streetHeight } from './rainstreet-height.js'
import { night } from './nights.js'
import { turbulentField, flameVertex, flameFragment } from './fires-field.js'
import {
  smokeVertex, smokeFragment, bedVertex, bedFragment, sparksVertex, sparksFragment
} from './fires-plume.js'

const profiles = {
  low: { tongues: 12, reflected: 8, puffs: 9, sparks: 40, noise: 32 },
  medium: { tongues: 18, reflected: 10, puffs: 14, sparks: 80, noise: 64 },
  high: { tongues: 20, reflected: 12, puffs: 20, sparks: 130, noise: 64 }
}

// Wagon coordinates: metres from the middle of the car, +z towards the bonnet.
// [x, y, z, width, height, heat]. The most important sheets come first.
const tongues = [
  [-.3, .84, .62, .95, 2.15, 1.05], [.15, .76, 1.6, .95, 1.3, 1.04], [-.15, 1.28, -.05, .65, 1.9, 1],
  [.32, .84, -.45, 1, 1.15, .92], [-.6, .82, 1.2, .6, 1.15, .95], [.6, .9, .7, .6, 1.6, .95],
  [.36, 1.26, -.95, .5, .9, .9], [-.88, .9, -.05, .45, .95, .92], [.9, .9, .15, .45, .8, .92],
  [-.62, .86, .45, .7, 1.15, .95], [-.4, .84, -.95, .85, .95, .85], [1.16, 0, 1.15, .85, .6, .92],
  [.98, .22, 1.48, .55, .75, .9], [.42, .84, -1.5, .7, .8, .8], [.4, .78, 1.95, .6, .7, .9],
  [-1.14, 0, .35, .65, .45, .85], [.45, 0, 2.55, .75, .38, .85], [1.32, 0, .5, .4, .28, .8],
  [-.1, .88, .12, .9, 1.1, 1], [-1.05, 0, 1.75, .45, .34, .8]
]
// [x, y, z, width, length, darkness]
const beds = [
  [.1, .018, .35, 4.4, 6.6, .82], [0, .846, -.45, 1.66, 2.85, .7], [0, .815, 1.6, 1.15, 1.3, .8]
]

function sheets(rows, offset) {
  const geometry = new THREE.InstancedBufferGeometry()
  const plane = new THREE.PlaneGeometry(1, 1)
  geometry.setIndex(plane.index)
  geometry.setAttribute('position', plane.getAttribute('position'))
  const spot = new Float32Array(rows.length * 4), form = new Float32Array(rows.length * 3)
  rows.forEach(([x, y, z, ...shape], i) => {
    spot.set([x, y, z + offset, (i * .61803398875 % 1) * 5], i * 4)
    form.set(shape, i * 3)
  })
  geometry.setAttribute('spot', new THREE.InstancedBufferAttribute(spot, 4))
  geometry.setAttribute('form', new THREE.InstancedBufferAttribute(form, 3))
  geometry.instanceCount = rows.length
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 4.8)
  return geometry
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

// Premultiplied: light adds, and the burning sheet or soot hides what is behind.
const premultiplied = {
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
}

// Set by the flood (city-changes.js): 0 burning, 1 drowned.
export const fireOut = fires.map(() => 0)

// A night's row may say which of the three burn: true (or nothing said) alight, false burnt out and
// still smoking, 'off' cold. In the order brazier, north car, west car.
const nightFire = i => night.row.fires?.[i] ?? true
/** How hard fire i is burning, 0 to 1, after both the night and the flood have had their say. */
export const burning = i => nightFire(i) === true ? 1 - fireOut[i] : 0

function wreckLayout(spec) {
  const car = vehicles.filter(v => v.burning)
    .sort((a, b) => Math.hypot(a.x - spec.x, a.z - spec.z) - Math.hypot(b.x - spec.x, b.z - spec.z))[0]
  const turn = car.yaw + Math.PI
  const offset = (car.x - spec.x) * Math.sin(turn) + (car.z - spec.z) * Math.cos(turn)
  return { turn, offset, y: streetHeight(car.x, car.z), rows: tongues, floor: beds }
}

function source(scene, spec, index, profile, flow, clock, layout = wreckLayout(spec)) {
  const { turn, offset, rows, floor } = layout
  const group = new THREE.Group()
  group.name = 'Hotspot ' + (index + 1)
  group.position.set(spec.x, layout.y, spec.z)
  group.rotation.y = turn
  const flicker = { value: 1 }
  // Number of flame sheets drawn this view: the puddle mirror needs fewer.
  const sheetCount = { value: profile.tongues }
  let active = profile
  const uniforms = {
    uTime: clock, uFlow: flow, uSeed: { value: 1.327 + 2.37 * index },
    uCenter: { value: group.position }, uSize: { value: spec.size }, uFlicker: flicker,
    uOpacity: { value: .94 }, uSteps: sheetCount,
    // The wind takes the smoke east. The south gate's brazier stands in every player's first view of the
    // clock, so its smoke goes thin and west, away behind the houses.
    uDrift: { value: new THREE.Vector2(index ? .19 : -.45, -.05) }, uThin: { value: index ? 1 : .4 }
  }
  function add(name, geo, mat, layer) {
    const mesh = new THREE.Mesh(geo, mat)
    mesh.name = 'Fire / ' + name
    mesh.renderOrder = layer
    group.add(mesh)
    return mesh
  }
  const bed = add('burning bed', sheets(floor, offset), shaders(bedVertex, bedFragment, uniforms,
    { ...premultiplied, polygonOffset: true, polygonOffsetFactor: -2 }), 19)
  const smoke = add('billowing smoke', parcels(profiles.high.puffs, 37121 + index, 12),
    shaders(smokeVertex, smokeFragment, uniforms), 20)
  const flame = add('hot vapour', sheets(rows, offset),
    shaders(flameVertex, flameFragment, uniforms, premultiplied), 21)
  const sparks = add('cinders', parcels(profiles.high.sparks, 1337 + index, 8),
    shaders(sparksVertex, sparksFragment, uniforms, { blending: THREE.AdditiveBlending }), 23)
  sparks.layers.set(1)
  flame.onBeforeRender = (_renderer, _scene, camera) => {
    sheetCount.value = Math.min(rows.length, camera.name === 'Blackwater reflected view' ? active.reflected : active.tongues)
    flame.geometry.instanceCount = sheetCount.value
  }
  scene.add(group)
  function configure(next) {
    active = next
    sheetCount.value = flame.geometry.instanceCount = Math.min(next.tongues, rows.length)
    smoke.geometry.instanceCount = next.puffs
    sparks.geometry.instanceCount = next.sparks
  }
  configure(profile)
  return { flicker, configure, group, flame, sparks, bed, smoke, opacity: uniforms.uOpacity }
}

// The same fire away from a wreck: a paraffin drum, a burning shop passage.
export function buildBlaze(spec, rows, floor) {
  const root = new THREE.Group()
  const clock = { value: 0 }
  const flicker = source(root, spec, 7, profiles.medium, { value: turbulentField(32) }, clock,
    { turn: 0, offset: 0, y: 0, rows, floor })
  return { root, tick(time) {
    clock.value = time
    flicker.flicker.value = 1 + .14 * Math.sin(time * 5.95) + .1 * Math.sin(time * 10.17) + .07 * Math.sin(time * 17.4)
  } }
}

export function buildFires(scene, quality = 'medium') {
  const profile = profiles[quality]
  const flow = { value: turbulentField(profile.noise) }
  const root = new THREE.Group()
  root.name = 'Blackwater / firelight'
  const clock = { value: 0 }
  const sources = fires.map((fire, i) => source(root, fire, i, profile, flow, clock))
  const lights = fires.slice(0, 3).map((fire, i) => {
    const light = new THREE.PointLight(0xffa459, 0, 11 * fire.size, 2)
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
      // Slow gusts carry faster gutter; the same value lights flame, soot and street.
      const value = 1 + .13 * Math.sin(t * 5.95) * Math.sin(t * 1.37 + 1) + .11 * Math.sin(t * 10.17 + .23) +
        .065 * Math.sin(t * 17.4) + .045 * Math.cos(t * 26.93 - .19)
      const on = burning(i), source = sources[i]
      // A dead fire's smoke is thin and has nothing under it to light it orange.
      const dead = nightFire(i) !== true
      source.flicker.value = dead ? .12 : value
      source.opacity.value = dead ? .4 : .94
      source.flame.visible = source.sparks.visible = on > .5
      source.bed.visible = !dead
      source.smoke.visible = nightFire(i) !== 'off'
      const light = lights[i]
      if (!light) continue
      light.position.set(fire.x + fire.size * .19 * Math.sin(2.945 * t),
        // Just over the roof line: the car's own box must not hide it from the first-person rig.
        fire.y + .98 + fire.size * (.1 * Math.sin(4.75 * t) + .1 * (value - 1)),
        fire.z + fire.size * .28 * Math.cos(3.16 * t))
      light.intensity = 78 * fire.size * fire.size * value * value * value * on
      light.color.setRGB(1, .45 + .12 * (value - 1), .15)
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
