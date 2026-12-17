import assert from 'node:assert/strict'
import test from 'node:test'
import { createAudio } from '../client/audio.js'
import * as ui from '../client/ui.js'

test('an ordinary unlock cannot start ambience or effects on any arena', async t => {
  const original = globalThis.AudioContext
  const attempts = []
  globalThis.AudioContext = class {
    constructor() {
      attempts.push('context')
      throw new Error('Unexpected Web Audio request')
    }
  }
  t.after(() => {
    if (original) globalThis.AudioContext = original
    else delete globalThis.AudioContext
  })
  for (const arena of ['storm','ridge','cape']) {
    // Cover a fresh match and the replacement mixer after leaving a match.
    for (let session = 0; session < 2; session++) {
      const audio = createAudio(arena)
      for (const phase of ['menu','buy','live','end','finished','menu']) {
        await audio.unlock()
        audio.update({ phase, speed: 5, alive: true, grounded: true, device: { remaining: 4 } }, .05)
        for (const cue of ['click','buy','start','fire','win','loss']) audio.play(cue)
        audio.setVolume(0)
      }
      await audio.dispose()
      await audio.unlock()
    }
  }
  assert.deepEqual(attempts, [])
})

test('a saved volume never opts in on a fresh page, even after a settings change', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const storage = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    configurable: true
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  const key = 'crosswind.preferences.v1'
  assert.equal(ui.loadPreferences().volume, 0)
  storage.set(key, JSON.stringify({ name: 'Echo', quality: 'low', volume: 1 }))
  const prefs = ui.loadPreferences()
  assert.equal(prefs.volume, 0)
  assert.equal(prefs.name, 'Echo')
  ui.savePreferences({ ...prefs, sensitivity: 1.5, volume: .83 })
  assert.equal(Object.hasOwn(JSON.parse(storage.get(key)), 'volume'), false)
  assert.deepEqual(ui.loadPreferences(), { ...prefs, sensitivity: 1.5 })
})
