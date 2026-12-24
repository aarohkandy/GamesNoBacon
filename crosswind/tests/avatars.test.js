import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createAthlete, poses, retrying, standing } from '../client/avatars.js'
import './load-humans.js'
import { createTagger } from '../client/taggers.js'
import { eyeHeight } from '../shared/physics.js'

function pose(athlete, state, frames = 45) {
  for (let i = 0; i < frames; i++) athlete.update({ gun: 'vector', time: 0, id: 0, ...state }, 1 / 60)
  athlete.group.updateMatrixWorld(true)
}
// What is drawn: the body of the side he does not fight for waits in the scene, unseen.
const skins = athlete => {
  const list = []
  athlete.group.traverseVisible(node => { if (node instanceof THREE.SkinnedMesh) list.push(node) })
  return list
}
const all = athlete => {
  const list = []
  athlete.group.traverse(node => { if (node instanceof THREE.SkinnedMesh) list.push(node) })
  return list
}
// The first match is the near body, the one that acts.
const bones = { head: 'Bip01 Head', hand_l: 'Bip01 L Hand', hand_r: 'Bip01 R Hand', foot_l: 'Bip01 L Foot', foot_r: 'Bip01 R Foot', calf_l: 'Bip01 L Calf', calf_r: 'Bip01 R Calf' }
const bone = (athlete, name) => {
  let found
  athlete.group.traverseVisible(node => { if (!found && (node.userData.name ?? node.name) === (bones[name] ?? name)) found = node })
  return found
}
const where = (athlete, name) => bone(athlete, name).getWorldPosition(new THREE.Vector3())
function bounds(athlete, keep = () => true) {
  const box = new THREE.Box3(), vertex = new THREE.Vector3()
  for (const mesh of skins(athlete).filter(keep)) {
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
      // Near and far bodies together: only one of the two is drawn to the screen.
      assert.ok(mine.length >= 4 && mine.length <= 14, 'draw calls ' + mine.length)
      for (const [i, mesh] of mine.entries()) {
        assert.equal(mesh.geometry, theirs[i].geometry)
        assert.equal(mesh.material, theirs[i].material)
        assert.notEqual(mesh.skeleton, theirs[i].skeleton)
      }
      // Dyed cloth is part of the clothes, so it is there at any range: -2 the strikers', -3 the Company's.
      const dyed = new Set(mine.flatMap(mesh => mesh.name === 'worker-kit' ? [...mesh.geometry.getAttribute('lit').array].filter(v => v < -1.5) : []))
      assert.deepEqual([...dyed], [team === 'b' ? -3 : -2], 'no team colour')
      for (const crouch of [false, true]) {
        pose(actor, { id, crouch })
        const eye = eyeHeight({ crouch })
        const head = where(actor, 'head')
        assert.ok(head.y > eye - 0.13 && head.y < eye + 0.25, 'head bone ' + head.y)
        const lean = crouch ? 0.17 : 0.065
        assert.ok(Math.hypot(head.x, head.z + lean) < 0.19, 'head off the zone ' + [head.x, head.z])
        // A greatcoat hem pools under the cobbles when its owner crouches.
        const box = bounds(actor)
        assert.ok(box.min.y > -0.16 && box.min.y < 0.06, 'soles ' + box.min.y)
        assert.ok(box.max.y > eye + 0.1 && box.max.y < eye + 0.31, 'crown ' + box.max.y)
      }
      actor.dispose()
      twin.dispose()
    }
  }
})

test('a striker wears a flat cap and a bag, a watchman a long skirt and a lantern', () => {
  for (const id of [0, 1, 2, 3]) {
    for (const [team, pieces] of /** @type {const} */ ([['a', 2], ['b', 1]])) {
      const actor = createAthlete(team, createTagger)
      pose(actor, { id, range: 40 })
      const worn = skins(actor).filter(mesh => mesh.name.startsWith('worker-'))
      assert.equal(worn.length, pieces, team + id)
      assert.ok(worn.every(mesh => mesh.visible), 'not seen from afar')
      assert.equal(skins(actor).some(mesh => mesh.visible && ['knit', 'scarf'].includes(mesh.material.name) && team === 'a'), false)
      const head = where(actor, 'head'), box = new THREE.Box3(), vertex = new THREE.Vector3()
      for (const mesh of worn) {
        for (let i = 0; i < mesh.geometry.getAttribute('position').count; i++) {
          box.expandByPoint(mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld))
        }
      }
      // A striker's gear ends above the knee; the watch's coat comes down over it.
      assert.ok(box.min.y > (team === 'a' ? 0.6 : 0.15) && box.max.y < head.y + 0.3, team + id + ' off the body ' + [box.min.y, box.max.y])
      if (team === 'b') assert.ok(box.min.y < 0.42, 'the coat stops short at ' + box.min.y)
      const capped = () => skins(actor).some(mesh => mesh.visible && (mesh.name === 'worker-cap' || mesh.material.name === 'cap'))
      pose(actor, { id, alive: false }, 1)
      assert.ok(capped(), 'he fell bare-headed')
      pose(actor, { id, alive: false, bared: true }, 1)
      assert.ok(!capped(), 'shot off, and still on him')
      actor.dispose()
    }
  }
})

