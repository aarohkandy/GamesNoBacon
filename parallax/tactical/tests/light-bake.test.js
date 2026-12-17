import assert from 'node:assert/strict'
import test from 'node:test'
import { bakeLightField, traceLightField } from '../client/light-bake.js'

function probe(field, x, y, z) {
  const { size, layers, height, span, data } = field
  const i = Math.floor((x / span + .5) * size)
  const j = Math.floor((z / span + .5) * size)
  const k = Math.floor(y / height * layers)
  const p = 4 * (i + size * (j + size * k))
  return Array.from(data.subarray(p, p + 4), v => v / 255)
}

const lamp = [[0, 4, 0], [0, 0, 0], 2.75, 0xffb45f, .24]
const wall = { kind: 'bin', tone: 0, x: 1.5, y: 0, z: 0, w: .25, d: 8, h: 3.4 }

test('the same lamp casts a soft shadow behind cover while lighting the floor and player', () => {
  const open = traceLightField([], [lamp])
  const blocked = traceLightField([wall], [lamp])
  for (const y of [.5, 1.5]) {
    const [, r, g, b] = probe(open, .25, y, .25)
    assert.ok(r > .2 && r < .4 && r > g && g > b)
    const light = probe(open, 2.25, y, .25)[1]
    assert.ok(light > .12)
    assert.ok(probe(blocked, 2.25, y, .25)[1] < light * .35)
  }
  // This lip cuts across the strip. A single point light would see either
  // the whole emitter or none of it at the same receiver.
  const lip = traceLightField([{ ...wall, h: 1.64 }], [lamp])
  const partial = probe(lip, 2.25, .5, .25)[1]
  assert.ok(partial > probe(blocked, 2.25, .5, .25)[1] + .04)
  assert.ok(partial < probe(open, 2.25, .5, .25)[1] - .04)
  const falloff = Array.from({ length: 13 }, (_, i) => probe(open, .25 + i * .5, .5, .25)[1])
  for (let i = 1; i < falloff.length; i++) {
    const drop = falloff[i-1] - falloff[i]
    assert.ok(drop >= 0 && drop < .07)
  }
  assert.equal(falloff.at(-1), 0)
})

test('a nearby surface returns its material tint to a sky-lit probe', () => {
  const copper = traceLightField([wall], [])
  const teal = traceLightField([{ ...wall, tone: 1 }], [])
  const [sky, r, , b] = probe(copper, 1.25, .5, .25)
  const [sameSky, r2, , b2] = probe(teal, 1.25, .5, .25)
  assert.equal(sky, sameSky)
  assert.ok(r > b && b2 > r2 && r > r2 && b < b2)
})

for (const id of ['ridge', 'cape']) {
  test(id + ' sky rays distinguish covered routes, open doors and pavement', t => {
    const start = performance.now()
    const field = bakeLightField(id)
    t.diagnostic(id + ' baked in ' + (performance.now() - start).toFixed(1) + ' ms')
    assert.ok(field.data instanceof Uint8Array)
    assert.equal(field.span, 74)
    assert.equal(field.data.length, 4 * field.size ** 2 * field.layers)
    assert.ok(field.data.byteLength <= 1024 * 1024)
    const sample = (x, y, z) => probe(field, x, y, z)
    if (id === 'ridge') {
      assert.ok(sample(-3, .5, 29)[0] > .88)
      const corner = sample(-6, 1.5, -3)[0]
      const entrance = sample(-3, 1.5, 7.5)[0]
      assert.ok(corner > .025 && corner < .08)
      assert.ok(entrance > .48 && entrance < .68)
      assert.ok(sample(-4.25, .5, 1.75)[1] > .18)
      assert.ok(sample(21, 1.5, -8)[3] > .2)
      assert.ok(sample(34, 3.5, -6)[0] < sample(34, 6.5, -6)[0] * .4)
    } else {
      assert.ok(sample(0, .5, 29)[0] > .86)
      assert.ok(sample(0, .5, 19.5)[0] < sample(0, .5, 21.5)[0])
      assert.ok(sample(-34.75, 1.5, 8)[0] < sample(-34.75, 4.5, 8)[0])
      assert.ok(sample(-2.75, .5, 23.75)[1] > .2)
    }
  })
}
