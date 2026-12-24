// Every line the game can put on screen as speech has a recording of exactly those words.
// The lines are enumerated from the campaign's own writing: each telegram over the nights a player
// can have, each briefing, each Sunday sentence, each ending. A line with no recording stays silent,
// so a missing one here is a line nobody hears.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { plain } from '../client/voice.js'
import { MATCHES, VERDICTS, broadcastFor, briefing, changeText, ending, letter } from '../shared/campaign.js'

const at = path => new URL('../' + path, import.meta.url)
const manifest = JSON.parse(readFileSync(at('public/voice/lines.json'), 'utf8'))
// The screen words of each recording, as the client matches them (client/voice.js, load).
const recorded = new Set(Object.values(manifest).map(([text]) => plain(text)))

// Change marks a Sunday broadcast can report (shared/campaign.js PHRASES).
const MARKS = ['tram', 'hydrant', 'chandlery', 'crane', 'fusebox', 'shutter', 'column', 'drift', 'net', 'sluice', 'bond']
const MATE = [null, 'Davy Rue', 'Nan Rue']

function spokenLines() {
  const lines = new Map() // plain words -> where the game shows them
  const add = (line, from) => { if (!lines.has(plain(line))) lines.set(plain(line), from) }
  const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

  for (let i = 0; i < MATCHES.length; i++) {
    for (const line of [...MATCHES[i].before, ...MATCHES[i].won, ...MATCHES[i].lost]) add(line, DAYS[i] + ' telegram')
    for (const mate of [null, { name: 'Davy Rue', falls: 0, tags: 0 }, { name: 'Davy Rue', falls: 1, tags: 1 }, { name: 'Davy Rue', falls: 3, tags: 0 }, { name: 'Nan Rue', falls: 0, tags: 1 }, { name: 'Nan Rue', falls: 3, tags: 0 }]) {
      for (const won of [true, false]) for (const tram of [false, true]) for (const shot of [0, 1, 2, 3]) for (const home of [0, 1, 2, 3, 4, 5])
        for (const wire of [0, 1]) for (const burned of [false, true]) for (const air of [0, 1, 2, 3]) for (const cut of [0, 1, 2]) for (const cleared of [0, 1, 2]) for (const time of [0, 1]) {
          const night = { won, tram, shot, home, wire, burned, air, cut, cleared, time, mate: i ? mate : null }
          for (const line of letter(i, night)) add(line, DAYS[i] + (won ? ' won' : ' lost') + ' telegram')
        }
    }
    // Tonight's briefing after a defeat, with each man who could be beside the player.
    for (const mateName of MATE) for (const falls of [0, 1, 3]) for (const won of [true, false]) {
      const nights = Array.from({ length: MATCHES.length }, () => ({ mate: null }))
      if (i) nights[i - 1] = { mate: mateName ? { name: mateName, falls, tags: 0 } : null, won, shot: 0, home: 0, wire: 0, burned: false, air: 0, cut: 0, cleared: 0, time: 0, tram: false }
      const save = { match: i, won: Array.from({ length: MATCHES.length }, (_, k) => k < i ? won : undefined), nights, changes: [] }
      for (const line of briefing(save)) add(line, DAYS[i] + ' briefing')
    }
  }
  // Sunday's broadcast, one sentence at a time, for each mark the week can leave.
  const weeks = []
  for (let m = 0; m < 1 << 7; m++) weeks.push(Array.from({ length: 7 }, (_, k) => !!(m >> k & 1)))
  for (const won of weeks) for (const line of ending({ won })) add(line, 'ending')
  for (const verdict of Object.values(VERDICTS)) for (const line of verdict.lines) add(line, 'ending')
  for (const won of weeks) for (const mark of MARKS) for (const home of [0, 1, 2, 3, 4, 5]) for (const mateName of MATE) for (const tram of [false, true]) {
    const nights = Array.from({ length: MATCHES.length }, (_, k) => ({
      home: k === 5 ? home : 0, tram: tram && k === 0,
      mate: mateName && k > 0 ? { name: k % 2 ? mateName : 'Davy Rue', falls: 1, tags: 1 } : null
    }))
    const save = { match: MATCHES.length - 1, won, nights, changes: [{ map: 'storm', id: mark }] }
    for (const sentence of broadcastFor(save)) add(sentence, 'broadcast')
  }
  return lines
}

test('every line the game can show as speech has a recording of exactly those words', () => {
  const lines = spokenLines()
  const silent = [...lines].filter(([line]) => !recorded.has(line)).map(([line, from]) => `${from}: ${line}`)
  assert.deepEqual(silent, [], silent.length + ' spoken lines have no recording')
})

test('the Sunday marks are the ones the game can write', () => {
  for (const mark of MARKS) assert.ok(changeText(mark), mark)
})
