import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { createVoice, voiceKey } from '../client/voice.js'
import { TAKES } from '../client/voice-takes.js'
import { collect } from '../../scripts/voice/lines.mjs'
import { CAST, DIRECTION } from '../../scripts/voice/cast.mjs'
import { PLACES, OSEI, ENDING, LINES } from '../client/places.js'
import { BEATS } from '../client/intro.js'

const dir = new URL('../../public/audio/voices/', import.meta.url)
const lines = collect()

test('every line the story can say is collected, cast and directed', () => {
  const keys = new Set(lines.map(l => l.id))
  const said = [
    ...PLACES.flatMap(p => [p.end, p.deed?.line, p.deed?.answer, ...p.stops.flatMap(s => [s.line, s.after])]),
    OSEI.ask, OSEI.give, OSEI.pass, ...Object.values(ENDING), ...Object.values(LINES), ...BEATS.flatMap(b => [b.line, b.mouse, b.missed]),
  ].filter(l => l?.who)
  for (const l of said) assert.ok(keys.has(voiceKey(l.who, l.text)), l.text)
  assert.equal(keys.size, lines.length)
  const directed = new Set(DIRECTION.map(row => row[0]))
  for (const l of lines) {
    assert.ok(CAST[l.who], 'no voice for ' + l.who)
    assert.ok(directed.has(l.text), 'no direction for ' + l.text)
  }
})

test('every take in the catalog is on disk, short, and all of them stay small', () => {
  let bytes = 0
  for (const [id, seconds] of Object.entries(TAKES)) {
    assert.ok(existsSync(new URL(id + '.m4a', dir)), id)
    assert.ok(seconds > .4 && seconds < 12, `${id} is ${seconds} s`)
    bytes += statSync(new URL(id + '.m4a', dir)).size
  }
  assert.ok(bytes < 8e6)
  if (existsSync(dir)) assert.equal(readdirSync(dir).length, Object.keys(TAKES).length)
})

// A context that only records what is connected, started and stopped.
function context() {
  const log = []
  const param = () => ({ value: 0, setTargetAtTime() {} })
  const node = extra => ({ connect: to => to, gain: param(), pan: param(), frequency: param(), ...extra })
  return {
    log, currentTime: 0, state: 'running', destination: {},
    createGain: () => node(), createStereoPanner: () => node(), createBiquadFilter: () => node(),
    createBufferSource: () => node({ start() { log.push('start ' + this.buffer) }, stop() { log.push('stop ' + this.buffer) } }),
    decodeAudioData: async data => data.name,
    resume: async () => {}, suspend: async () => {}, close: async () => {},
  }
}
const settle = () => new Promise(done => setImmediate(done))
const get = async url => ({ ok: true, arrayBuffer: async () => ({ name: url.split('/').pop().replace('.m4a', '') }) })

test('plays the take, says how long, never two at once, and ducks the street', async () => {
  const ctx = context(), ducked = []
  const a = voiceKey('Iri', 'one'), b = voiceKey('Osei', 'two')
  const voice = createVoice({ context: /** @type {any} */ (ctx), takes: { [a]: 2, [b]: 3 }, fetch: get, duck: s => ducked.push(s) })
  assert.equal(voice.play('Iri', 'one'), 2)
  await settle()
  voice.listen({ x: 0, z: 0 }, 0)
  assert.equal(voice.play('Osei', 'two', { x: 1, z: -2 }), 3)
  await settle()
  assert.deepEqual(ctx.log, ['start ' + a, 'stop ' + a, 'start ' + b])
  assert.deepEqual(ducked, [2, 3])
})

test('a line overtaken while still loading is never heard', async () => {
  const ctx = context()
  const a = voiceKey('Iri', 'one'), b = voiceKey('Iri', 'two')
  const voice = createVoice({ context: /** @type {any} */ (ctx), takes: { [a]: 1, [b]: 1 }, fetch: get })
  voice.play('Iri', 'one')
  voice.play('Iri', 'two')
  await settle()
  assert.deepEqual(ctx.log, ['start ' + b])
})

test('a missing take falls back to the old texture, and captions stay silent', async () => {
  const asked = [], texture = (text, who) => { asked.push(who + ':' + text); return 1.5 }
  const a = voiceKey('Iri', 'one')
  const voice = createVoice({
    context: /** @type {any} */ (context()), takes: { [a]: 1 }, fallback: texture,
    fetch: async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }),
  })
  assert.equal(voice.play('Pia', 'no take'), 1.5)
  assert.equal(voice.play('', 'a caption'), 0)
  const warn = console.warn
  console.warn = () => {}
  voice.play('Iri', 'one')
  await settle()
  await settle()
  console.warn = warn
  assert.deepEqual(asked, ['Pia:no take', 'Iri:one'])
})
