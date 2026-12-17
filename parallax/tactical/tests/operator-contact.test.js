import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { activateMap } from '../shared/arena.js'
import { extensions } from '../shared/extensions.js'
import { createAvatar } from '../client/models.js'

function footprints(mesh) {
  const { position, color } = mesh.geometry.attributes
  const records = []
  for (let i = 0; i < mesh.geometry.drawRange.count / 1.5; i += 4) {
    const center = new THREE.Vector3().fromBufferAttribute(position, i)
      .lerp(new THREE.Vector3().fromBufferAttribute(position, i + 2), .5)
    mesh.localToWorld(center)
    records.push({ center, opacity: color.getW(i) })
  }
  return records
}

test('each independently weighted contact follows the sole through yaw and running stride', () => {
  activateMap('cape')
  const { group, update, dispose } = createAvatar('a')
  group.position.set(2.5, 0, 30.5)
  const mesh = group.getObjectByName('Foot contact')
  const geometry = mesh.geometry
  assert.ok(mesh.material.depthTest && !mesh.material.depthWrite)
  assert.equal(mesh.material.side, THREE.FrontSide)
  assert.equal(mesh.material.alphaMap.image.data[1], 0)
  assert.equal(mesh.userData.skipDeckReflection, true)
  assert.equal(mesh.castShadow, false)
  let lifted = 0
  for (let i = 0; i < 80; i++) {
    group.rotation.y = i * .084
    update({ speed: i < 5 ? 0 : 5.2, forward: 1, grounded: true }, 1 / 60)
    const records = footprints(mesh)
    assert.equal(records.length, 4)
    assert.equal(mesh.geometry, geometry)
    for (const [index, side] of ['L', 'R'].entries()) {
      const sole = group.getObjectByName('Shoe.' + side).localToWorld(new THREE.Vector3(0, -.091, -.054))
      const { center, opacity } = records[index]
      assert.ok(Math.abs(center.y - .005) < .001)
      assert.ok(Math.hypot(sole.x - center.x, sole.z - center.z) < .04)
      if (sole.y < .005) assert.ok(opacity > .88)
      if (sole.y > .08) {
        assert.ok(opacity < .55)
        lifted++
      }
    }
  }
  assert.ok(lifted > 15)
  let freed = false
  geometry.addEventListener('dispose', () => { freed = true })
  dispose()
  assert.ok(freed)
})

test('airborne operators lose sole contact and their floor penumbra fades with elevation', () => {
  const actor = createAvatar('b')
  const air = actor.group.getObjectByName('Airborne occlusion')
  const sole = actor.group.getObjectByName('Foot contact')
  let previous = 1
  for (const y of [.15, .38, .81, 1.13, 1.6]) {
    actor.group.position.set(0, y, 29)
    actor.update({ grounded: false, vy: 4 }, 1 / 60)
    assert.ok(!sole.visible)
    const disks = footprints(air)
    const opacity = disks[0]?.opacity ?? 0
    assert.ok(opacity < previous)
    previous = opacity
    for (const { center } of disks) assert.ok(Math.abs(center.y - .005) < .001)
  }
  assert.equal(previous, 0)
  assert.ok(!air.visible)
  actor.dispose()
})

for (const map of ['cape', 'ridge']) {
  test(map + ' clips the two boots to their own stair treads and keeps upper shadows off the street', () => {
    activateMap(map)
    const actor = createAvatar('a')
    const mesh = actor.group.getObjectByName('Foot contact')
    const steps = extensions[map].filter(b => b.step)
    const upper = extensions[map].find(b => b.role === 'deck')
    try {
      const step = steps[5]
      actor.group.position.set(step.x, step.h, step.z + step.d / 2 - .03)
      actor.update({ grounded: true }, 1 / 60)
      const boots = footprints(mesh).filter(r => r.opacity > .85)
      assert.ok(boots.length >= 2)
      assert.equal(new Set(boots.map(b => b.center.y)).size, 2)
      for (const { center } of boots) {
        const tread = steps.find(b => Math.abs(center.z - b.z) <= b.d / 2)
        assert.ok(tread && Math.abs(center.y - tread.h - .008) < .001)
      }
      actor.group.position.set(upper.x, upper.y + upper.h, upper.z)
      actor.update({ grounded: true }, 1 / 60)
      const patches = footprints(mesh)
      assert.ok(patches.length >= 4)
      assert.ok(patches.every(r => Math.abs(r.center.y - upper.y - upper.h - .008) < .001))
      actor.group.position.y = 0
      actor.update({ grounded: true }, 1 / 60)
      assert.ok(footprints(mesh).every(r => r.center.y < .01))
    } finally {
      actor.dispose()
      activateMap('cape')
    }
  })
}
