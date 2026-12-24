// A rule the server does not know is silently dropped, and the night plays without it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { matchOptions } from '../server/host.js'
import { MATCHES, newSave, matchOptions as nightOptions, replayOptions } from '../shared/campaign.js'

test('the server keeps every rule each night of the week sends', () => {
  const week = { ...newSave(), won: [true, true, true, true, true, true], nights: [] }
  for (let i = 0; i < MATCHES.length; i++) {
    for (const options of [nightOptions({ ...week, match: i }), replayOptions({ ...week, match: MATCHES.length }, i)]) {
      // The browser sends these three apart from the night's rules.
      const rules = { ...options }
      for (const key of ['map', 'team', 'level']) delete rules[key]
      assert.deepEqual(matchOptions(JSON.parse(JSON.stringify(rules))), rules, MATCHES[i].day)
    }
  }
  const landmarks = ['searchlight', 'tram-down:burning']
  assert.deepEqual(matchOptions({ landmarks }), { landmarks })
  assert.equal(matchOptions({ landmarks: Array(9).fill('a') }), null)
  assert.equal(matchOptions({ landmarks: ['../x'] }), null)
  assert.equal(matchOptions({ mate: '<img>' }), null)
  assert.equal(matchOptions({ site: 'C' }), null)
  assert.equal(matchOptions({ broadcast: ['x'.repeat(121)] }), null)
})
