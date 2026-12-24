import test from 'node:test'
import assert from 'node:assert/strict'
import * as L from '../client/blackout-light.js'
import { PLACES } from '../client/places.js'
import { MOODS } from '../client/blackout-moods.js'

test('every campaign place has its own file', () => assert.deepEqual(Object.keys(MOODS).sort(), PLACES.map(p => p.id).sort()))

test('the lamp goes out and comes back', () => {
  const lit = () => L.lamps.map(l => l.lit)
  for (const place of PLACES) {
    L.setLampMask(place)
    const before = lit(), at = place.stops[0].at
    L.setLampDark(at)
    assert.equal(L.lamps.filter(l => l.lit && (l.own || l.fixture || l.power >= .2)).length, 1, place.id)
    assert.equal(L.lampState.place, place.id)
    L.setLampMask(place)
    assert.deepEqual(lit(), before, place.id)
    L.setLampStop(1)
    assert.equal(L.lampState.stop, 1)
  }
  assert.ok(L.lamps.every(l => Number.isFinite(l.x + l.z)), 'a lamp at NaN blacks the whole map')
  L.setLampMask()
})
