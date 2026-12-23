import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame, buy, step } from '../shared/game.js'
import { GEAR, shotSpread, shotRise, recoil } from '../shared/gear.js'
import { createAimFeedback } from '../client/render.js'
import { createInput } from '../client/input.js'

const dt = 1 / 60
const close = (actual, expected, epsilon = 1e-7) =>
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} differs from ${expected}`)

function burst() {
  const game = createGame({ money: 3200 })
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
  close(shotSpread(p), 0.004 + 0.036 * 0.15)
  close(recoil(p).pitch, 3.2 * Math.PI / 180)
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
    const still = { ...p, bloom: 0, burst: 0 }
    aim.update(still, base, 1080, dt, true)
    const resting = aim.info.gap
    close(aim.info.sensitivity, 1)
    for (const fov of [61, 58, 43, 33, 51, base]) {
      aim.update(still, fov, 1080, dt)
      const screenScale = Math.tan(base * Math.PI / 360) / Math.tan(fov * Math.PI / 360)
      close(aim.info.sensitivity * screenScale, 1)
    }
    const rise = aim.update(p, base, 1080, dt)
    assert.ok(rise > 0 && rise <= recoil(p).pitch)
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

test('two sprays share one learnable path, and one carbine round to the head ends it', () => {
  const spray = seed => {
    const game = createGame({ seed, money: 9000 })
    const p = game.players[0]
    for (const actor of game.players) actor.bot = false
    assert.ok(buy(game, p, 'vector'))
    Object.assign(p, { x: 0, z: 29, yaw: 0, pitch: 0, cooldown: 0 })
    game.phase = 'live'
    const shots = []
    for (let i = 0; i < 120 && shots.length < 12; i++) {
      const last = game.eventId
      step(game, new Map([[p.id, { fire: true, yaw: 0, pitch: 0 }]]), dt)
      for (const e of game.events) if (e.n > last && e.type === 'shot') {
        const dx = e.tx - e.x, dy = e.ty - e.y, dz = e.tz - e.z
        shots.push([Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))])
      }
    }
    assert.equal(shots.length, 12)
    return shots
  }
  const a = spray(1), b = spray(99), deg = Math.PI / 180
  for (let i = 0; i < 12; i++) {
    const path = recoil({ gun: 'vector', burst: i })
    for (const shot of [a[i], b[i]]) {
      close(shot[0], path.yaw, .5 * deg)
      close(shot[1], path.pitch, .5 * deg)
    }
  }
  assert.ok(a[8][1] > 2.6 * deg, 'the muzzle climbs')

  const game = createGame({ money: 9000 })
  const [p, target] = [game.players[0], game.players[5]]
  for (const actor of game.players) Object.assign(actor, { bot: false, x: 30, z: 30 })
  assert.ok(buy(game, p, 'vector'))
  Object.assign(p, { x: 0, y: 0, z: 29, cooldown: 0, yaw: 0, pitch: 0 })
  Object.assign(target, { x: 0, y: 0, z: 25, yaw: 0, armor: 100 })
  game.phase = 'live'
  step(game, new Map([[p.id, { fire: true, yaw: 0, pitch: 0 }]]), dt)
  assert.equal(target.alive, false)
  assert.equal(target.armor, 100)
})

test('the coach gun: both barrels end an armoured man at 4 m and do nothing at 20 m', () => {
  const blast = range => {
    const game = createGame({ money: 3200, seed: 5 })
    const [p, target] = [game.players[0], game.players[5]]
    for (const actor of game.players) Object.assign(actor, { bot: false, x: 30, z: 30 })
    assert.ok(buy(game, p, 'coach'))
    Object.assign(p, { x: 0, y: 0, z: 29, cooldown: 0, yaw: 0 })
    Object.assign(target, { x: 0, y: 0, z: 29 - range, yaw: 0, armor: 100 })
    game.phase = 'live'
    const aim = { yaw: 0, pitch: Math.atan2(1.1 - 1.55, range) }
    for (let i = 0; i < 60 && p.ammo; i++) step(game, new Map([[p.id, { ...aim, fire: i % 2 === 0 }]]), dt)
    assert.equal(p.ammo, 0)
    return { target, shots: game.events.filter(e => e.type === 'shot') }
  }
  const near = blast(4)
  assert.equal(near.target.alive, false)
  assert.equal(near.shots.length, 2, 'one event a barrel, not one a pellet')
  const far = blast(20)
  assert.equal(far.target.hp, 100)
  assert.ok(far.shots.every(e => !e.hit && Math.hypot(e.tx - e.x, e.tz - e.z) <= 14.01))
})
