import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { clearPath } from '../shared/physics.js'
import { createCampaign, routeLegs, loadSave, writeSave, freshSave, SAVE_KEY } from '../client/campaign.js'
import { createCrew, CREW } from '../client/crew.js'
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

// Plays with a mouse and keyboard only: reads where people stand, points, holds, releases.
// It takes .6 s to notice anything, so a stall a person would hit, it hits too.
function player(campaign, crew, lines, { osei = 'give', hands = 'wide' } = {}) {
  let clock = 0, wait = 0, plan = [], seenFor = 0, shieldUntil = 0, read = 0
  const target = new EventTarget()
  const mouse = createMouseSource({ target, size: () => ({ w: 1600, h: 900 }), now: () => clock })
  const send = (type, data = {}) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), data))
  const HALF = Math.tan(36 * Math.PI / 180), wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
  function screen(pose, at, height) {
    const yaw = wrap(pose.yaw - Math.atan2(pose.x - at.x, pose.z - at.z))
    const pitch = Math.atan2(height - pose.y, Math.hypot(at.x - pose.x, at.z - pose.z)) - (pose.pitch || 0)
    // The pointer cannot leave the window: what is off screen cannot be hit.
    const clamp = (v, max) => Math.max(0, Math.min(max, v))
    return {
      clientX: clamp((Math.tan(Math.max(-1.3, Math.min(1.3, yaw))) / (HALF * 16 / 9) + 1) * 800, 1600),
      clientY: clamp((1 - Math.tan(pitch) / (HALF * Math.cos(yaw))) * 450, 900)
    }
  }
  const then = (seconds, fn) => plan.push([clock + seconds * 1000, fn])
  // Hold for `seconds`, release; aim follows the target while held.
  function shoot(aim, seconds, { big = false, give = false } = {}) {
    send('mousemove', aim())
    send('mousedown', { button: 0, ...aim() })
    if (big) send('keydown', { code: 'Space' })
    then(seconds, () => {
      send('mousemove', aim())
      send('mouseup', { button: 0, shiftKey: give })
      if (big) send('keyup', { code: 'Space' })
    })
    wait = clock + (seconds + (give ? 1.6 : .45)) * 1000
  }
  function update(dt, now) {
    clock = now
    for (const step of plan.filter(s => s[0] <= clock)) { plan.splice(plan.indexOf(step), 1); step[1]() }
    const run = campaign(), state = run?.state
    for (; read < lines.length; read++) if (/palm/i.test(lines[read].text)) shieldUntil = clock + 9000
    if (state && clock >= wait) {
      const pose = state.pose
      if (state.phase.startsWith('lamp')) {
        if (state.phase === 'lamp-open') {
          send('keydown', { code: hands === 'narrow' ? 'KeyD' : 'KeyA' })
          send('mouseup', { button: 0, shiftKey: true })
          send('keyup', { code: 'Space' })
          wait = clock + 2000
          then(1.5, () => send('keyup', { code: hands === 'narrow' ? 'KeyD' : 'KeyA' }))
        } else if (state.phase === 'lamp-join') {
          send('mousedown', { button: 0, clientX: 800, clientY: 450 })
          send('keydown', { code: 'Space' })
          wait = clock + 500
        }
      } else if (state.phase === 'deed') {
        const d = state.deed, aim = () => screen(pose, d, .5)
        if (d.done >= 1) wait = clock + 500
        else if (d.verb === 'big') shoot(aim, 1.2, { big: true })
        else if (d.verb === 'give') shoot(aim, .3, { give: true })
        else if (d.verb === 'shield') {
          send('mousemove', aim())
          send('mousedown', { button: 2, ...aim() })
          then(3.6, () => send('mouseup', { button: 2 }))
          wait = clock + 4000
        } else shoot(aim, d.verb === 'hold' ? 3 : .3)
      } else if (state.phase === 'choice') {
        if (osei === 'give') shoot(() => screen(pose, state.choosing, 1.2), .3, { give: true })
      } else if (shieldUntil > clock && crew.alive() > 0) {
        send('mousedown', { button: 2, clientX: 800, clientY: 450 })
        then(2.5, () => send('mouseup', { button: 2 }))
        wait = clock + 2600
        shieldUntil = 0
      } else {
        const up = crew.members().filter(m => m.state !== 'stopped' && m.state !== 'hidden' && m.state !== 'lit')
        const foes = up.filter(m => m.kind !== 'frightened' && Math.hypot(m.x - pose.x, m.z - pose.z) < 24)
        const foe = foes.sort((a, b) => Math.hypot(a.x - pose.x, a.z - pose.z) - Math.hypot(b.x - pose.x, b.z - pose.z))[0]
        const kind = foe || up.find(m => m.kind === 'frightened')
        seenFor = kind ? seenFor + dt : 0
        if (kind && seenFor > .6) {
          const aim = () => screen(pose, kind, kind.look === 'child' ? .7 : 1.2)
          const need = CREW[kind.kind].needs
          if (kind.kind === 'frightened') shoot(aim, .3, { give: true })
          else if (need === 'big') shoot(aim, 1, { big: true })
          else shoot(aim, need === 'lance' ? 1 : .3)
        } else if (!kind && (state.phase === 'intro' || state.phase === 'walk')) {
          // Nothing to do: play with the light, as anyone would.
          shoot(() => ({ clientX: 800, clientY: 450 }), 1.2)
          wait += 3000
        }
      }
    }
    return mouse.update(dt, now)
  }
  return { update, mouse, dispose: () => mouse.dispose() }
}

