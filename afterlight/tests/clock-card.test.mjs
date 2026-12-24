import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { endingEyebrow, timeLeft } from '../src/clock-card.js'
import { pickRadio, radioLines, troubleReached } from '../src/clock-radio.js'
import { dialogueId } from '../src/dialogue-id.js'
import { voiceCatalog } from '../src/voice-catalog.js'
import { nodes } from '../src/story/index.js'

test('cards before the scene recording show the time and place only; later cards keep the radio', () => {
  const order = nodes.map(node => node.id)
  // the cards of the first scenes: the harbour radio would speak here at this hour, so the gate is what holds it back
  for (const id of ['returns', 'notebook', 'postage', 'wick']) {
    assert.equal(troubleReached(order, id), false, id)
  }
  assert.equal(troubleReached(order, 'recording'), true)
  assert.equal(troubleReached(order, 'wake'), true)
  assert.equal(troubleReached(order, 'no-such-scene'), false)
  assert.equal(troubleReached(['returns', 'notebook'], 'notebook'), false, 'no recording scene, no radio')
  const returns = nodes.find(node => node.id === 'returns')
  assert.ok(pickRadio(returns.time, returns.place, []), 'the radio would have spoken on the returns card')
  const wake = nodes.find(node => node.id === 'wake')
  assert.ok(troubleReached(order, wake.id) && pickRadio(wake.time, wake.place, ['wick']), 'a later card still has one')
})

test('the card counts down to two and says nothing after it or in a memory', () => {
  assert.equal(timeLeft('01:14'), 'The sea wall breaks in 46 minutes')
  assert.equal(timeLeft('01:59'), 'The sea wall breaks in 1 minute')
  assert.equal(timeLeft('02:00'), '')
  assert.equal(timeLeft('01:00', 'Seventeen years ago'), '')
})

test('every radio line has its recording and names a real scene', () => {
  const scenes = new Set(nodes.map(node => node.id))
  for (const [from, to, who, words, scene] of radioLines) {
    assert.ok(voiceCatalog[dialogueId(who, words)] > 0, `no take for ${who}: ${words}`)
    assert.ok(from < to && to <= 60)
    if (scene) assert.ok(scenes.has(scene), scene)
  }
})

test('every quarter of the hour before two has at least three lines, none twice a night', () => {
  for (const time of ['01:00', '01:15', '01:30', '01:45', '01:58']) {
    const heard = new Set()
    let line
    while ((line = pickRadio(time, 'The quay', [], heard))) {
      assert.ok(!heard.has(line.id))
      heard.add(line.id)
    }
    assert.ok(heard.size >= 3, `${time}: ${heard.size}`)
  }
  assert.equal(pickRadio('02:00', 'The quay', [], new Set()), undefined)
  assert.equal(pickRadio('01:00', 'Seventeen years ago', [], new Set()), undefined)
})

test('a line the story has already spoken is not sent again', () => {
  const heard = new Set()
  let line
  while ((line = pickRadio('01:30', '', ['answer', 'static'], heard))) {
    assert.ok(!/bathtub|our lamp/.test(line.words))
    heard.add(line.id)
  }
})

test('an ending is headed by its own place and hour, not by where its route began', () => {
  const endings = nodes.filter(node => node.chapter === 7)
  assert.ok(endings.length >= 27)
  for (const node of endings) assert.equal(endingEyebrow(node), `${node.place} &nbsp; \u00b7 &nbsp; ${node.time}`, node.id)
  assert.match(endingEyebrow(endings.find(node => node.id === 'ferry-surety')), /^Customs/)
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
  assert.match(main, /<div class="eyebrow">\$\{endingEyebrow\(node\)\}<\/div>/, 'the ending menu uses it')
})
