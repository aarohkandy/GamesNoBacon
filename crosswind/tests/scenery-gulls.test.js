import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { boxes } from '../shared/cape.js'
import { District } from '../client/scenery-mesh.js'
import { buildGulls, takeoff } from '../client/scenery-gulls.js'

function flock() {
  const scene = new Scene()
  const stone = new District()
  const tick = buildGulls(scene, stone)
  const mesh = scene.getObjectByName('Gulls above the strait')
  assert.equal(scene.children.length, 1)
  assert.equal(mesh.castShadow, false)
  const geometry = mesh.geometry
  assert.equal(geometry.groups.length, 0)
  assert.ok(geometry.index.count / 3 <= 2400)
  assert.ok(stone.indices.length / 3 <= 150)
  return {tick, geometry, position: geometry.attributes.position}
}

test('Cape gulls wait through buy, lift once in sequence and return on the next buy', () => {
  const {tick, geometry, position} = flock()
  const resting = () => {
    const feet = new Set()
    for (let i=0; i<position.count; i++) {
      if (Math.abs(position.getY(i)-3.82) < .001) feet.add(Math.round(position.getX(i)))
    }
    return feet.size
  }
  tick(1, 'buy', 1, true)
  tick(2, 'live', 1, false)
  assert.equal(resting(), 3)
  tick(3, 'live', 1, true)
  const full = geometry.drawRange.count
  tick(3.28, 'live', 1, true)
  assert.equal(resting(), 2)
  tick(3.47, 'live', 1, true)
  assert.equal(resting(), 1)
  tick(3.68, 'live', 1, true)
  assert.equal(resting(), 0)
  tick(35, 'live', 1, true)
  assert.ok(geometry.drawRange.count > 0 && geometry.drawRange.count < full)
  tick(37, 'end', 1, false)
  assert.equal(resting(), 0)
  tick(38, 'buy', 2, false)
  assert.equal(resting(), 3)
  assert.equal(geometry.drawRange.count, full)
  tick(39, 'live', 2, true)
  tick(41, 'live', 2, false)
  assert.equal(resting(), 0)
  tick(42)
  assert.equal(resting(), 3)
})

test('Every gull banks clear of the quay, glides, and reaches the far fog before culling', () => {
  for (let i=0; i<3; i++) {
    const reference = takeoff(i, 0)
    assert.equal(reference.spread, 0)
    const rising = takeoff(i, .86)
    assert.ok(rising.y > reference.y && rising.z > reference.z)
    assert.equal(rising.spread, 1)
    const turn = takeoff(i, 1.39)
    assert.ok(turn.bank > .25 && turn.yaw < -.18)
    const glide = takeoff(i, 5.5)
    assert.equal(glide.flap, 0)
    assert.ok(glide.x < -24)
    assert.ok(takeoff(i, 6.5).x < -36)
    assert.ok(takeoff(i, 31).x < -246)
  }
})

test('The right-hand perch opens into a flexible pair of wings before banking', () => {
  const {tick, position} = flock()
  function span(time) {
    tick(time, 'live', 1, time===0)
    let left = Infinity, right = -Infinity
    for (let i=0; i<position.count; i++) {
      const x = position.getX(i)
      if (x<=0) continue
      left = Math.min(left,x)
      right = Math.max(right,x)
    }
    return right-left
  }
  assert.ok(span(0)<.7)
  const extended = span(1)
  assert.ok(extended > 1.45)
  assert.ok(span(1.06) < extended-.2)
})

test('Swept wing, bill, tail and toe vertices clear both the map and the projecting fittings', () => {
  const {tick, position} = flock()
  const solids = boxes.filter(b => b.z+b.d/2 >= 21 && b.h+b.y > 3.6).map(b =>
    [b.x-b.w/2,b.x+b.w/2,b.y,b.y+b.h,b.z-b.d/2,b.z+b.d/2])
  // Front faces of the Cape arch, the two side balconies, and the cables.
  solids.push([-1.46,1.46,4.12,5.12,21.5,21.67], [-8.2,8.8,6,10,21.4,22.12],
    [-25.2,-18.7,5,7.65,23.3,31.3], [-13,-4,0,6.8,21,22.91], [4,14,0,6.8,23,24.42])
  for (const s of [-1,1]) {
    solids.push([1.825*s-.17,1.825*s+.17,4.9,5.34,21.5,22.065],
      [2.81*s-.66,2.81*s+.66,4.24,5.04,21.5,21.67])
  }
  for (let frame=0; frame<=390; frame++) {
    tick(frame/60, 'live', 1, frame===0)
    for (let i=0; i<position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      if (!(Number.isFinite(x+y+z) && y>=3.81999)) assert.fail('Below sill at frame '+frame)
      if (x < -37) continue
      for (const b of solids) {
        if (x>b[0] && x<b[1] && y>b[2] && y<b[3] && z>b[4] && z<b[5]) {
          assert.fail('Collision at frame '+frame+' in '+b.join(','))
        }
      }
    }
  }
})
