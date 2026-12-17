import assert from 'node:assert/strict'
import test from 'node:test'
import { createInput } from '../client/input.js'

function setup(t, requestPointerLock) {
  const canvas = new EventTarget()
  if (requestPointerLock) canvas.requestPointerLock = requestPointerLock
  const doc = new EventTarget()
  const win = new EventTarget()
  for (const [key, value] of [['document', doc], ['window', win]]) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  const packets = [], hints = []
  const ui = { blocked: false, showScores() {}, notify: text => hints.push(text),
    drag: null, setDragMode(on) { this.drag = on } }
  const motion = { enabled: false, apply: sample => sample }
  const input = createInput(canvas, ui, {
    hasMatch: () => true, current: () => ({}), spectate: () => false, motion,
    pulse: () => packets.push(input.sample(true)),
    pause() { ui.blocked = true; input.release() }
  })
  t.after(() => input.clear())
  const emit = (type, data = {}) => (type === 'mousedown' ? canvas : doc)
    .dispatchEvent(Object.assign(new Event(type), data))
  const press = button => emit('mousedown', { button, clientX: 120, clientY: 80 })
  const release = button => emit('mouseup', { button })
  const move = (clientX, clientY) => emit('mousemove', { clientX, clientY })
  return { input, canvas, doc, win, ui, motion, hints, packets, emit, press, release, move }
}

test('without mouse capture, clicks fire and held drags turn from client coordinates', t => {
  const { input, press, release, move, packets, ui } = setup(t)
  assert.equal(ui.drag, true)
  move(800, 400)
  assert.equal(input.sample().yaw, 0)
  press(0)
  assert.equal(packets.at(-1)?.fire, true)
  move(140, 70)
  move(160, 60)
  const { yaw, pitch } = input.sample()
  assert.equal(yaw, -40 * .00208)
  assert.equal(pitch, 20 * .00208)
  release(0)
  move(300, 300)
  assert.equal(packets.at(-1).fire, false)
  assert.equal(input.sample().yaw, yaw)
  assert.match(input.mouseHint(), /drag/i)
})

test('rejected capture allows aimed drags, firing and independent release without retrying every click', async t => {
  let attempts = 0
  const { input, press, release, move, hints, packets, emit, ui, doc, canvas } = setup(t, async () => {
    attempts++
    throw new DOMException('Denied', 'NotAllowedError')
  })
  assert.equal(ui.drag, false)
  await input.lock()
  emit('pointerlockerror')
  assert.equal(ui.drag, true)
  press(2)
  move(100, 80)
  const sample = input.sample()
  assert.equal(sample.aim, true)
  assert.equal(sample.fire, false)
  assert.equal(sample.yaw, 20 * (.00208 * .59))
  press(0)
  release(0)
  release(2)
  assert.deepEqual(packets.map(p => [p.aim, p.fire]), [[true, false], [true, true], [true, false], [false, false]])
  assert.equal(attempts, 1)
  assert.deepEqual(hints, [input.mouseHint()])
  doc.pointerLockElement = canvas
  emit('pointerlockchange')
  assert.equal(ui.drag, false)
})

test('event-only capture denial keeps F and arrows usable and blur stops held controls', t => {
  const { input, press, emit, win, packets } = setup(t, () => {})
  press(0)
  emit('pointerlockerror')
  assert.equal(packets.length, 0)
  press(2)
  emit('keydown', { code: 'KeyF' })
  emit('keydown', { code: 'ArrowLeft' })
  input.step(.1, { yaw: 0, pitch: 0 })
  const { aim, fire, yaw } = input.sample()
  assert.ok(aim && fire && yaw > 0)
  win.dispatchEvent(new Event('blur'))
  const after = input.sample()
  assert.ok(!after.fire && !after.aim && !after.focus)
})

test('leaving the web view during a drag releases both buttons and keeps keyboard input', async t => {
  const { input, press, emit, packets, move } = setup(t, () => {
    throw new DOMException('Denied', 'SecurityError')
  })
  await input.lock()
  emit('keydown', { code: 'KeyW' })
  press(2)
  press(0)
  emit('mouseleave')
  const { aim, fire, forward } = packets.at(-1)
  assert.deepEqual([aim, fire, forward], [false, false, 1])
  move(300, 300)
  assert.equal(input.sample().yaw, 0)
})

test('successful capture consumes the acquisition click and losing it pauses with no stuck trigger', t => {
  const { input, press, release, emit, packets, doc, canvas } = setup(t, () => {})
  press(0)
  doc.pointerLockElement = canvas
  emit('pointerlockchange')
  release(0)
  assert.equal(packets.length, 0)
  emit('mousemove', { movementX: 25, movementY: 0 })
  assert.equal(input.sample().yaw, -25 * .00208)
  press(0)
  assert.equal(input.sample().fire, true)
  doc.pointerLockElement = null
  emit('pointerlockchange')
  press(0)
  assert.equal(input.sample().focus, false)
  assert.equal(input.sample().fire, false)
  assert.equal(packets.length, 1)
})

test('camera controls stay independent of fallback mouse movement', t => {
  const { input, motion, press, move } = setup(t)
  motion.enabled = true
  press(2)
  move(400, 400)
  assert.deepEqual([input.sample().yaw, input.sample().pitch], [0, 0])
})
