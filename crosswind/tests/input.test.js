import assert from 'node:assert/strict'
import test from 'node:test'
import { createInput } from '../client/input.js'
import { queueInput, stepRoom } from '../server/host.js'
import { sites } from '../shared/arena.js'
import { buy, createGame, RULES } from '../shared/game.js'

function inputFixture(t, { gear, locked = true, spectate = () => false, ...options } = {}) {
  const oldDocument = globalThis.document, oldWindow = globalThis.window
  const canvas = new EventTarget()
  globalThis.document = Object.assign(new EventTarget(), { pointerLockElement: locked ? canvas : null })
  globalThis.window = new EventTarget()
  t.after(() => {
    if (oldDocument === undefined) delete globalThis.document
    else globalThis.document = oldDocument
    if (oldWindow === undefined) delete globalThis.window
    else globalThis.window = oldWindow
  })
  const game = createGame(options)
  for (const p of game.players) p.bot = false
  const player = game.players[0]
  if (gear) {
    assert.ok(buy(game, player, gear))
    player.cooldown = 0
  }
  game.phase = 'live'
  const room = { game, inputs: new Map(), clients: new Set() }
  const packets = []
  function pulse() {
    const message = input.sample(true)
    packets.push(message)
    queueInput(room, player, message)
  }
  const speed = [], hints = []
  const ui = { blocked: false, showScores() {}, notify: message => hints.push(message) }
  const input = createInput(canvas, ui, {
    hasMatch: () => true, spectate, pulse, fastForward: value => speed.push(value),
    pause() { ui.blocked = true; input.clear(); pulse() }
  })
  t.after(() => input.clear())
  const tick = (frames = 1) => {
    for (let i = 0; i < frames; i++) stepRoom(room, game.time * 1000)
  }
  const mouse = (target, type, fields) => target.dispatchEvent(Object.assign(new Event(type), fields))
  return {
    game, player, packets, pulse, tick, input, canvas, ui, speed, hints,
    key: (code, type = 'keydown', repeat = false) =>
      document.dispatchEvent(Object.assign(new Event(type), { code, repeat })),
    press: (button = 0, clientX = 80, clientY = 120) => mouse(canvas, 'mousedown', { button, clientX, clientY }),
    release: (button = 0, target = document) => mouse(target, 'mouseup', { button }),
    move: (clientX, clientY, buttons) => mouse(document, 'mousemove', { clientX, clientY, buttons }),
  }
}

test('without pointer lock, a click fires on the LAN host and a right drag aims and turns', async t => {
  const { input, player, packets, press, release, move, tick, key, hints } = inputFixture(t, { locked: false, mode: 'lan' })
  await input.lock()
  input.mouseHint()
  assert.match(hints[0], /drag/i)
  move(300, 240, 0)
  assert.equal(input.sample().yaw, 0)
  press()
  release()
  tick()
  assert.deepEqual(packets.map(p => p.fire), [true, false])
  assert.equal(player.ammo, 13)
  assert.equal(player.trigger, false)
  press(2)
  tick()
  assert.equal(player.aim, true)
  input.focusScale(.5)
  move(100, 110, 2)
  move(110, 100, 2)
  release(2, window)
  tick()
  assert.equal(player.aim, false)
  assert.ok(Math.abs(player.yaw + 30 * .00208 * .5) < 1e-8)
  assert.ok(Math.abs(player.pitch - 20 * .00208 * .5) < 1e-8)
  move(500, 400, 0)
  assert.equal(input.sample().yaw, player.yaw)
  key('ArrowLeft')
  input.step(.1)
  assert.ok(input.sample().yaw > player.yaw)
})

test('a rejected capture switches to ordinary clicks without repeatedly requesting permission', async t => {
  const { canvas, input, press, release, move, packets, tick, player, hints } = inputFixture(t, { locked: false })
  let requests = 0
  canvas.requestPointerLock = async () => { requests++; throw new DOMException('Denied', 'NotAllowedError') }
  await input.lock()
  document.dispatchEvent(new Event('pointerlockerror'))
  assert.equal(hints.length, 1)
  assert.match(hints[0], /drag/i)
  press()
  move(100, 130, 1)
  release()
  tick()
  assert.equal(requests, 1)
  assert.deepEqual(packets.map(p => p.fire), [true, false])
  assert.equal(player.ammo, 13)
  assert.ok(player.yaw < 0 && player.pitch < 0)
})

