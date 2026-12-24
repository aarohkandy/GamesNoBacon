import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { createAvatar } from '../client/models.js'
import { eyeHeight, traceShot } from '../shared/physics.js'

function player(team, z) {
  return { x: 0, y: 0, z, team, alive: true, yaw: 0, pitch: 0, crouch: false }
}

test('only a teammate occupying the active camera volume is suppressed', () => {
  const camera = new PerspectiveCamera(65, 16 / 9, 0.05, 400)
  camera.position.set(0, 1.55, -29)
  const actor = createAvatar('b')
  const feet = actor.group.position
  feet.set(0, 0, -29)
  assert.equal(actor.clipsCamera(camera, 'b', 1.55), true)
  // The very same player must remain visible when spectating another team.
  assert.equal(actor.clipsCamera(camera, 'a', 1.55), false)
  feet.set(0.25, 0, -28.72)
  assert.equal(actor.clipsCamera(camera, 'b', 1.55), true)
  // Within 1.2 m he would fill the screen.
  feet.set(0, 0, -27.85)
  assert.equal(actor.clipsCamera(camera, 'b', 1.55), true)
  feet.set(0, 0, -27.75)
  assert.equal(actor.clipsCamera(camera, 'b', 1.55), false)
  feet.set(0.9, 0, -28.15)
  assert.equal(actor.clipsCamera(camera, 'b', 1.55), false)
  actor.dispose()
})

test('a camera above crouched or below elevated teammates keeps them visible', () => {
  const actor = createAvatar('a')
  const camera = new PerspectiveCamera(65, 16 / 9, 0.05, 400)
  camera.position.set(0, 1.55, 0)
  assert.equal(actor.clipsCamera(camera, 'a', 1.02), false)
  camera.position.y = 1.02
  assert.equal(actor.clipsCamera(camera, 'a', 1.02), true)
  assert.equal(actor.clipsCamera(camera, 'a', 1.55), true)
  actor.group.position.y = 1.8
  assert.equal(actor.clipsCamera(camera, 'a', 1.55), false)
  actor.dispose()
})

test('render overlap cannot move a player or change body hit selection', () => {
  const viewer = player('a', 29), ally = player('a', 28.83), opponent = player('b', 27)
  const players = [viewer, ally, opponent]
  const camera = new PerspectiveCamera(65, 16 / 9, 0.05, 400)
  camera.position.set(viewer.x, eyeHeight(viewer), viewer.z)
  const before = structuredClone(players)
  const hit = traceShot(viewer, players, 0, -0.18)
  assert.equal(hit.hit, opponent)
  assert.equal(hit.head, false)
  const actor = createAvatar(ally.team)
  actor.group.position.set(ally.x, ally.y, ally.z)
  assert.equal(actor.clipsCamera(camera, viewer.team, eyeHeight(ally)), true)
  assert.deepEqual(actor.group.position.toArray(), [ally.x, ally.y, ally.z])
  assert.deepEqual(players, before)
  assert.deepEqual(traceShot(viewer, players, 0, -0.18), hit)
  actor.dispose()
})