test('one real light goes to the nearest watchman in sight, and glass and brass are marked to shine', () => {
  const scene = new THREE.Scene(), squad = new THREE.Group(), camera = new THREE.PerspectiveCamera()
  scene.add(squad)
  const men = ['a', 'b', 'b'].map(team => createAthlete(team, createTagger))
  const places = [[0, -4], [3, -6], [1, -20]]
  men.forEach((man, i) => {
    man.group.position.set(places[i][0], 0, places[i][1])
    squad.add(man.group)
    man.update({ id: 'p' + i, gun: 'vector', yaw: 0, alive: true, mapId: 'storm' }, 1 / 60)
  })
  const lights = () => scene.children.filter(child => child.isPointLight)
  const draw = () => { scene.updateMatrixWorld(true); scene.onBeforeRender(null, scene, camera, null) }
  assert.equal(lights().length, 1, 'one light for all of them')
  draw()
  const [light] = lights()
  assert.ok(light.intensity > 0 && light.position.distanceTo(men[1].group.position.clone().setY(0.8)) < 1, 'by the nearer watchman, not the striker nearer still: ' + light.position.toArray())
  let worn
  men[1].group.traverseVisible(node => { if (node.name === 'worker-kit') worn = node })
  const kit = worn.geometry.getAttribute('lit')
  const some = axis => Array.from({ length: kit.count }, (_, i) => kit.getComponent(i, axis)).filter(v => v > 0.1).length
  // the glass burns and the brass shines; what the flame throws on the coat is real light (lamp-grid.js)
  assert.ok(some(0) > 10 && some(2) > 50 && !some(1), ['glass, brass and no painted glow', some(0), some(1), some(2)].join(' '))
  for (const man of men) man.group.visible = false
  draw()
  assert.equal(light.intensity, 0, 'no man in sight, no light')
  for (const man of men) man.dispose()
})

test('clothes, armband and body follow the side, not the spawn letter', () => {
  const names = athlete => skins(athlete).filter(mesh => mesh.visible && mesh.parent.visible).map(mesh => mesh.name)
  const shown = athlete => {
    const roots = athlete.group.children.filter(child => child.visible && child.type === 'Group' && child.name !== 'Tagger mount')
    return [...new Set(roots.map(root => root.name.split('_')[0]))]
  }
  // A hold night: the striker spawns as team b.
  const holder = createAthlete('b', createTagger, 'Strikers')
  pose(holder, { id: 1 })
  assert.deepEqual(shown(holder), ['striker'])
  assert.ok(names(holder).includes('worker-kit'))
  // The game may only say so once the match is on: nothing new is built then.
  const late = createAthlete('b', createTagger)
  pose(late, { id: 1 })
  assert.deepEqual(shown(late), ['company'])
  const built = all(late)
  pose(late, { id: 1, side: 'strikers' })
  assert.deepEqual(shown(late), ['striker'])
  assert.deepEqual(all(late), built)
  holder.dispose()
  late.dispose()
})

test('a model file that fails is fetched again, and one that keeps failing is an error', async () => {
  let calls = 0
  const flaky = fails => async () => {
    if (++calls <= fails) throw new TypeError('connection reset')
    return new Response('glb')
  }
  const once = retrying(flaky(2), '/people/', 0)
  assert.equal(await (await once('/people/people/striker_1_near.glb')).text(), 'glb')
  assert.equal(calls, 3)
  calls = 0
  await assert.rejects(retrying(flaky(99), '/people/', 0)('/people/people/striker_1_near.glb'), /striker_1_near\.glb did not load/)
  assert.equal(calls, 4)
  calls = 0
  await assert.rejects(retrying(async () => new Response('', { status: 404 }), '/people/', 0)('/people/cast.json'), /answered 404/)
})

