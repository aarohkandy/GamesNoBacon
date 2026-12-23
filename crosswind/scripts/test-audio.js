// Run from the game root with node --test scripts/test-audio.js.
// Uses installed Chrome on macOS, otherwise Playwright's Chromium. No game server required.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { createStorm } from '../client/audio-storm.js'

test('Web Audio cues, positional mix and ten-player burst in Chrome', async (t) => {
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  const browser = await chromium.launch({
    executablePath: existsSync(chrome) ? chrome : undefined,
    args: ['--autoplay-policy=no-user-gesture-required']
  })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (/BiquadFilter.*outside nominal range/i.test(message.text())) errors.push(message.text())
  })
  // Local module responses keep the test independent of the server and its port.
  const asked = []
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<title>Audio test</title>' })
    if (/^\/(sound|score)\/[\w-]+\.(m4a|json)$/.test(path)) {
      asked.push(path)
      return route.fulfill({ path: fileURLToPath(new URL('../public' + path, import.meta.url)) })
    }
    if (!['/client/audio.js', '/client/audio-storm.js', '/client/space/space.js', '/client/score/score.js', '/shared/gear.js'].includes(path)) return route.abort()
    return route.fulfill({ path: fileURLToPath(new URL('..' + path, import.meta.url)) })
  })
  await page.goto('http://crosswind.test/')
  const live = await page.evaluate(async () => {
    const { createAudio } = await import('/client/audio.js')
    const Native = globalThis.AudioContext
    let context
    let sources = 0
    let stops = 0
    let contexts = 0
    globalThis.AudioContext = class extends Native {
      constructor(options) {
        super(options)
        context = this
        contexts++
      }
      createBufferSource() {
        const source = super.createBufferSource()
        sources++
        const stop = source.stop.bind(source)
        source.stop = () => { stops++; stop() }
        return source
      }
    }
    const game = createAudio()
    game.setVolume(0.72)
    await game.unlock()
    await game.unlock()
    const running = context.state
    const silent = []
    const cues = ['step', 'land', 'pass', 'reload', 'swap', 'eliminated', 'fire', 'hit', 'kill',
      'hurt', 'link', 'unlink', 'win', 'loss', 'buy', 'click', 'start', 'empty', 'siteCall', 'siteAck']
    for (const cue of cues) {
      const before = sources
      game.play(cue, { gun: 'gust', head: true })
      // Recorded steps and score stings start once their file has loaded.
      for (let i = 0; i < 50 && sources === before; i++) await new Promise(r => setTimeout(r, 40))
      if (sources === before) silent.push(cue)
    }
    const before = sources
    const state = { alive: true, grounded: true, phase: 'live', speed: 5, device: { remaining: 4 } }
    for (let i = 0; i < 60; i++) game.update(state, 1 / 60)
    await new Promise(r => setTimeout(r, 400))
    const autoCues = sources - before
    game.setVolume(0)
    const muted = sources
    game.play('fire')
    await game.dispose()
    game.play('click')
    await game.dispose()
    return { running, closed: context.state, contexts, silent, stops, autoCues, quiet: sources === muted }
  })
  assert.ok(asked.includes('/score/cape-contact.m4a'), 'Shots in a live round bring in this map\'s contact layer')
  assert.ok(!asked.includes('/score/menu.m4a'), 'Stems load on first use, not all at once')
  assert.equal(live.running, 'running')
  assert.equal(live.closed, 'closed')
  assert.equal(live.contexts, 1)
  assert.deepEqual(live.silent, [])
  assert.ok(live.stops >= 4, 'Switching gear should cancel pending reload cues')
  assert.ok(live.autoCues >= 3, 'Expected steps and the uplink timer')
  assert.ok(live.quiet)

  const mix = await page.evaluate(async () => {
    const { createAudio } = await import('/client/audio.js')
    let clock = 0
    let context
    const rate = 48000
    // Schedule a known sequence using a virtual clock, then measure the real audio graph.
    globalThis.AudioContext = class extends OfflineAudioContext {
      constructor() { super(2, rate * 9, rate); context = this }
      get currentTime() { return clock }
      resume() { return Promise.resolve() }
    }
    const game = createAudio()
    game.setVolume(1)
    await game.unlock()
    function tag(at, gun, pan = 0, distance = 0) {
      clock = at
      game.play('fire', { gun, pan, distance })
    }
    const times = [0.1, 0.8, 1.5, 2.2]
    const guns = ['pulse', 'gust', 'vector', 'prism']
    guns.forEach((gun, i) => tag(times[i], gun))
    tag(3.1, 'pulse', -1)
    tag(3.8, 'pulse', 1)
    tag(4.5, 'pulse', 0, 26)
    for (let i = 0; i < 10; i++) tag(5.5, 'vector', i % 2 ? -0.4 : 0.4, i * 2)
    clock = 6.2
    game.play('pass', { pan: 1 })
    clock = 7.3
    game.setVolume(0)
    const buffer = await context.startRendering()
    const left = buffer.getChannelData(0), right = buffer.getChannelData(1)
    let peak = 0
    for (const channel of [left, right]) {
      for (const sample of channel) peak = Math.max(peak, Math.abs(sample))
    }
    function rms(at, length = 0.15, channel = left) {
      let sum = 0
      for (const v of channel.subarray(at * rate, (at + length) * rate)) sum += v * v
      return Math.sqrt(sum / (length * rate))
    }
    return {
      peak, shots: times.map(at => rms(at)), far: rms(4.5 + 26 / 340), quiet: rms(8.1),
      leftRatio: rms(3.1, 0.04, left) / rms(3.1, 0.04, right),
      rightRatio: rms(3.8, 0.04, right) / rms(3.8, 0.04, left),
      burst: rms(5.5), pass: rms(6.2, 0.09, right), harbor: rms(6.8)
    }
  })
  t.diagnostic(JSON.stringify(mix, (_key, n) => typeof n === 'number' ? +n.toFixed(4) : n))
  assert.ok(mix.peak <= 1, 'Expected finite audio samples without clipping')
  assert.ok(mix.shots.every(level => level > 0.035))
  assert.ok(mix.leftRatio > 5 && mix.rightRatio > 5)
  assert.ok(mix.far < mix.shots[0] * 0.65)
  assert.ok(mix.burst > 0.08 && mix.pass > 0.03)
  assert.ok(mix.quiet < 0.0001)
  const ridge = await page.evaluate(async () => {
    const { createAudio } = await import('/client/audio.js')
    const filters = []
    let clock = 0, sources = 0, context
    globalThis.AudioContext = class extends OfflineAudioContext {
      constructor() { super(2, 16000, 16000); context = this }
      get currentTime() { return clock }
      get state() { return 'running' }
      resume() { return Promise.resolve() }
      createBiquadFilter() {
        const filter = super.createBiquadFilter()
        filters.push(filter)
        return filter
      }
      createBufferSource() {
        sources++
        return super.createBufferSource()
      }
    }
    const game = createAudio('ridge')
    await game.unlock()
    game.play('step', { surface: 'snow' })
    clock = 0.25
    game.play('land', { surface: 'snow' })
    clock = 0.55
    game.play('fire', { distance: 3.7 })
    const before = sources
    // The first coastal gull is due at 3–8 s. The first lift bell is due at 11–28 s.
    clock = 9
    game.update({ phase: 'menu' }, 1 / 60)
    const birds = sources - before
    clock = 29
    game.update({ phase: 'menu' }, 1 / 60)
    const bells = sources - before - birds
    const maxHz = Math.max(...filters.map(filter => filter.frequency.value))
    const rendered = await context.startRendering()
    const samples = rendered.getChannelData(0)
    const power = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length
    return { birds, bells, maxHz, power }
  })
  assert.ok(ridge.maxHz > 0 && ridge.maxHz < 8000, 'Keep filter cutoffs below Nyquist at 16 kHz')
  assert.equal(ridge.birds, 0, 'Ridge should have no coastal gulls')
  assert.equal(ridge.bells, 1, 'Expected a distant lift bell')
  assert.ok(ridge.power > 0 && ridge.power < 1)
  assert.deepEqual(errors, [])
})

