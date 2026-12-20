import assert from 'node:assert/strict'
import test from 'node:test'
import { createInput } from '../client/input.js'
import { queueInput, stepRoom } from '../server/host.js'
import { sites } from '../shared/arena.js'
import { buy, createGame, joinGame } from '../shared/game.js'

// Drive the real input handlers and match ticks independently. A slow frame
// on the client must not keep a released button held on the host.
function setup(t) {
  const canvas = new EventTarget()
  const doc = Object.assign(new EventTarget(), { pointerLockElement: canvas })
  for (const [key, value] of [['document', doc], ['window', new EventTarget()]]) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  const game = createGame({ mode: 'lan' })
  const player = joinGame(game, { team: 'a' })
  for (const p of game.players) p.bot = false
  assert.ok(buy(game, player, 'vector'))
  player.cooldown = 0
  game.phase = 'live'
  const room = { game, inputs: new Map() }
  const ui = { blocked: false, showScores() {} }
  const packets = []
  const pulse = () => {
    const packet = input.sample(true)
    packets.push(packet)
    queueInput(room.inputs, player, packet, game.time * 1000)
  }
  const input = createInput(canvas, ui, {
    hasMatch: () => true, current: () => player, spectate: () => false,
    motion: { apply: sample => sample }, pulse
  })
  t.after(() => input.clear())
  const key = (code, pressed) => doc.dispatchEvent(Object.assign(new Event(pressed ? 'keydown' : 'keyup'), { code }))
  const mouse = (button, pressed) => (pressed ? canvas : doc)
    .dispatchEvent(Object.assign(new Event(pressed ? 'mousedown' : 'mouseup'), { button }))
  function advance(ticks) {
    for (let i = 0; i < ticks; i++) stepRoom(room, game.time * 1000)
  }
  return { game, player, key, mouse, pulse, packets, advance, ui }
}

for (const device of ['mouse', 'keyboard']) {
  test(device + ' release stops an automatic burst through a 200 ms render gap', t => {
    const { player, key, mouse, advance } = setup(t)
    const trigger = held => device === 'mouse' ? mouse(0, held) : key('KeyF', held)
    const full = player.ammo
    trigger(true)
    advance(2)
    assert.equal(player.ammo, full - 1)
    trigger(false)
    advance(12)
    assert.equal(player.ammo, full - 1)
    assert.equal(player.trigger, false)
  })
}

test('a tap between host ticks spends exactly one round while focus stays held', t => {
  const { key, mouse, player, advance } = setup(t)
  const full = player.ammo
  key('KeyF', true)
  key('KeyF', false)
  mouse(2, true)
  advance(1)
  assert.equal(player.ammo, full - 1)
  advance(11)
  assert.equal(player.ammo, full - 1)
  assert.equal(player.trigger, false)
  assert.equal(player.aim, true)
})

test('a fresh held press supersedes a pending tap and stops on the next release', t => {
  const { mouse, player, advance } = setup(t)
  const full = player.ammo
  mouse(0, true)
  mouse(0, false)
  mouse(0, true)
  advance(12)
  assert.equal(player.ammo, full - 2)
  assert.equal(player.trigger, true)
  mouse(0, false)
  advance(12)
  assert.equal(player.ammo, full - 2)
  assert.equal(player.trigger, false)
})

test('releasing E immediately before completion cancels an uplink even if rendering stalls', t => {
  const { game, player, key, advance, pulse } = setup(t)
  Object.assign(player, { x: sites[0].x, z: sites[0].z })
  key('KeyE', true)
  for (let i = 0; i < 59; i++) {
    advance(3)
    pulse()
  }
  assert.ok(player.interact > .98 && player.interact < 1)
  key('KeyE', false)
  advance(6)
  assert.equal(game.device, null)
  assert.equal(player.interact, 0)
})

test('releasing movement and focus preserves a held trigger and ignores unmatched releases', t => {
  const { key, mouse, advance, player, packets, ui } = setup(t)
  key('KeyW', true)
  mouse(2, true)
  mouse(0, true)
  advance(2)
  assert.ok(player.aim && player.vz < 0)
  key('KeyW', false)
  mouse(2, false)
  advance(1)
  assert.deepEqual([packets.at(-1).forward, player.aim, player.trigger], [0, false, true])
  const count = packets.length
  key('KeyW', false)
  mouse(2, false)
  ui.blocked = true
  mouse(0, false)
  assert.equal(packets.length, count)
})
