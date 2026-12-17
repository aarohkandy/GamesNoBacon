import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { configureCapeLighting } from '../client/arena.js'

test('Cape shares one daylight reflection probe across equipment and scenery', () => {
  const scene = new THREE.Scene(), overlay = new THREE.Scene()
  const key = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight()
  const fill = new THREE.DirectionalLight(), ambient = new THREE.HemisphereLight()
  scene.add(key, hemi)
  scene.fog = new THREE.Fog(0xc0d9e3, 50, 210)
  overlay.add(fill, ambient)
  configureCapeLighting(scene, overlay, key, hemi)
  assert.equal(scene.children.length, 2)
  assert.equal(overlay.children.length, 2)
  assert.equal(scene.environment, overlay.environment)
  assert.equal(scene.environment.mapping, THREE.EquirectangularReflectionMapping)
  assert.ok(overlay.environmentIntensity > scene.environmentIntensity)
  assert.ok(hemi.color.b > hemi.color.r && key.color.r > key.color.b)
  assert.ok(ambient.color.b > ambient.color.r && fill.color.r > fill.color.b)
  assert.ok(key.position.y / key.position.length() < .76)
  const { data, width, height } = scene.environment.image
  assert.equal(width, 2 * height)
  assert.ok(data.byteLength <= 256 * 1024)
  const dir = key.position.clone().normalize()
  const sun = Math.floor((.5 + Math.atan2(dir.z, dir.x)/(2 * Math.PI)) * width) +
    width * Math.floor((.5 + Math.asin(dir.y)/Math.PI) * height)
  const linear = THREE.DataUtils.fromHalfFloat
  for (const value of data) assert.ok(Number.isFinite(linear(value)))
  assert.ok(linear(data[sun * 4]) > 2, 'the sun reflection must follow the shadow camera')
  assert.ok(linear(data[sun * 4]) > linear(data[sun * 4 + 2]))
})