// Lightweight audio graph check, runnable without Chrome via
// node --test --test-name-pattern=Blackwater scripts/test-audio.js
function stormGraph() {
  const sources = []
  const param = () => ({ value: 1, setTargetAtTime(value) { this.value = value } })
  function node(properties = {}) {
    return { ...properties, connect(next) { this.next = next; return next } }
  }
  const ctx = {
    sampleRate: 16000, currentTime: 0,
    createBiquadFilter: () => node({ frequency: param() }),
    createStereoPanner: () => node({ pan: param() }),
    createGain: () => node({ gain: param() }),
    createBuffer(_channels, frames, rate) {
      const samples = new Float32Array(frames)
      return { duration: frames / rate, getChannelData: () => samples }
    },
    createBufferSource() {
      return node({
        playbackRate: param(),
        start(at) { this.at = at; sources.push(this) },
        stop(at) { this.stopAt = at }
      })
    }
  }
  return { ctx, sources, update: createStorm(ctx, node()) }
}

test('Blackwater weather responds to lightning, cover and nearby fires', t => {
  const { ctx, sources, update } = stormGraph()
  const [left, right, fire] = sources
  assert.ok(left.loop && right.loop && fire.loop)
  assert.ok(left.next.next.pan.value < 0 && right.next.next.pan.value > 0)
  const roof = fire.next.next.next
  const outdoor = roof.frequency.value
  assert.ok(outdoor > 4000 && outdoor < ctx.sampleRate / 2)
  assert.equal(fire.next.gain.value, 0)
  update({ flash: 0.95, weatherTime: 9.9, fireDist: 2, firePan: -0.64 })
  const [roll] = sources.filter(source => !source.loop)
  assert.ok(roll.at >= 1.8 && roll.at <= 3.4, 'Thunder should lag the first light pulse')
  const nearby = fire.next.gain.value
  assert.ok(nearby > 1 && fire.next.next.pan.value < 0)
  ctx.currentTime = 0.32
  update({ flash: 0.48, weatherTime: 10.22, sheltered: true, fireDist: 8 })
  assert.equal(sources.length, 4, 'The second light pulse must not trigger another thunder roll')
  assert.ok(roof.frequency.value < outdoor / 2 && roof.next.gain.value < 0.6)
  assert.ok(fire.next.gain.value > 0 && fire.next.gain.value < nearby)
  ctx.currentTime = 22.8
  update({ flash: 0.8, weatherTime: 32.7, sheltered: false, fireDist: 19 })
  assert.equal(sources.length, 5)
  assert.equal(fire.next.gain.value, 0)
  assert.equal(roof.frequency.value, outdoor)
  ctx.currentTime = 52
  update({ phase: 'live' })
  assert.equal(sources.length, 5, 'An idle street should never play a phantom departure')
  const levels = [left, right, fire, roll].map(source => {
    const samples = source.buffer.getChannelData(0)
    return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length)
  })
  assert.ok(levels.every(value => value > 0.04 && value < 0.65))
  t.diagnostic('Raw layer RMS (left, right, flame, thunder) ' + levels.map(v => v.toFixed(3)).join(', '))
})

