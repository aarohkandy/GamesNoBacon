import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { clearPath } from '../shared/physics.js'
import { createCampaign, routeLegs, vantage, loadSave, writeSave, freshSave, SAVE_KEY } from '../client/campaign.js'
import { createCrew, CREW } from '../client/crew.js'
import { createMouseSource } from '../client/mouse-light.js'
import { PLACES } from '../client/places.js'
import { idleHand } from '../client/light-events.js'
import { keepsDeed } from '../client/plays/index.js'
import { drivers, hands as holding } from './plays/drive.js'

const store = () => {
  const items = new Map()
  return { getItem: k => items.get(k) ?? null, setItem: (k, v) => items.set(k, String(v)) }
}

// Plays with a mouse and keyboard only: reads where people stand and what is in the air, points, holds, releases.
// react = seconds to notice, slip = pointer error in pixels, tier = how often the right throw is chosen,
// guard = how often a thrown lamp is seen in time, grab = how often it is caught instead, rest = between throws.
const SKILL = {
  newcomer: { react: 1.3, slip: 70, tier: .45, guard: .45, grab: 0, rest: 1 },
  steady: { react: .7, slip: 40, tier: .8, guard: .75, grab: .15, rest: .5 },
  good: { react: .45, slip: 15, tier: 1, guard: .97, grab: .4, rest: .2 },
}
function player(campaign, crew, lines, { osei = 'give', hands = 'wide', skill = SKILL.steady, seed = 1 } = {}) {
  let clock = 0, wait = 0, plan = [], seenFor = 0, carrying = false
  const lampsSeen = new Map()
  const rand = () => (seed = seed * 48271 % 2147483647) / 2147483647
  const target = new EventTarget()
  const mouse = createMouseSource({ target, size: () => ({ w: 1600, h: 900 }), now: () => clock })
  const send = (type, data = {}) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), data))
  const HALF = Math.tan(36 * Math.PI / 180), wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
  function screen(pose, at, height, slip = skill.slip) {
    const yaw = wrap(pose.yaw - Math.atan2(pose.x - at.x, pose.z - at.z))
    const pitch = Math.atan2(height - pose.y, Math.hypot(at.x - pose.x, at.z - pose.z)) - (pose.pitch || 0)
    // The pointer cannot leave the window: what is off screen cannot be hit.
    const clamp = (v, max) => Math.max(0, Math.min(max, v))
    return {
      clientX: clamp((Math.tan(Math.max(-1.3, Math.min(1.3, yaw))) / (HALF * 16 / 9) + 1) * 800 + (rand() - .5) * 2 * slip, 1600),
      clientY: clamp((1 - Math.tan(pitch) / (HALF * Math.cos(yaw))) * 450 + (rand() - .5) * 2 * slip, 900)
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
    wait = clock + (seconds + (give ? 1.6 : skill.rest)) * 1000
  }
  // A lamp in the air comes before everything, even in the middle of a throw.
  function lamps(pose, relay) {
    for (const lamp of crew.lamps.flying()) {
      let seen = lampsSeen.get(lamp)
      if (!seen || lamp.t < seen.t) lampsSeen.set(lamp, seen = { t: 0, guard: rand() < skill.guard, grab: relay || rand() < skill.grab, done: false })
      seen.t = lamp.t
      const left = lamp.seconds - lamp.t, aim = () => screen(pose, lamp.group.position, lamp.group.position.y)
      if (seen.done || lamp.t < Math.min(skill.react, 1) || !seen.guard && !relay) continue
      if (seen.grab && left < .26) {
        seen.done = true
        send('mouseup', { button: 0 })
        send('mousedown', { button: 0, ...aim() })
        plan.length = 0
        then(.25, () => send('mouseup', { button: 0 }))
        wait = clock + 500
      } else if (!seen.grab && left < .8) {
        seen.done = true
        send('mousedown', { button: 2, ...aim() })
        then(left + .15, () => send('mouseup', { button: 2 }))
        wait = Math.max(wait, clock + (left + .25) * 1000)
      }
    }
  }
  const drive = holding({ send, screen: (pose, at) => screen(pose, at, at.y ?? 1.2) })
  function update(dt, now) {
    clock = now
    for (const step of plan.filter(s => s[0] <= clock)) { plan.splice(plan.indexOf(step), 1); step[1]() }
    const run = campaign(), state = run?.state
    if (state) {
      // In a situation its own driver (plays/<kind>.js here) has the hands.
      const playing = state.phase === 'play'
      if (drive(playing ? drivers[state.play]?.drive({ ...state, crew, dt, now, skill }) : null, state.pose) || playing) {
        plan.length = 0
        return mouse.update(dt, now)
      }
      const pose = state.pose, relay = state.phase === 'deed' && state.deed.verb === 'relay'
      if (crew.lamps) lamps(pose, relay)
      if (carrying && (state.phase !== 'deed' || state.deed.done >= 1)) { carrying = false; send('mouseup', { button: 0 }) }
      if (carrying) {
        const next = state.deed.lamps.find(l => !l.lit)
        if (next) send('mousemove', screen(pose, next, .4))
      } else if (clock >= wait) {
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
          const d = state.deed, aim = () => screen(pose, d, d.verb === 'far' ? 2 : .4)
          if (d.done >= 1 || relay) wait = clock + 100
          else if (d.verb === 'big') shoot(aim, 1.2, { big: true })
          else if (d.verb === 'give') shoot(aim, .3, { give: true })
          else if (d.verb === 'shield') {
            send('mousemove', aim())
            send('mousedown', { button: 2, ...aim() })
            then(3.6, () => send('mouseup', { button: 2 }))
            wait = clock + 4000
          } else if (d.verb === 'carry') {
            carrying = true
            send('mousedown', { button: 0, ...aim() })
          } else if (d.verb === 'far') shoot(aim, d.short || rand() < skill.tier ? 1.2 : .3)
          else shoot(aim, d.verb === 'hold' ? 3 : .3)
        } else if (state.phase === 'choice') {
          if (osei === 'give') shoot(() => screen(pose, state.choosing, 1.2), .3, { give: true })
        } else {
          const up = crew.members().filter(m => m.state !== 'stopped' && m.state !== 'hidden' && m.state !== 'lit')
          const foes = up.filter(m => m.kind !== 'frightened' && Math.hypot(m.x - pose.x, m.z - pose.z) < 24)
          const foe = foes.sort((a, b) => Math.hypot(a.x - pose.x, a.z - pose.z) - Math.hypot(b.x - pose.x, b.z - pose.z))[0]
          const kind = foe || up.find(m => m.kind === 'frightened')
          seenFor = kind ? seenFor + dt : 0
          if (kind && seenFor > skill.react) {
            const aim = () => screen(pose, kind, kind.look === 'child' ? .7 : 1.2)
            // Whoever does not know the throw yet learns it from the glance.
            const need = rand() < skill.tier || kind.jolt > -3 && kind.jolt !== 0 ? CREW[kind.kind].needs : 'spark'
            if (kind.kind === 'frightened') shoot(aim, .3, { give: true })
            else if (need === 'big') shoot(aim, 1, { big: true })
            // Past ten metres only a held throw arrives.
            else shoot(aim, need === 'lance' || Math.hypot(kind.x - pose.x, kind.z - pose.z) > 10 && rand() < skill.tier ? 1 : .25)
          } else if (!kind && (state.phase === 'intro' || state.phase === 'walk')) {
            // Nothing to do: play with the light, as anyone would.
            shoot(() => ({ clientX: 800, clientY: 450 }), 1.2)
            wait += 3000
          }
        }
      }
    }
    return mouse.update(dt, now)
  }
  return { update, mouse, dispose: () => mouse.dispose() }
}

