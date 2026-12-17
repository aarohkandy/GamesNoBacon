import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame, buy, step } from '../shared/game.js'
import { GEAR, shotSpread, shotRise } from '../shared/gear.js'
import { createAimFeedback } from '../client/render.js'
import { createInput } from '../client/input.js'

const dt = 1 / 60
const close = (actual, expected, epsilon = 1e-7) =>
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} differs from ${expected}`)

function burst() {
  const game = createGame()
  const p = game.players[0]
  for (const actor of game.players) actor.bot = false
  assert.ok(buy(game, p, 'vector'))
  p.cooldown = 0
  game.phase = 'live'
  function tick(input = {}) {
    step(game, new Map([[p.id, input]]), dt)
  }
  for (let i = 0; i < 57; i++) tick({ fire: true })
  assert.equal(p.ammo, GEAR.vector.mag - 9)
  return { p, tick }
}

test('switching to Pulse preserves the Vector recovery clock without sharing its spread', () => {
  const held = burst(), swapped = burst()
  assert.ok(swapped.p.bloom > 0)
  for (let i = 0; i < 15; i++) {
    held.tick()
    swapped.tick({ slot: i === 0 ? 2 : i === 1 ? 1 : 0 })
    if (i === 0) {
      assert.equal(swapped.p.gun, 'pulse')
      assert.equal(swapped.p.bloom, 0)
    }
  }
  assert.equal(swapped.p.gun, 'vector')
  assert.ok(swapped.p.bloom > 0)
  close(swapped.p.bloom, held.p.bloom)
  close(shotSpread(swapped.p), shotSpread(held.p))
  swapped.tick({ slot: 2 })
  for (let i = 0; i < 50; i++) swapped.tick()
  swapped.tick({ slot: 1 })
  assert.equal(swapped.p.bloom, 0)
})

test('spread and rise use the same movement and burst values seen by the server', () => {
  const { p, tick } = burst()
  close(shotSpread(p), 0.04)
  close(shotRise(p.bloom), 0.036 * 0.38)
  for (let i = 0; i < 48; i++) tick()
  close(shotSpread(p), GEAR.vector.spread)
  close(shotRise(p.bloom), 0)
  close(shotSpread({ ...p, vx: 5.8 }), 0.004 + 5.8 * 0.0022)
  close(shotSpread({ ...p, grounded: false }), 0.004 + 0.025)
  close(shotSpread({ ...p, crouch: true, aim: true }), 0.004 * 0.77 * 0.61)
})

test('screen-space focus stays consistent through zoom, burst expansion and recovery', () => {
  const { p } = burst()
  for (const base of [65, 72]) {
    const aim = createAimFeedback(base)
    const still = { ...p, bloom: 0 }
    aim.update(still, base, 1080, dt, true)
    const resting = aim.info.gap
    close(aim.info.sensitivity, 1)
    for (const fov of [61, 58, 43, 33, 51, base]) {
      aim.update(still, fov, 1080, dt)
      const screenScale = Math.tan(base * Math.PI / 360) / Math.tan(fov * Math.PI / 360)
      close(aim.info.sensitivity * screenScale, 1)
    }
    const rise = aim.update(p, base, 1080, dt)
    assert.ok(rise > 0 && rise <= shotRise(p.bloom))
    assert.ok(aim.info.gap > resting)
    for (let i = 0; i < 24; i++) aim.update(p, base, 1080, dt)
    close(aim.info.gap, Math.tan(shotSpread(p)) * 540 / Math.tan(base * Math.PI / 360), 0.26)
    for (let i = 0; i < 30; i++) aim.update(still, base, 1080, dt)
    assert.equal(aim.info.gap, resting)
    close(aim.update(still, base, 1080, dt), 0)
    aim.update({ ...p, grounded: false }, 33, 2160, dt, true)
    assert.ok(aim.info.gap <= 36)
  }
})

test('the input scale follows the displayed FOV and focus release is immediate', t => {
  const saved = { document: globalThis.document, window: globalThis.window }
  const canvas = new EventTarget()
  globalThis.document = Object.assign(new EventTarget(), { pointerLockElement: canvas })
  globalThis.window = new EventTarget()
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
  })
  const packets = []
  const input = createInput(canvas, { blocked: false }, {
    hasMatch: () => true, pulse: () => packets.push(input.sample(true)),
  })
  const move = () => document.dispatchEvent(Object.assign(new Event('mousemove'), { movementX: 10, movementY: 0 }))
  canvas.dispatchEvent(Object.assign(new Event('mousedown'), { button: 2 }))
  input.focusScale(0.4)
  move()
  close(input.sample().yaw, -0.00208 * 10 * 0.4)
  document.dispatchEvent(Object.assign(new Event('mouseup'), { button: 2 }))
  assert.deepEqual(packets.map(message => message.aim), [true, false])
  input.focusScale(0.8)
  move()
  close(input.sample().yaw, -0.00208 * 10 * (0.4 + 0.8))
})
