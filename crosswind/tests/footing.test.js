import assert from 'node:assert/strict'
import test from 'node:test'
import { surfaceAt } from '../client/footing.js'
import { grain, sampleGrain } from '../client/rainstreet-maps.js'

test('footing follows authored floors, inspection covers, rails and mountain decks', () => {
  const points = [
    ['storm', -11.8, 15.7, 'wood'], ['storm', 16, 12, 'stone'],
    ['storm', 23, -10, 'stone'], ['storm', -7, 20, 'stone'],
    ['storm', 3.9, 11.1, 'metal'], ['storm', -0.72, 14, 'metal'],
    ['storm', -11, 1.22, 'metal'], ['storm', 6.26, 17.4, 'metal'],
    ['storm', 2, 5, 'asphalt'], ['storm', 2, 8, 'puddle'],
    ['cape', 0, 29, 'stone'], ['cape', -25, -11, 'metal'], ['cape', -8, 26.9, 'metal'],
    ['ridge', -3, 29, 'snow'], ['ridge', 0, 2, 'metal'], ['ridge', 22, -10, 'metal']
  ]
  for (const [map, x, z, expected] of points) {
    assert.equal(surfaceAt(map, x, z), expected, [map, x, z].join(' '))
  }
  assert.equal(surfaceAt('storm', null, null), undefined)
})

test('CPU puddle samples follow the wet-street texture across a repeating seam', () => {
  const texture = grain()
  const { width, height, data } = texture.image
  for (const channel of [0, 1]) {
    const left = data[(width - 1) * 4 + channel] / 255
    const right = data[channel] / 255
    assert.equal(sampleGrain(-0.5 / width, 0.5 / height, channel), left)
    assert.equal(sampleGrain(1 + 0.5 / width, 0.5 / height, channel), right)
    assert.ok(Math.abs(sampleGrain(0, 0.5 / height, channel) - (left + right) / 2) < 1e-8)
  }
  texture.dispose()
})
