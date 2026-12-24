import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { clearPath } from '../shared/physics.js'
import { activateMap } from '../shared/arena.js'
import { createCampaign, routeLegs, vantage, speakerSpot, loadSave, writeSave, freshSave, SAVE_KEY } from '../client/campaign.js'
import { createCrew, CREW } from '../client/crew.js'
import { createMouseSource } from '../client/mouse-light.js'
import { PLACES } from '../client/places.js'
import { words, HELP_DARK } from '../client/hand-help.js'
import { idleHand } from '../client/light-events.js'
import { keepsDeed, KINDS } from '../client/plays/index.js'
import { GANGWAY } from '../client/places-art/port-meridian.js'
import { SHEETS } from '../client/places-art/needle-lane.js'
import { drivers, hands as holding } from './plays/drive.js'

const store = () => {
  const items = new Map()
  return { getItem: k => items.get(k) ?? null, setItem: (k, v) => items.set(k, String(v)) }
}

test('every walk follows a route that passes clearPath', () => {
  for (const place of PLACES) {
    let from = place.way?.from || place.spawn
    routeLegs(place).forEach((leg, i) => {
      assert.ok(leg.length, `${place.id} stop ${i}: no route`)
      for (const to of leg) {
        assert.ok(clearPath(from.x, from.z, to.x, to.z, .38), `${place.id} stop ${i}: blocked ${from.x},${from.z} -> ${to.x},${to.z}`)
        from = to
      }
    })
  }
})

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
          // Narrow: let go as soon as the lamp has enough. Wide: go on holding.
          if (state.phase === 'lamp-open' && hands === 'narrow') {
            send('mouseup', { button: 0 })
            send('keyup', { code: 'Space' })
            wait = clock + 2000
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
          if (state.answers[osei]) shoot(() => screen(pose, state.answers[osei], 1.1), .25)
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
  const seen = [], lines = [], stalls = [], restarts = {}, places = {}, deeds = {}, payoffs = [], turned = new Set(), opened = {}
  const at = () => places[campaign.state.id] ||= { seconds: 0, hits: 0, lampHits: 0, scared: 0, restarts: 0 }
  const update = crew.update
  crew.update = (dt, ctx) => {
    const events = update(dt, ctx)
    for (const e of events) {
      // Nor a lamp still in the air once the place is counted: the game costs nothing for it.
      if (campaign.state.phase === 'deed' || campaign.state.phase === 'end') break
      // A situation may deal with its own blows (plays/README.md, hurt): those cost no window, so they are not counted.
      const playing = campaign.state.phase === 'play' && campaign.state.playing
      if (playing?.hurt && !playing.counted) {
        const own = playing.hurt
        playing.counted = true
        playing.hurt = e => {
          const dealt = own.call(playing, e)
          if (dealt) at()[e.type === 'lamp-hit' ? 'lampHits' : 'hits']--
          return dealt
        }
      }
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
    // What each place asks first, once you have walked in; and where the job is ever just to turn people away.
    if (state.phase !== 'walk' && state.phase !== 'end') opened[state.id] ||= state.play || state.phase
    // (how to stop somebody is worded in the first place only, so elsewhere the job is told by who is up)
    if (state.id !== 'south-quay') assert.notEqual(view.goal, words('atThem', false), state.id)
    if (state.phase === 'fight' && !PLACES.find(p => p.id === state.id).stops[state.stop].calm && crew.members().some(m => !['frightened', 'line'].includes(m.kind) && !['stopped', 'lit'].includes(m.state))) turned.add(state.id)
    at().seconds += dt
    if (state.deed) deeds[state.id] ||= Object.assign(state.deed, { from: { x: state.pose.x, z: state.pose.z } })
    if (state.phase === 'payoff') {
      const bodies = crew.members().filter(m => m.state === 'stopped')
      payoffs.push({ id: state.id, gap: Math.min(...bodies.map(m => Math.hypot(m.x - state.pose.x, m.z - state.pose.z))) })
    }
    assert.ok(!view.goal || view.goal.split(' ').length <= 9, 'goal too long: ' + view.goal)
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
  return { seen, lines, stalls, restarts, places, deeds, payoffs, turned, opened, reloads, finished, seconds: now / 1000 }
}

const report = (t, name, result) => {
  t.diagnostic(`${name}: ${(result.seconds / 60).toFixed(1)} minutes`)
  for (const [id, p] of Object.entries(result.places)) t.diagnostic(`  ${name} ${id}: ${(p.seconds / 60).toFixed(1)} min, ${p.hits} hits (${p.lampHits} lamps), ${p.restarts} restarts`)
}

for (const [name, skill] of Object.entries(SKILL)) {
  test(`a ${name} mouse player finishes the lesson, nine places and the great lamp`, t => {
    routeLegs(PLACES[0])
    const storage = store()
    const result = play(storage, { skill })
    report(t, name, result)
    assert.deepEqual(result.stalls, [])
    assert.ok(result.finished, 'stopped after ' + result.seen.join(', '))
    assert.deepEqual(result.seen, [...PLACES.map(p => p.id), 'great-lamp'])
    const save = loadSave(storage)
    assert.equal(save.place, PLACES.length + 1)
    assert.equal(save.ending, 'wide')
    assert.equal(save.osei, 'give')
    // A window says what happened there: dark after a lamp hit or a fright, lit without one.
    PLACES.forEach((place, i) => {
      const p = result.places[place.id]
      // A lost wave costs it too: three blows and you were knocked back.
      assert.equal(!!(save.windows[i] & 1), !p.lampHits && !p.restarts, `${place.id}: unhurt window after ${p.lampHits} lamp hits, ${p.restarts} restarts`)
      assert.equal(!!(save.windows[i] & 2), !p.scared, `${place.id}: gentle window after ${p.scared} frights`)
    })
    // Never through a body.
    for (const view of result.payoffs) assert.ok(view.gap > .7, `${view.id}: ${view.gap.toFixed(2)} m from someone on the ground`)
    assert.ok(result.payoffs.length > 30)
    // Turning people away is the job in two places only; elsewhere the place's own idea is the job as you arrive.
    assert.deepEqual([...result.turned].sort(), SHEETS ? ['orchid-row'] : ['needle-lane', 'orchid-row'])
    const first = { ...(SHEETS && { 'needle-lane': 'sheets' }), 'orchid-row': 'glass', 'north-quay': 'talk', concourse: 'lure', 'relay-club': 'empty', turbine: 'wind', 'flight-deck': 'sleepers', 'port-meridian': GANGWAY ? 'gangway' : 'sides' }
    for (const [id, kind] of Object.entries(first)) assert.equal(result.opened[id], kind, id)
    const all = Object.values(result.places)
    // A newcomer is never ground down, and is reached now and then. A good player may keep everything.
    assert.ok(all.every(p => p.restarts <= 4), JSON.stringify(result.restarts))
    // (with the places' own jobs in the fights' stead, a steady hand may never be touched)
    if (name === 'newcomer') assert.ok(all.reduce((n, p) => n + p.hits, 0) > 0, `${name}: nothing ever reached you`)
  })
}

test('every place with a lamp deed has its own, and each can really be done', () => {
  routeLegs(PLACES[0])
  // A situation may have taken a place's deed (plays/, `deed: false`).
  const withDeed = PLACES.filter(p => p.deed && keepsDeed(p.id))
  assert.equal(new Set(withDeed.map(p => p.deed.verb)).size, withDeed.length)
  const result = play(store(), { skill: SKILL.good })
  for (const place of withDeed) {
    const deed = result.deeds[place.id]
    assert.ok(deed?.done >= 1, `${place.id}: ${place.deed.verb} not done (${deed?.done})`)
    assert.ok(result.lines.some(l => l.text === place.deed.answer.text), place.id)
  }
  const far = result.deeds['south-quay']
  assert.ok(Math.hypot(far.x - far.from.x, far.z - far.from.z) > 4, `the far lamp is only ${Math.hypot(far.x - far.from.x, far.z - far.from.z).toFixed(1)} m off`)
})

test('nothing is won by standing and watching: each place\'s own job fails with no hands', () => {
  const idle = () => ({ events: [], light: { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0 } })
  for (const [id, failed] of [['north-quay', /gone past/], ['concourse', /left somebody/], ['turbine', /gone out/]]) {
    const n = PLACES.findIndex(p => p.id === id)
    routeLegs(PLACES[n])
    const storage = store(), lines = [], scene = new THREE.Scene()
    writeSave(storage, { ...freshSave(), place: n, seenIntro: true })
    const run = createCampaign({ places: PLACES, storage, scene, crew: createCrew(scene), flash: {}, source: { update: idle }, say: l => lines.push(l.text) })
    for (let i = 0; i < 200 * 20 && run.state.id === id; i++) run.update(.05, i * 50)
    assert.ok(lines.some(t => failed.test(t)), id + ': ' + lines.join(' | '))
    assert.equal(loadSave(storage).windows[n], 0, id)
  }
})

test('leaving the night takes both its lamps with it', () => {
  const scene = new THREE.Scene()
  const lamps = () => scene.children.filter(o => o.isPointLight).length
  // As main.js does it: no scene handed over, the campaign finds it through a body of the crew's.
  const crew = { spawn() {}, burst() {}, reset() {}, alive: () => 0, update: () => [], members: () => [{ body: { group: { parent: { parent: scene } } } }], tune() {}, lure() {}, ember() {}, give() {}, shield() {} }
  const storage = store()
  writeSave(storage, { ...freshSave(), place: 1, seenIntro: true })
  routeLegs(PLACES[1])
  const run = createCampaign({ places: PLACES, storage, crew, flash: {}, source: { update: () => ({ events: [], light: { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0 } }) }, say: () => {} })
  run.update(.05, 50)
  assert.equal(lamps(), 2)
  run.dispose()
  assert.equal(lamps(), 0)
})

test('no two fights are alike', () => {
  const fights = PLACES.flatMap(p => p.stops.filter(s => !s.calm && s.waves.some(w => w[0] !== 'frightened')).map(s => s.waves.map(w => w[0]).sort().join()))
  assert.equal(new Set(fights).size, fights.length, fights.join(' | '))
})

test('you walk up to them round other people, never through', () => {
  routeLegs(PLACES[0])
  const from = { x: -3, z: 29 }, down = { x: -3, z: 21 }, between = { x: -3, z: 24 }
  const spot = vantage(from, down, [between])
  assert.ok(spot && Math.hypot(spot.x - down.x, spot.z - down.z) <= 2.91)
  const along = (p, a, b) => {
    const x = b.x - a.x, z = b.z - a.z, k = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z)))
    return Math.hypot(p.x - a.x - x * k, p.z - a.z - z * k)
  }
  assert.ok(along(between, from, spot) >= .7 && along(between, spot, down) >= .55)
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

// Stand at the Relay Club choice with nothing to fight, and hand the hands to the test.
function atChoice() {
  routeLegs(PLACES[5])
  const storage = store()
  writeSave(storage, { ...freshSave(), place: 5, seenIntro: true })
  let events = [], aim = { yaw: 0, pitch: 0 }, now = 0
  const crew = { spawn() {}, burst() {}, reset() {}, alive: () => 0, update: () => [], members: () => [], tune() {}, lure() {}, ember() {}, give() {}, shield() {} }
  const source = { update: () => ({ events, light: { left: idleHand(), right: { ...idleHand(), present: true, aim }, lean: 0, lostMs: 0 } }) }
  const campaign = createCampaign({ places: PLACES, storage, crew, flash: {}, scene: new THREE.Scene(), source, say: () => {} })
  const step = (next = [], at = { yaw: 0, pitch: 0 }) => { events = next; aim = at; campaign.update(.05, now += 50) }
  for (let i = 0; i < 6000 && campaign.state.phase !== 'choice'; i++) step()
  assert.equal(campaign.state.phase, 'choice')
  for (let i = 0; i < 100; i++) step()
  const aimAt = side => {
    const p = campaign.state.answers[side], eye = campaign.state.pose
    const yaw = eye.yaw - Math.atan2(eye.x - p.x, eye.z - p.z)
    return { yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), pitch: 0 }
  }
  return { campaign, step, aimAt, save: () => loadSave(storage), storage }
}

