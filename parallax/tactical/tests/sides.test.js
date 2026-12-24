// Port Meridian, two sides (plays/sides.js): a hand that does everything right, half a second late as a person is,
// keeps all three lanterns; no hand keeps none. Mouse rules and camera rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createCampaign, routeLegs, writeSave, freshSave } from '../client/campaign.js'
import { createCrew } from '../client/crew.js'
import { createMouseSource } from '../client/mouse-light.js'
import { PLACES } from '../client/places.js'
import { drivers, hands } from './plays/drive.js'
import { GANGWAY } from '../client/places-art/port-meridian.js'

const LATE = .5, DT = 1 / 30, HALF = Math.tan(36 * Math.PI / 180)

function night(camera, playingAtAll) {
  const items = new Map(), storage = { getItem: k => items.get(k) ?? null, setItem: (k, v) => items.set(k, String(v)) }
  writeSave(storage, { ...freshSave(), place: PLACES.findIndex(p => p.id === 'port-meridian'), seenIntro: true })
  routeLegs(PLACES.at(-1)) // Port Meridian is on the second map
  const scene = new THREE.Scene(), crew = createCrew(scene), target = new EventTarget()
  let now = 0
  const mouse = createMouseSource({ target, size: () => ({ w: 1600, h: 900 }), now: () => now })
  const drive = hands({
    send: (type, data = {}) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), data)),
    screen(pose, at) {
      const yaw = Math.atan2(Math.sin(pose.yaw - Math.atan2(pose.x - at.x, pose.z - at.z)), Math.cos(pose.yaw - Math.atan2(pose.x - at.x, pose.z - at.z)))
      const pitch = Math.atan2((at.y ?? 1.2) - pose.y, Math.hypot(at.x - pose.x, at.z - pose.z)) - (pose.pitch || 0)
      return { clientX: (Math.tan(yaw) / (HALF * 16 / 9) + 1) * 800, clientY: (1 - Math.tan(pitch) / (HALF * Math.cos(yaw))) * 450 }
    }
  })
  // What the screen asks reaches the hand LATE seconds later.
  const asked = []
  let campaign, playing = null
  const source = {
    update(dt, t) {
      now = t
      const state = campaign?.state
      if (state?.phase === 'play' && playingAtAll) {
        asked.push(drivers[state.play].drive({ ...state, crew, dt, now }))
        drive(asked.length > LATE / DT ? asked.shift() : null, state.pose)
      }
      return mouse.update(dt, t)
    },
    fill: h => mouse.fill(h), join: on => mouse.join(on)
  }
  campaign = createCampaign({ places: PLACES, storage, source, crew, scene, camera, flash: { burst: () => true }, say() {}, note() {}, onReload: place => routeLegs(place), onDone() {} })
  for (let i = 0; i < 200 / DT; i++) {
    campaign.update(DT, i * DT * 1000)
    if (campaign.state.phase === 'play') playing = campaign.state.playing
    else if (playing) break
  }
  assert.ok(playing, 'the situation was never reached')
  return playing.lanterns.filter(l => !l.out).length
}

for (const camera of [false, true]) {
  test(`two sides, ${camera ? 'camera' : 'mouse'} rules: a late right hand keeps all three lanterns`, { skip: GANGWAY }, () => assert.equal(night(camera, true), 3))
  test(`two sides, ${camera ? 'camera' : 'mouse'} rules: no hand keeps none`, { skip: GANGWAY }, () => assert.equal(night(camera, false), 0))
}
