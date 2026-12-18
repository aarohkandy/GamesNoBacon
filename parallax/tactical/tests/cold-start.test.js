import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

// Run the actual boot, form and connection code. Only replace the hardware
// modules and browser objects, so changes to the readiness checks are tested.
class Element extends EventTarget {
  dataset = {}
  style = { removeProperty() {} }
  classList = { toggle() {} }
  get valueAsNumber() { return Number(this.value) }
  appendChild(child) { return child }
  append() {}
  close() {}
  replaceChildren() {}
  setAttribute() {}
}

const blocked = [true, true, true, true, true]
const ready = [false, false, false, false, false]

async function loadMenu(t, scenario) {
  const elements = new Map()
  const byId = id => {
    if (!elements.has(id)) elements.set(id, new Element())
    return elements.get(id)
  }
  byId('camera-entry').hidden = true
  const form = byId('match-form')
  form.inert = true
  const buttons = ['play', 'play-camera', 'camera-practice', 'setup-start'].map(byId)
  const state = () => [form.inert, ...buttons.map(button => button.disabled)]
  const submit = () => form.dispatchEvent(Object.assign(new Event('submit'), { submitter: buttons[0] }))
  const sockets = [], duringDraw = [], frames = []
  let now = 0, poll, polls = 0
  byId('game').renderer = {
    prepareMatch() {
      assert.deepEqual(state(), blocked, 'A launch route opened while compiling the squad and mirror')
      now += 11643
    },
    draw() {
      duringDraw.push(state())
      // The first native draw occupied the main thread for 9697 ms. Advance
      // a logical clock so the test does not have to wait for compilation.
      if (duringDraw.length === 1) now += 9697
    },
    settings() {}
  }
  class Socket extends EventTarget {
    created = now
    sent = []
    constructor() { super(); sockets.push(this) }
    send(packet) { this.sent.push(JSON.parse(packet)) }
  }
  const location = new URL('http://localhost/'+(scenario==='failure'?'?setup=1':''))
  const storage = { getItem: () => null, setItem() {}, removeItem() {} }
  const globals = {
    document: Object.assign(new EventTarget(), {
      hidden: true, getElementById: byId, createElement: () => new Element(), querySelectorAll: () => []
    }),
    window: Object.assign(new EventTarget(), { location, isSecureContext: true }),
    location, history: { replaceState() {} }, sessionStorage: storage, localStorage: storage, WebSocket: Socket,
    requestAnimationFrame: callback => frames.push(callback),
    setInterval: callback => { poll = callback },
    // Change the payload each poll so the real info deduplication cannot
    // skip the menu refresh while the renderer is loading.
    fetch: async () => ({ ok: true, json: async () => ({ lan: true, urls: [], players: ++polls }) })
  }
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  const mocks = new Map([
    ['./render.js', 'export const createRenderer = canvas => canvas.renderer, interpolate = null'],
    ['./motion.ts', 'export class Motion {}'],
    ['./audio.js', 'export const createAudio = () => ({setVolume() {}, async unlock() {}})'],
    ['./radar.js', 'export const createRadar = () => null']
  ])
  const entry = new URL('../client/main.js?scenario=' + scenario, import.meta.url).href
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (context.parentURL !== entry || !mocks.has(specifier)) return next(specifier, context)
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(mocks.get(specifier)) }
    }
  })
  t.after(() => hooks.deregister())
  t.mock.timers.enable({ apis: ['setTimeout'] })
  await import(entry)
  async function start() {
    // Release the initial HTML paint delay. A hidden native host may never
    // deliver the queued animation frame, so leave the frame queue untouched.
    t.mock.timers.tick(20)
    await Promise.resolve()
  }
  function quality(value) {
    byId('quality').value = value
    byId('quality').dispatchEvent(new Event('input'))
  }
  return { state, submit, sockets, duringDraw, frames, poll, byId, start, quality }
}

test('earliest enabled Play opens its socket after the cold draw and sends a join', async t => {
  const { state, submit, sockets, duringDraw, frames, poll, start, quality } = await loadMenu(t, 'play')
  const loading = [state()]
  quality('low')
  loading.push(state())
  await poll()
  loading.push(state())
  await start()
  const launch = state()
  if (!launch[0] && !launch[1]) submit()
  assert.deepEqual(sockets.map(s => s.created), [11643 + 9697], 'Play raced the first arena draw')
  assert.deepEqual(loading, [blocked, blocked, blocked])
  assert.deepEqual(duringDraw, [blocked])
  assert.deepEqual(launch, ready)
  assert.equal(frames.length, 1)
  sockets[0].dispatchEvent(new Event('open'))
  assert.deepEqual(sockets[0].sent.map(p => p.type), ['join'])
})

test('changing quality closes all launch routes during the new draw', async t => {
  const { state, sockets, duringDraw, start, quality } = await loadMenu(t, 'quality')
  await start()
  assert.deepEqual(state(), ready)
  quality('high')
  assert.deepEqual(duringDraw, [blocked, blocked])
  assert.deepEqual(state(), ready)
  assert.equal(sockets.length, 0)
})

test('a failed first draw keeps launch blocked through the next server poll', async t => {
  const { state, sockets, byId, poll, start, submit } = await loadMenu(t, 'failure')
  assert.equal(byId('camera-entry').hidden,false)
  t.mock.method(console, 'error', () => {})
  byId('game').renderer.draw = () => { throw new Error('Shader failure') }
  await start()
  await poll()
  assert.deepEqual(state(), blocked)
  assert.equal(byId('camera-entry').hidden,true)
  assert.equal(byId('match-form').hidden,false)
  assert.match(byId('menu-error').textContent, /Shader failure/)
  submit()
  assert.equal(sockets.length, 0)
})

test('the landing craft join the warm pass before a quality change can enable play', async t => {
  const { state, byId, start, quality, sockets, duringDraw } = await loadMenu(t, 'flight')
  let readyFlight
  byId('game').renderer.flightReady = new Promise(resolve => { readyFlight = resolve })
  await start()
  quality('low')
  assert.deepEqual(state(), blocked)
  assert.deepEqual(duringDraw, [])
  readyFlight()
  await Promise.resolve()
  await Promise.resolve()
  assert.deepEqual(state(), ready)
  assert.equal(sockets.length, 0)
  assert.deepEqual(duringDraw, [blocked])
})
