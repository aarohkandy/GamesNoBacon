import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { keyName } from '../client/input.js'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

// printKeys() writes a key's name over every element with data-key. The round banner once kept its own
// lines there, so opening the settings printed "undefined" under the result.
test('data-key marks key caps only', () => {
  for (const file of readdirSync(new URL('../client/', import.meta.url), { recursive: true })) {
    if (file.endsWith('.js')) assert.doesNotMatch(read('client/' + file), /dataset\.key\s*=[^=]|setAttribute\(\s*['"]data-key/, file)
  }
  const caps = [...read('index.html').matchAll(/<(\w+)[^>]*\sdata-key="([^"]*)"/g)]
  assert.ok(caps.length)
  for (const [, tag, action] of caps) {
    assert.equal(tag, 'kbd')
    assert.ok(keyName(action), action)
  }
})
