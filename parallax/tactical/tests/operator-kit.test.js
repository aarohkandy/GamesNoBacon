import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createAvatar } from '../client/models.js'

const body = actor => actor.group.getObjectByName('Athlete')
function motion(actor, name) {
  const node = actor.group.getObjectByName(name)
  return [...node.position.toArray(), ...node.quaternion.toArray()]
}

test('field kits share one finish, pool three silhouettes per team and preserve team trim', () => {
  const materials = new Set()
  const tape = []
  for (const team of ['a', 'b']) {
    const meshes = new Set()
    for (let id = 1; id <= 10; id++) {
      const actor = createAvatar(team, id)
      const { geometry, material, skeleton } = body(actor)
      materials.add(material)
      meshes.add(geometry)
      assert.ok(geometry.index.count / 3 <= 10000)
      const pack = skeleton.bones.findIndex(b => b.name === 'Power pack')
      assert.ok(pack > 0 && geometry.attributes.skinIndex.array.includes(pack))
      const tiles = new Set(), uv = geometry.attributes.uv
      for (let i = 0; i < uv.count; i++) tiles.add(Math.floor(uv.getX(i) * 2) + Math.floor(uv.getY(i) * 4) * 2)
      assert.ok(tiles.has(5) && tiles.has(6))
      const at = Array.from({ length: uv.count }, (_, i) => i).find(i => uv.getX(i) > .5 && uv.getY(i) > .5 && uv.getY(i) < .75)
      tape[team === 'a' ? 0 : 1] = [...geometry.attributes.color.array.slice(at * 3, at * 3 + 3)]
      actor.dispose()
    }
    assert.equal(meshes.size, 3)
    assert.equal(new Set([...meshes].map(m => m.index.count)).size, 3)
  }
  assert.equal(materials.size, 1)
  assert.notDeepEqual(tape[0], tape[1], 'team colour lives on the tape')
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard
  const shader = { uniforms: {}, vertexShader, fragmentShader }
  const [material] = materials
  material.onBeforeCompile(shader)
  assert.ok(shader.uniforms.retroPower && shader.fragmentShader.includes('retroPower * cone * back'))
  assert.ok(shader.fragmentShader.includes('#include <opaque_fragment>'))
})

test('player IDs vary stance and cadence independently of equipment and replay identically', () => {
  const a = createAvatar('a', 3), twin = createAvatar('a', 3), next = createAvatar('a', 4)
  const idle = { time: 2, gun: 'pulse', grounded: true }
  for (const actor of [a, twin, next]) actor.update(idle, 1 / 60)
  for (const name of ['Pelvis', 'Shoe.L', 'Helmet', 'Tagger mount']) {
    assert.deepEqual(motion(a, name), motion(twin, name))
    assert.notDeepEqual(motion(a, name), motion(next, name))
  }
  for (let frame = 1; frame <= 42; frame++) {
    const active = { ...idle, time: 2 + frame / 60, speed: 5.3, forward: 1 }
    a.update(active, 1 / 60)
    twin.update({ ...active, gun: 'prism' }, 1 / 60)
    next.update(active, 1 / 60)
  }
  for (const name of ['Pelvis', 'Shoe.R', 'Shin.L', 'Power pack']) {
    assert.deepEqual(motion(a, name), motion(twin, name))
    assert.notDeepEqual(motion(a, name), motion(next, name))
  }
  const before = body(a).geometry
  a.update({ ...idle, id: 4 }, 1 / 60)
  assert.equal(body(a).geometry, body(next).geometry)
  a.update({ ...idle, id: 3 }, 1 / 60)
  assert.equal(body(a).geometry, before)
  for (const actor of [a, twin, next]) actor.dispose()
})
