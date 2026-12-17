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
    assert.ok(body.geometry.index.count / 3 < 8500)
    assert.ok(body.geometry.getAttribute('position').count < 9000)
    assert.equal(body.geometry.groups.length, 0)
    assert.equal(body.castShadow && body.receiveShadow, true)
    assert.equal(actor.group.children.filter(obj => obj.name === 'Foot contact').length, 1)
    const { position, uv, uv1, skinIndex } = body.geometry.attributes
    assert.equal(uv.count, position.count)
    assert.equal(uv1.count, position.count)
    assert.equal(new Set(Array.from({ length: uv1.count }, (_, i) => Math.floor(uv1.getX(i) * 4))).size, 4)
    const helmet = actor.group.getObjectByName('Helmet')
    const headSize = new THREE.Box3()
    const vertex = new THREE.Vector3()
    for (let i = 0; i < position.count; i++) {
      if (skinIndex.getX(i) === helmet.userData.paletteIndex) headSize.expandByPoint(vertex.fromBufferAttribute(position, i))
    }
    const { x: width, y: height } = headSize.getSize(vertex)
    assert.ok(width > 0.24 && width < 0.28)
    assert.ok(height > 0.29 && height < 0.32)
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

test('running transfers weight across planted feet without crossing ankles during a strafe', () => {
  const actor = createAthlete('a', createTagger)
  const left = actor.group.getObjectByName('Shoe.L')
  const right = actor.group.getObjectByName('Shoe.R')
  const hip = actor.group.getObjectByName('Pelvis')
  const l = new THREE.Vector3(), r = new THREE.Vector3()
  for (const [forward, strafe] of [[1, 0], [0, 1], [0, -1], [-1, 0], [0.707, 0.707]]) {
    let planted = 0, raised = 0, transfer = 0
    for (let i = 0; i < 36; i++) {
      pose(actor, { id: 'runner', speed: 5.8, forward, strafe }, 1)
      left.getWorldPosition(l)
      right.getWorldPosition(r)
      assert.ok(r.x - l.x > 0.18)
      assert.ok(Math.min(l.y, r.y) > 0.092)
      if (Math.abs(l.y - 0.093) < 0.001) planted++
      if (l.y > 0.22) raised++
      transfer = Math.max(transfer, Math.abs(hip.rotation.z))
    }
    assert.ok(planted > 2 && raised > 2 && transfer > 0.035)
  }
  actor.dispose()
})

test('storm swaps weathered surfaces and preserves the shared rig and dry map kit', () => {
  const actor = createAthlete('a', createTagger)
  const partner = createAthlete('a', createTagger)
  const body = actor.group.getObjectByName('Athlete')
  const other = partner.group.getObjectByName('Athlete')
  const dry = body.material, geometry = body.geometry, skeleton = body.skeleton
  pose(actor, { mapId: 'storm' }, 1)
  const wet = body.material
  assert.equal(wet.name, 'Rain shell')
  assert.equal(other.material, dry)
  assert.equal(body.skeleton, skeleton)
  assert.equal(body.geometry.index, geometry.index)
  for (const attribute of ['position', 'normal', 'skinIndex', 'skinWeight', 'uv', 'uv1']) {
    assert.equal(body.geometry.getAttribute(attribute), geometry.getAttribute(attribute))
  }
  assert.notEqual(body.geometry.attributes.color, geometry.attributes.color)
  assert.equal(wet.roughnessMap.channel, 1)
  assert.equal(wet.roughnessMap, wet.metalnessMap)
  assert.ok(wet.roughnessMap.image.data[1] < dry.roughnessMap.image.data[1])
  assert.ok(wet.normalScale.x > dry.normalScale.x)
  assert.notEqual(wet.normalMap, dry.normalMap)
  pose(partner, { mapId: 'storm' }, 1)
  assert.equal(other.material, wet)
  assert.equal(other.geometry, body.geometry)
  pose(actor, { mapId: 'ridge' }, 1)
  assert.equal(body.geometry, geometry)
  assert.equal(body.material, dry)
  assert.equal(other.material, wet)
  actor.dispose()
  partner.dispose()
})

test('the jacket bridges the belt and the pack moves under its shoulder anchors', () => {
  const actor = createAthlete('a', createTagger)
  const body = actor.group.getObjectByName('Athlete')
  const pack = actor.group.getObjectByName('Telemetry pack')
  const spine = actor.group.getObjectByName('Spine')
  const pelvis = actor.group.getObjectByName('Pelvis')
  assert.ok(pack?.parent === spine)
  const { position, skinIndex, skinWeight } = body.geometry.attributes
  let hem = 0, mixed = 0, atStrap = 1, atBase = 0
  for (let i = 0; i < position.count; i++) {
    const main = skinIndex.getX(i), y = position.getY(i), weight = skinWeight.getX(i)
    assert.ok(Math.abs(weight + skinWeight.getY(i) - 1) < 1e-6)
    if (main === spine.userData.paletteIndex && y > 0.07 && y < 0.14) {
      if (weight > 0 && weight < 1 && skinIndex.getY(i) === pelvis.userData.paletteIndex) mixed++
      hem = Math.max(hem, Math.abs(position.getX(i)))
    }
    if (main !== pack.userData.paletteIndex) continue
    assert.equal(skinIndex.getY(i), spine.userData.paletteIndex)
    if (y > 0.45) atStrap = Math.min(atStrap, weight)
    if (y < 0.24) atBase = Math.max(atBase, weight)
  }
  assert.ok(mixed > 24 && hem > 0.19)
  assert.ok(atStrap < 0.24 && atBase > 0.9)
  let bounce = 0
  for (let i = 0; i < 30; i++) {
    pose(actor, { speed: 5.7, id: 3, mapId: 'storm' }, 1)
    bounce = Math.max(bounce, pack.position.length())
  }
  assert.ok(bounce > 0.002 && bounce < 0.014)
  pose(actor, { speed: 0, crouch: true })
  assert.ok(pack.position.length() < 0.0001)
  actor.dispose()
})