test('a standing figure takes each pose, hands where asked, and holds it wherever it is put', () => {
  for (const pose of poses) {
    for (const side of ['company', 'strikers']) {
      const figure = standing(side, pose, { variant: 1 })
      figure.group.position.set(3, 10, -4)
      figure.group.rotation.y = 1.2
      for (let i = 0; i < 20; i++) figure.update(0.05)
      figure.group.updateMatrixWorld(true)
      const local = name => figure.group.worldToLocal(where(figure, name))
      const head = local('head'), right = local('hand_r'), left = local('hand_l'), foot = local('foot_l')
      assert.ok(head.y > 1.25 && head.y < 1.65, pose + ' head ' + head.y)
      assert.ok(Math.abs(foot.y - 0.1) < 0.12, pose + ' foot ' + foot.y)
      if (pose === 'parapet' || pose === 'lean') {
        for (const hand of [right, left]) assert.ok(hand.z < -0.2 && Math.abs(hand.y - 1.05) < 0.14, pose + ' hand ' + hand.toArray())
      }
      if (pose === 'beam') assert.ok(right.y > 1.45, 'no hand to the eyes ' + right.toArray())
      figure.dispose()
    }
  }
})

test('a man going home walks with the gun hanging from his hand', () => {
  const actor = createAthlete('b', createTagger)
  const state = { id: 'p2', gun: 'vector', yaw: 0, alive: true }
  for (let i = 0; i < 60; i++) actor.update(state, 1 / 60)
  const mount = actor.group.getObjectByName('Tagger mount'), head = () => where(actor, 'head').y
  const barrel = () => new THREE.Vector3(0, 0, -1).applyQuaternion(mount.quaternion).y
  const up = head()
  assert.ok(Math.abs(barrel()) < 0.5, 'aiming, the gun is level')
  for (let i = 0; i < 90; i++) actor.update({ ...state, action: 'Going home', speed: 1.4, vz: -1.4 }, 1 / 60)
  assert.ok(barrel() < -0.85, 'muzzle down, ' + barrel())
  assert.ok(mount.position.y > 0.45 && mount.position.y < 1.1, 'at his side, ' + mount.position.y)
  assert.ok(head() < up + 0.02, 'head not raised')
  for (let i = 0; i < 60; i++) actor.update(state, 1 / 60)
  assert.ok(Math.abs(barrel()) < 0.5, 'and level again')
  actor.dispose()
})

test('a man planting goes down on one knee, both hands low in front of him, and gets up again', () => {
  for (const team of ['a', 'b']) {
    const actor = createAthlete(team, createTagger)
    const state = { id: 'p3', gun: 'vector', yaw: 0, alive: true }
    for (let i = 0; i < 30; i++) actor.update(state, 1 / 60)
    actor.group.updateMatrixWorld(true)
    const at = name => where(actor, name), standing = at('head').y
    for (let i = 0; i < 90; i++) actor.update({ ...state, interact: 0.5 }, 1 / 60)
    actor.group.updateMatrixWorld(true)
    assert.ok(Math.min(at('calf_l').y, at('calf_r').y) < 0.22, 'a knee on the ground, ' + at('calf_r').y)
    assert.ok(at('head').y < standing - 0.4, 'head down, ' + at('head').y)
    for (const hand of ['hand_l', 'hand_r']) assert.ok(at(hand).y < 0.68 && at(hand).z < -0.25, hand + ' at the work, ' + at(hand).toArray())
    for (let i = 0; i < 90; i++) actor.update(state, 1 / 60)
    actor.group.updateMatrixWorld(true)
    assert.ok(at('head').y > standing - 0.08, 'up again, ' + at('head').y)
    actor.dispose()
  }
})

test('a new round stands the same body up again and builds nothing', () => {
  const actor = createAthlete('a', createTagger)
  pose(actor, { id: 1 })
  const built = all(actor), head = where(actor, 'head'), foot = where(actor, 'foot_l')
  for (let round = 0; round < 3; round++) {
    pose(actor, { id: 1, alive: false }, 150)
    assert.ok(where(actor, 'head').y < 0.6, 'did not fall')
    pose(actor, { id: 1, alive: true })
    assert.deepEqual(all(actor), built)
    assert.ok(where(actor, 'head').distanceTo(head) < 0.12, 'head ' + where(actor, 'head').toArray())
    assert.ok(where(actor, 'foot_l').distanceTo(foot) < 0.12, 'foot ' + where(actor, 'foot_l').toArray())
  }
  actor.dispose()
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
    // The coat's skirt may dip under the road, which hides it; the man may not.
    const fallen = bounds(actor, mesh => mesh.name !== 'worker-kit')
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
