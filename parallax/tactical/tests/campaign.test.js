import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { clearPath } from '../shared/physics.js'
import { createCampaign, routeLegs, loadSave, writeSave, freshSave, SAVE_KEY } from '../client/campaign.js'
import { createCrew } from '../client/crew.js'
import { createMouseSource } from '../client/mouse-light.js'
import { PLACES } from '../client/places.js'
import { idleHand } from '../client/light-events.js'

const store = () => {
  const items = new Map()
  return { getItem: k => items.get(k) ?? null, setItem: (k, v) => items.set(k, String(v)) }
}

test('every walk follows a route that passes clearPath', () => {
  for (const place of PLACES) {
    let from = place.spawn
    routeLegs(place).forEach((leg, i) => {
      assert.ok(leg.length, `${place.id} stop ${i}: no route`)
      for (const to of leg) {
        assert.ok(clearPath(from.x, from.z, to.x, to.z, .38), `${place.id} stop ${i}: blocked ${from.x},${from.z} -> ${to.x},${to.z}`)
        from = to
      }
    })
  }
})

// Aims at the nearest crew member and bursts hard; gives light to anyone huddled.
function autoplayer(campaign, crew) {
  let next = 0
  return (dt, now) => {
    const events = [], run = campaign()
    const light = { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0 }
    const pose = run?.pose
    if (pose && now >= next) {
      const aimAt = m => ({
        yaw: Math.atan2(Math.sin(pose.yaw - Math.atan2(pose.x - m.x, pose.z - m.z)), Math.cos(pose.yaw - Math.atan2(pose.x - m.x, pose.z - m.z))),
        pitch: Math.atan2(1 - pose.y, Math.hypot(m.x - pose.x, m.z - pose.z))
      })
      const all = crew.members().filter(m => m.state !== 'stopped' && m.state !== 'hidden' && m.state !== 'lit')
      const foes = all.filter(m => m.kind !== 'frightened')
      if (foes.length) {
        for (const m of foes) events.push({ type: 'burst', hand: 'both', tier: 'big', charge: 1, aim: aimAt(m), t: now })
        next = now + 500
      } else for (const m of all) events.push({ type: 'give', hand: 'right', open: 1, aim: aimAt(m), t: now })
    }
    return { events, light }
  }
}

function play(storage, { stopAfter = Infinity } = {}) {
  const scene = new THREE.Scene(), crew = createCrew(scene)
  let campaign, view, reloads = 0, reload = true, finished = false, now = 0
  const seen = [], lines = []
  const bot = autoplayer(() => view, crew)
  const source = { update: bot }
  const boot = () => createCampaign({
    places: PLACES, storage, source, crew, flash: { burst: () => true }, say: line => lines.push(line),
    onReload: () => { reloads++; reload = true }, onDone: () => { finished = true }
  })
  for (let i = 0; i < 60 * 60 * 30 && !finished; i++) {
    // The other map needs a new page: build the run again from what was saved.
    if (reload) {
      reload = false
      routeLegs(PLACES[loadSave(storage).place]) // puts the arena on the new map, as the page load does
      campaign = boot()
    }
    const dt = 1 / 20
    now += dt * 1000
    view = campaign.update(dt, now)
    const state = campaign.state
    if (state && !seen.includes(state.id)) seen.push(state.id)
    if (loadSave(storage).place >= stopAfter) break
  }
  return { seen, lines, reloads, finished, seconds: now / 1000 }
}

test('a scripted autoplayer finishes all nine places', t => {
  const storage = store()
  const result = play(storage)
  t.diagnostic(`places ${result.seen.length}, ${Math.round(result.seconds / 60)} minutes of play, ${result.reloads} map reload`)
  assert.ok(result.finished, 'stuck after ' + result.seen.join(', '))
  assert.equal(loadSave(storage).place, PLACES.length)
  assert.deepEqual(result.seen, PLACES.map(p => p.id))
})

