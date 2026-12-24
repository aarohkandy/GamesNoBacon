import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, joinGame, step } from '../shared/game.js'
import {
  MATCHES, FINAL, SAVE_KEY, newSave, loadSave, storeSave, matchOptions, finishMatch, letGo, weekWon, ending, verdict
} from '../shared/campaign.js'

const storage = () => {
  const data = new Map()
  return { getItem: k => data.get(k) ?? null, setItem: (k, v) => { data.set(k, String(v)) } }
}
// Bits follow CHANGES.storm: hydrant 1, chandlery 2, crane 4, fusebox 8, and the tram 16.
const report = (winner, mask, ledger = []) => ({ winner, city: { mask }, ledger })

test('match 1 damage carries into match 2, and a loss replays the same city', () => {
  const start = newSave()
  const first = matchOptions(start)
  assert.equal(first.mask, 0)
  assert.equal(first.team, 'a')

  const lost = finishMatch(start, report('b', 18))
  assert.equal(lost.match, 0)
  // The city is the same; the company is one level easier after a defeat.
  assert.deepEqual(matchOptions(lost), { ...first, foeLevel: Math.round((first.foeLevel - 1) * 10) / 10 })

  const ledger = [{ round: 2, name: 'Osei', team: 'a', change: 'tram' }, { round: 3, name: 'Kite', team: 'a', change: 'chandlery' }]
  const won = finishMatch(lost, report('a', 18, ledger))
  assert.equal(won.match, 1)
  assert.deepEqual(won.changes.map(c => [c.id, c.name, c.round]), [['tram', 'Osei', 2], ['chandlery', 'Kite', 3]])

  const second = matchOptions(won)
  assert.equal(second.team, 'b')
  assert.equal(second.mask, 16 | 2 | 1, 'tram east, chandlery open, standpipe starts broken')
  const game = createGame(second)
  assert.equal(game.city.mask, 19)
  assert.equal(game.tram.shift, 12)
})

test('the last night keeps only the three newest marks', () => {
  const save = {
    ...newSave(), match: 6, maskByMap: { storm: 31 },
    changes: ['hydrant', 'chandlery', 'tram', 'fusebox', 'crane'].map((id, i) => ({ match: i % 3, map: 'storm', id, name: '', round: 1 }))
  }
  const last = matchOptions(save)
  assert.equal(last.mask, 4 | 8 | 16)
})

test('all seven matches run a round', () => {
  for (const [match, config] of MATCHES.entries()) {
    const options = matchOptions({ ...newSave(), match })
    const g = createGame({ ...options, seed: 7 + match })
    assert.ok(joinGame(g, { team: options.team, name: 'Striker' }), config.title)
    assert.equal(g.map, config.map)
    assert.equal(g.level, config.level)
    assert.equal(g.wins, config.wins)
    for (let i = 0; i < 4000 && g.phase !== 'end'; ++i) step(g, new Map(), 1 / 30)
    assert.equal(g.phase, 'end', config.title)
  }
})

test('a reload resumes the same night', () => {
  const store = storage()
  assert.deepEqual(loadSave(store), newSave())
  const save = finishMatch(newSave(), report('a', 8))
  storeSave(store, save)
  assert.deepEqual(loadSave(store), save)
  assert.equal(matchOptions(loadSave(store)).mask, 8 | 1)
  store.setItem(SAVE_KEY, '{broken')
  assert.deepEqual(loadSave(store), newSave())
})

test('a lost week still reaches its own last page', () => {
  let save = newSave()
  for (const [i, match] of MATCHES.entries()) {
    save = finishMatch(save, report(match.side === 'attack' ? 'b' : 'a', 31))
    assert.equal(save.match, i, 'a loss waits on the same night')
    save = letGo(save)
  }
  assert.equal(save.match, MATCHES.length)
  assert.deepEqual(save.maskByMap, {})
  assert.equal(weekWon(save), false)
  assert.notDeepEqual(ending(save), FINAL)
  assert.deepEqual(loadSave({ getItem: () => JSON.stringify(save) }), save)
})

test('the week counts, with the broadcast counting twice', () => {
  const save = finishMatch({ ...newSave(), match: 6, won: [true, true, true, true, false, false] }, report('a', 0))
  assert.equal(save.match, MATCHES.length)
  assert.deepEqual(ending(save), FINAL)
  assert.equal(verdict({ ...newSave(), won: [false, false, false, false, false, false, true] }), 'lost')
  assert.equal(verdict({ ...newSave(), won: [true, false, false, false, false, false, true] }), 'settled')
  assert.equal(verdict({ ...newSave(), won: [true, true, true, true, true, true] }), 'won')
})

test('a lost night he sat out eases nothing on the retry', () => {
  const start = newSave()
  const idle = finishMatch(start, { ...report('b', 0), night: { tried: false } })
  assert.equal(matchOptions(idle).foeLevel, matchOptions(start).foeLevel)
  const fought = finishMatch(idle, { ...report('b', 0), night: { tried: true } })
  assert.equal(fought.lost.times, 1)
  // Sitting out afterwards neither adds a step nor takes back the one he earned.
  assert.equal(finishMatch(fought, { ...report('b', 0), night: { tried: false } }).lost.times, 1)
})

// One round lost by the man in the seat's side, then the next one begins.
function lose(g, seat, input) {
  const run = until => { for (let i = 0; i < 20000 && !until(); i++) step(g, new Map([[seat.id, { ...input }]]), 1 / 30) }
  run(() => g.phase === 'live')
  run(() => seat.acted || !input.forward)
  for (const p of g.players) if (p.team !== g.foeTeam) p.hp = 0, p.alive = false
  run(() => g.phase === 'buy')
}

test('within a match the company eases only for a man who acted', () => {
  const options = matchOptions({ ...newSave(), match: 1 })
  for (const [input, eased] of [[{}, false], [{ forward: 1, yaw: 0 }, true]]) {
    const g = createGame({ ...options, seed: 5 })
    const seat = joinGame(g, { team: options.team, name: 'Seat' })
    const before = g.foeLevel
    lose(g, seat, input)
    assert.equal(g.night.tried, eased)
    assert.equal(g.foeLevel < before, eased, JSON.stringify(input))
  }
})