test('Osei is never answered by idling: not by waiting, a resting pointer or a resting hand', () => {
  routeLegs(PLACES[5])
  const storage = store()
  writeSave(storage, { ...freshSave(), place: 5, seenIntro: true })
  // Plays up to the choice, then does nothing for longer than the stall limit.
  const result = play(storage, { osei: 'idle' })
  assert.equal(result.stalls.length, 1)
  assert.match(result.stalls[0], /^relay-club stop 3 choice/)
  assert.deepEqual([loadSave(storage).place, loadSave(storage).osei], [5, null])
  assert.ok(result.lines.some(l => /Which lamp/.test(l.text)), 'he asks again')

  // The same moment by hand: a pointer lying on his lamp, then a resting hand's own shot at it. Then one throw.
  for (const side of ['give', 'pass']) {
    const { campaign, step, aimAt, save } = atChoice()
    for (let i = 0; i < 600; i++) step([], aimAt(side))
    assert.ok(campaign.receiver(aimAt(side)), 'a resting hand never fires here')
    for (let i = 0; i < 100; i++) step([{ type: 'burst', hand: 'right', tier: 'lance', by: 'lock', aim: aimAt(side) }], aimAt(side))
    assert.equal(campaign.state.phase, 'choice')
    // The choice is written down as he is left, with the place.
    assert.deepEqual([save().place, save().osei], [5, null])
    // A throw between the two lamps answers nothing.
    step([{ type: 'close', hand: 'right', aim: { yaw: 0, pitch: 0 } }])
    step([{ type: 'burst', hand: 'right', tier: 'spark', aim: { yaw: 0, pitch: 0 } }])
    assert.equal(campaign.state.phase, 'choice')
    step([{ type: 'close', hand: 'right', aim: aimAt(side) }])
    step([{ type: 'burst', hand: 'right', tier: 'spark', aim: aimAt(side) }])
    for (let i = 0; i < 600 && save().place === 5; i++) step()
    assert.deepEqual([save().place, save().osei, save().kept.osei], [6, side, side === 'give'])
  }
})