test('reload keeps the place', () => {
  routeLegs(PLACES[0])
  const storage = store()
  play(storage, { stopAfter: 2 })
  assert.equal(loadSave(storage).place, 2)
  const scene = new THREE.Scene()
  const again = createCampaign({
    places: PLACES, storage, crew: createCrew(scene), flash: {},
    source: { update: () => ({ events: [], light: { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0 } }) }
  })
  assert.equal(again.state.id, PLACES[2].id)
  storage.setItem(SAVE_KEY, '{broken')
  assert.equal(loadSave(storage).place, 0)
  writeSave(storage, { ...freshSave(), place: 4 })
  assert.equal(loadSave(storage).place, 4)
})

test('three hits restart the stop, and a lost hand freezes a camera fight', () => {
  routeLegs(PLACES[0])
  let hits = 0, lostMs = 0, updates = 0
  const crew = {
    spawn() {}, burst() {}, reset() {}, alive: () => 1,
    update: () => { updates++; return hits-- > 0 ? [{ type: 'hit' }] : [] }
  }
  const storage = store()
  writeSave(storage, { ...freshSave(), seenIntro: true })
  const run = createCampaign({
    places: PLACES, storage, crew, flash: {}, camera: true,
    source: { update: () => ({ events: [], light: { left: idleHand(), right: idleHand(), lean: 0, lostMs } }) }
  })
  const step = seconds => { let view; for (let i = 0; i < seconds * 20; i++) view = run.update(.05, i * 50); return view }
  step(20)
  assert.equal(run.state.phase, 'fight')
  hits = 3
  step(2)
  assert.equal(run.state.restarts, 1)
  assert.equal(run.state.hits, 0)
  lostMs = 900
  const before = updates
  assert.equal(step(1).waiting, true)
  assert.equal(updates, before)
})

test('the mouse speaks the camera events', () => {
  let clock = 0
  const target = new EventTarget()
  const mouse = createMouseSource({ target, size: () => ({ w: 1600, h: 900 }), now: () => clock })
  const send = (type, data = {}) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), data))
  const step = ms => { clock += ms; return mouse.update(ms / 1000, clock) }
  send('mousemove', { clientX: 800, clientY: 450 })
  send('mousedown', { button: 0, clientX: 800, clientY: 450 })
  let frame = step(900)
  assert.equal(frame.events[0].type, 'close')
  assert.ok(frame.light.right.charge > .89 && frame.light.right.open === 0)
  send('mouseup', { button: 0 })
  frame = step(16)
  assert.deepEqual([frame.events[0].type, frame.events[0].tier], ['burst', 'lance'])
  assert.ok(Math.abs(frame.events[0].aim.yaw) < 1e-6 && Math.abs(frame.events[0].aim.pitch) < 1e-6)
  // both fists
  send('mousedown', { button: 0, clientX: 800, clientY: 450 })
  send('keydown', { code: 'Space' })
  step(16)
  assert.equal(step(900).light.left.joined, true)
  send('mouseup', { button: 0 })
  send('keyup', { code: 'Space' })
  frame = step(16)
  assert.deepEqual(frame.events.map(e => e.type + ':' + e.tier), ['burst:big'])
  // right button shields; shift + release gives
  send('mousedown', { button: 2, clientX: 800, clientY: 450 })
  frame = step(16)
  assert.deepEqual(frame.events.map(e => e.type), ['close', 'shield'])
  assert.equal(frame.light.left.shield, true)
  send('mouseup', { button: 2 })
  step(16)
  send('mousedown', { button: 0, clientX: 800, clientY: 450 })
  step(400)
  send('mouseup', { button: 0, shiftKey: true })
  let open = 0, bursts = 0
  for (let i = 0; i < 90; i++) for (const e of step(16).events) {
    if (e.type === 'give') open = e.open
    if (e.type === 'burst') bursts++
  }
  assert.deepEqual([open, bursts], [1, 0])
  mouse.dispose()
})
