import assert from 'node:assert/strict'
import test from 'node:test'
import { canonical, createInput, keyName, setKeys } from '../client/input.js'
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

test('a moved key does the old job and the key it left does nothing', t => {
  t.after(() => setKeys({}))
  setKeys({ reload: 'KeyT' })
  assert.equal(canonical('KeyT'), 'KeyR')
  assert.equal(canonical('KeyR'), null)
  assert.equal(canonical('KeyW'), 'KeyW')
  assert.equal(keyName('reload'), 'T')
})

test('Ctrl is not crouch where Ctrl+W would close the tab, and looking away stops the match', t => {
  const old = ['window', 'document', 'navigator'].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)])
  const canvas = new EventTarget()
  const set = (name, value) => Object.defineProperty(globalThis, name, { configurable: true, writable: true, value })
  set('window', new EventTarget())
  set('document', Object.assign(new EventTarget(), { pointerLockElement: null, fullscreenElement: null }))
  set('navigator', { platform: 'Win32' })
  t.after(() => {
    for (const [name, descriptor] of old) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor)
      else delete globalThis[name]
    }
  })
  const calls = []
  const ui = {
    blocked: false, buyOpen: false, over: false, showScores() {}, notify: text => calls.push(text),
    closeBuy() { calls.push('stores shut'); this.buyOpen = false; this.blocked = false }
  }
  const input = createInput(canvas, ui, { hasMatch: () => true, pulse() {}, pause: () => calls.push('paused') })
  const press = (code, extra) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { code, ...extra })
    document.dispatchEvent(event)
    return event
  }
  press('ControlLeft', { ctrlKey: true })
  assert.equal(input.sample().crouch, false)
  assert.match(calls.pop(), /Crouch is C/)
  press('KeyC')
  assert.equal(input.sample().crouch, true)
  ui.buyOpen = ui.blocked = true
  window.dispatchEvent(new Event('blur'))
  assert.deepEqual(calls, ['stores shut', 'paused'])
  const leaving = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(leaving)
  assert.equal(leaving.defaultPrevented, true)
})
