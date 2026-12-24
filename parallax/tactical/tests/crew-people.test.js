// Its own file, so that nobody else's people are standing about when it counts.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createCrew } from '../client/crew.js'
import { createBody } from '../client/crew-body.js'
import { PLACES } from '../client/places.js'

const player = { x: -3, y: 1.55, z: 30 }

// The whole campaign: every stop's people at once, with the story's people among them, is nobody twice.
test('no two bodies of one person in the street, at any stop of any place', () => {
  const crew = createCrew(new THREE.Scene())
  crew.update(0, { player })
  const person = who => who.replace(/^company_\d$/, 'company')
  // Whoever a situation or the campaign may stand beside them (crew-body looks; lamp-set PEOPLE).
  const named = ['stripped', 'thrower', 'visor', 'prybar', 'torch']
  for (const storyFirst of [true, false]) for (const place of PLACES) for (const [n, stop] of place.stops.entries()) {
    crew.reset()
    const story = []
    const join = () => story.push(...named.map(look => createBody(look)))
    if (storyFirst) join()
    for (const wave of stop.waves || []) for (const [type, x, z] of Array.isArray(wave[0]) ? wave : [wave]) crew.spawn(type, x, z, { now: true })
    if (!storyFirst) join()
    const all = [...story, ...crew.members().map(m => m.body)].flatMap(body => body.whos).map(person)
    assert.equal(new Set(all).size, all.length, `${place.id} stop ${n}: ${all.join(' ')}`)
    for (const body of story) body.dispose()
  }
})
