import test from 'node:test'
import assert from 'node:assert/strict'
import { createPhotos, mostlyBlack, exposure } from '../client/photos.js'

const picture = lit => Uint8ClampedArray.from({ length: 400 }, (_, i) => i < lit * 4 ? 200 : 3)

test('over nine tenths black is black', () => {
  assert.ok(mostlyBlack(picture(0)) && mostlyBlack(picture(9)))
  assert.ok(!mostlyBlack(picture(11)) && !mostlyBlack(picture(100)))
})

test('dim pictures are lifted, bright ones left alone', () => {
  assert.equal(exposure(picture(100)), 1)
  assert.equal(exposure(picture(20)), 55 / (.2 * 200 + .8 * 3))
  assert.equal(exposure(picture(0)), 2.4)
})

test('the gallery never stores a black frame, and waits for the light', async () => {
  let frames = [], clock = 0, lit = 0, saved = null
  const context = { drawImage() {}, getImageData: () => ({ data: picture(lit) }) }
  Object.assign(globalThis, {
    requestAnimationFrame: fn => frames.push(fn),
    document: { getElementById: () => ({ width: 960, height: 540 }), createElement: () => ({ getContext: () => context, toDataURL: () => 'data:lit' }) }
  })
  const now = performance.now
  performance.now = () => clock
  const run = () => { for (let i = 0; i < 30 && frames.length; i++) { clock += 17; frames.shift()() } }
  const photos = createPhotos({ getItem: () => null, setItem: (_, v) => { saved = JSON.parse(v) } })
  photos.take('night', 1)
  run()
  await new Promise(resolve => setTimeout(resolve, 5))
  assert.equal(saved, null)
  photos.take('flash', 1)
  frames.shift()()
  assert.equal(frames.length, 1, 'the first frame is not photographed')
  lit = 60
  run()
  await new Promise(resolve => setTimeout(resolve, 5))
  assert.deepEqual(saved.map(p => p.label), ['flash'])
  performance.now = now
  delete globalThis.document
  delete globalThis.requestAnimationFrame
})

test('one picture for each place: the weightiest, and old doubles are thinned', () => {
  const stored = [{ label: 'Quay', p: 1, n: 0, url: 'a' }, { label: 'Quay', p: 10, n: 1, url: 'b' }, { label: 'Lane', p: 2, n: 2, url: 'c' }]
  const photos = createPhotos({ getItem: () => JSON.stringify(stored), setItem() {} })
  assert.equal(photos.wants(3, 'Quay'), false)
  assert.equal(photos.wants(10, 'Quay'), true)
  assert.equal(photos.wants(1, 'Square'), true)
})
