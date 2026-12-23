import assert from 'node:assert/strict'
import test from 'node:test'
import { buyPrompt } from '../client/ui.js'

const affordableKit = { team: 'a', money: 3200, armor: 0, primary: null }

test('solo quick-buy prompts show purchases, objective, and the ready action', () => {
  const prompt = buyPrompt(affordableKit, true, 'solo')
  assert.match(prompt, /<kbd>B<\/kbd> Buy gear/)
  assert.match(prompt, /<kbd>Q<\/kbd> Relief Carbine \+ waistcoat · £2,950/)
  assert.match(prompt, /Plant the strike wire at Site A or Site B/)
  assert.match(prompt, /<kbd>Enter<\/kbd> Ready/)
})

test('LAN and unavailable quick-buy states omit the solo ready action', () => {
  const lan = buyPrompt(affordableKit, true)
  assert.equal(buyPrompt(affordableKit, true, 'lan'), lan)
  assert.match(lan, /<kbd>B<\/kbd> Buy gear/)
  assert.match(lan, /<kbd>Q<\/kbd> Relief Carbine \+ waistcoat · £2,950/)
  assert.doesNotMatch(lan, /<kbd>Enter<\/kbd>/)

  const noQuickBuy = buyPrompt({ ...affordableKit, team: 'b' }, false, 'solo')
  assert.match(noQuickBuy, /<kbd>B<\/kbd> Buy gear/)
  assert.doesNotMatch(noQuickBuy, /<kbd>Q<\/kbd>/)
  assert.match(noQuickBuy, /Keep them off Site A and Site B/)
  assert.doesNotMatch(noQuickBuy, /<kbd>Enter<\/kbd>/)
})

test('solo quick mode keeps the ready action when no kit is available', () => {
  const prompt = buyPrompt({ team: 'b', money: 0, armor: 100, primary: 'vector' }, true, 'solo')
  assert.match(prompt, /<kbd>B<\/kbd> Buy gear/)
  assert.doesNotMatch(prompt, /<kbd>Q<\/kbd>/)
  assert.match(prompt, /Keep them off Site A and Site B/)
  assert.match(prompt, /<kbd>Enter<\/kbd> Ready/)
})