function play(storage, { stopAfter = Infinity, osei, hands } = {}) {
  const scene = new THREE.Scene(), crew = createCrew(scene)
  let campaign, bot, reloads = 0, reload = true, finished = false, now = 0, since = 0, last = ''
  const seen = [], lines = [], stalls = [], restarts = {}
  const boot = () => {
    bot = player(() => campaign, crew, lines, { osei, hands })
    const source = { update: bot.update, fill: hand => bot.mouse.fill(hand) }
    return createCampaign({
      places: PLACES, storage, source, crew, scene, flash: { burst: () => true }, say: line => lines.push(line),
      onReload: () => { reload = true; reloads++ }, onDone: () => { finished = true }
    })
  }
  for (let i = 0; i < 60 * 60 * 30 && !finished; i++) {
    // The other map needs a new page: build the run again from what was saved.
    if (reload) {
      reload = false
      routeLegs(PLACES[Math.min(8, loadSave(storage).place)]) // puts the arena on the new map, as the page load does
      campaign?.dispose()
      bot?.dispose()
      campaign = boot()
    }
    const dt = 1 / 20
    now += dt * 1000
    campaign.update(dt, now)
    const state = campaign.state
    if (!seen.includes(state.id)) seen.push(state.id)
    const key = state.id + ' stop ' + (state.stop + 1) + ' ' + state.phase
    if (key !== last) { last = key; since = now }
    if (state.restarts) restarts[state.id + ' ' + (state.stop + 1)] = state.restarts
    // Ninety seconds in one step (the lesson: four minutes) is a stall a player would quit on.
    if (now - since > (state.phase === 'intro' ? 240000 : 90000)) {
      stalls.push(key + ' ' + crew.members().map(m => `${m.kind}:${m.state}@${m.x.toFixed(1)},${m.z.toFixed(1)}`).join(' ') + ` eye ${state.pose.x.toFixed(1)},${state.pose.z.toFixed(1)}`)
      break
    }
    if (loadSave(storage).place >= stopAfter) break
  }
  return { seen, lines, stalls, restarts, reloads, finished, seconds: now / 1000 }
}

test('a mouse player finishes the lesson, nine places and the great lamp', t => {
  const storage = store()
  const result = play(storage)
  t.diagnostic(`${Math.round(result.seconds / 60)} minutes of play, restarts ${JSON.stringify(result.restarts)}`)
  assert.deepEqual(result.stalls, [])
  assert.ok(result.finished, 'stopped after ' + result.seen.join(', '))
  assert.deepEqual(result.seen, [...PLACES.map(p => p.id), 'great-lamp'])
  const save = loadSave(storage)
  assert.equal(save.place, PLACES.length + 1)
  assert.equal(save.ending, 'wide')
  assert.equal(save.osei, 'give')
  assert.ok(save.windows.every(bits => bits > 0), JSON.stringify(save.windows))
})

test('walking past Osei, hands together: the other ending', () => {
  routeLegs(PLACES[5])
  const storage = store()
  writeSave(storage, { ...freshSave(), place: 5, seenIntro: true })
  const result = play(storage, { osei: 'pass', hands: 'narrow' })
  assert.deepEqual(result.stalls, [])
  const save = loadSave(storage)
  assert.deepEqual([save.osei, save.ending], ['pass', 'narrow'])
  assert.ok(result.lines.some(l => /waited for dawn/.test(l.text)))
})

test('reload keeps the place', () => {
  routeLegs(PLACES[0])
  const storage = store()
  play(storage, { stopAfter: 2 })
  assert.equal(loadSave(storage).place, 2)
  const scene = new THREE.Scene()
  const again = createCampaign({
    places: PLACES, storage, crew: createCrew(scene), scene, flash: {},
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
