import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ADDED, EDITS, MAPS, kelvin, layersFor, lampsFor, probeBoxes } from '../client/light-table.js'
import { rooms } from '../shared/storm.js'
import { traceLight } from '../scripts/light-trace.js'

test('a warmer lamp is redder, and one line of the table puts a lamp out or recolours it', () => {
  const [lamp, gas] = [kelvin(2700), kelvin(1900)]
  assert.ok(gas[2] < lamp[2] && lamp[2] < 1 && lamp[0] === 1)
  const sites = [{ id: 'post-1', kind: 'post', at: [1, 4, 2] }, { id: 'post-2', kind: 'post', at: [3, 4, 2] }]
  EDITS.storm['post-1'] = { off: true }
  EDITS.storm['post-2'] = { color: [0, 1, 0], power: 10, breaks: true }
  ADDED.storm.push({ id: 'x-1', kind: 'sconce', at: [0, 3, 0] })
  try {
    const list = lampsFor('storm', sites)
    assert.deepEqual(list.map(l => l.id), ['post-2', 'x-1'])
    assert.deepEqual(list[0].color, [0, 10, 0])
    assert.equal(list[0].group, 'avenue')
  } finally {
    delete EDITS.storm['post-1']
    delete EDITS.storm['post-2']
    ADDED.storm.length = 0
  }
})

test('the probe boxes share one atlas without overlapping', () => {
  const { boxes, face, height } = probeBoxes('storm', rooms)
  assert.equal(boxes.length, rooms.length + 1)
  let row = 0
  for (const box of boxes) {
    assert.equal(box.row, row)
    assert.ok(box.res[0] <= face)
    row += box.res[2]
  }
  assert.equal(row, height)
})

test('open ground takes the whole sky from above and only bounced light from below', async () => {
  // One white-grey floor the size of the map, nothing else.
  const tris = Float32Array.from([-80, -1, -80, -80, -1, 80, 80, -1, 80, -80, -1, -80, 80, -1, 80, 80, -1, -80])
  const paint = new Float32Array(6).fill(.5)
  const { head, data } = await traceLight({ map: 'cape', tris, paint, rooms: [], lamps: [] }, { rays: 96, passes: 2, log: () => {} })
  assert.deepEqual(head.layers, layersFor('cape'))
  const { width, height, depth } = head, face = width / 6
  const read = (layer, f, x, y, z) => {
    const v = data[(layer * depth + y) * width * height + z * width + f * face + x]
    return (v & 511) * 2 ** ((v >>> 27) - 24)
  }
  const x = face >> 1, z = height >> 1, y = 3
  const above = read(0, 2, x, y, z) + read(1, 2, x, y, z), below = read(0, 3, x, y, z) + read(1, 3, x, y, z)
  assert.ok(Math.abs(above - Math.PI) < .25, 'up face of a probe under open sky: ' + above)
  // Half the light that lands comes back: the down face sees about albedo x pi.
  assert.ok(below > .3 * Math.PI && below < .65 * Math.PI, 'down face: ' + below)
  // The low sun's bounce reaches the down face too, and nothing of it the up face.
  const key = layersFor('cape').indexOf('key0'), sun = MAPS.cape.keys[0]
  assert.ok(read(key, 3, x, y, z) > .3 * sun[1] / Math.hypot(...sun))
  assert.ok(read(key, 2, x, y, z) < .01)
})
