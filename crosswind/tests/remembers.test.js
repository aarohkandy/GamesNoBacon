// Every night from Tuesday answers to the night before, in the street, aloud and on the last page.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MATCHES, newSave } from '../shared/campaign.js'
import { plain } from '../client/voice.js'
import { SAID, SEEN, remembered, foretold, remark } from '../client/remembers.js'

const manifest = JSON.parse(readFileSync(new URL('../public/voice/lines.json', import.meta.url), 'utf8'))
const after = (i, won, record = {}) => ({ ...newSave(), match: won ? i + 1 : i, won: Array.from({ length: i + 1 }, (_, k) => k === i ? won : true),
  nights: Array.from({ length: i + 1 }, (_, k) => k === i ? { won, ...record } : {}) })

test('each night after a held one and after a lost one shows a different thing, with its line', () => {
  for (let i = 0; i < 6; i++) {
    const day = MATCHES[i + 1].day, held = remembered(after(i, true), day), lost = remembered(after(i, false), day)
    assert.notEqual(held, lost, day)
    for (const id of [held, lost]) assert.ok(SAID[id] && SEEN[id], day + ' ' + id)
  }
  assert.equal(remembered(after(5, true, { home: 2 }), 'Sunday'), 'sun_home')
  assert.equal(remembered(after(5, true, { shot: 1 }), 'Sunday'), 'sun_shot')
  assert.equal(remembered(newSave(), 'Monday'), null)
  assert.equal(remembered(newSave(), 'Tuesday'), null)
})

test('the last page of every night names what comes of it', () => {
  for (let i = 0; i < 7; i++) for (const won of [true, false]) {
    const next = foretold(after(i, won), i)
    assert.ok(next?.[0] && next[1] && !/nothing/i.test(next.join(' ')), MATCHES[i].day + ' ' + won)
  }
})

test('every line has a recording of its words, and Nan speaks when Davy was hurt', () => {
  for (const [id, text] of Object.entries(SAID)) assert.equal(plain(manifest['remember_' + id]?.[0] ?? ''), plain(text), id)
  const save = after(1, true, { mate: { name: 'Davy Rue', falls: 4 } })
  const game = { round: 1, phase: 'buy', time: 0, seed: 3, players: [{ mate: true, name: 'Nan Rue', team: 'a' }] }
  remark(game, { team: 'a' }, 'Wednesday', false, 0, save)
  assert.equal(remark(game, { team: 'a' }, 'Wednesday', false, 1000, save).file, 'remember_nan')
  assert.equal(remark(game, { team: 'a' }, 'Wednesday', false, 2000, save), null, 'once a night')
})
