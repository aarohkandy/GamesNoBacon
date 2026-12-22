import assert from 'node:assert/strict'
import test from 'node:test'
import { createInput } from '../client/input.js'
import { queueInput, stepRoom } from '../server/host.js'
import { buy, createGame } from '../shared/game.js'

function mouseFixture(t, gear = '') {
  const oldDocument = globalThis.document, oldWindow = globalThis.window
  const canvas = new EventTarget()
  globalThis.document = Object.assign(new EventTarget(), { pointerLockElement: canvas })
  globalThis.window = new EventTarget()
  t.after(() => {
    if (oldDocument === undefined) delete globalThis.document
    else globalThis.document = oldDocument
    if (oldWindow === undefined) delete globalThis.window
    else globalThis.window = oldWindow
  })
  const game = createGame({ money: 3200 })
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
  const input = createInput(canvas, { blocked: false, showScores() {} }, {
    hasMatch: () => true, spectate: () => false, pulse,
  })
  const tick = (frames = 1) => {
    for (let i = 0; i < frames; i++) stepRoom(room, game.time * 1000)
  }
  const mouse = (target, type) => target.dispatchEvent(Object.assign(new Event(type), { button: 0 }))
  return {
    player, packets, pulse, tick,
    press: () => mouse(canvas, 'mousedown'),
    release: () => mouse(document, 'mouseup'),
  }
}

test('a mouse release is transmitted immediately, without a render frame', t => {
  const { player, packets, press, release, tick } = mouseFixture(t)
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
  const { player, press, release, pulse, tick } = mouseFixture(t)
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
  const { player, press, release, pulse, tick } = mouseFixture(t)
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
  const { player, press, release, tick } = mouseFixture(t, 'gust')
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
