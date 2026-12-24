// The telegram is read aloud on every day's briefing and debrief, and stops when the player goes on.
// The page here is the shape client/campaign-ui.js builds: the one-sentence card first, the letter folded away.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createSpeech } from '../client/voice.js'
import { MATCHES, bigLine, briefing, letter, newSave } from '../shared/campaign.js'

const manifest = JSON.parse(readFileSync(new URL('../public/voice/lines.json', import.meta.url), 'utf8'))

// Just enough of a page: elements in order, and the selectors voice.js asks for.
const el = (tag, classes = [], children = [], textContent = '') => {
  const node = { tag, classes, textContent, attrs: {}, parent: null, isConnected: true, children }
  for (const child of children) child.parent = node
  node.closest = sel => { for (let n = node; n; n = n.parent) if (is(n, sel)) return n; return null }
  node.querySelectorAll = sel => all(node).filter(n => matches(n, sel))
  return node
}
const is = (n, part) => {
  const [, tag, rest] = /^(\w*)(.*)$/.exec(part)
  if (tag && n.tag !== tag) return false
  return (rest.match(/:not\(\.[\w-]+\)|\.[\w-]+|\[\w+\]/g) ?? []).every(bit => bit[0] === ':' ? !n.classes.includes(bit.slice(6, -1))
    : bit[0] === '.' ? n.classes.includes(bit.slice(1)) : n.attrs[bit.slice(1, -1)])
}
const matches = (n, selector) => {
  const parts = selector.split(' '), last = parts.pop()
  if (!is(n, last)) return false
  let up = n.parent
  for (const part of parts.reverse()) {
    while (up && !is(up, part)) up = up.parent
    if (!up) return false
    up = up.parent
  }
  return true
}
const all = node => node.children.flatMap(child => [child, ...all(child)])

function screen(big, lines) {
  const card = el('div', ['telegram', 'wire-big'], [el('div', ['wire-view'], [el('strong', [], [], big)])])
  const whole = el('div', ['telegram'], lines.map(line => el('p', [], [], line)))
  const small = el('div', ['small-type'], [whole])
  small.attrs.hidden = true
  const dialog = el('dialog', ['campaign'], [card, small])
  dialog.attrs.open = true
  return { dialog, small }
}

async function page(t) {
  const starts = [], listeners = {}
  let dialog = null
  const before = { fetch: globalThis.fetch, document: globalThis.document }
  globalThis.document = /** @type {any} */ ({
    querySelector: sel => dialog && all(el('html', [], [dialog])).find(n => matches(n, sel)) || null,
    addEventListener: (type, fn) => { listeners[type] = fn },
    removeEventListener() {}
  })
  globalThis.fetch = /** @type {any} */ (async url => {
    const file = String(url).split('/').pop()
    return { ok: true, status: 200, json: async () => manifest, arrayBuffer: async () => file.replace('.m4a', '') }
  })
  const param = () => ({ value: 0, setTargetAtTime() {} })
  const node = () => ({ gain: param(), connect: to => to })
  const playing = new Set()
  const ctx = {
    currentTime: 0, sampleRate: 8000, createGain: node,
    createBufferSource: () => {
      const source = {
        ...node(), onended: null, buffer: null,
        start() { starts.push(source.buffer.file); playing.add(source) },
        stop() { playing.delete(source); source.onended?.() }
      }
      return source
    },
    decodeAudioData: async file => ({ duration: 2, file })
  }
  const voice = createSpeech({ ctx, out: node(), base: 'http://game.test/', place: () => null, duck() {} })
  t.after(() => { voice.dispose(); Object.assign(globalThis, before) })
  await voice.load()
  const settle = () => new Promise(done => setTimeout(done, 5))
  return {
    starts, playing,
    // A click is what brings every one of these changes about.
    async click(change) {
      const next = change()
      if (next !== undefined) dialog = next
      listeners.click()
      await settle()
    }
  }
}

test('each day reads its briefing and its debrief when the letter is opened, and stops when the player goes on', async t => {
  const { starts, playing, click } = await page(t)
  for (const [i, match] of MATCHES.entries()) {
    const nights = [['briefing', match.big, briefing({ ...newSave(), match: i })],
      ...[true, false].map(won => [won ? 'won' : 'lost', bigLine(i, { won }), letter(i, { won })])]
    for (const [when, big, lines] of nights) {
      const at = match.day + ' ' + when
      const { dialog, small } = screen(big, lines)
      starts.length = 0
      await click(() => dialog)
      assert.deepEqual(starts, [], at + ': the card has no recording of its sentence, and the folded letter is not read')
      await click(() => { small.attrs.hidden = false })
      assert.match(starts[0] ?? '', /^letter_/, at + ': a voice starts')
      assert.equal(playing.size, 1, at)
      // Put away, or the screen left: both hush it at once.
      await click(() => { if (when === 'won') small.attrs.hidden = true; else dialog.attrs.open = false })
      assert.equal(playing.size, 0, at + ': it stops')
      await click(() => null)
      assert.equal(starts.length, 1, at + ': no second line after it')
      // The player's own action, so no four-minute rule (airtime.js): opened again, read again.
      const again = screen(big, lines)
      await click(() => again.dialog)
      await click(() => { again.small.attrs.hidden = false })
      assert.equal(starts[1], starts[0], at + ': read again')
      await click(() => null)
    }
  }
})
