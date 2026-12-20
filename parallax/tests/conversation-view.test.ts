import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { makePerson } from '../src/actorPeople'
import type { Soundscape } from '../src/audio'
import { conversationView } from '../src/conversation-view'
import { Encounters } from '../src/encounters'
import { places } from '../src/story'
import { World } from '../src/world'

describe('conversation framing', () => {
  it.each([
    [1440, 810, 482], [1440, 810, 542], [390, 844, 426], [320, 568, 185],
  ])('keeps the face and both shoulders above the panel at %i x %i, panel y=%i', (w, h, top) => {
    const world = new World()
    const actors = ['pilot', 'worker', 'archivist'] as const
    for (const [seed, role] of actors.entries()) {
      const { root, update } = makePerson(role, seed)
      root.position.set(-8, 2, 3)
      const player = { x: -8 + seed, y: 2, z: 3 - seed, yaw: -1.21, pitch: .79 }
      const before = { ...player }
      root.rotation.y = Math.atan2(player.x - root.position.x, player.z - root.position.z)
      update(.79, .4)
      root.updateMatrixWorld(true)
      const shot = conversationView(world, player, root, w / h, top / h)
      const camera = new PerspectiveCamera(shot.fov, w / h, .065, 850)
      camera.position.copy(shot.position)
      camera.rotation.set(shot.pitch, shot.yaw, 0, 'YXZ')
      camera.updateMatrixWorld()
      expect(player).toEqual(before)
      expect(camera.position.distanceTo(root.position)).toBeGreaterThan(2)

      const eyes = root.skeleton.bones.find(b => Math.abs(b.position.z - .102) < .0001)!
      const projected = eyes.getWorldPosition(new Vector3()).project(camera)
      expect(Math.abs(projected.x)).toBeLessThan(.1)
      const eyeLine = (1 - projected.y) * .5
      expect(eyeLine).toBeGreaterThan(Math.min(.28, top / h * .44))
      expect(eyeLine).toBeLessThan(Math.min(.33, top / h * .56))

      // Project the actual skinned crown and upper torso, including pilot headset and worker helmet.
      const point = new Vector3()
      let crown = h, shoulders = 0, width = 0
      for (let i = 0; i < root.geometry.attributes.position.count; i++) {
        root.getVertexPosition(i, point)
        if (point.y < 1.23) continue
        const y = (1 - point.applyMatrix4(root.matrixWorld).project(camera).y) * h * .5
        crown = Math.min(crown, y)
        shoulders = Math.max(shoulders, y)
        width = Math.max(width, Math.abs(point.x))
      }
      expect(crown).toBeGreaterThan(8)
      expect(shoulders).toBeLessThan(top - 6)
      expect(width).toBeLessThan(.95)
    }
  })

  it('keeps the camera on the speaker side of nearby walls', () => {
    const world = new World()
    world.solid(0, 1.4, 3, .1)
    const { root } = makePerson('pilot', 0)
    const shot = conversationView(world, { x: 0, y: 0, z: .05 }, root, 16 / 9, .59)
    expect(shot.position.z).toBeLessThan(1.35)
    expect(shot.position.z).toBeGreaterThan(.6)
  })

  it('clears a passer frozen between Neri and the lens only during the portrait', () => {
    const world = new World(), camera = new PerspectiveCamera()
    const cast = new Encounters(world, {} as Soundscape, () => {})
    const player = { x: 24, y: 0, z: -46 }
    const subject = cast.conversationSubject(player)!
    const shot = conversationView(world, player, subject, 16 / 9, .6)
    camera.position.copy(shot.position)
    // The archive promenade crosses Neri's position from west to east.
    const time = (8.4 - 11 * .726) * 10 / 1.3
    cast.tick(time, 0, player, camera, false)
    const passer = world.scene.children.find(child => child.position.distanceTo(new Vector3(24, 0, -46)) < .01)!
    expect(passer.visible).toBe(true)
    cast.tick(time, 0, player, camera, false, subject)
    expect(passer.visible).toBe(false)
    expect(subject.visible).toBe(true)
    cast.tick(time, 0, player, camera, false)
    expect(passer.visible).toBe(true)
  })

  it('frames the nearby person even off mission and leaves relay inspections alone', () => {
    const cast = new Encounters(new World(), {} as Soundscape, () => {})
    for (const key of ['pilot', 'market', 'archive'] as const) {
      const { x, y, z } = places[key]
      expect(cast.conversationSubject(places[key])?.position.toArray()).toEqual([x, y, z])
    }
    expect(cast.conversationSubject(places.garden)).toBeNull()
    expect(cast.conversationSubject(places.gate)).toBeNull()
    expect(cast.conversationSubject({ x: 0, y: 0, z: 27 })).toBeNull()
  })
})
