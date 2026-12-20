import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { GEAR } from '../shared/gear.js'
import { createFieldView } from '../client/field-view.js'

function field(t) {
  const rig = createFieldView(new T.PerspectiveCamera(68, 16/9, .01, 5))
  t.after(rig.dispose)
  return (gun, ammo) => {
    rig.update({ gun, ammo }, 1/60)
    return rig.group.getObjectByName('Field carry').getObjectByName('tagger/' + gun)
  }
}

test('field gloves retain thread, twill and leather variation within two indexed draws', t => {
  const select = field(t)
  let cloth
  for (const id in GEAR) {
    const grip = select(id).getObjectByName('Field grip')
    let calls = 0
    grip.traverse(mesh => {
      if (!mesh.isMesh) return
      calls++
      const g = mesh.geometry
      const textile = g.getAttribute('textile')
      assert.ok(textile && g.index)
      assert.equal(textile.count, g.getAttribute('position').count)
      assert.ok(new Set(textile.array).size >= 4)
      assert.ok(g.getAttribute('uv').array.every(Number.isFinite))
      cloth ??= mesh.material
      assert.equal(mesh.material, cloth)
    })
    assert.equal(calls, 2)
  }
  assert.ok(cloth.map.generateMipmaps)
  const shader = { ...T.ShaderLib.standard, uniforms:{} }
  cloth.onBeforeCompile(shader)
  assert.match(shader.fragmentShader, /dFdx\(grainHeight\)/)
  assert.equal(shader.fragmentShader.match(/texture2D\(map,/g).length, 1)
})

test('illuminated rear slots give a separate five-step battery reading on every receiver', t => {
  const first = field(t), second = field(t)
  for (const id in GEAR) {
    const dial = gun => gun.getObjectByName('chargeMeter/light')
    const other = dial(second(id))
    assert.ok(other.material.isMeshBasicMaterial)
    assert.equal(other.material.toneMapped, false)
    for (const ammo of [0, 1, GEAR[id].mag / 2, GEAR[id].mag]) {
      const gauge = dial(first(id, ammo))
      assert.equal(gauge.geometry.drawRange.count, Math.ceil(ammo / GEAR[id].mag * 5) * 36)
      assert.equal(other.geometry.drawRange.count, 180)
    }
  }
})