const angleGap = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
function heading(node) {
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(node.getWorldQuaternion(new THREE.Quaternion()))
  return Math.atan2(-forward.x, -forward.z)
}

function turnRig() {
  const athlete = createAthlete('a', createTagger)
  const { group } = athlete
  const pelvis = group.getObjectByName('Pelvis')
  const feet = ['Shoe.L', 'Shoe.R'].map(name => group.getObjectByName(name))
  const mount = group.getObjectByName('Tagger mount')
  const helmet = group.getObjectByName('Helmet')
  let time = 0
  function step(yaw, state = {}, dt = 1 / 60) {
    time += dt
    group.rotation.y = yaw
    athlete.update({ gun: 'vector', id: 8, aim: true, grounded: true, yaw, time, ...state }, dt)
    group.updateMatrixWorld(true)
    return feet.map(foot => foot.getWorldPosition(new THREE.Vector3()))
  }
  return { step, pelvis, feet, mount, helmet, dispose: athlete.dispose }
}

test('stationary turns alternate pivot steps, plant the supporting shoe, and track aim immediately', () => {
  for (const sign of [-1, 1]) {
    const rig = turnRig()
    let previous = rig.step(0)
    const lifted = [false, false]
    let lag = 0, plantedFrames = 0
    for (let i = 1; i <= 70; i++) {
      const yaw = sign * Math.PI / 2 * Math.min(i / 15, 1)
      const feet = rig.step(yaw)
      lag = Math.max(lag, Math.abs(angleGap(heading(rig.pelvis), yaw)))
      for (const node of [rig.mount, rig.helmet]) assert.ok(Math.abs(angleGap(heading(node), yaw)) < 0.002)
      const planted = feet.map((v, k) => v.distanceTo(previous[k]) < 0.0001 && Math.abs(v.y - 0.093) < 0.0001)
      assert.ok(planted[0] || planted[1])
      for (let k = 0; k < 2; k++) {
        if (feet[k].y > 0.105) {
          lifted[k] = true
          assert.ok(planted[1 - k])
          plantedFrames++
        }
      }
      assert.ok(feet[0].distanceTo(feet[1]) > 0.21)
      previous = feet
    }
    assert.ok(lag > 0.22 && lag < 1.25)
    assert.ok(lifted.every(Boolean) && plantedFrames > 6)
    assert.ok(Math.abs(angleGap(heading(rig.pelvis), sign * Math.PI / 2)) < 0.003)
    for (const [i, foot] of rig.feet.entries()) {
      assert.ok(Math.abs(angleGap(heading(foot), sign * Math.PI / 2 + (i ? -0.16 : 0.16))) < 0.06)
    }
    rig.dispose()
  }
})

test('crossing the yaw seam keeps both planted feet and uses the short rotation', () => {
  const rig = turnRig()
  const start = rig.step(Math.PI - 0.036)
  const before = heading(rig.pelvis)
  for (let i = 0; i < 25; i++) {
    const feet = rig.step(-Math.PI + 0.038)
    assert.ok(feet.every((v, k) => v.distanceTo(start[k]) < 0.0001))
    assert.ok(Math.abs(angleGap(heading(rig.pelvis), before)) < 0.09)
  }
  assert.ok(Math.abs(angleGap(heading(rig.pelvis), -Math.PI + 0.038)) < 0.004)
  rig.dispose()
})

test('pivoting can blend into a crouch, run, leap, fall and a fresh spawn without stale yaw', () => {
  const rig = turnRig()
  rig.step(0.47)
  const first = rig.step(2.35)
  assert.ok(Math.abs(angleGap(heading(rig.pelvis), 0.47)) < 0.18)
  let previous = first
  for (let i = 0; i < 70; i++) {
    const yaw = Math.atan2(Math.sin(2.35 + 0.033 * i), Math.cos(2.35 + 0.033 * i))
    const feet = rig.step(yaw, { crouch: i < 17, speed: i < 8 ? 0 : 4, grounded: i < 33 || i > 45,
      vy: i < 40 ? 3 : -3, strafe: 0.4, forward: 0.9 })
    assert.ok(feet.every((v, k) => Number.isFinite(v.y) && v.distanceTo(previous[k]) < 0.26))
    previous = feet
  }
  for (let i = 0; i < 32; i++) rig.step(-1.25, { alive: false })
  const feet = rig.step(2.97)
  assert.ok(Math.abs(angleGap(heading(rig.pelvis), 2.97)) < 0.001)
  assert.ok(feet.every(v => Math.abs(v.y - 0.093) < 0.001))
  rig.dispose()
})

test('repeated full turns keep the shoes under the hips and settle promptly at different frame rates', () => {
  for (const fps of [24, 60, 120]) {
    const rig = turnRig()
    const dt = 1 / fps
    for (let i = 0; i <= fps * 1.75; i++) {
      const yaw = angleGap(Math.min(i * dt, 1) * 4 * Math.PI, 0)
      const feet = rig.step(yaw, { crouch: fps === 24 }, dt)
      const pelvisYaw = heading(rig.pelvis)
      assert.ok(feet[0].distanceTo(feet[1]) > 0.23)
      for (const [k, shoe] of rig.feet.entries()) {
        const error = angleGap(heading(shoe) + (k ? 0.16 : -0.16), pelvisYaw)
        assert.ok(Math.abs(error) < (i > fps * 1.65 ? 0.05 : 1.32))
      }
    }
    rig.dispose()
  }
})