test('a silent capture stub allows clicks and a late native grant restores relative look', async t => {
  const { canvas, input, press, release, packets, ui } = inputFixture(t, { locked: false })
  let requests = 0
  canvas.requestPointerLock = () => { requests++ }
  await input.lock()
  press()
  release()
  assert.equal(requests, 1)
  assert.deepEqual(packets.map(p => p.fire), [true, false])
  document.pointerLockElement = canvas
  document.dispatchEvent(new Event('pointerlockchange'))
  document.dispatchEvent(Object.assign(new Event('mousemove'), { movementX: 20, movementY: -10 }))
  assert.ok(input.sample().yaw < 0 && input.sample().pitch > 0)
  document.pointerLockElement = null
  document.dispatchEvent(new Event('pointerlockchange'))
  assert.equal(ui.blocked, true)
})

test('event-only pointer lock denial supports aim and clears both buttons on lost drag', async t => {
  const { canvas, input, press, release, move, packets } = inputFixture(t, { locked: false })
  canvas.requestPointerLock = () => {}
  await input.lock()
  document.dispatchEvent(new Event('pointerlockerror'))
  press(2)
  press()
  assert.equal(input.sample().fire, true)
  assert.equal(input.sample().aim, true)
  canvas.dispatchEvent(new Event('mouseleave'))
  assert.equal(packets.at(-1).fire, false)
  assert.equal(packets.at(-1).aim, false)
  release()
  release(2)
  assert.equal(packets.length, 3)
  press()
  move(110, 130, 0)
  assert.equal(packets.at(-1).fire, false)
  assert.equal(input.sample().yaw, 0)
})

test('cancelled or paused drags release an automatic weapon on the host', t => {
  const { input, press, key, player, tick, packets } = inputFixture(t, { locked: false, gear: 'gust' })
  press()
  tick()
  document.dispatchEvent(new Event('pointercancel'))
  tick(14)
  assert.equal(player.ammo, 31)
  assert.equal(player.trigger, false)
  press()
  tick()
  key('Escape')
  tick(14)
  assert.equal(player.ammo, 30)
  assert.equal(player.trigger, false)
  assert.equal(input.sample().fire, false)
  assert.equal(packets.at(-1).focus, false)
})

test('normal first capture consumes the click and subsequent locked combat still works', async t => {
  const { canvas, input, press, release, packets, player, tick, ui } = inputFixture(t, { locked: false })
  canvas.requestPointerLock = async () => {
    document.pointerLockElement = canvas
    document.dispatchEvent(new Event('pointerlockchange'))
  }
  press()
  await Promise.resolve()
  release()
  assert.equal(input.locked(), true)
  assert.equal(packets.length, 0)
  press()
  release()
  tick()
  assert.equal(player.ammo, 13)
  document.pointerLockElement = null
  document.dispatchEvent(new Event('pointerlockchange'))
  assert.equal(ui.blocked, true)
  assert.equal(packets.at(-1).focus, false)
})

test('fallback spectator clicks, fast-forward, blur and pause keep combat controls released', t => {
  let switches = 0
  const { key, input, press, move, speed, packets, ui } = inputFixture(t, {
    locked: false, spectate: () => { switches++; return true }
  })
  key('KeyF')
  press()
  assert.equal(switches, 1)
  assert.equal(input.sample().fire, false)
  press(2)
  window.dispatchEvent(new Event('blur'))
  key('KeyF', 'keyup')
  assert.deepEqual(speed, [true, false])
  assert.equal(ui.blocked, true)
  assert.equal(packets.at(-1).aim, false)
  assert.equal(packets.at(-1).focus, false)
  press()
  move(180, 140, 1)
  assert.equal(switches, 1)
  assert.equal(input.sample().yaw, 0)
})

