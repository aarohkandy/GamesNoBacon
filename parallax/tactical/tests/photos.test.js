import test from 'node:test'
import assert from 'node:assert/strict'
import { createPhotos, mostlyBlack, exposure, CREDITS } from '../client/photos.js'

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
  let frames = [], clock = 0, lit = 0, saved = null, waits = 0
  // The game's own context: every call and constant answers, the fence is ready on the second look.
  const gl = new Proxy({
    TIMEOUT_EXPIRED: 1, WAIT_FAILED: 2, isContextLost: () => false, isEnabled: () => false, fenceSync: () => ({}),
    clientWaitSync: () => ++waits % 2 ? 1 : 3, getBufferSubData: (_, __, data) => data.fill(200, 0, data.length * lit / 100)
  }, { get: (known, key) => key in known ? known[key] : typeof key === 'string' && /^[A-Z]/.test(key) ? key : () => ({}) })
  Object.assign(globalThis, {
    requestAnimationFrame: fn => frames.push(fn),
    ImageData: class {},
    document: { getElementById: () => ({ width: 960, height: 540, getContext: () => gl }), createElement: () => ({ getContext: () => ({ putImageData() {} }), toDataURL: () => 'data:lit' }) }
  })
  const now = performance.now
  performance.now = () => clock
  const run = () => { for (let i = 0; i < 60 && frames.length; i++) { clock += 17; frames.shift()() } }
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
  delete globalThis.ImageData
})

test('one picture for each place: the weightiest, and old doubles are thinned', () => {
  const stored = [{ label: 'Quay', p: 1, n: 0, url: 'a' }, { label: 'Quay', p: 10, n: 1, url: 'b' }, { label: 'Lane', p: 2, n: 2, url: 'c' }]
  const photos = createPhotos({ getItem: () => JSON.stringify(stored), setItem() {} })
  assert.equal(photos.wants(3, 'Quay'), false)
  assert.equal(photos.wants(10, 'Quay'), true)
  assert.equal(photos.wants(1, 'Square'), true)
})

test('the in-game credits name what ATTRIBUTION.md names with a licence', () => {
  for (const name of ['IPN Hand', 'CC BY 4.0', 'Rocketbox', 'mocap.cs.cmu.edu', 'Qwen3-TTS', 'Apache 2.0']) assert.ok(CREDITS.includes(name), name)
})
