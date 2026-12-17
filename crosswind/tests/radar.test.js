import test from 'node:test'
import assert from 'node:assert/strict'
import { createRadar } from '../client/radar.js'
import { activateMap, mapId, sites } from '../shared/arena.js'
import { PANELS, tramState, TRAM_DISTANCE } from '../shared/tram.js'

// Keep the cached base layer separate from each frame just like the HUD.
function radar() {
  const base = [], frame = []
  function context(log) {
    return new Proxy({}, {
      get: (_, method) => (...args) => log.push([method, ...args]),
      set: (_, field, value) => { log.push([field, value]); return true }
    })
  }
  const canvas = {
    width: 360, height: 360,
    ownerDocument: { createElement: () => ({ getContext: () => context(base) }) },
    getContext: () => context(frame)
  }
  const draw = createRadar(canvas)
  return { base, render(tram, players = [], state = {}, team = 'a') {
    frame.length = 0
    draw({ tram, phase: 'live', time: 0, round: 1, players, ...state }, { team, alive: false })
    return frame
  } }
}

const scale = 4.5
const center = x => 180 + x * scale
const near = (a, b) => Math.abs(a - b) < .001
const car = ([op, , , w, h]) => op === 'fillRect' && near(w, 10.6 * scale) && near(h, 2.66 * scale)
const controls = ops => PANELS.filter(panel => ops.some(([op, x, y]) =>
  op === 'translate' && near(x, center(panel.x)) && near(y, center(panel.z))))

test('Blackwater draws a single moving tram and switches off both rail controls after activation', t => {
  const previous = mapId
  t.after(() => activateMap(previous))
  activateMap('storm')
  const { base, render } = radar()
  assert.equal(base.filter(car).length, 0, 'tram must not remain on the cached layer')
  for (const shift of [0, TRAM_DISTANCE / 2, TRAM_DISTANCE]) {
    const moving = shift > 0 && shift < TRAM_DISTANCE
    const ops = render({ ...tramState(), shift, moving, activatedBy: shift ? 0 : null })
    const cars = ops.filter(car)
    assert.equal(cars.length, 1)
    const [, x, y, width, height] = cars[0]
    assert.ok(near(x + width / 2, center(.1 + shift)))
    assert.ok(near(y + height / 2, center(.5)))
    assert.equal(controls(ops).length, shift ? 0 : PANELS.length)
    if (shift) assert.equal(ops.some(([op]) => op === 'moveTo'), moving)
  }
})

test('Cape and Ridge show no tram overlays', t => {
  const previous = mapId
  t.after(() => activateMap(previous))
  for (const id of ['cape', 'ridge']) {
    activateMap(id)
    const { render } = radar()
    for (const tram of [null, tramState()]) {
      const ops = render(tram)
      assert.equal(ops.filter(car).length, 0)
      assert.equal(controls(ops).length, 0)
    }
  }
})

test('a teammate cannot reveal a server-hidden contact on the radar', t => {
  const previous = mapId
  t.after(() => activateMap(previous))
  activateMap('storm')
  const ally = { id: 1, team: 'a', alive: true, x: 0, z: 6, yaw: 0, pitch: 0 }
  const enemy = { ...ally, id: 2, team: 'b', z: 3 }
  for (const hidden of [true, false]) {
    const ops = radar().render(tramState(), [ally, { ...enemy, hidden }])
    const marked = ops.some(([op, x, y]) => op === 'translate' &&
      near(x, center(enemy.x)) && near(y, center(enemy.z)))
    assert.equal(marked, !hidden)
  }
})

test('a team call pulses briefly on the selected site, then keeps its colored pin through live play', () => {
  const { render } = radar()
  for (const [team, color, site] of [['a', '#ff864f', sites[0]], ['b', '#49d8d6', sites[1]]]) {
    const call = { site: site.id, by: 'Robin', at: 10 }
    const start = render(null, [], { phase: 'buy', time: 10.2, call }, team)
    const rings = start.filter(([op]) => op === 'arc')
    assert.equal(rings.length, 2)
    assert.ok(rings.every(([, x, y]) => near(x, center(site.x)) && near(y, center(site.z))))
    assert.ok(start.some(([op, value]) => op === 'strokeStyle' && value === color))
    const later = render(null, [], { time: 13, call }, team)
    assert.equal(later.filter(([op]) => op === 'arc').length, 1)
    assert.ok(later.some(([op, value]) => op === 'fillStyle' && value === color))
    assert.deepEqual(later.filter(([op]) => op === 'fillText').map(([, text]) => text), ['A', 'B'])
  }
})

test('a linked device and round results suppress stale calls', () => {
  const { render } = radar()
  const call = { site: 'A', by: 'Robin', at: 0 }
  for (const state of [{ phase: 'end' }, { phase: 'finished' },
    { device: { ...sites[0], site: 'A', remaining: 30 } },
    { device: { ...sites[1], site: 'B', remaining: 30 } }]) {
    const clean = render(null, [], state).slice()
    assert.deepEqual(render(null, [], { ...state, call }), clean)
  }
})