test('a director that only reloads the page still names its phase', () => {
  const storage = store(), scene = new THREE.Scene()
  writeSave(storage, { ...freshSave(), place: PLACES.findIndex(p => p.map === 'cape') })
  activateMap('ridge') // the title's town: the saved place is on the other map
  let reloads = 0
  const run = createCampaign({
    places: PLACES, storage, crew: createCrew(scene), scene, flash: {}, onReload: () => reloads++,
    source: { update: () => ({ events: [], light: { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0 } }) }
  })
  run.update(.05, 50)
  assert.equal(reloads, 1)
  assert.equal(run.state.phase, 'walk') // soundscape.js reads state.phase.startsWith on every frame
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

test('nothing finishes in silence: an ignored deed goes dark and says so', () => {
  routeLegs(PLACES[0])
  const idle = () => ({ events: [], light: { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0 } })
  const crew = { spawn() {}, burst() {}, reset() {}, alive: () => 0, update: () => [], members: () => [], tune() {}, lure() {}, ember() {}, give() {}, shield() {} }
  const run = (id, seconds) => {
    const storage = store(), lines = [], goals = new Set(), ghosts = new Set()
    writeSave(storage, { ...freshSave(), place: PLACES.findIndex(p => p.id === id), seenIntro: true })
    routeLegs(PLACES[0])
    const campaign = createCampaign({ places: PLACES, storage, crew, flash: {}, scene: new THREE.Scene(), source: { update: idle }, say: l => lines.push(l.text) })
    for (let i = 0; i < seconds * 20 && campaign.state.id === id; i++) {
      const view = campaign.update(.05, i * 50)
      goals.add(view.goal)
      ghosts.add(view.ghost)
    }
    return { lines, goals, ghosts, save: loadSave(storage) }
  }
  const needle = run('needle-lane', 260)
  assert.ok(needle.goals.has(words(SHEETS ? 'sheet' : 'search', false)), [...needle.goals].join(' | '))
  assert.ok(needle.ghosts.has(SHEETS ? 'palm' : 'open'))
  assert.ok(needle.lines.some(t => /pilot light died/.test(t)), needle.lines.join(' | '))
  assert.equal(needle.save.kept.toma, false)
})

test('at every stop of every place a speaker stands at 2.5 m or more, never in front of anyone or behind them in line', () => {
  const beside = (p, a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)))
    return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t)
  }
  let checked = 0
  for (const place of PLACES) {
    routeLegs(place)
    for (const stop of place.stops) {
      const yaw = Math.atan2(stop.at.x - stop.look.x, stop.at.z - stop.look.z)
      // A small group where the place looks, the way a wave comes to sit.
      const group = [-1.4, 0, 1.4].map(over => ({ x: stop.at.x - Math.sin(yaw) * 5 + Math.cos(yaw) * over, z: stop.at.z - Math.cos(yaw) * 5 - Math.sin(yaw) * over }))
      const spot = speakerSpot(stop.at, yaw, group)
      assert.ok(spot, `${place.id}: nowhere for a speaker`)
      const far = Math.hypot(spot.x - stop.at.x, spot.z - stop.at.z)
      assert.ok(far >= 2.5, `${place.id}: speaker ${far.toFixed(1)} m from the eye`)
      for (const one of group) {
        assert.ok(beside(one, stop.at, spot) >= .6, `${place.id}: someone stands between you and the speaker`)
        assert.ok(beside(spot, stop.at, one) >= .6, `${place.id}: the speaker stands between you and the group`)
      }
      checked++
    }
  }
  assert.ok(checked >= 20)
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
    // (the hand is in view until it is lost)
    source: { update: () => ({ events: [], light: { left: { ...idleHand(), present: !lostMs }, right: idleHand(), lean: 0, lostMs } }) }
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
  // held, it is the open palm: the shot leaves while the button is down, and letting go adds nothing
  assert.deepEqual(frame.events.map(e => e.type + ':' + (e.tier || '')), ['close:', 'burst:lance'])
  assert.ok(frame.light.right.charge > .89 && frame.light.right.open === 1)
  assert.ok(Math.abs(frame.events[1].aim.yaw) < 1e-6 && Math.abs(frame.events[1].aim.pitch) < 1e-6)
  send('mouseup', { button: 0 })
  assert.deepEqual(step(16).events, [])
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

