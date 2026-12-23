import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createAthlete } from '../client/avatars.js'
import { addHuman, files } from '../client/avatar-humans.js'
import { createTagger } from '../client/taggers.js'
import { eyeHeight } from '../shared/physics.js'

// Node cannot decode the embedded textures, so load the same files without them.
for (const name of files) {
  const bytes = await readFile(new URL('../public/humans/' + name + '.glb', import.meta.url))
  const length = bytes.readUInt32LE(12)
  const json = JSON.parse(bytes.subarray(20, 20 + length).toString())
  delete json.images
  delete json.textures
  for (const material of json.materials) {
    for (const holder of [material, material.pbrMetallicRoughness ?? {}]) {
      for (const key of Object.keys(holder)) if (key.endsWith('Texture')) delete holder[key]
    }
    delete material.extensions
  }
  const text = Buffer.from(JSON.stringify(json))
  const chunk = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)])
  const rest = bytes.subarray(20 + length)
  const head = Buffer.from(bytes.subarray(0, 20))
  head.writeUInt32LE(20 + chunk.length + rest.length, 8)
  head.writeUInt32LE(chunk.length, 12)
  const file = Buffer.concat([head, chunk, rest])
  addHuman(name, await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), ''))
}

function pose(athlete, state, frames = 45) {
  for (let i = 0; i < frames; i++) athlete.update({ gun: 'vector', time: 0, id: 0, ...state }, 1 / 60)
  athlete.group.updateMatrixWorld(true)
}
const skins = athlete => {
  const list = []
  athlete.group.traverse(node => { if (node instanceof THREE.SkinnedMesh) list.push(node) })
  return list
}
const bone = (athlete, name) => athlete.group.getObjectByName(name)
const where = (athlete, name) => bone(athlete, name).getWorldPosition(new THREE.Vector3())
function bounds(athlete) {
  const box = new THREE.Box3(), vertex = new THREE.Vector3()
  for (const mesh of skins(athlete)) {
    for (let i = 0; i < mesh.geometry.getAttribute('position').count; i++) {
      box.expandByPoint(mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld))
    }
  }
  return box
}

test('every variant fits the server hit zones standing and crouched, and shares its meshes', () => {
  for (const team of ['a', 'b']) {
    // Player id '2' hashes to the female build, '0' to the male one.
    for (const id of [0, 2]) {
      const actor = createAthlete(team, createTagger), twin = createAthlete(team, createTagger)
      pose(actor, { id })
      pose(twin, { id }, 1)
      const mine = skins(actor), theirs = skins(twin)
      assert.ok(mine.length > 6 && mine.length <= 13, 'draw calls ' + mine.length)
      for (const [i, mesh] of mine.entries()) {
        assert.equal(mesh.geometry, theirs[i].geometry)
        assert.equal(mesh.material, theirs[i].material)
        assert.notEqual(mesh.skeleton, theirs[i].skeleton)
      }
      assert.ok(mine.some(mesh => mesh.name === 'human/team'))
      for (const crouch of [false, true]) {
        pose(actor, { id, crouch })
        const eye = eyeHeight({ crouch })
        const head = where(actor, 'head')
        assert.ok(head.y > eye - 0.13 && head.y < eye + 0.25, 'head bone ' + head.y)
        const lean = crouch ? 0.17 : 0.065
        assert.ok(Math.hypot(head.x, head.z + lean) < 0.19, 'head off the zone ' + [head.x, head.z])
        const box = bounds(actor)
        assert.ok(box.min.y > -0.1 && box.min.y < 0.06, 'soles ' + box.min.y)
        assert.ok(box.max.y > eye + 0.1 && box.max.y < eye + 0.31, 'crown ' + box.max.y)
      }
      actor.dispose()
      twin.dispose()
    }
  }
})

test('both hands stay on the gun through aim, crouch and pitch', () => {
  for (const id of [0, 2]) {
    const actor = createAthlete('a', createTagger)
    const mount = bone(actor, 'Tagger mount')
    for (const state of [{}, { aim: true }, { crouch: true, aim: true }, { pitch: 0.8 }, { pitch: -0.8, speed: 5 }, { gun: 'pulse', aim: true }]) {
      actor.group.rotation.y = 2.2
      pose(actor, { id, yaw: 2.2, ...state })
      for (const hand of ['hand_l', 'hand_r']) {
        const local = mount.worldToLocal(where(actor, hand))
        assert.ok(Math.abs(local.x) < 0.14 && local.y > -0.18 && local.y < 0.02, hand + ' left the gun ' + local.toArray())
      }
    }
    actor.dispose()
  }
})

test('walking lifts the feet, a death ends flat on the ground and a respawn stands', () => {
  for (const id of [0, 1]) {
    const actor = createAthlete('b', createTagger)
    pose(actor, { id })
    const stand = where(actor, 'foot_l')
    let travel = 0
    for (let i = 0; i < 40; i++) {
      pose(actor, { id, speed: 5 }, 1)
      travel = Math.max(travel, where(actor, 'foot_l').distanceTo(stand))
    }
    assert.ok(travel > 0.2)
    pose(actor, { id, alive: false }, 90)
    const fallen = bounds(actor)
    assert.ok(fallen.min.y > -0.12 && fallen.max.y < 0.75, 'fallen ' + [fallen.min.y, fallen.max.y])
    pose(actor, { id }, 1)
    assert.ok(bounds(actor).max.y > 1.65)
    actor.dispose()
  }
})

test('stationary turns step one foot at a time and track aim across the yaw seam', () => {
  const actor = createAthlete('a', createTagger)
  const mount = bone(actor, 'Tagger mount')
  let time = 0
  function step(yaw) {
    time += 1 / 60
    actor.group.rotation.y = yaw
    actor.update({ gun: 'vector', id: 0, aim: true, grounded: true, yaw, time }, 1 / 60)
    actor.group.updateMatrixWorld(true)
    return ['foot_l', 'foot_r'].map(name => where(actor, name))
  }
  for (let i = 0; i < 30; i++) step(Math.PI - 0.036)
  const planted = step(Math.PI - 0.036)
  for (let i = 0; i < 20; i++) {
    const feet = step(-Math.PI + 0.038)
    assert.ok(feet.every((foot, k) => foot.distanceTo(planted[k]) < 0.01), 'slid ' + feet.map((f, k) => f.distanceTo(planted[k])))
  }
  let previous = step(-Math.PI + 0.038)
  for (let i = 1; i <= 70; i++) {
    const feet = step(-Math.PI / 2 * Math.min(i / 15, 1))
    assert.ok(feet.every(foot => Number.isFinite(foot.y)))
    assert.ok(feet.every((foot, k) => foot.distanceTo(previous[k]) < 0.2))
    previous = feet
  }
  const aim = new THREE.Vector3(0, 0, -1).applyQuaternion(mount.getWorldQuaternion(new THREE.Quaternion()))
  assert.ok(Math.abs(Math.atan2(-aim.x, -aim.z) + Math.PI / 2) < 0.2)
  actor.dispose()
})

test('the mount reuses each gun and disposes only the per-athlete flashes', () => {
  const actor = createAthlete('a', createTagger)
  const mount = bone(actor, 'Tagger mount')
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
  for (const gun of mount.children) {
    const flash = gun.getObjectByName('pulseFlash')
    for (const child of flash.children) child.geometry.addEventListener('dispose', () => { geometries++ })
    flash.children[0].material.addEventListener('dispose', () => { materials++ })
  }
  actor.dispose()
  assert.equal(geometries, 8)
  assert.equal(materials, 4)
})
