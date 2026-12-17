import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Box3, Vector3 } from 'three'
import { vehicles, fires } from '../shared/storm.js'
import { streetHeight } from '../client/rainstreet-height.js'
import { buildWrecks } from '../client/wrecks.js'
import { Coachwork } from '../client/wrecks-mesh.js'
import { buildVan, buildWagon } from '../client/wrecks-road.js'
import { buildTram } from '../client/wrecks-tram.js'

const make = { car: buildWagon, van: buildVan, tram: buildTram }
const count = root => {
  let triangles = 0, draws = 0
  root.traverse(m => {
    if (!m.isMesh) return
    const { attributes, index } = m.geometry
    assert.ok(index.count > 0 && index.count % 3 === 0)
    for (const attr of Object.values(attributes)) {
      assert.equal(attr.count, attributes.position.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    assert.ok(index.array.every(i => i < attributes.position.count))
    triangles += index.count / 3
    draws++
  })
  return { triangles, draws }
}

test('transit wreckage matches each collision footprint, deck and curb height', () => {
  for (const v of vehicles) {
    const b = new Coachwork('medium')
    make[v.kind](b, v)
    const scene = new Scene()
    const group = b.build(scene)
    const box = new Box3().setFromObject(group)
    const size = box.getSize(new Vector3()), center = box.getCenter(new Vector3())
    assert.ok(Math.abs(center.x - v.x) < .11 && Math.abs(center.z - v.z) < .11, v.kind + ' center')
    assert.ok(Math.abs(size.x - v.w) < .24 && Math.abs(size.z - v.d) < .24, v.kind + ' footprint')
    assert.ok(Math.abs(box.max.y - v.h - streetHeight(v.x,v.z)) < .11, v.kind + ' vertical clearance')
    assert.ok(Math.abs(box.min.y - streetHeight(v.x,v.z)) < .026, v.kind + ' wheel contact')
    if (v.burning) {
      const blaze = fires.find(f => Math.hypot(f.x-v.x, f.z-v.z) < 1)
      assert.ok(blaze && box.containsPoint(new Vector3(blaze.x, blaze.y, blaze.z)))
      assert.ok(group.getObjectByName('Weathered transit / hot'))
    }
  }
})

test('all quality levels batch valid indexed geometry and scale vehicle detail', () => {
  const reduced = count(buildWrecks(new Scene(),'low'))
  const medium = count(buildWrecks(new Scene(),'medium'))
  const high = count(buildWrecks(new Scene(),'high'))
  assert.ok(reduced.triangles < medium.triangles && medium.triangles <= high.triangles)
  assert.ok(high.draws <= 32 && high.triangles < 125000)
})

test('tram uses absolute travel for body, motors, contact shadows and display', () => {
  const group=buildWrecks(new Scene(),'low')
  const tram=group.getObjectByName('Blackwater tram')
  const body=tram.getObjectByName('Sprung transit body')
  const frame=tram.getObjectByName('Rigid track frame')
  const fixed=group.getObjectByName('South Avenue vehicles')
  const marks=tram.getObjectByName('Wheel and chassis contact')
  const sign=tram.getObjectByName('Weathered transit / sign')
  const wash=tram.getObjectByName('Traction reflections')
  for (const offset of [0,3,3,12,0]) {
    const moving=offset>0 && offset<12
    group.userData.tick(1)
    group.userData.setTram(offset,moving,1)
    group.updateMatrixWorld(true)
    for(const part of [body,frame,marks,sign]) assert.equal(part.getWorldPosition(new Vector3()).x,offset)
    assert.equal(frame.getWorldPosition(new Vector3()).y,0)
    assert.equal(fixed.getWorldPosition(new Vector3()).x,0)
    assert.equal(wash.visible,moving)
    if (!moving) assert.equal(Math.abs(body.position.y),0)
  }
})

test('wet fragments and damaged cabin lights animate through the material pass', () => {
  const group = buildWrecks(new Scene(),'low')
  const body=group.getObjectByName('Sprung transit body')
  const tubes=body.getObjectByName('Weathered transit / fluorescent')
  const display=body.getObjectByName('Weathered transit / sign')
  const panel=group.getObjectByName('Weathered transit / paint')
  const wetness=panel.geometry.getAttribute('weather')
  assert.equal(wetness.itemSize,4)
  assert.ok(wetness.array.some((value,i) => i%4===2 && value>.2))
  const original=display.material.color.clone()
  group.userData.tick(0)
  const steady=tubes.material.color.clone()
  group.userData.tick(5.14)
  assert.ok(tubes.material.color.r < .24*steady.r)
  assert.ok(original.equals(display.material.color))
  group.userData.tick(5.6)
  assert.ok(tubes.material.color.r>.8)
})