// Lock and go: a resting hand fires only at what targets() lists, so the lamps a throw is asked at are in it.
test('a task lamp is a target for a resting hand, only while a throw at it is asked, and the camera player is told once', t => {
  // the plain lamp: South Quay's own moment has tests of its own (ferry.test.js)
  Object.assign(globalThis, { location: { search: '?ferry=0' } })
  t.after(() => { delete globalThis.location })
  routeLegs(PLACES[0])
  const storage = store()
  writeSave(storage, { ...freshSave(), seenIntro: true })
  const crew = { spawn() {}, burst: () => 0, reset() {}, calm() {}, alive: () => 0, members: () => [], update: () => [] }
  let events = []
  const run = createCampaign({
    places: PLACES, storage, crew, flash: {}, camera: true, scene: new THREE.Scene(),
    source: { update: () => ({ events: events.splice(0), light: { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0 } }) }
  })
  let now = 0, view = run.update(.05, now)
  assert.equal(view.teach, '') // nothing to rest on yet
  for (let i = 0; i < 20 * 120 && run.state.phase !== 'deed'; i++) view = run.update(.05, now += 50)
  assert.equal(run.state.phase, 'deed')
  assert.equal(run.state.deed.verb, 'far')
  for (let i = 0; i < 80; i++) view = run.update(.05, now += 50) // the view turns to the lamp
  const [lamp, ...rest] = run.targets()
  assert.equal(rest.length, 0)
  assert.ok(Math.abs(lamp.yaw) < .05 && Math.abs(lamp.pitch) < .2, `lamp at ${lamp.yaw} ${lamp.pitch}`)
  assert.equal(view.teach, words('lock', true))
  // a deed that is not a throw lists nothing
  for (const verb of ['shield', 'relay', 'carry']) {
    run.state.deed.verb = verb
    assert.deepEqual(run.targets(), [], verb)
  }
  run.state.deed.verb = 'far'
  events = [{ type: 'burst', hand: 'right', tier: 'lance', charge: .8, aim: lamp, t: now, by: 'lock' }]
  view = run.update(.05, now + 50)
  assert.equal(run.state.deed.done, 1)
  assert.equal(view.teach, '')
  assert.deepEqual(run.save.learned.filter(g => g !== 'window'), ['lock'])
  assert.deepEqual(run.targets(), [])
})

