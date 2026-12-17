import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createAthlete } from '../client/avatars.js'
import { createTagger } from '../client/taggers.js'

function pose(athlete, state, frames = 45) {
  for (let i = 0; i < frames; i++) athlete.update({ gun: 'vector', time: 0, ...state }, 1 / 60)
  athlete.group.updateMatrixWorld(true)
}

function bodyBounds(group) {
  // Exclude inventory on hidden mounts, shadows and flash elements.
  const body = group.getObjectByName('Athlete')
  const bounds = new THREE.Box3()
  const vertex = new THREE.Vector3()
  for (let i = 0; i < body.geometry.getAttribute('position').count; i++) {
    body.getVertexPosition(i, vertex)
    bounds.expandByPoint(vertex)
  }
  return bounds
}

test('both kits have one independently posed skin and match standing and crouching camera heights', () => {
  for (const team of ['a', 'b']) {
    const actor = createAthlete(team, createTagger)
    const twin = createAthlete(team, createTagger)
    const body = actor.group.getObjectByName('Athlete')
    const twinBody = twin.group.getObjectByName('Athlete')
    assert.ok(body.isSkinnedMesh)
    assert.equal(body.geometry, twinBody.geometry)
    assert.notEqual(body.skeleton, twinBody.skeleton)
    assert.ok(body.geometry.getAttribute('position').count / 3 < 4300)
    for (const [crouch, height] of [[false, 1.55], [true, 1.02]]) {
      pose(actor, { crouch })
      const visor = actor.group.getObjectByName('Helmet').getWorldPosition(new THREE.Vector3())
      assert.ok(Math.abs(visor.y - height) < 0.01)
      const bounds = bodyBounds(actor.group)
      assert.ok(bounds.min.y >= -0.001 && bounds.min.y < 0.01)
      assert.ok(bounds.max.y > height + 0.21 && bounds.max.y < height + 0.28)
    }
    actor.dispose()
    twin.dispose()
  }
})

test('the mount reuses each tagger and disposes only the per-athlete flashes', () => {
  const actor = createAthlete('a', createTagger)
  const mount = actor.group.getObjectByName('Tagger mount')
  let geometries = 0, materials = 0
  for (const gun of ['pulse', 'gust', 'vector', 'prism', 'pulse']) {
    pose(actor, { gun, fireAge: 0.03 }, 1)
    const active = mount.children.filter(item => item.visible)
    assert.equal(active.length, 1)
    const flash = active[0].getObjectByName('pulseFlash')
    assert.equal(flash.visible, true)
    pose(actor, { gun, fireAge: 0.1 }, 1)
    assert.equal(flash.visible, false)
  }
  assert.equal(mount.children.length, 4)
  for (const tagger of mount.children) {
    const flash = tagger.getObjectByName('pulseFlash')
    for (const child of flash.children) child.geometry.addEventListener('dispose', () => { geometries++ })
    flash.children[0].material.addEventListener('dispose', () => { materials++ })
  }
  actor.dispose()
  assert.equal(geometries, 8)
  assert.equal(materials, 4)
})

test('run, jump, reload, interaction, fall and respawn keep animated poses finite', () => {
  const actor = createAthlete('b', createTagger)
  const nominal = new THREE.Vector3(), moving = new THREE.Vector3()
  const shoe = actor.group.getObjectByName('Shoe.L')
  pose(actor, {})
  shoe.getWorldPosition(nominal)
  pose(actor, { speed: 5.8, strafe: 1, forward: 0 }, 17)
  assert.ok(shoe.getWorldPosition(moving).distanceTo(nominal) > 0.07)
  pose(actor, { grounded: false, vy: 2 })
  assert.equal(actor.group.getObjectByName('Foot contact').visible, false)
  assert.ok(shoe.getWorldPosition(moving).y > nominal.y + 0.1)
  for (const state of [
    { pitch: 1.4, aim: true, reload: 0.89, reloadTime: 1.6 },
    { pitch: -1.4, crouch: true, interact: 0.6 },
    { alive: false },
  ]) {
    pose(actor, state)
    actor.group.traverse(node => assert.ok(node.matrixWorld.elements.every(Number.isFinite)))
  }
  const fallen = bodyBounds(actor.group)
  assert.ok(fallen.min.y > -0.04 && fallen.max.y < 0.7)
  assert.equal(actor.group.getObjectByName('Tagger mount').visible, false)
  pose(actor, { alive: true, grounded: true }, 1)
  assert.ok(bodyBounds(actor.group).max.y > 1.76)
  assert.equal(actor.group.getObjectByName('Tagger mount').visible, true)
  assert.equal(actor.group.getObjectByName('Foot contact').visible, true)
  actor.dispose()
})

test('nine operators share two indexed skins and one finish while keeping poses independent', () => {
  const players = Array.from({ length: 9 }, (_, i) => createAthlete(i % 2 ? 'a' : 'b', createTagger))
  const bodies = players.map(p => p.group.getObjectByName('Athlete'))
  const meshes = new Set(bodies.map(b => b.geometry))
  assert.equal(meshes.size, 2)
  assert.equal(new Set(bodies.map(b => b.material)).size, 1)
  assert.equal(new Set(bodies.map(b => b.skeleton)).size, players.length)
  for (const body of bodies) {
    assert.equal(body.geometry.groups.length, 0)
    assert.equal(Array.isArray(body.material), false)
    assert.ok(body.geometry.index.count / 3 < 10000)
  }
  for (let frame = 0; frame < 90; frame++) {
    for (const [i, p] of players.entries()) {
      p.update({
        time: frame / 60, speed: 0.72 * i, pitch: Math.sin(frame * 0.017 + i) * 0.65,
        crouch: frame > 50 && i % 2 === 1, aim: frame > 30, gun: 'vector',
        grounded: frame < 15 || frame > 31, forward: Math.cos(i), strafe: Math.sin(i),
      }, 1 / 60)
      p.group.updateMatrixWorld(true)
    }
  }
  for (const b of bodies) {
    for (const bone of b.skeleton.bones) assert.ok(bone.matrixWorld.elements.every(Number.isFinite))
  }
  const a = players[0].group.getObjectByName('Shoe.R')
  const b = players[8].group.getObjectByName('Shoe.R')
  assert.ok(a.position.distanceTo(b.position) > 0.01)
  for (const player of players) player.dispose()
})

test('woven fabric, visor and team lights have local atlas data and normalized surface normals', () => {
  for (const team of ['a', 'b']) {
    const player = createAthlete(team, createTagger)
    const body = player.group.getObjectByName('Athlete')
    const { uv, position, normal } = body.geometry.attributes
    assert.equal(uv.count, position.count)
    assert.equal(normal.count, position.count)
    const tiles = new Set()
    const n = new THREE.Vector3()
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i)
      assert.ok(u > 0 && u < 1 && v > 0 && v < 1)
      assert.ok(Math.abs(n.fromBufferAttribute(normal, i).lengthSq() - 1) < 0.001)
      tiles.add(Math.floor(u * 2) + 2 * Math.floor(v * 4))
    }
    assert.ok(tiles.has(team === 'a' ? 5 : 6))
    assert.equal(tiles.has(team === 'a' ? 6 : 5), false)
    assert.equal(tiles.size, 7)
    for (const name of ['map', 'roughnessMap', 'metalnessMap', 'bumpMap', 'emissiveMap']) {
      const map = body.material[name]
      assert.ok(map.isDataTexture)
      assert.equal(map.image.data.length, map.image.width * map.image.height * 4)
    }
    player.dispose()
  }
})
