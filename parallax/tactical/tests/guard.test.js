import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createViewModel } from '../client/models.js'

function setup(t) {
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, .01, 5)
  const view = createViewModel(camera)
  t.after(() => view.dispose())
  function pose(y, team = 'a') {
    const motion = { webcam: true, left: { x: .28, y }, right: { x: .72, y } }
    for (let i = 0; i < 36; i++) view.update({ gun: 'pulse', motion, team }, 1/60)
    camera.updateMatrixWorld()
  }
  pose(.74)
  function rig(name) {
    const arm = view.group.getObjectByName(name)
    const cuff = arm.getObjectByName('Locking cuff/shell')
    const sleeve = arm.getObjectByName('Compression weave/soft')
    return { arm, cuff, sleeve }
  }
  return { pose, firing: rig('gripGlove'), support: rig('supportGlove') }
}

function length(mesh) {
  const a = mesh.localToWorld(new THREE.Vector3(0, -.04, 0))
  const b = mesh.localToWorld(new THREE.Vector3(0, -.21, 0))
  return a.distanceTo(b)
}

test('the cinch stays the same physical length through a high reach and the sleeve unfolds behind it', t => {
  const { pose, firing, support } = setup(t)
  for (const { sleeve, cuff } of [support, firing]) {
    pose(.88)
    const relaxed = length(sleeve)
    assert.ok(Math.abs(length(cuff) - .17) < 1e-6)
    pose(.16)
    assert.ok(Math.abs(length(cuff) - .17) < 1e-6)
    assert.ok(length(sleeve) > relaxed * 1.4)
    const hem = sleeve.localToWorld(new THREE.Vector3())
    assert.ok(Math.abs(cuff.worldToLocal(hem).y + .219) < 1e-6)
  }
})

test('the two instruments share draw and material budgets while retaining their own profiles', t => {
  const { firing, support } = setup(t)
  for (const { arm, cuff } of [support, firing]) {
    const draws = []
    arm.traverseVisible(node => { if (node.isMesh) draws.push(node) })
    assert.equal(draws.length, 5)
    const { index, attributes } = cuff.geometry
    assert.ok(index.count / 3 < 9000)
    const { finish, position } = attributes
    const surfaces = new Set()
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) >= -.08) continue
      if (finish.getX(i) === 1) surfaces.add('strap')
      else if (finish.getY(i) > .7) surfaces.add('seal')
      else if (finish.getZ(i) > .55) surfaces.add('brightwork')
      else surfaces.add('paint')
    }
    assert.deepEqual(surfaces, new Set(['strap','seal','brightwork','paint']))
    cuff.geometry.computeBoundingBox()
  }
  assert.equal(firing.cuff.material, support.cuff.material)
  assert.ok(support.cuff.geometry.boundingBox.max.z > firing.cuff.geometry.boundingBox.max.z + .003)
})

test('the team latch changes colour without repainting the backing or another player', t => {
  const { pose, firing } = setup(t)
  const other = setup(t).firing.cuff.geometry.attributes.color
  const { color, position } = firing.cuff.geometry.attributes
  const initial = color.clone()
  pose(.74, 'b')
  let changed = 0
  for (let i = 0; i < color.count; i++) {
    if (position.getY(i) > -.08 || color.getX(i) === initial.getX(i)) continue
    assert.ok(color.getZ(i) > color.getX(i))
    assert.ok(initial.getZ(i) < initial.getX(i))
    changed++
  }
  assert.ok(changed > 0 && changed < color.count / 8)
  assert.deepEqual(other.array, initial.array)
})

test('sleeve pleats flatten under tension, keeping both hems closed and their original draw', t => {
  const { pose, firing, support } = setup(t)
  for (const { sleeve } of [support, firing]) {
    const n = 33, g = sleeve.geometry
    const measure = y => {
      pose(y)
      return Array.from({ length:g.attributes.position.count }, (_,i) => sleeve.getVertexPosition(i,new THREE.Vector3()))
    }
    const relaxed = measure(.91), high = measure(.17)
    const radius = p => Math.hypot(p.x,p.z/.96)
    const pleatHeight = shape => {
      let total = 0
      for (let i=0;i<n-1;i++) total += radius(shape[6*n+i])-radius(shape[8*n+i])
      return total/(n-1)
    }
    assert.ok(pleatHeight(high)<pleatHeight(relaxed)*.68, 'fold remained rigid')
    for(let i=0;i<n;i++) {
      assert.ok(relaxed[i].distanceTo(high[i])<1e-7)
      assert.ok(relaxed.at(-i-1).distanceTo(high.at(-i-1))<1e-7)
      assert.ok(Math.abs(high[i].y)<1e-6)
    }
    for(const shape of [relaxed,high,measure(.58)]) {
      for(let i=n;i<shape.length;i++)assert.ok(shape[i].y < shape[i-n].y)
      for(let i=0;i<shape.length;i+=n)assert.ok(shape[i].distanceTo(shape[i+n-1])<1e-6)
    }
    assert.equal(g.morphAttributes.normal.length,1)
    assert.equal(g.groups.length,0)
  }
})
