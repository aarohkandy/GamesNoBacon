import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Raycaster, Scene, Vector3 } from 'three'
import { createPowerRig } from '../client/power-rig.js'
import { activateMap, boxes } from '../shared/arena.js'
import { canActivatePower, freshPower, powerSites, POWER_DURATION, POWER_HOLD, tickPower } from '../shared/power.js'

function rig(map) {
  const scene = new Scene()
  const lines = []
  const context = {
    fillRect(x,y) { if (x === 0 && y === 0) lines.length = 0 },
    fillText(text) { lines.push(text) }
  }
  const original = globalThis.document
  try {
    globalThis.document = {createElement(type) {
      assert.equal(type, 'canvas')
      return { getContext: () => context }
    }}
    const update = createPowerRig(scene, map)
    scene.updateMatrixWorld()
    const name = powerSites[map].name
    const part = suffix => scene.getObjectByName(name + ' / ' + suffix)
    return {scene, lines, update, casing:scene.getObjectByName(name),
      screen:part('screen'), field:part('field'), motes:part('motes')}
  } finally {
    if (original === undefined) delete globalThis.document
    else globalThis.document = original
  }
}

for (const [map, site] of Object.entries(powerSites)) {
  test(map+' switch is at eye level and the visible screen is the actual use point', () => {
    activateMap(map)
    const {casing, screen, field} = rig(map)
    const {x,y,z} = site.console
    const eye = new Vector3(site.x, 1.55, site.z)
    const center = new Vector3(x,y,z)
    const ray = new Raycaster(eye, center.clone().sub(eye).normalize())
    const [first] = ray.intersectObject(casing)
    assert.equal(first.object.name, screen.name)
    assert.ok(first.point.distanceTo(center) < .0001)
    assert.ok(canActivatePower({map, phase:'live', power:freshPower()},
      {alive:true, grounded:true, x:site.x, y:0, z:site.z}))
    const wall = boxes.find(b => Math.abs(b.z-z) <= b.d/2 && Math.abs(b.x-b.w/2-x) < .36)
    const enclosure = new Box3().setFromObject(casing)
    assert.ok(enclosure.min.x > wall.x-wall.w/2-.36)
    assert.ok(enclosure.min.y >= -.001 && enclosure.max.y < 2)
    assert.equal(field.position.x, site.x)
    assert.equal(field.position.z, site.z)
    assert.equal(field.geometry.parameters.width, 2*site.radius)
    assert.equal(field.material.uniforms.radius.value, site.radius)
  })

  test(map+' panel follows host time, expiry and next round without per-frame texture uploads', () => {
    const {lines, update, screen, field, motes} = rig(map)
    const texture = screen.material.map
    assert.ok(lines.includes(site.name.toUpperCase()))
    assert.ok(lines.some(s => s.includes(POWER_HOLD+' s')))
    assert.ok(lines.some(s => s.includes('SHOULDER')))
    assert.ok(lines.some(s => s.includes(site.effect === 'lift' ? 'GO WEST' : 'RELOAD')))
    assert.ok(field.visible && !motes.visible)
    const ready = field.material.uniforms.tint.value.getHex()
    const power = {active:true, used:true, remaining:POWER_DURATION, owner:'b'}
    update(30, power)
    assert.ok(lines.includes('LIVE'))
    assert.ok(field.visible && motes.visible)
    assert.notEqual(field.material.uniforms.tint.value.getHex(), ready)
    const version = texture.version
    tickPower(power, .7)
    update(30.7, power)
    assert.equal(texture.version, version)
    tickPower(power, POWER_DURATION-3)
    update(49, Object.freeze({...power}))
    assert.ok(lines.some(s => s.endsWith('3 s')))
    assert.equal(texture.version, version+1)
    tickPower(power, 3)
    update(52, power)
    assert.ok(!field.visible && !motes.visible)
    assert.ok(lines.includes('CELL SPENT'))
    update(55, freshPower())
    assert.ok(field.visible && !motes.visible)
    assert.ok(lines.includes('READY'))
    assert.equal(field.material.uniforms.tint.value.getHex(), ready)
  })

  test(map+' cabinet and effects stay batched and leave combat depth intact', () => {
    const {scene, update} = rig(map)
    update(3, { active:true, used:true, remaining:6 })
    let draws = 0, triangles = 0
    scene.traverseVisible(object => {
      if (!object.geometry) return
      draws++
      const geo = object.geometry
      for (const attr of Object.values(geo.attributes)) assert.ok(attr.array.every(Number.isFinite))
      if (object.isMesh) triangles += geo.index.count/3
      if (object.material.transparent) {
        assert.equal(object.material.depthWrite, false)
        assert.equal(object.material.depthTest, true)
        assert.equal(object.userData.skipDeckReflection, true)
      }
    })
    assert.ok(draws <= 5)
    assert.ok(triangles < 1800)
  })
}