test('releasing E one tick before a LAN link completes cancels it without a render frame', t => {
  const { game, player, packets, key, pulse, tick } = inputFixture(t, { mode: 'lan', map: 'storm' })
  Object.assign(player, { x: sites[0].x, z: sites[0].z })
  key('KeyE')
  for (let i = 0; i < RULES.link * 60 - 1; i++) {
    tick()
    pulse()
  }
  assert.ok(player.interact > .99 && !game.device)
  key('KeyE', 'keyup')
  tick()
  assert.equal(game.device, null)
  assert.equal(player.interact, 0)
  assert.equal(packets.at(-1).interact, false)
})

test('a LAN player brakes on release even if rendering stalls for eight ticks', t => {
  const { player, packets, key, tick } = inputFixture(t, { mode: 'lan', map: 'storm' })
  key('KeyW')
  tick(12)
  assert.ok(player.vz < -5)
  key('KeyW', 'keyup')
  tick(8)
  assert.equal(player.vz, 0)
  assert.equal(packets.at(-1).forward, 0)
})

test('only changed held controls send a key release, including opposite directions and aliases', t => {
  const { packets, key } = inputFixture(t)
  key('KeyW')
  key('KeyS')
  key('KeyS', 'keyup')
  assert.deepEqual(packets.map(p => p.forward), [1, 0, 1])
  for (const [first, second, field] of [['KeyC', 'ControlRight', 'crouch'], ['ShiftRight', 'ShiftLeft', 'walk']]) {
    key(first)
    key(second)
    const before = packets.length
    key(first, 'keyup')
    assert.equal(packets.length, before)
    key(second, 'keyup')
    assert.equal(packets.length, before + 1)
    assert.equal(packets.at(-1)[field], false)
  }
})

test('repeat, late keyup after blur, typing and one-shot releases send no extra packets', t => {
  const { packets, key } = inputFixture(t)
  key('KeyR')
  key('KeyR', 'keyup')
  key('KeyD')
  for (let i = 0; i < 30; i++) key('KeyD', 'keydown', true)
  assert.equal(packets.length, 2)
  window.dispatchEvent(new Event('blur'))
  assert.equal(packets.at(-1).focus, false)
  key('KeyD', 'keyup')
  key('KeyE')
  key('KeyE', 'keyup')
  assert.equal(packets.length, 3)
})

test('a quick jump and click between ticks both survive the release packets', t => {
  const { player, packets, key, press, release, tick, pulse } = inputFixture(t)
  key('Space')
  key('Space', 'keyup')
  assert.deepEqual(packets.map(p => p.jump), [true, false])
  press()
  release()
  tick()
  assert.ok(player.vy > 0)
  assert.equal(player.ammo, 13)
  pulse()
  tick()
  assert.equal(player.jumpHeld, false)
  assert.equal(player.trigger, false)
})

test('a mouse release is transmitted immediately, without a render frame', t => {
  const { player, packets, press, release, tick } = inputFixture(t)
  press()
  tick(15)
  assert.equal(player.ammo, 13)
  release()
  assert.equal(packets.at(-1).fire, false)
  tick()
  assert.equal(player.trigger, false)
  press()
  tick()
  assert.equal(player.ammo, 12)
})

test('Pulse preserves a release and re-press in one tick without repeating held input', t => {
  const { player, press, release, pulse, tick } = inputFixture(t)
  press()
  tick(15)
  release()
  press()
  pulse()
  tick()
  assert.equal(player.ammo, 12)
  tick(20)
  assert.equal(player.ammo, 12)
  pulse()
  tick()
  assert.equal(player.ammo, 12)
})

test('a complete between-tick click fires once, remains released and obeys cooldown', t => {
  const { player, press, release, pulse, tick } = inputFixture(t)
  press()
  release()
  pulse()
  tick()
  assert.equal(player.ammo, 13)
  assert.equal(player.trigger, false)
  press()
  release()
  tick(20)
  assert.equal(player.ammo, 13)
  press()
  release()
  tick()
  assert.equal(player.ammo, 12)
})

test('automatic gear only repeats while the button remains down', t => {
  const { player, press, release, tick } = inputFixture(t, { gear: 'gust' })
  press()
  release()
  tick(15)
  assert.equal(player.ammo, 31)
  press()
  tick(14)
  assert.ok(player.ammo <= 29)
  const held = player.ammo
  release()
  tick(15)
  assert.equal(player.ammo, held)
})
