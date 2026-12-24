import assert from 'node:assert/strict'
import test from 'node:test'
import { newDeeds, tally, deedLines, weekDeeds } from '../client/campaign-ui.js'
import { MATCHES, SAVE_KEY, newSave, loadSave, finishMatch, didNothing } from '../shared/campaign.js'
import { remark } from '../client/remembers.js'

const me = { id: 11, name: 'Rookie', team: 'a', kills: 2, assists: 0 }
const state = {
  players: [me, { id: 2, name: 'Davy Rue', team: 'a', alive: true }, { id: 6, name: 'Ciro', team: 'b' }, { id: 7, name: 'Hale', team: 'b' }],
  feed: [{ killer: 'Rookie', victim: 'Ciro', gun: 'vector' }],
  ledger: [{ name: 'Rookie', change: 'crane' }, { name: 'Sora', change: 'hydrant' }],
  events: [
    { n: 1, time: 10, type: 'hit', id: 2, by: 6 }, { n: 2, time: 11, type: 'hit', id: 6, by: 11 },
    { n: 3, time: 11, type: 'death', id: 6, by: 11 }, { n: 4, time: 30, type: 'death', id: 7, by: 2 },
    { n: 5, time: 40, type: 'link', id: 11, site: 'A' }, { n: 6, time: 50, type: 'unlink', id: 2, site: 'B' }
  ]
}

test('only what the man in the seat did is counted, once', () => {
  const d = newDeeds(), seen = {}
  tally(d, seen, state, me)
  tally(d, seen, state, me)
  assert.deepEqual(d.dropped, { Ciro: 1 })
  assert.deepEqual([d.set, d.cut, d.covered, d.marks, d.gun], [['A'], [], ['Davy Rue'], ['crane'], { vector: 1 }])
  const said = deedLines(d).join(' ')
  assert.match(said, /You dropped 2: Ciro and 1 more\. You set the wire at A\. You covered Davy Rue\./)
  assert.doesNotMatch(said, /Sora|Hale|cut/)
})

test('the night\u2019s own thing is his when his hands did it', () => {
  const d = newDeeds(), seen = {}, man = { ...me, kills: 0, assists: 0, action: 'Tell him to go home' }
  const at = state => ({ players: [man], ledger: [], events: [], deed: { boys: [{ id: 6, state }] } })
  tally(d, seen, at('waiting'), man)
  tally(d, seen, at('going'), { ...man, assists: 1, action: '' })
  tally(d, seen, { ...at('going'), events: [{ n: 1, type: 'cable', id: 11 }, { n: 2, type: 'crate', id: 2 }] }, { ...man, assists: 1, action: '' })
  assert.deepEqual(deedLines(d), ['You sent a boy home.', 'You cut the balloon\u2019s cable.'])
})

test('Wednesday\u2019s boy is kept and said in one plain line', () => {
  const wednesday = { ...newSave(), match: 2, won: [true, true] }
  const over = extra => ({ phase: 'finished', winner: 'a', score: { a: 3, b: 0 }, players: [], ledger: [], city: { mask: 0 }, ...extra })
  const d = tally(newDeeds(), {}, { players: [], events: [], ledger: [], boySpared: true }, { ...me, kills: 0 })
  assert.equal(didNothing(d), false)
  const spared = finishMatch(wednesday, over({ boySpared: true }), d)
  assert.equal(spared.boy, 'spared')
  assert.equal(weekDeeds(spared)[2], 'Wednesday, held. You had the cable in your hands, and let him stay.')
  assert.equal(finishMatch(wednesday, over({ boyGone: true, boySpared: true })).boy, 'cut')
  assert.equal(finishMatch(wednesday, over()).boy, undefined)
  assert.equal(finishMatch(newSave(), over({ boyGone: true })).boy, undefined)
})

test('a night of nothing is nobody\u2019s credit, and the deeds survive a reload', () => {
  const idle = tally(newDeeds(), {}, { players: state.players, events: [], ledger: [] }, { ...me, kills: 0 })
  assert.ok(didNothing(idle))
  assert.deepEqual(deedLines(idle), [])
  const over = { phase: 'finished', winner: 'a', score: { a: 3, b: 0 }, players: [], ledger: [], events: [], city: { mask: 0 } }
  let save = finishMatch(newSave(), over, idle)
  save = finishMatch(save, over, tally(newDeeds(), {}, state, me))
  const back = loadSave({ getItem: key => key === SAVE_KEY ? JSON.stringify(save) : null })
  assert.deepEqual(back.deeds, save.deeds)
  const rows = weekDeeds(back)
  assert.equal(rows.length, MATCHES.length)
  assert.equal(rows[0], 'Monday. Held without you.')
  assert.equal(rows[1], 'Tuesday, lost. You dropped 2, set the wire at A, covered Davy Rue.')
  // An old save has no deeds: it says who held, and claims nothing either way.
  const old = loadSave({ getItem: () => JSON.stringify({ match: 1, won: [true] }) })
  assert.equal(weekDeeds(old)[0], 'Monday, held.')
})

test('nobody thanks him for a night he did nothing in', () => {
  const save = { ...newSave(), match: 1, won: [true], deeds: [newDeeds()] }
  const game = { round: 1, phase: 'buy', seed: 3, time: 1, players: [] }
  remark(game, { team: 'a' }, 'Tuesday', false, 0, save)
  assert.equal(remark(game, { team: 'a' }, 'Tuesday', false, 1000, save), null)
})
