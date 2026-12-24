import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { loads, lookRound, nightAt, GREAT } from '../client/prepare.js'
import { loadSave } from '../client/campaign.js'
import { PLACES } from '../client/places.js'

test('getting ready lists every place once, each on its own map, then the great lamp', () => {
  const all = loads('/')
  const ids = all.flatMap(load => load.places.map(place => place.id))
  assert.deepEqual(ids, [...PLACES.map(place => place.id), GREAT])
  for (const load of all) {
    const query = new URL(load.url, 'http://x').searchParams
    assert.deepEqual(query.get('prepare').split(','), load.places.map(place => place.id))
    for (const place of PLACES) if (load.places.some(p => p.id === place.id)) assert.equal(place.map, query.get('arena'))
  }
})

test('the night it enters is that place, held in memory only', () => {
  PLACES.forEach((_, i) => assert.equal(loadSave(nightAt(i)).place, i))
  const last = loadSave(nightAt(PLACES.length))
  assert.equal(last.place, PLACES.length)
  assert.ok(Object.values(last.kept).every(Boolean), 'all eight are on the pier')
})

test('the great lamp is gone through to her deck, and leaves no lamp behind', async () => {
  const scene = new THREE.Scene(), settled = []
  const crew = { spawn() {}, burst() {}, reset() {}, alive: () => 0, update: () => [], members: () => [] }
  const audio = globalThis.AudioContext
  const visit = lookRound({
    renderer: { world: { scene, flash: { reset() {} } }, walk() {}, settle: async pose => { settled.push(pose.y) } },
    crew, keepLampCount() {}, titleFrame() {}, titleLight() {}
  })
  await visit(GREAT, async () => {})
  globalThis.AudioContext = audio
  assert.equal(settled.length, 2, 'the pier and the deck')
  assert.equal(scene.children.filter(o => /** @type {any} */ (o).isPointLight).length, 0)
})
