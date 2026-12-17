import test from 'node:test'
import assert from 'node:assert/strict'
import { traceShelter } from '../client/light-trace.js'

const room = { kind: 'upper', x: 0, y: 4, z: 0, w: 12, d: 12, h: 1 }
const panel = (x, z, w, d, h = 4) => ({ kind: 'wall', x, y: 0, z, w, d, h })
const fixtures = [{ x: -2, z: 0, radius: 6, w: .4, d: 1.6 }]
const options = { size: 80, extent: 20 }
function sample(volume, x, z, plane = 1) {
  const { data, width } = volume
  const column = Math.floor((x / options.extent + .5) * width)
  const row = Math.floor((z / options.extent + .5 + plane) * width)
  const k = (row * width + column) * 4
  return [...data.subarray(k, k + 4)]
}

test('light volume is deterministic, stacked floor first and leaves open sky untouched', () => {
  const volume = traceShelter([room], fixtures, options)
  assert.deepEqual(volume, traceShelter([room], fixtures, options))
  assert.equal(volume.width, options.size)
  assert.equal(volume.height, options.size * 3)
  assert.ok(volume.data instanceof Uint8Array)
  for (const plane of [0, 1, 2]) {
    assert.deepEqual(sample(volume, 7, 0, plane), [255, 0, 0, 0])
    assert.equal(sample(volume, 0, 0, plane)[3], 128)
  }
  assert.ok(sample(volume, 0, 3, 0)[0] > sample(volume, 0, 3, 2)[0])
})

test('a ceiling and four walls cut off the sky, an aperture admits a gradient', () => {
  const walls = [panel(6, 0, .5, 12), panel(-6, 0, .5, 12), panel(0, -6, 12, .5)]
  const sealed = traceShelter([room, ...walls, panel(0, 6, 12, .5)], [], options)
  assert.deepEqual(sample(sealed, 0, 5), [0, 0, 0, 128])
  const open = traceShelter([room, ...walls, panel(-4, 6, 4, .5), panel(4, 6, 4, .5)], [], options)
  assert.ok(sample(open, 0, 5)[0] > sample(open, 0, 2)[0])
  assert.ok(sample(open, 0, 5)[0] > sample(open, -4, 5)[0])
  assert.ok(sample(open, 0, 5)[2] > 0, 'daylight bounces off the room')
})

test('area lamps cast partial shadows at a door jamb and respect the warm and cool channels', () => {
  const wall = panel(0, -3, .4, 6)
  for (const cool of [false, true]) {
    const volume = traceShelter([room, wall], [{ ...fixtures[0], cool }], options)
    const channel = cool ? 2 : 1
    const dark = sample(volume, 1, -1.5)[channel]
    const edge = sample(volume, 1, 0)[channel]
    const bright = sample(volume, 1, 1.5)[channel]
    assert.ok(dark + 15 < edge && edge + 15 < bright, [dark, edge, bright].join())
    const under = sample(volume, -2, 0)
    assert.ok(under[channel] > 200 && under[3 - channel] < 35)
  }
})

test('cover occludes the floor before the torso and its visible faces keep nearby light', () => {
  const bin = panel(0, 0, 1, 4, 1.65)
  const volume = traceShelter([room, bin], fixtures, options)
  const low = sample(volume, 1, 0, 0)[1], torso = sample(volume, 1, 0, 1)[1]
  assert.ok(low < torso * .3, [low, torso].join())
  assert.ok(sample(volume, -.25, 0, 0)[1] > 90, 'the light-facing side is sampled from outside the crate')
  const lowered = traceShelter([room, bin], [{ ...fixtures[0], y: 1.53 }], options)
  assert.ok(sample(lowered, 1, 0, 1)[1] < torso * .3)
})

test('lamp directions track emitter height, shadowing and the exposed face of a crate', () => {
  const bin = panel(0, 0, 1, 4, 1.65)
  const { directions, width, height } = traceShelter([room, bin], fixtures, options)
  assert.ok(directions instanceof Uint8Array)
  assert.equal(directions.length, width * height * 2)
  function direction(x, z, plane) {
    const col = Math.floor((x / options.extent + .5) * width)
    const row = Math.floor((z / options.extent + .5 + plane) * width)
    const p = (row * width + col) * 2
    return [directions[p], directions[p + 1]]
  }
  assert.deepEqual(direction(7, 0, 1), [128, 128])
  assert.deepEqual(direction(1, 0, 0), [128, 128], 'covered floor receives no direct lamp ray')
  assert.ok(direction(1, 0, 1)[0] < 90)
  assert.ok(direction(1, 0, 2)[0] < direction(1, 0, 1)[0])
  assert.ok(direction(-4, -2, 0).every(value => value > 160))
  assert.deepEqual(direction(-.25, 0, 0), direction(-.75, 0, 0))
})
