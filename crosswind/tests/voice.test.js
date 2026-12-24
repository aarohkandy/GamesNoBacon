// Recorded speech: what is said is what is written, and a line without its own recording stays silent.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createSpeech, plain } from '../client/voice.js'
import { FINAL, MATCHES, SETTLED, ending } from '../shared/campaign.js'

const at = path => new URL('../' + path, import.meta.url)
const manifest = JSON.parse(readFileSync(at('public/voice/lines.json'), 'utf8'))
const SAY = Function('return ' + readFileSync(at('shared/game.js'), 'utf8').match(/const SAY = Object\.freeze\((\{[\s\S]*?\})\)/)[1])()

// The same spellings of the same sounds the render's recogniser check allows (sound/voice/judge.py).
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const TENS = '_ _ twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
const number = n => n < 20 ? ONES[n] : n < 100 ? TENS[n / 10 | 0] + (n % 10 ? ' ' + ONES[n % 10] : '')
  : n < 1000 ? ONES[n / 100 | 0] + ' hundred' + (n % 100 ? ' and ' + number(n % 100) : '') : String(n)
const SAME = [[/'em\b/g, 'them'], [/\bmrs\.?/g, 'missus'], [/\bwe've\b/g, 'we have'], [/\bi've\b/g, 'i have'], [/\bi'm\b/g, 'i am'],
  [/\bit's\b/g, 'it is'], [/\bhe's\b/g, 'he is'], [/\bthey're\b/g, 'they are'], [/\bthere's\b/g, 'there is'], [/\bwire's\b/g, 'wire is'],
  [/'til+\b|\btill\b|\buntil\b/g, 'till'], [/-/g, ' '], [/\bgas works\b/g, 'gasworks'], [/\bblack water\b/g, 'blackwater'], [/\bunder water\b/g, 'underwater'], [/\broo\b/g, 'rue'],
  [/\bdavey\b/g, 'davy'], [/\bno\.? nine\b/g, 'number nine'], [/\bwatchmen\b/g, 'watchman'], [/\bsignalmen\b/g, 'signalman'], [/\bwires (in|going)\b/g, 'wire is $1']]
const words = text => SAME.reduce((t, [a, b]) => t.replace(a, b), text.toLowerCase().replace(/’/g, "'").replace(/\d+/g, n => number(+n)))
  .replace(/[^a-z' ]/g, ' ').replace(/'/g, '').split(/\s+/).filter(Boolean)

test('every recording says the words written beside it', () => {
  const wrong = []
  for (const [file, [text, heard]] of Object.entries(manifest)) {
    assert.ok(existsSync(at('public/voice/' + file + '.m4a')), file + ' is listed and missing')
    if (words(text).join(' ') !== words(heard).join(' ')) wrong.push(file + ': written "' + text + '", heard "' + heard + '"')
  }
  assert.deepEqual(wrong, [])
})

test('the first take of each call says exactly what the game writes for it', () => {
  for (const speaker of ['striker1', 'striker2', 'striker3', 'company1', 'company2', 'company3']) {
    for (const [key, text] of Object.entries(SAY)) assert.equal(manifest[`voice_${speaker}_${key}_1`]?.[0], text, speaker + ' ' + key)
  }
})

test('report: screen lines that still have no recording', t => {
  const have = new Set(Object.values(manifest).map(([text]) => plain(text)))
  const shown = [...MATCHES.flatMap(m => [...m.before, ...m.won, ...m.lost]), ...ending({ won: Array(MATCHES.length).fill(true) }), ...ending({ won: [] }), ...FINAL, ...SETTLED]
  const silent = [...new Set(shown)].filter(line => !have.has(plain(line)))
  t.diagnostic(silent.length + ' fixed lines are shown without a voice' + (silent.length ? ': ' + silent.join(' | ') : ''))
})

async function speech(t) {
  const starts = []
  const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, cancelScheduledValues() {} })
  const node = () => ({ gain: param(), frequency: param(), Q: param(), connect: to => to, disconnect() {} })
  const ctx = {
    currentTime: 0, sampleRate: 8000,
    createGain: node, createBiquadFilter: node,
    createBufferSource: () => {
      const source = { ...node(), start() { starts.push(source.buffer.file) }, stop() { source.stopped = true } }
      return source
    },
    createBuffer: (c, length) => ({ duration: length / 8000, file: 'static', getChannelData: () => new Float32Array(length) }),
    decodeAudioData: async file => ({ duration: 2, file })
  }
  const before = globalThis.fetch
  globalThis.fetch = async url => {
    const file = String(url).split('/').pop()
    return { ok: true, status: 200, json: async () => manifest, arrayBuffer: async () => file.replace('.m4a', '') }
  }
  t.after(() => { globalThis.fetch = before })
  const voice = createSpeech({ ctx, out: node(), base: 'http://game.test/', place: () => ({ input: node(), free() {} }), duck() {} })
  t.after(() => voice.dispose())
  await voice.load()
  return { voice, starts, ctx }
}

test('a call is one man at a time, waits for what matters, and only the shown words unless the caller writes them', async t => {
  const { voice, starts, ctx } = await speech(t)
  const call = { id: 3, line: 'got', side: 'Strikers', name: 'Davy Rue', at: [0, 0, 0] }
  assert.equal(voice.say(call), SAY.got)
  assert.equal(voice.say({ ...call, id: 4 }), undefined, 'never two at once')
  assert.equal(voice.say({ ...call, line: 'cutter' }), SAY.cutter, 'the alarm breaks in')
  ctx.currentTime = 10
  voice.quiet(3)
  assert.equal(voice.say(call), undefined, 'silent rather than over a long danger')
  ctx.currentTime = 20
  const other = voice.say({ ...call, any: true })
  assert.ok(manifest[starts.at(-1)][0] === other, 'what is returned is what is in the file')
  ctx.currentTime = 30
  voice.say({ ...call, id: 5, name: 'Nan Rue' })
  assert.match(starts.at(-1), /^voice_striker3_/)
  ctx.currentTime = 40
  voice.say({ ...call, side: 'Company' })
  assert.match(starts.at(-1), /^voice_company/)
})

test('a line reworded since it was recorded is not spoken', async t => {
  const { voice, starts } = await speech(t)
  await voice.broadcast({ text: 'THIS IS BLACKWATER, AND NOTHING LIKE WHAT WAS RECORDED.' })
  assert.equal(starts.length, 0)
  voice.letter({ line: 1, won: true })
  await new Promise(done => setImmediate(done))
  assert.deepEqual(starts, ['letter_final_won_1'])
  assert.equal(plain(manifest.letter_final_won_1[0]), plain(FINAL[0]))
})
