import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step, joinGame } from '../shared/game.js'
import { activateMap, tramShift } from '../shared/arena.js'
import { PANELS, TRAM_DISTANCE, TRAM_SECONDS, TRAM_HOLD } from '../shared/tram.js'
import { clearPath, visible } from '../shared/physics.js'
import { snapshot } from '../server/host.js'

function lineup() {
  const g = createGame({ map: 'storm', mode: 'lan' })
  const p = joinGame(g, { name: 'Rain', team: 'a' })
  for (const q of g.players) q.bot = false
  g.remaining = .01
  step(g)
  return {g, p}
}

const run = (g, seconds, active = []) => {
  const commands = new Map(active.map(p => [p.id, { interact: true, yaw: p.yaw, pitch: 0, forward: 0, strafe: 0 }]))
  for (let j = 0; j < Math.ceil(seconds * 60); j++) step(g, commands, 1 / 60)
}

test('either rail panel can open the avenue exactly once, interrupting a hold cancels it', () => {
  try {
    for (const panel of PANELS) {
      const { g, p } = lineup()
      Object.assign(p, { x: panel.x, z: panel.z + panel.side })
      assert.equal(clearPath(0, 4, 0, -3), false)
      assert.equal(visible(0, 4, 0, -3), false)
      run(g, 1, [p])
      assert.match(p.action, /tram/i)
      assert.ok(p.interact > .4 && p.interact < 1)
      run(g, .05)
      assert.equal(p.interact, 0)
      run(g, TRAM_HOLD + .1, [p])
      assert.equal(g.tram.activatedBy, p.id)
      assert.equal(g.tram.moving, true)
      assert.equal(p.money, 800)
      run(g, TRAM_SECONDS * .5)
      assert.ok(tramShift > 5 && tramShift < 8)
      assert.equal(snapshot(g, 0, p).tram.shift, tramShift)
      run(g, TRAM_SECONDS * .5 + .1)
      assert.equal(g.tram.shift, TRAM_DISTANCE)
      assert.equal(g.tram.moving, false)
      assert.equal(clearPath(0, 4, 0, -3), true)
      assert.equal(visible(0, 4, 0, -3), true)
      assert.equal(clearPath(12, 4, 12, -3), false)
      run(g, TRAM_HOLD + .1, [p])
      assert.equal(g.events.filter(e => e.type === 'tram').length, 1)
      g.remaining = .015
      run(g, 5.1)
      assert.equal(g.phase, 'buy')
      assert.equal(g.tram.activatedBy, p.id)
      assert.equal(g.tram.shift, TRAM_DISTANCE)
      assert.equal(g.tram.moving, false)
      assert.equal(clearPath(0, 4, 0, -3), true)
      assert.deepEqual(g.ledger.map(e => [e.round, e.name, e.change]), [[1, p.name, 'tram']])
      g.phase = 'finished'
      g.remaining = .01
      step(g)
      assert.equal(g.tram.shift, 0, 'a rematch puts the tram back')
      assert.equal(g.ledger.length, 0)
      assert.equal(clearPath(0, 4, 0, -3), false)
    }
  } finally {
    activateMap('cape')
  }
})

test('opposing simultaneous activations transfer only one signal and other games stay unaffected', () => {
  try {
    const {g,p} = lineup()
    const q = g.players[5]
    for (const [i, actor] of [p,q].entries()) {
      const panel = PANELS[i]
      Object.assign(actor, { x: panel.x, z: panel.z + panel.side })
    }
    run(g, TRAM_HOLD + .1, [p,q])
    assert.equal(g.events.filter(e => e.type === 'tram').length, 1)
    assert.ok([p.id, q.id].includes(g.tram.activatedBy))
    run(g, TRAM_SECONDS + .1)
    const separate = lineup()
    assert.equal(separate.g.tram.shift, 0)
    assert.equal(clearPath(0,4,0,-3), false)
    step(g)
    assert.equal(clearPath(0,4,0,-3), true)
    step(separate.g)
    assert.equal(clearPath(0,4,0,-3), false)
    assert.equal(createGame({map:'ridge'}).tram, null)
  } finally {
    activateMap('cape')
  }
})
