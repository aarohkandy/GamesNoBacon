import test from 'node:test'
import assert from 'node:assert/strict'
import { createRadar } from '../client/radar.js'
import { eventCue } from '../client/audio.js'
import { EVENTS } from '../shared/round-events.js'
import { CHANGES } from '../shared/changes.js'
import { activateMap, mapId, sites, boxes, bounds } from '../shared/arena.js'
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
// The radar's own fit of the active map into its square.
const mapping = (v, axis) => {
  const fit = 324 / Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ)
  return 180 + (v - (axis === 'x' ? bounds.minX + bounds.maxX : bounds.minZ + bounds.maxZ) / 2) * fit
}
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

test('the round event is sounded once from its place and blinks there for a few seconds', t => {
  const previous = mapId, play = eventCue.play, cues = []
  t.after(() => { activateMap(previous); eventCue.play = play })
  eventCue.play = cue => cues.push(cue)
  for (const map of ['storm', 'ridge', 'cape']) {
    activateMap(map)
    for (const id of Object.keys(EVENTS[map])) {
      cues.length = 0
      const { render } = radar()
      const event = { id, phase: 'wait', since: 0, x: 3, z: -6, site: 'B' }
      const at = time => render(map === 'storm' ? tramState() : null, [], { time, city: { mask: 0, round: event } })
      at(9)
      Object.assign(event, { phase: 'warn', since: 10 })
      // The blinking ring is the only circle of 22.
      const ring = ops => {
        const i = ops.findIndex(([op, , , r]) => op === 'arc' && r === 22)
        return i < 0 ? null : ops.slice(0, i).findLast(([op]) => op === 'translate')
      }
      const first = ring(at(10.01))
      at(10.2)
      if (id === 'early' || id === 'late') {
        assert.equal(first, null, id)
        assert.equal(cues.length, 0, id)
        continue
      }
      const change = CHANGES[map].find(c => c.id === id)
      const car = boxes.find(b => b.kind === 'tram')
      const site = sites.find(s => s.id === 'B')
      const place = id === 'flare' ? { x: -4, z: 4 } : id === 'crate' || id === 'dressings' ? event
        : id === 'post' ? site : id === 'tram' ? car : null
      assert.ok(first, map + ' ' + id + ' blinks')
      if (place) {
        assert.ok(near(first[1], mapping(place.x, 'x')) && near(first[2], mapping(place.z, 'z')), map + ' ' + id + ' ' + first)
        assert.deepEqual(cues, [{ id, at: [place.x, 1, place.z] }], map + ' ' + id)
      } else {
        assert.ok(change, id)
        assert.equal(cues.length, 0, 'main.js sounds a change itself: ' + id)
      }
      assert.equal(ring(at(10.01 + .32)), null, id + ' is off between blinks')
      assert.ok(ring(at(10.01 + 4.52)), id)
      assert.equal(ring(at(15.5)), null, id + ' stops')
      assert.ok(cues.length <= 1, id)
    }
  }
})

test('someone who joins long after the line gets neither', t => {
  const previous = mapId, play = eventCue.play, cues = []
  t.after(() => { activateMap(previous); eventCue.play = play })
  eventCue.play = cue => cues.push(cue)
  activateMap('storm')
  const ops = radar().render(tramState(), [], { time: 60, city: { mask: 0, round: { id: 'flare', phase: 'on', since: 12 } } })
  assert.equal(cues.length, 0)
  assert.ok(!ops.some(([op, , , r]) => op === 'arc' && r === 22))
})
