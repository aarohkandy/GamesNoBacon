import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { SONG } from '../client/audio.js'

const score = new URL('../public/score/', import.meta.url)

test('Wednesday and Sunday have songs of their own, and every night song is a loop that is there', () => {
  const { stems } = JSON.parse(readFileSync(new URL('manifest.json', score), 'utf8'))
  assert.ok(SONG.Wednesday && SONG.Sunday)
  assert.equal(new Set(Object.values(SONG)).size, Object.keys(SONG).length)
  for (const name of Object.values(SONG)) {
    assert.ok(stems[name]?.loop, name)
    assert.ok(existsSync(new URL(stems[name].file, score)), stems[name].file)
  }
})
