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

test('a braced operator bends the rear knee and sights on target through shoulder turns', () => {
  for (const [team, id] of [['a', 1], ['b', 5]]) {
    const actor = createAthlete(team, createTagger, id)
    const point = name => actor.group.getObjectByName(name).getWorldPosition(new THREE.Vector3())
    const mount = actor.group.getObjectByName('Tagger mount')
    for (const crouch of [false, true]) {
      pose(actor, { crouch, aim: true })
      assert.ok(point('Sleeve.R').z - point('Sleeve.L').z > .09)
      const straight = point('Thigh.R').lerp(point('Shoe.R'), .5)
      assert.ok(point('Shin.R').z < straight.z - .07)
      const eye = new THREE.Vector3(0, crouch ? 1.02 : 1.55, crouch ? -.17 : -.065)
      assert.ok(point('Helmet').distanceTo(eye) < .07)
      for (const pitch of [-.44, .37]) {
        pose(actor, { crouch, pitch, aim: true, speed: 4.2, forward: .8, strafe: .6 })
        const barrel = mount.getWorldDirection(new THREE.Vector3()).negate()
        const target = new THREE.Vector3(0, Math.sin(pitch), -Math.cos(pitch))
        assert.ok(barrel.angleTo(target) < .001)
      }
    }
    actor.dispose()
  }
})

test('boots stay planted across sprint, strafe, diagonal walk and crouch steps', () => {
  for (const [speed, forward, strafe] of [[5.8, 1, 0], [5.8, 0, 1], [3.2, .8, -.6], [2.35, -1, 0]]) {
    const actor = createAthlete('a', createTagger, 3)
    const boots = ['Shoe.L', 'Shoe.R'].map(name => actor.group.getObjectByName(name))
    const anchors = [null, null], contacts = [0, 0], swings = [0, 0]
    const yaw = .13, c = Math.cos(yaw), s = Math.sin(yaw)
    actor.group.rotation.y = yaw
    actor.group.position.set(0, 0, 28)
    let drift = 0
    for (let i = 0; i < 120; i++) {
      // The sideways case also holds each 30 Hz position for two frames.
      const advance = speed / 60 * (strafe === 1 ? 2 * (i % 2) : 1)
      actor.group.position.x += (c * strafe - s * forward) * advance
      actor.group.position.z -= (s * strafe + c * forward) * advance
      actor.update({ speed, forward, strafe, grounded: true, crouch: speed === 2.35 }, 1 / 60)
      if (i < 30) continue
      for (const [j, boot] of boots.entries()) {
        const sole = boot.localToWorld(new THREE.Vector3(0, -.091, -.054))
        if (sole.y > .003) {
          if (sole.y > .05) swings[j]++
          anchors[j] = null
        } else if (anchors[j]) {
          drift = Math.max(drift, anchors[j].distanceTo(sole))
          contacts[j]++
        } else anchors[j] = sole
      }
    }
    assert.ok(contacts.every(n => n > 9) && swings.every(n => n > 10))
    assert.ok(drift < .008, `boot slipped ${drift.toFixed(3)} m at ${speed} m/s`)
    actor.dispose()
  }
})

test('running carry stays close, both hands grip the tagger and a shot follows the sightline', () => {
  const actor = createAthlete('b', createTagger, 5)
  const mount = actor.group.getObjectByName('Tagger mount')
  const point = name => actor.group.getObjectByName(name).getWorldPosition(new THREE.Vector3())
  const run = { speed: 5.8, forward: 1, grounded: true, pitch: .12 }
  pose(actor, run)
  const carry = point('Tagger mount')
  assert.ok(carry.y < 1.27 && carry.z > -.4)
  for (const state of [run, { ...run, aim: true }, { ...run, fireAge: .03 }]) {
    pose(actor, state, 1)
    assert.ok(mount.worldToLocal(point('Glove.R')).distanceTo(new THREE.Vector3(.012, -.105, .12)) < .025)
    assert.ok(mount.worldToLocal(point('Glove.L')).distanceTo(new THREE.Vector3(-.019, -.075, -.2)) < .025)
    if (state !== run) {
      const barrel = mount.getWorldDirection(new THREE.Vector3()).negate()
      const target = new THREE.Vector3(0, Math.sin(run.pitch), -Math.cos(run.pitch))
      assert.ok(barrel.angleTo(target) < .001)
    }
  }
  actor.dispose()
})