test('the play lamps are targets only when a throw at them is what is asked', () => {
  const nothing = () => {}
  const ctx = {
    camera: true, stage: { traverse: nothing }, sound: {}, flash: {}, pose: {}, body: { x: 0, z: 0 }, say: nothing, flare: nothing,
    lamp: () => ({ glass: null }), meet: () => null, towards: () => false, windows: nothing, earn: nothing, keep: nothing, end: nothing, photo: nothing, setLampMask: nothing,
    crew: { members: () => [], spawn: () => 1 }, place: { deed: {} }
  }
  const step = (play, seconds) => { for (let i = 0; i < seconds * 20; i++) play.update(.05, { events: [], light: {}, crewEvents: [] }) }
  const quick = { type: 'burst', hand: 'right', tier: 'lance', charge: .8, aim: { yaw: 0, pitch: 0 } }
  const talk = KINDS.talk.create({ ...ctx, towards: () => true })
  assert.equal(talk.targets().length, 2) // both his lamps, from the start
  assert.equal(talk.receiver(), true) // but he has not said it yet: the palm does not fire
  step(talk, 4)
  assert.equal(talk.receiver(), false)
  assert.equal(talk.next, 'l')
  talk.filter(quick)
  step(talk, 4)
  assert.equal(talk.next, 'r')
  const wind = KINDS.wind.create({ ...ctx, towards: () => true })
  assert.deepEqual(wind.targets(), [wind.look])
  assert.equal(wind.receiver({ yaw: 0, pitch: 0 }), false) // the blade is round
  wind.filter(quick)
  assert.equal(wind.receiver({ yaw: 0, pitch: 0 }), true) // the blade has not come round again
  assert.deepEqual(wind.targets(), [wind.look])
  step(wind, 1.5)
  assert.equal(wind.receiver({ yaw: 0, pitch: 0 }), false)
})

