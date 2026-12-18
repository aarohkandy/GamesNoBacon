import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { activateMap, mapId, sites } from '../shared/arena.js'
import { createEffects } from '../client/effects.js'
import { finishes } from '../client/equipment-surfaces.js'

function fixture(arena, run) {
  const saved = globalThis.document, previous = mapId
  const text = []
  globalThis.document = {
    createElement: () => ({
      getContext: () => new Proxy({
        fillText: label => text.push(label),
        createRadialGradient: () => ({ addColorStop() {} })
      }, { get: (target, key) => target[key] ?? (() => {}) })
    })
  }
  activateMap(arena)
  const scene = new THREE.Scene()
  const effects = createEffects(scene)
  const sensor = scene.getObjectByName('Weather uplink')
  const device = { ...sites[0], site: 'A', remaining: 26.76 }
  const game = { device, time: 41, round: 3, players: [] }
  const view = { x: device.x, y: 0, z: device.z + 2.5, crouch: false }
  const update = () => {
    effects.update(game, view, 1 / 60)
    scene.updateMatrixWorld()
  }
  try {
    assert.equal(sensor.visible, false)
    update()
    run({ sensor, device, update, game, view, text })
  } finally {
    effects.dispose()
    globalThis.document = saved
    activateMap(previous)
  }
}

test('the deployed instrument keeps its footprint, geometry budget and local weather finish', () => {
  for (const arena of ['storm', 'cape', 'ridge']) fixture(arena, ({ sensor }) => {
    const housing = sensor.getObjectByName('Uplink chassis')
    assert.ok(housing, 'missing instrument chassis')
    const material = housing.getObjectByName('Uplink chassis/alloy').material
    // Both rain beads and brushed dry alloy now have surface relief.
    for (const slot of ['normalMap', 'roughnessMap']) {
      assert.ok(material[slot].isDataTexture)
      assert.equal(material[slot] === finishes.alloy[slot], arena !== 'storm')
    }
    const size = new THREE.Box3().setFromObject(housing).getSize(new THREE.Vector3())
    assert.ok(size.x <= .99 && size.z <= .99 && size.y <= 1.16 && size.y >= 1.10)
    let draws = 0, triangles = 0
    sensor.traverse(object => {
      if (!object.isMesh && !object.isSprite) return
      draws++
      const geometry = object.geometry
      triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3
      assert.ok(geometry.attributes.position.array.every(Number.isFinite))
    })
    assert.ok(draws <= 13, draws + ' instrument draws')
    assert.ok(triangles <= 9000, triangles + ' instrument triangles')
  })
})

test('display faces the user, preserves readable digits, and updates only on a new tenth', () => {
  fixture('storm', ({ sensor, device, update, game, view, text }) => {
    const screen = sensor.getObjectByName('Uplink countdown')
    assert.ok(screen)
    assert.ok(text.includes('A') && text.includes('26.8'))
    const revision = screen.material.map.version
    game.time += .0005
    update()
    assert.equal(screen.material.map.version, revision)
    device.site = 'B'
    device.remaining = .53
    update()
    assert.ok(text.includes('B') && text.includes('00.5'))
    assert.ok(screen.material.map.version > revision)
    const eye = new THREE.Vector3(), point = new THREE.Vector3()
    const ray = new THREE.Raycaster()
    const surfaces = []
    sensor.traverse(o => { if (o.isMesh && !o.material.transparent) surfaces.push(o) })
    for (const radius of [1.2, 2.49, 7]) for (let i = 0; i < 12; i++) {
      view.x = device.x + radius * Math.sin(i * Math.PI / 6)
      view.z = device.z + radius * Math.cos(i * Math.PI / 6)
      update()
      eye.set(view.x, 1.55, view.z)
      for (const x of [-.265, 0, .265]) for (const y of [-.076, .076]) {
        screen.localToWorld(point.set(x, y, 0))
        ray.set(eye, point.sub(eye).normalize())
        const top = ray.intersectObjects(surfaces, false)[0]
        assert.equal(top?.object.name, screen.name, 'a housing part masked the display at ' + radius + ' m')
      }
    }
    game.device = null
    update()
    assert.equal(sensor.visible, false)
  })
})

test('releasing the instrument never disposes shared first-person equipment finishes', () => {
  let released = false
  const onDispose = () => { released = true }
  finishes.alloy.addEventListener('dispose', onDispose)
  try { fixture('ridge', () => {}) }
  finally { finishes.alloy.removeEventListener('dispose', onDispose) }
  assert.equal(released, false)
})