function play(storage, { stopAfter = Infinity, osei, hands, skill, seed } = {}) {
  const scene = new THREE.Scene(), crew = createCrew(scene)
  let campaign, bot, reloads = 0, reload = true, finished = false, now = 0, since = 0, last = ''
  const seen = [], lines = [], stalls = [], restarts = {}, places = {}, deeds = {}, payoffs = []
  const at = () => places[campaign.state.id] ||= { seconds: 0, hits: 0, lampHits: 0, scared: 0, restarts: 0 }
  const update = crew.update
  crew.update = (dt, ctx) => {
    const events = update(dt, ctx)
    for (const e of events) {
      if (campaign.state.phase === 'deed') break
      if (e.type === 'hit' || e.type === 'lamp-hit') at().hits++
      if (e.type === 'lamp-hit') at().lampHits++
      if (e.type === 'scared') at().scared++
    }
    return events
  }
  const boot = () => {
    bot = player(() => campaign, crew, lines, { osei, hands, skill, seed })
    const source = { update: bot.update, fill: hand => bot.mouse.fill(hand), join: on => /** @type {any} */ (bot.mouse).join?.(on) }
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
    const view = campaign.update(dt, now)
    const state = campaign.state
    if (!seen.includes(state.id)) seen.push(state.id)
    at().seconds += dt
    if (state.deed) deeds[state.id] ||= Object.assign(state.deed, { from: { x: state.pose.x, z: state.pose.z } })
    if (state.phase === 'payoff') {
      const bodies = crew.members().filter(m => m.state === 'stopped')
      payoffs.push({ id: state.id, gap: Math.min(...bodies.map(m => Math.hypot(m.x - state.pose.x, m.z - state.pose.z))) })
    }
    assert.ok(!view.goal || view.goal.replace(/ \u00b7 \d+$/, '').split(' ').length <= 5, 'goal too long: ' + view.goal)
    const key = state.id + ' stop ' + (state.stop + 1) + ' ' + state.phase
    if (key !== last) { last = key; since = now }
    const stopKey = state.id + ' ' + (state.stop + 1)
    if (state.restarts > (restarts[stopKey] || 0)) { at().restarts += state.restarts - (restarts[stopKey] || 0); restarts[stopKey] = state.restarts }
    // Ninety seconds in one step (the lesson: four minutes) is a stall a player would quit on.
    if (now - since > (state.phase === 'intro' ? 240000 : 90000)) {
      stalls.push(key + ' ' + crew.members().map(m => `${m.kind}:${m.state}@${m.x.toFixed(1)},${m.z.toFixed(1)}`).join(' ') + ` eye ${state.pose.x.toFixed(1)},${state.pose.z.toFixed(1)}`)
      break
    }
    if (loadSave(storage).place >= stopAfter) break
  }
  return { seen, lines, stalls, restarts, places, deeds, payoffs, reloads, finished, seconds: now / 1000 }
}


test('proof', () => {
  routeLegs(PLACES[0])
  const storage = store()
  writeSave(storage, { ...freshSave(), place: 1, seenIntro: true })
  const r = play(storage, { stopAfter: 2 })
  assert.deepEqual(r.stalls, [])
  assert.ok(r.lines.some(l => l.text === 'PROOF LIT'), 'not lit')
  assert.equal(loadSave(storage).place, 2)
  assert.equal(loadSave(storage).kept.pia, true)
  assert.equal(loadSave({ getItem: () => JSON.stringify({ v: 1, place: 4, osei: 'give' }) }).kept.sena, true)
})
