import test from 'node:test'
import assert from 'node:assert/strict'
import { createMouseSource } from '../client/mouse-light.js'

function rig() {
  let t = 0
  const target = new EventTarget(), source = createMouseSource({ target, size: () => ({ w: 1000, h: 500 }), now: () => t })
  const send = (type, props = {}) => target.dispatchEvent(Object.assign(new Event(type), props))
  const run = seconds => { const out = []; for (let i = 0; i < seconds * 60; i++) { t += 1000 / 60; out.push(...source.update(1 / 60, t).events) } return out }
  return { send, run, source }
}
const gives = events => events.filter(e => e.type === 'give'), bursts = events => events.filter(e => e.type === 'burst')

test('E alone gathers a little light and opens the hand slowly, with no throw', () => {
  const { send, run } = rig()
  send('keydown', { code: 'KeyE' })
  const events = run(2)
  assert.equal(events[0].type, 'close')
  assert.equal(gives(events).at(-1).open, 1)
  assert.equal(bursts(events).length, 0)
  assert.equal(gives(run(1)).length, 0, 'once, not for as long as the key is down')
})

test('E opens both held fists, and letting go of the buttons afterwards throws nothing', () => {
  const { send, run } = rig()
  send('mousedown', { button: 0, clientX: 500, clientY: 250 })
  send('keydown', { code: 'Space' })
  run(2)
  send('keydown', { code: 'KeyE' })
  const events = run(1.5)
  send('mouseup', { button: 0 })
  send('keyup', { code: 'Space' })
  events.push(...run(.5))
  assert.deepEqual([...new Set(gives(events).filter(e => e.open === 1).map(e => e.hand))].sort(), ['left', 'right'])
  assert.equal(bursts(events).length, 0)
})

test('Shift and release still gives, a plain click still throws', () => {
  const { send, run } = rig()
  send('mousedown', { button: 0, clientX: 500, clientY: 250 }); run(.6)
  send('mouseup', { button: 0, shiftKey: true })
  assert.equal(gives(run(2)).at(-1).open, 1)
  send('mousedown', { button: 0, clientX: 500, clientY: 250 }); run(.2)
  send('mouseup', { button: 0 })
  assert.deepEqual(bursts(run(.2)).map(e => e.tier), ['spark'])
})

test('The held left button is the palm: a shot after .45 s, then a steady beat, and quiet when let go', () => {
  const { send, run } = rig()
  send('mousedown', { button: 0, clientX: 500, clientY: 250 })
  assert.equal(bursts(run(.4)).length, 0)
  assert.deepEqual(bursts(run(.1)).map(e => [e.tier, e.by]), [['lance', 'lock']])
  assert.equal(bursts(run(.8)).length, 1)
  send('mouseup', { button: 0 })
  assert.equal(bursts(run(2)).length, 0)
})

test('A held button shows an open palm with light gathering in it, not a closing fist', () => {
  const { send, source } = rig()
  send('mousedown', { button: 0, clientX: 500, clientY: 250 })
  const { light } = source.update(.3, 300)
  assert.equal(light.right.open, 1)
  assert.ok(light.right.charge > 0)
})

test('A long hold, let go, is the big one, and a longer one the widest', () => {
  const { send, run } = rig()
  for (const [seconds, tier] of [[1.7, 'full'], [2.7, 'big']]) {
    send('mousedown', { button: 0, clientX: 500, clientY: 250 }); run(seconds)
    send('mouseup', { button: 0 })
    const out = bursts(run(.2))
    assert.deepEqual(out.map(e => [e.tier, e.by]), [[tier, undefined]])
  }
})

test('A place that takes the held light for its own stops the beat', () => {
  const { send, source } = rig()
  let t = 0
  send('mousedown', { button: 0, clientX: 500, clientY: 250 })
  const shots = []
  for (let i = 0; i < 180; i++) {
    const { events, light } = source.update(1 / 60, t += 1000 / 60)
    shots.push(...bursts(events))
    if (light.right.charge > .1) light.right.charge = .95   // road.js with the flame in hand
  }
  assert.equal(shots.length, 0)
})

test('A throw during the short gather is a throw', () => {
  const { send, run } = rig()
  send('keydown', { code: 'KeyE' }); run(.1)
  send('mouseup', { button: 0 })
  const events = run(2)
  assert.equal(bursts(events).length, 1)
  assert.equal(gives(events).length, 0)
})

test('With joining off two held fists are two throws, and joining comes back', () => {
  const { send, run, source } = rig()
  const both = () => {
    send('mousedown', { button: 0, clientX: 500, clientY: 250 })
    send('keydown', { code: 'Space' })
    run(2)
    send('mouseup', { button: 0 })
    send('keyup', { code: 'Space' })
    return bursts(run(.1)).map(e => e.hand)
  }
  source.join(false)
  assert.deepEqual(both(), ['right', 'left'])
  source.join(true)
  assert.deepEqual(both(), ['both'])
})

test('One flame held on Space: a click throws only the free hand, and the right button shields with it', () => {
  const { send, run, source } = rig()
  source.join(false)
  send('keydown', { code: 'Space' })
  run(3)
  send('mousedown', { button: 0, clientX: 500, clientY: 250 })
  run(.2)
  send('mouseup', { button: 0 })
  assert.deepEqual(bursts(run(.1)).map(e => e.hand), ['right'])
  send('mousedown', { button: 2, clientX: 500, clientY: 250 })
  const light = source.update(1 / 60).light
  assert.equal(light.right.shield, true)
  assert.equal(light.left.shield, false)
  assert.ok(light.left.charge > 3, 'the left is still charged')
})

test('A lamp caught on the right button is thrown by the next left click, then the right hand is back', () => {
  const { send, run, source } = rig()
  send('mousedown', { button: 2 })
  run(.05)
  source.fill('left')
  send('mouseup', { button: 2 })
  assert.equal(bursts(run(.5)).length, 0, 'letting the shield go holds on to it')
  const click = () => { send('mousedown', { button: 0, clientX: 500, clientY: 250 }); run(.1); send('mouseup', { button: 0 }); return bursts(run(.1)) }
  assert.deepEqual(click().map(e => [e.hand, e.tier]), [['left', 'full']])
  assert.deepEqual(click().map(e => e.hand), ['right'])
})

test('A target may ask for a longer gather: gathering() counts up to it, and letting go early sends nothing', () => {
  let t = 0
  const target = new EventTarget(), lamp = { yaw: 0, pitch: 0, gather: 1.5 }
  const source = createMouseSource({ target, size: () => ({ w: 1000, h: 500 }), now: () => t, targets: () => [lamp] })
  const send = (type, props = {}) => target.dispatchEvent(Object.assign(new Event(type), props))
  const run = seconds => { const out = []; let light; for (let i = 0; i < seconds * 60; i++) { t += 1000 / 60; const u = source.update(1 / 60, t); out.push(...bursts(u.events)); light = u.light } return { out, g: light.gathering() } }
  send('mousedown', { button: 0, clientX: 500, clientY: 250 })
  const half = run(.75)
  assert.equal(half.out.length, 0)
  assert.equal(half.g.target, lamp)
  assert.ok(Math.abs(half.g.k - .5) < .05)
  send('mouseup', { button: 0 })
  assert.equal(run(.5).out.length, 0, 'lowering the hand ends it')
  assert.equal(run(.1).g, null)
  send('mousedown', { button: 0, clientX: 500, clientY: 250 })
  assert.equal(run(1.45).out.length, 0)
  assert.deepEqual(run(.1).out.map(e => [e.tier, e.by]), [['lance', 'lock']])
})
