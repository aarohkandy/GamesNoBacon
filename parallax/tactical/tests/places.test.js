import test from 'node:test'
import assert from 'node:assert/strict'
import { activateMap } from '../shared/arena.js'
import { botRoute } from '../shared/bots.js'
import { clearPath } from '../shared/physics.js'
import { PLACES, OSEI, ENDING, LINES } from '../client/places.js'
import { createIntro, BEATS, PIA } from '../client/intro.js'
import { idleHand } from '../client/light-events.js'

const TYPES = ['prybar', 'visor', 'thrower', 'stripped', 'frightened', 'snuffer', 'line', 'torch']
const heading = (a, b) => Math.atan2(a.x - b.x, a.z - b.z)
const angle = a => Math.atan2(Math.sin(a), Math.cos(a))

function walk(from, to, label) {
  const route = botRoute(from, to)
  assert.ok(route.length, label + ' has no route')
  let prev = from, length = 0
  for (const p of route) {
    assert.ok(clearPath(prev.x, prev.z, p.x, p.z), label + ' is blocked')
    length += Math.hypot(p.x - prev.x, p.z - prev.z)
    prev = p
  }
  return length
}

test('nine places, three stops, every walk and every wave is clear', () => {
  assert.equal(PLACES.length, 9)
  assert.equal(new Set(PLACES.map(p => p.id)).size, 9)
  for (const place of PLACES) {
    activateMap(place.map)
    assert.equal(place.stops.length, 3, place.id)
    let from = place.spawn
    place.stops.forEach((stop, i) => {
      const label = place.id + ' stop ' + (i + 1)
      const length = walk(from, stop.at, label)
      assert.ok(length > 8 && length < 23, `${label} walks ${length.toFixed(1)} m`)
      for (const [type, x, z, delay] of stop.waves) {
        const who = `${label} ${type} at ${x},${z}`
        assert.ok(TYPES.includes(type) && delay >= 0, who)
        // In a straight line to the player, and inside what the hands can aim at.
        assert.ok(clearPath(x, z, stop.at.x, stop.at.z), who + ' cannot reach the stop')
        const off = Math.abs(angle(heading(stop.at, { x, z }) - heading(stop.at, stop.look)))
        assert.ok(off < 40 * Math.PI / 180, `${who} is ${(off * 180 / Math.PI).toFixed(0)} degrees off the view`)
      }
      from = stop.at
    })
  }
  activateMap('cape')
})

test('the crowbar ask stays on screen until both are stopped', () => {
  const intro = createIntro({ crew: { spawn() {}, reset() {} }, say: () => {}, warm: true })
  const still = { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0 }
  let out
  for (let t = 0; t < 60; t += .05) {
    out = intro.update(.05, { events: t < 1 ? [{ type: 'burst' }] : [], light: still, pose: { x: -3, z: 29, yaw: 0 }, alive: 1 })
  }
  assert.equal(out.beat, 'prybars')
  assert.equal(out.ask, 'prybars')
})

test('every line is short', () => {
  const lines = [
    ...PLACES.flatMap(p => [...p.stops.map(s => s.line), p.end]), ...BEATS.flatMap(b => b.line ? [b.line] : []),
    OSEI.wait, OSEI.give, OSEI.pass, ...Object.values(OSEI.epilogue),
    ...Object.values(ENDING), ...Object.values(LINES),
  ].map(l => typeof l === 'string' ? l : l.text)
  assert.ok(lines.length >= 45)
  for (const text of lines) assert.ok(text.split(/\s+/).length <= 14, text)
  assert.equal(new Set(lines).size, lines.length)
})

// Drives the intro with a player who needs `react` seconds for each thing, or never acts.
function play(react) {
  let alive = 0, beat = null, held = 0
  const said = [], crew = { spawn: () => alive++, reset: () => { alive = 0 } }
  const intro = createIntro({ crew, say: line => said.push(line.text) })
  let time = 0, out, pose = { x: -3, z: 29, yaw: 0 }, ghosted = false
  const dt = 1 / 30
  for (; time < 400; time += dt) {
    const light = { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0 }, events = []
    held += dt
    if (held > react) {
      light.right.present = true
      if (beat === 'prybars') alive = 0
      if (beat === 'lamp') light.right.shield = true
      if (beat === 'pia') {
        const aim = { yaw: pose.yaw - heading(pose, PIA), pitch: 0 }
        assert.ok(intro.receiver(aim, pose))
        events.push({ type: 'give', open: 1, aim })
      }
    }
    out = intro.update(dt, { events, light, pose, alive })
    pose = { ...out.at, yaw: heading(out.at, out.look) }
    ghosted ||= !!out.ghost
    if (out.beat !== beat) { beat = out.beat; held = 0 }
    if (out.done) break
  }
  return { time, out, said, ghosted }
}

test('crowbars walk in within seconds, and the intro never gets stuck', () => {
  activateMap('ridge')
  const quick = play(3)
  assert.ok(quick.out.done && quick.out.window && !quick.out.offerMouse && !quick.ghosted)
  assert.ok(quick.time > 30 && quick.time < 90, 'took ' + quick.time.toFixed(0))
  // A mouse player starts with the crowbars, even if they sit still.
  let spawned = 0, t = 0
  const warm = createIntro({ crew: { spawn: () => spawned++, reset() {} }, say: () => {}, warm: true })
  const still = { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0 }
  for (; !spawned && t < 30; t += 1 / 30) warm.update(1 / 30, { events: [], light: still, pose: { x: -3, z: 29, yaw: 0 }, alive: 0 })
  assert.ok(t < 8, 'crowbars at ' + t.toFixed(1))
  const idle = play(1e9)
  // Nothing asked for passes by idling: the lesson waits at its first ask, shows the hand and offers the mouse.
  assert.ok(!idle.out.done && idle.out.beat === 'call' && idle.out.offerMouse && idle.ghosted)
  // Pia and the spawns stand where the player can see them.
  walk({ x: -3, z: 29 }, PIA, 'to Pia')
  for (const b of BEATS) for (const [, x, z] of b.spawn || []) assert.ok(clearPath(x, z, -3, 29), b.id)
  activateMap('cape')
})