test('the lesson asks for no squeeze, and an idle open hand passes nothing that is asked', () => {
  routeLegs(PLACES[0])
  const crew = { spawn() {}, burst: () => 0, reset() {}, calm() {}, alive: () => 2, members: () => [], update: () => [] }
  const run = createCampaign({
    places: PLACES, storage: store(), crew, flash: {}, camera: true, scene: new THREE.Scene(),
    source: { update: () => ({ events: [], light: { left: idleHand(), right: { ...idleHand(), present: true }, lean: 0, lostMs: 0 } }) }
  })
  const asked = new Set()
  let ask = null
  for (let n = 0; n < 20 * 90; n++) {
    ask = run.update(.05, n * 50).ask
    if (ask) asked.add(ask)
  }
  assert.ok(!asked.has('fist') && !asked.has('release'), [...asked].join())
  assert.equal(ask, 'prybars')
})

test('nobody is trapped: with no hands at all the first night goes by itself to the ferry road and past it', t => {
  routeLegs(PLACES[0])
  const scene = new THREE.Scene(), crew = createCrew(scene)
  let reloaded = false, time = 0
  const run = createCampaign({
    places: PLACES, storage: store(), crew, scene, flash: { burst: () => true }, camera: true,
    source: { update: () => ({ events: [], light: { left: idleHand(), right: idleHand(), lean: 0, lostMs: 5000 } }) },
    onReload: () => reloaded = true
  })
  t.after(() => run.dispose())
  const lines = new Set()
  while (!reloaded && run.state.place < 1 && time < 400) {
    const view = run.update(.05, (time += .05) * 1000)
    if (view.goal) lines.add(view.goal)
  }
  assert.equal(run.state.place, 1, 'stuck in ' + run.state.phase)
  assert.deepEqual(run.state.helped, ['call', 'prybars', 'lamp', 'pia', 'ferry'])
  assert.ok(lines.has(HELP_DARK), [...lines].join(' | '))
  // five steps at 25 s each, and the story between them
  assert.ok(time < 240, 'the whole way took ' + time)
})

