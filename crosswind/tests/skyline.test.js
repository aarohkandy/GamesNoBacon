import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildSkyline, stormFlash, stormLightningTime } from '../client/skyline.js'
import { spawns } from '../shared/storm.js'

test('Blackwater’s clock clears the HUD and frames the opening street', () => {
  const scene = new THREE.Scene()
  const update = buildSkyline(scene, 'medium')
  const dial = scene.getObjectByName('Blackwater / terminus / dial')
  assert.ok(dial instanceof THREE.Mesh)
  const spawn = spawns.a[0]
  scene.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(dial)
  const size = box.getSize(new THREE.Vector3())
  assert.ok(size.x > 7 && Math.abs(size.x - size.y) < .001)
  for (const fov of [64, 72]) {
    const camera = new THREE.PerspectiveCamera(fov, 16/9, .05, 400)
    camera.position.set(spawn.x, 1.55, spawn.z)
    // The clock is the axis landmark; the spawn itself faces a side lane.
    camera.rotation.y = 0
    camera.updateMatrixWorld()
    const ndc = box.getCenter(new THREE.Vector3()).project(camera)
    assert.ok(Math.abs(ndc.x) < .001)
    const top = (1 - ndc.y) * .5
    assert.ok(top > .25 && top < .34)
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(ndc.x,ndc.y - .01), camera)
    assert.ok(ray.intersectObject(dial).length > 0, 'Dial faces the arriving team')
    update(9.9, camera)
    const sky = scene.getObjectByName('Blackwater / approaching storm')
    assert.equal(sky.material.uniforms.flash.value, stormFlash(9.9))
  }
})

test('the clock hands turn about the middle of a face that can be moved', () => {
  const scene = new THREE.Scene()
  buildSkyline(scene, 'medium')
  const face = scene.getObjectByName('Blackwater / clock face')
  for (const name of ['hour', 'minute']) {
    const hand = face.getObjectByName('Blackwater / clock ' + name)
    scene.updateMatrixWorld(true)
    const at = hand.getWorldPosition(new THREE.Vector3())
    assert.ok(Math.abs(at.x) < .001 && Math.abs(at.y - 21.11) < .001)
    // At rotation 0 a hand points at twelve; a quarter turn clockwise is minus pi over two.
    for (const [turn, x, y] of [[0, 0, 1], [-Math.PI / 2, 1, 0]]) {
      hand.rotation.z = turn
      scene.updateMatrixWorld(true)
      const reach = new THREE.Box3().setFromObject(hand).getCenter(new THREE.Vector3()).sub(at)
      assert.ok(Math.abs(Math.sign(Math.round(reach.x * 4)) - x) < .001 && Math.abs(Math.sign(Math.round(reach.y * 4)) - y) < .001, name)
    }
  }
})

test('Blackwater skyline uses finite, bounded meshes on all presets', () => {
  // Medium and high rose by 1000: the six station doors the north gate starts beside became windows
  // with something behind them, and its five canopy lamps became shades with bulbs.
  for (const [quality,budget] of [['low',41000],['medium',60000],['high',60000]]) {
    const scene = new THREE.Scene()
    buildSkyline(scene,quality)
    let calls = 0, triangles = 0
    scene.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      ++calls
      triangles += object.geometry.index.count / 3
      for (const a of Object.values(object.geometry.attributes)) assert.ok(a.array.every(Number.isFinite))
    })
    // Three of these are the clock: a face and two hands that the nights move on their own.
    // Three more are the Vesper front's stone, brick and windows, which wear the houses' materials.
    assert.ok(calls <= 20, quality)
    assert.ok(triangles > 20000 && triangles <= budget, 'Unexpected triangle count: ' + triangles)
  }
})

test('Lightning, ambient light and thunder share a bounded repeatable cue', () => {
  for (const t of [9.8,32.6,59.2,83.4]) {
    assert.ok(stormFlash(t + .1) > .7)
    assert.ok(stormFlash(t + .38) > .3)
    assert.equal(stormFlash(t + 2.1), 0)
    assert.ok(Math.abs(stormLightningTime(t + 93.5 + .2) - .2) < 1e-8)
  }
  for (let t = 0; t < 187; t += .025) {
    const f = stormFlash(t)
    assert.ok(f >= 0 && f <= 1)
  }
})

test('The Vesper observatory frames the opposite spawn and its two motion axes remain independent', () => {
  const scene = new THREE.Scene()
  const update = buildSkyline(scene, 'medium')
  const spawn = spawns.b[0]
  const camera = new THREE.PerspectiveCamera(65, 16/9, .05, 400)
  camera.position.set(spawn.x,1.55,spawn.z)
  camera.rotation.y = Math.PI
  camera.updateMatrixWorld()
  update(0,camera)
  scene.updateMatrixWorld(true)
  const observatory = scene.getObjectByName('Blackwater / Vesper observatory')
  const lamp = observatory.getObjectByName('Vesper / meridian lamp')
  const outer = observatory.getObjectByName('Vesper / longitude')
  const orbit = observatory.getObjectByName('Vesper / ecliptic')
  const fixed = observatory.getObjectByName('Vesper / declination')
  const centre = lamp.getWorldPosition(new THREE.Vector3()).project(camera)
  assert.ok(Math.abs(centre.x) < .001)
  assert.ok(centre.y > .4 && centre.y < .56)
  const skyRay = new THREE.Raycaster()
  skyRay.setFromCamera(new THREE.Vector2(centre.x, centre.y), camera)
  const hits = skyRay.intersectObjects(scene.children,true).filter(h => h.object.renderOrder !== 98)
  assert.equal(hits[0].object, lamp)
  const before = [outer,orbit,fixed].map(mesh => mesh.quaternion.clone())
  update(3,camera)
  assert.ok(outer.quaternion.angleTo(before[0]) > .35)
  assert.ok(orbit.quaternion.angleTo(before[1]) > .6)
  assert.ok(fixed.quaternion.equals(before[2]))
  const footprint = new THREE.Box3().setFromObject(observatory,true)
  assert.ok(footprint.min.z > 37 && footprint.min.y > 15)
})
