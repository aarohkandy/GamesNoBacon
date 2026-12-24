import test from 'node:test'
import assert from 'node:assert/strict'
import { weekLines } from '../client/front-page.js'
import { MATCHES, newSave } from '../shared/campaign.js'

test('the last paper gives each night one line that says what happened', () => {
  const nights = []
  nights[3] = { mate: { name: 'Davy Rue', falls: 3 } }
  nights[5] = { home: 2, shot: 1, mate: { name: 'Nan Rue', falls: 0 } }
  const save = { ...newSave(), match: 7, won: [true, false, true, false, true, true, false], nights, changes: [{ match: 2, map: 'storm', id: 'crane' }] }
  const lines = weekLines(save)
  assert.deepEqual(lines.map(l => [l.day, l.held]), MATCHES.map((m, i) => [m.day, save.won[i]]))
  assert.match(lines[2].text, /crane/i)
  assert.match(lines[3].text, /Davy Rue is in the infirmary/)
  assert.match(lines[5].text, /Nan Rue came home whole\. 2 soldiers went home\. One was shot asking to go/)
  for (const l of lines) assert.ok(l.text.length > 10 && l.text.length < 150, l.text)
  // An old save without records still prints.
  assert.equal(weekLines(newSave()).length, 7)
})
