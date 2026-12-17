import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createShelter } from '../client/shelter.js'
import { gloveLighting, reactiveLight } from '../client/lighting.js'
import { createViewModel } from '../client/models.js'

for (const [arena, x, approach, door, centre, maxSky] of [
  ['ridge', -4.4, 10, 7.5, 1.6, .13],
  ['ridge', 20.7, 2.5, .3, -9, .1],
  ['cape', 0, 23, 21.5, 19.5, .35],
]) {
  test(arena + ' at x=' + x + ' fades through a real doorway and restores daylight on exit', () => {
    const { exposure } = createShelter(arena)
    const at = (z, y = 1.55) => exposure({ x, y, z })
    const outside = at(approach)
    assert.ok(outside > .62 && outside > at(door) + .09)
    assert.ok(at(door) > .43 && at(door) < .68)
    assert.ok(at(centre) < maxSky)
    assert.ok(at(centre, 7.35) > .78)
    let previous = at(approach)
    for (let z = approach; z > centre; z -= .045) {
      assert.ok(Math.abs(at(z) - previous) < .058, 'abrupt transition near ' + z)
      previous = at(z)
    }
    assert.equal(at(approach), outside)
  })
}

test('covered walls admit less sky than the adjacent open doors at the same depth', () => {
  const { exposure } = createShelter('ridge')
  const door = exposure({ x: -3.45, y: 1.55, z: 6.1 })
  const wall = exposure({ x: 0, y: 1.55, z: 6.1 })
  assert.ok(door - wall > .05)
  assert.ok(exposure({ x: 26.25, y: 1.55, z: 11.2 }) < .06)
  assert.ok(exposure({ x: 33.8, y: 4.28, z: -7.4 }) < .23)
})

test('light probe is shared by opaque and emissive surfaces and preserves existing shaders', () => {
  const { shade } = createShelter('ridge')
  const stage = new THREE.Group()
  const standard = new THREE.MeshStandardMaterial()
  const basic = new THREE.MeshBasicMaterial()
  standard.onBeforeCompile = shader => { shader.uniforms.existing = { value: true } }
  stage.add(new THREE.Mesh(undefined, standard), new THREE.Mesh(undefined, basic))
  shade(stage)
  shade(stage)
  const compile = (material, kind) => {
    const shader = { ...THREE.ShaderLib[kind], uniforms: {} }
    material.onBeforeCompile(shader)
    assert.ok(shader.vertexShader.includes('shelterPosition ='))
    assert.equal(shader.fragmentShader.match(/uniform highp sampler3D shelterMap;/g).length, 1)
    return shader
  }
  const a = compile(standard, 'standard')
  const b = compile(basic, 'basic')
  assert.ok(a.uniforms.existing.value)
  assert.equal(a.uniforms.shelterMap.value, b.uniforms.shelterMap.value)
  assert.match(a.fragmentShader, /directLight.color \*= sky \* sky/)
  assert.match(a.fragmentShader, /reflectedLight.indirectSpecular \*= sky \* sky/)
  assert.ok(b.fragmentShader.includes('outgoingLight *='))
})

test('wrist instruments follow their own lens and key through the transfer bridge', () => {
  const scene = new THREE.Scene()
  const world = new THREE.DirectionalLight(0xffffff)
  world.position.set(-47,78,33)
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, .01, 5)
  const shade = gloveLighting(scene, true, world)
  const [, key] = scene.children
  const view = createViewModel(camera)
  const other = createViewModel(new THREE.PerspectiveCamera(68, 16 / 9, .01, 5))
  const dial = v => v.group.getObjectByName('chargeMeter/light').material.color.r
  const outside = dial(other)
  camera.position.set(-3,1.55,29)
  camera.updateMatrixWorld()
  shade(camera)
  const direction = key.position.clone()
  const { exposure } = createShelter('cape')
  const wrist = new THREE.Vector3()
  const lightAt = point => exposure(wrist.copy(point).applyMatrix4(camera.matrixWorld))
  camera.rotation.y = Math.PI
  camera.position.set(0,1.55,19.5)
  camera.updateMatrixWorld()
  shade(camera)
  view.update({ gun:'pulse', lightAt }, 1/60)
  assert.ok(Math.abs(key.position.x + direction.x) < 1e-5)
  assert.ok(dial(view) < .63 * outside)
  assert.equal(dial(other), outside)
  camera.position.set(0,1.55,29)
  camera.updateMatrixWorld()
  view.update({ gun:'pulse', lightAt }, 1/60)
  assert.ok(dial(view) > .9 * outside)
  assert.equal(scene.children.length, 2)
  view.dispose()
  other.dispose()
})

test('return light reaches the window below its bar and falls away in the adjacent recess', () => {
  const { exposure } = createShelter('ridge')
  for (const y of [.5, 1.5, 2.5]) {
    const lit = {x:-5.75, y, z:-3.55}
    const shade = {x:-7.3, y, z:3.5}
    assert.ok(exposure(lit, 1) > exposure(lit, 3) * 2)
    assert.ok(exposure(lit, 1) > exposure(shade, 1) + .16)
  }
})

test('a nearby world pulse lights the arms in eye space, then decays without a persistent fill', () => {
  const scene = new THREE.Scene(), overlay = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  camera.position.set(1, 1.55, 9)
  camera.rotation.y = Math.PI / 2
  camera.updateMatrixWorld()
  const light = reactiveLight(scene, true, overlay)
  const [pulse] = overlay.children
  const e = { x:0, y:1.55, z:9, tx:12, ty:1, tz:8, team:'b' }
  light.tag(e)
  light.update(1, 1/60, camera)
  assert.ok(pulse.intensity > .2 && pulse.intensity < 1)
  assert.ok(pulse.color.b > pulse.color.r)
  assert.ok(pulse.position.distanceTo(new THREE.Vector3(0, 0, -1)) < .001)
  light.update(1.3, .3, camera)
  assert.equal(pulse.intensity, 0)
  light.tag({ ...e, x:-12 })
  light.update(2, .01, camera)
  assert.equal(pulse.intensity, 0)
  light.tag(e, true)
  light.update(3, .01, camera)
  assert.equal(pulse.intensity, 0)
  light.tag({ ...e, tx:1, ty:1.55, tz:9 })
  light.update(4, .01, camera)
  assert.ok(pulse.intensity > 0 && pulse.intensity < 1 && pulse.position.length() > .8)
})