test('Blackwater tram follows travel, rings twice and brakes once at the platform', () => {
  const { ctx, sources, update } = stormGraph()
  const parked = { moving: false, transition: 0, shift: 0, activatedBy: null }
  const trip = (transition, pan = 0, distance = 3) => {
    ctx.currentTime = 1 + transition * 5.2
    update({ tram: { moving: true, transition, shift: 12 * transition, activatedBy: 2 },
      tramPan: pan, tramDist: distance })
  }
  update({ tram: parked })
  const idle = sources.length
  trip(0, -0.68)
  const departing = sources.slice(idle)
  assert.equal(departing.length, 2, 'Expected the two-strike bell and a running motor')
  const motor = departing.find(source => source.loop)
  const bell = departing.find(source => !source.loop)
  const samples = bell.buffer.getChannelData(0)
  function energy(start, end) {
    const rate = samples.length / bell.buffer.duration
    const range = samples.subarray(rate * start, rate * end)
    return range.reduce((sum, value) => sum + value * value, 0) / range.length
  }
  assert.ok(energy(0.07, 0.14) > energy(0.28, 0.34) * 1.5, 'Expected a distinct first ding')
  assert.ok(energy(0.42, 0.49) > energy(0.28, 0.34) * 1.5, 'Expected a distinct second ding')
  const bus = bell.next
  const near = bus.gain.value
  const low = motor.playbackRate.value
  assert.ok(bus.next.pan.value < 0)
  trip(0.5, 0.56, 22)
  const high = motor.playbackRate.value
  assert.ok(high > low * 1.5 && bus.gain.value < near / 2 && bus.next.pan.value > 0)
  update({ phase: 'menu', tram: { moving: true, transition: 0.5 } })
  assert.equal(bus.gain.value, 0, 'Pausing solo play mutes the moving tram')
  trip(0.6)
  assert.ok(bus.gain.value > 0)
  trip(0.99)
  assert.ok(motor.playbackRate.value < high * 0.7)
  assert.equal(sources.length, idle + 2, 'Snapshots must not replay the bell')
  ctx.currentTime = 6.2
  const stopped = { tram: { ...parked, transition: 1, shift: 12, activatedBy: 2 } }
  update(stopped)
  update(stopped)
  assert.equal(sources.length, idle + 3, 'Exactly one brake rattle on arrival')
  assert.ok(motor.stopAt >= ctx.currentTime && motor.stopAt < ctx.currentTime + 0.3)
  assert.ok(!sources.at(-1).loop && sources.at(-1).buffer.duration < 1.3)
  update({ tram: null })
  trip(0.6)
  assert.equal(sources.length, idle + 4, 'Join in motion without replaying departure')
  update({ tram: null })
  assert.equal(sources.length, idle + 4, 'Leaving a match is not a tram arrival')
  assert.ok(sources.at(-1).stopAt > ctx.currentTime)
  update({ tram: parked, phase: 'buy' })
  trip(0.01)
  assert.equal(sources.length, idle + 6, 'The next round can trigger a fresh departure')
  update({ phase: 'end', tram: { moving: true, transition: 0.2 } })
  assert.ok(sources.at(-1).stopAt > ctx.currentTime)
  assert.equal(sources.length, idle + 6, 'An interrupted trip should not signal an arrival')
})