test('a two-handed pistol stance extends the wrists, cups the grip and varies foot placement by runner', () => {
  const stances = []
  for (const id of [0, 1, 2]) {
    const actor = createAthlete('a', createTagger, id)
    const point = name => actor.group.getObjectByName(name).getWorldPosition(new THREE.Vector3())
    pose(actor, { gun: 'pulse', aim: true })
    const wrists = point('Glove.R').distanceTo(point('Glove.L'))
    const extension = point('Glove.R').distanceTo(point('Sleeve.R'))
    assert.ok(extension > .43 && extension < .59, `wrist reaches ${extension.toFixed(3)} m from the shoulder`)
    assert.ok(wrists > .055 && wrists < .085)
    assert.ok(point('Glove.L').y < point('Glove.R').y - .012)
    stances.push(point('Shoe.R').distanceTo(point('Shoe.L')))
    actor.dispose()
  }
  assert.ok(Math.max(...stances) - Math.min(...stances) > .045)
})

test('heel recovery rotates about the sole without separating from its floor shadow', () => {
  const actor = createAthlete('a', createTagger)
  const contact = actor.group.getObjectByName('Foot contact')
  const boot = actor.group.getObjectByName('Shoe.R')
  const positions = contact.geometry.attributes.position
  let gap = 0, tilt = 0
  for (let i = 0; i < 90; i++) {
    actor.group.rotation.y = i * .036
    actor.update({ speed: 5.8, forward: 1, grounded: true }, 1 / 60)
    const sole = boot.localToWorld(new THREE.Vector3(0, -.091, -.054))
    const shadow = new THREE.Vector3().fromBufferAttribute(positions, 4)
      .lerp(new THREE.Vector3().fromBufferAttribute(positions, 6), .5)
    contact.localToWorld(shadow)
    gap = Math.max(gap, Math.hypot(sole.x - shadow.x, sole.z - shadow.z))
    tilt = Math.max(tilt, -boot.rotation.x)
  }
  assert.ok(tilt > .45)
  assert.ok(gap < .02, `sole center missed the projected shadow by ${gap.toFixed(3)} m`)
  actor.dispose()
})

test('reload hand travels from the belt to the cell and returns while the trigger hand stays attached', () => {
  const actor = createAthlete('b', createTagger)
  const mount = actor.group.getObjectByName('Tagger mount')
  const palm = side => actor.group.getObjectByName('Glove.' + side)
  for (const progress of [.32, .72, 1]) {
    pose(actor, { reloadTime: 2, reload: (1 - progress) * 2 })
    const grip = mount.worldToLocal(palm('R').getWorldPosition(new THREE.Vector3()))
    assert.ok(grip.distanceTo(new THREE.Vector3(.012, -.105, .12)) < .001)
    const hand = palm('L')
    if (progress === .32) assert.ok(hand.position.y < .14 && hand.position.x < -.16)
    else {
      const socket = mount.worldToLocal(hand.getWorldPosition(new THREE.Vector3()))
      const target = progress === 1 ? new THREE.Vector3(-.019, -.075, -.2) : new THREE.Vector3(-.025, -.151, -.048)
      assert.ok(socket.distanceTo(target) < .01)
    }
  }
  actor.dispose()
})

test('running and sidestepping keep the helmet over the hit zone and limbs within reach', () => {
  const directions = [[1, 0], [0, 1], [0, -1], [-.6, .8], [-.6, -.8], [0, 1, true]]
  for (const [forward, strafe, crouch] of directions) {
    const actor = createAthlete('a', createTagger, 2)
    const helmet = actor.group.getObjectByName('Helmet')
    const boots = ['L', 'R'].map(side => actor.group.getObjectByName('Shoe.' + side))
    const limbs = actor.group.getObjectByName('Athlete').skeleton.bones.filter(
      bone => /^(Thigh|Shin|Sleeve|Forearm)\./.test(bone.name))
    let reach = 0, offset = 0, separation = Infinity
    for (let i = 0; i < 120; i++) {
      actor.update({ speed: crouch ? 2.35 : 5.8, forward, strafe, crouch, grounded: true, gun: 'vector',
        fireAge: i < 60 ? 1 : .03 }, 1 / 60)
      if (i < 30) continue
      const { x, z } = helmet.getWorldPosition(new THREE.Vector3())
      offset = Math.max(offset, Math.hypot(x, z + (crouch ? .17 : .065)))
      const [left, right] = boots.map(boot => boot.getWorldPosition(new THREE.Vector3()))
      const across = forward * (right.x - left.x) + strafe * (right.z - left.z)
      separation = Math.min(separation, Math.abs(across))
      for (const bone of limbs) reach = Math.max(reach, bone.scale.y)
    }
    assert.ok(offset < .14, `helmet drifted ${offset.toFixed(3)} m horizontally`)
    assert.ok(reach < 1.08, `a limb stretched to ${Math.round(reach * 100)}% of its length`)
    assert.ok(separation > .15, `left and right tracks closed to ${separation.toFixed(3)} m`)
    actor.dispose()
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
