// No line again within four minutes, and no remark from two people in one night, however many calls come.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { AGAIN, createAirtime } from '../client/airtime.js'
import { createSpeech } from '../client/voice.js'
import { say } from '../shared/game.js'
import { guardCall } from '../shared/wire-guard.js'
import { radioLine } from '../shared/bots.js'
import { SAID } from '../client/remembers.js'

const manifest = JSON.parse(readFileSync(new URL('../public/voice/lines.json', import.meta.url), 'utf8'))
const plain = text => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

test('a line waits four minutes, and stays one man\'s for the night', () => {
  let time = 0
  const air = createAirtime(() => time)
  assert.ok(air.use('Got one.', 'Kite', 'Monday'))
  assert.ok(!air.use('Got one!', 'Kite', 'Monday'), 'punctuation does not make it new')
  time = AGAIN - 1
  assert.ok(!air.use('Got one.', 'Kite', 'Tuesday'))
  time = AGAIN + 1
  assert.ok(!air.use('Got one.', 'Davy Rue', 'Monday'), 'another man, same night')
  assert.ok(air.use('Got one.', 'Kite', 'Monday'))
  time *= 3
  assert.ok(air.use('Got one.', 'Davy Rue', 'Tuesday'))
})

test('thousands of calls, kill remarks, toasts and broadcasts never break either rule', async t => {
  const param = () => ({ value: 0, setTargetAtTime() {}, cancelScheduledValues() {} })
  const node = () => ({ gain: param(), connect: to => to, disconnect() {} })
  const ctx = {
    currentTime: 0, sampleRate: 8000, createGain: node,
    createBufferSource: () => ({ ...node(), start() {}, stop() {} }),
    decodeAudioData: async file => ({ duration: 2, file })
  }
  const before = globalThis.fetch
  globalThis.fetch = /** @type {any} */ (async url => ({ ok: true, status: 200, json: async () => manifest, arrayBuffer: async () => String(url) }))
  t.after(() => { globalThis.fetch = before })
  const voice = createSpeech({ ctx, out: node(), base: 'http://game.test/', place: () => null, duck() {} })
  t.after(() => voice.dispose())
  await voice.load()

  let seed = 7
  const pick = list => list[(seed = (seed * 48271) % 2147483647) % list.length]
  const air = createAirtime(() => ctx.currentTime)
  const names = ['Davy Rue', 'Nan Rue', 'Kite', 'Ames', 'Holt', 'Abel']
  const keys = ['down', 'got', 'reload', 'planting', 'set', 'cutting', 'cutter', 'together', 'save']
  const places = ['Dock Lane', 'Bank Steps', 'Station Road']
  const shown = []
  const heard = (words, who, night) => words && shown.push({ words: plain(words), who, night, at: ctx.currentTime })

  for (let i = 0; i < 6000; i++) {
    ctx.currentTime += pick([1, 3, 5])
    const night = ['Monday', 'Tuesday', 'Wednesday'][Math.floor(i / 2000)]
    const who = pick(names), kind = pick([0, 0, 0, 0, 1, 2, 3, 4])
    const g = { time: ctx.currentTime, events: [], eventId: 0, map: 'storm', players: [{ id: 1, team: 'a', alive: true, bot: true, name: who }] }
    if (kind === 1) guardCall(g, g.players[0], pick(['They are coming by ', 'Another one, by ', 'I have the ']) + pick(places) + '!')
    else if (kind === 0) say(g, g.players[0], pick(keys))
    if (kind <= 1) {
      const e = g.events[0]
      heard(air.call(e.text, who, night, fresh => voice.say({ id: pick([1, 2, 3, 4]), line: e.line, side: pick(['Company', 'Strikers']), name: who, any: true, fresh })), who, night)
    } else if (kind === 2) {
      const call = radioLine(g, { type: 'change', id: pick(['hydrant', 'chandlery', 'crane', 'fusebox']), by: 9, team: pick(['a', 'b']) }, 'a')
      const colon = call.indexOf(': ')
      if (call && air.use(call.slice(colon + 2), who, night)) heard(call.slice(colon + 2), who, night)
    } else {
      const text = kind === 3 ? pick(Object.values(SAID)) : 'THIS IS BLACKWATER ' + pick([1, 2, 3])
      const speaker = kind === 3 ? who : 'wireless'
      if (air.use(text, speaker, night)) heard(text, speaker, night)
    }
  }
  assert.ok(shown.length > 200, 'men still talk: ' + shown.length)
  const last = new Map(), whose = new Map()
  for (const { words, who, night, at } of shown) {
    if (last.has(words)) assert.ok(at - last.get(words) >= AGAIN, `"${words}" again after ${at - last.get(words)} s`)
    last.set(words, at)
    const key = night + ' ' + words
    assert.equal(whose.get(key) ?? who, who, `"${words}" from two people on ${night}`)
    whose.set(key, who)
  }
})

test('a telegram or letter line is not read aloud again within four minutes', async t => {
  const starts = []
  const node = () => ({ gain: { value: 0, setTargetAtTime() {} }, connect: to => to })
  const ctx = {
    currentTime: 0, sampleRate: 8000, createGain: node,
    createBufferSource: () => {
      const source = { ...node(), buffer: null, onended: null, start() { starts.push(source.buffer.file); queueMicrotask(() => source.onended?.()) }, stop() {} }
      return source
    },
    decodeAudioData: async file => ({ duration: 2, file })
  }
  const before = globalThis.fetch
  globalThis.fetch = /** @type {any} */ (async url => ({ ok: true, status: 200, json: async () => manifest, arrayBuffer: async () => String(url) }))
  t.after(() => { globalThis.fetch = before })
  const voice = createSpeech({ ctx, out: node(), base: 'http://game.test/', place: () => null, duck() {} })
  t.after(() => voice.dispose())
  await voice.load()
  const settle = () => new Promise(done => setTimeout(done, 5))
  for (const [time, total] of [[0, 1], [60, 1], [AGAIN + 1, 2]]) {
    ctx.currentTime = time
    voice.letter({ line: 1, won: true })
    await settle()
    assert.equal(starts.length, total, 'at ' + time + ' s')
  }
})