test('nobody is trapped: with no hands and no mouse, Orchid Row to the great lamp and the ending goes by itself', t => {
  routeLegs(PLACES[1])
  const storage = store(), scene = new THREE.Scene(), crew = createCrew(scene)
  writeSave(storage, { ...freshSave(), place: 1, seenIntro: true })
  let run = null, time = 0, reload = false, finished = false, since = 0, last = '', worst = ['', 0]
  const lines = new Set(), seen = [], helped = new Set()
  const boot = () => createCampaign({
    places: PLACES, storage, crew, scene, flash: { burst: () => true }, camera: true,
    source: { update: () => ({ events: [], light: { left: idleHand(), right: idleHand(), lean: 0, lostMs: 5000 } }) },
    onReload: () => reload = true, onDone: () => finished = true
  })
  run = boot()
  t.after(() => run.dispose())
  while (!finished && time < 1800) {
    // the other map is a new page
    if (reload) {
      reload = false
      routeLegs(PLACES[Math.min(8, loadSave(storage).place)])
      run.dispose()
      run = boot()
    }
    const view = run.update(.05, (time += .05) * 1000)
    if (view.goal) lines.add(view.goal)
    const state = run.state
    for (const step of state.helped) helped.add(step)
    if (!seen.includes(state.id)) seen.push(state.id), t.diagnostic(state.id + ' at ' + time.toFixed(0) + ' s')
    const key = `${state.id} ${state.stop} ${state.phase} ${state.play || ''}`
    if (key !== last) last = key, since = time
    else if (time - since > worst[1]) worst = [key, time - since]
  }
  t.diagnostic(`ended after ${(time / 60).toFixed(1)} min; longest step ${worst[1].toFixed(0)} s (${worst[0]}); helped: ${[...helped].join(' ')}`)
  assert.ok(finished, 'stuck: ' + last)
  assert.deepEqual(seen, [...PLACES.slice(1).map(p => p.id), 'great-lamp'])
  assert.ok(worst[1] < 90, worst.join(' '))
  for (const step of ['night:play', 'night:fight', 'night:deed', 'night:choice', 'night:lamp']) assert.ok(helped.has(step), step + ' never helped: ' + [...helped])
  assert.ok(lines.has(HELP_DARK), [...lines].join(' | '))
  const save = loadSave(storage)
  assert.equal(save.place, PLACES.length + 1)
  assert.ok(save.ending, 'no ending')
  assert.deepEqual(save.dark, save.dark.map(() => 0), 'a place was left dark')
})

