import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { ACTS, actOf, picture, words } from '../client/hand-help.js'
import { collect } from '../../scripts/voice/lines.mjs'

const KEYS = /\b(click|button|space|shift|escape|esc|press|key|keyboard|mouse|e)\b/i
const POSES = /\b(hands?|fists?|palms?|fingers?)\b/i

test('every act: one short sentence for hands and one for the mouse, each with its drawing', () => {
  for (const act of Object.keys(ACTS)) {
    const camera = words(act, true), mouse = words(act, false)
    assert.ok(!KEYS.test(camera), `camera line names a button or key: ${camera}`)
    assert.ok(!POSES.test(mouse), `mouse line names a hand: ${mouse}`)
    for (const [line, hands] of [[camera, true], [mouse, false]]) {
      assert.ok(line.split(' ').length <= 9, 'too long: ' + line)
      assert.ok(!/\d/.test(line), 'a number: ' + line)
      assert.ok(actOf(line), line)
      const svg = picture(act, hands)
      assert.ok(svg.startsWith('<svg') && !svg.includes('undefined'), act)
    }
  }
})

test('no control is worded anywhere but in the table', () => {
  const client = new URL('../client/', import.meta.url)
  const files = ['campaign.js', 'places.js', ...readdirSync(new URL('plays/', client)).filter(f => f.endsWith('.js')).map(f => 'plays/' + f)]
  const spoken = new Set(collect().map(l => l.text))
  const control = /\b(click|button|shift|escape|press|fists?|palms?|throw|hold|space)\b|\bopen (it|your|slowly)\b|\bhands (down|up)\b/i
  for (const file of files) {
    const source = readFileSync(new URL(file, client), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    for (const [, single, double] of source.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g)) {
      const text = (single ?? double).replace(/\\(.)/g, '$1')
      if (/ .*[.?]$/.test(text) && !spoken.has(text)) assert.ok(!control.test(text), `${file}: "${text}"`)
    }
  }
})