test('the mouse beside the camera: moving it answers the call, and nothing freezes while it is used', t => {
  const window = new EventTarget(), had = [globalThis.addEventListener, globalThis.removeEventListener]
  globalThis.addEventListener = window.addEventListener.bind(window)
  globalThis.removeEventListener = window.removeEventListener.bind(window)
  t.after(() => [globalThis.addEventListener, globalThis.removeEventListener] = had)
  routeLegs(PLACES[0])
  const scene = new THREE.Scene(), crew = createCrew(scene)
  const run = createCampaign({
    places: PLACES, storage: store(), crew, scene, flash: {}, camera: true,
    source: { update: () => ({ events: [], light: { left: idleHand(), right: idleHand(), lean: 0, lostMs: 5000 } }) }
  })
  t.after(() => run.dispose())
  let time = 0, view
  const step = seconds => { for (let i = 0; i < seconds * 20; i++) view = run.update(.05, (time += .05) * 1000) }
  step(3)
  assert.equal(view.ask, 'call')
  window.dispatchEvent(new Event('mousemove'))
  step(3)
  assert.equal(view.ask, 'prybars')
  assert.equal(view.waiting, false)
  step(8)
  assert.equal(view.waiting, true)
  assert.equal(view.goal, words('atThem', true), 'the line stands while it waits for hands')
})

test('a huddled child waits 12 s after the last attacker falls, not 12 s into the fight', () => {
  routeLegs(PLACES[0])
  let up = 1
  const child = { id: 'kid', kind: 'frightened', state: 'walk', x: 0, z: 0, t: 0 }
  const crew = {
    spawn() {}, burst() {}, reset() {}, alive: () => up,
    members: () => [child], update: () => []
  }
  const storage = store()
  writeSave(storage, { ...freshSave(), seenIntro: true })
  const run = createCampaign({
    places: PLACES, storage, crew, flash: {}, camera: true,
    // (somebody is there, hand in view: nothing is done for them)
    source: { update: () => ({ events: [], light: { left: { ...idleHand(), present: true }, right: idleHand(), lean: 0, lostMs: 0 } }) }
  })
  const step = seconds => { for (let i = 0; i < seconds * 20; i++) run.update(.05, i * 50) }
  step(20)
  assert.equal(run.state.phase, 'fight')
  const stop = run.state.stop
  up = 0
  step(11)
  assert.equal(run.state.phase, 'fight', 'still waiting for the child to be warmed')
  assert.equal(run.state.stop, stop)
  step(2)
  assert.notEqual(run.state.phase, 'fight', 'moves on 12 s after the last attacker')
})

test('with nobody huddled, the stop moves on once the last attacker is gone', () => {
  routeLegs(PLACES[0])
  let up = 1
  const crew = {
    spawn() {}, burst() {}, reset() {}, alive: () => up,
    members: () => [], update: () => []
  }
  const storage = store()
  writeSave(storage, { ...freshSave(), seenIntro: true })
  const run = createCampaign({
    places: PLACES, storage, crew, flash: {}, camera: true,
    source: { update: () => ({ events: [], light: { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0 } }) }
  })
  const step = seconds => { for (let i = 0; i < seconds * 20; i++) run.update(.05, i * 50) }
  step(20)
  assert.equal(run.state.phase, 'fight')
  up = 0
  step(2)
  assert.notEqual(run.state.phase, 'fight')
})
