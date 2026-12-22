// Full suite: node --test --test-concurrency=1 tactical/scripts/test-audio.js
// Without Chrome: add --test-name-pattern=procedural before the script path.
// Uses installed Chrome on macOS, otherwise Playwright's Chromium. No game server required.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { renderBed } from '../client/ambience.js'
import { createAudio } from '../client/audio.js'
import { activateMap, mapId } from '../shared/arena.js'

test('procedural deck and rain loops have clean seams, useful headroom and different spectra', () => {
  for (const side of [-1, 1]) {
    const noise = rain => {
      const samples = renderBed(rain, side)
      let power = 0, treble = 0, last = 0
      for (const sample of samples) {
        power += sample ** 2
        treble += (sample - last) ** 2
        last = sample
        assert.ok(Math.abs(sample) < 1)
      }
      assert.ok(Math.abs(samples[0]) + Math.abs(samples.at(-1)) < 1e-6)
      assert.ok(power / samples.length > 0.01 && power / samples.length < 0.09)
      return treble / power
    }
    assert.ok(noise(true) > 3 * noise(false), 'The carrier should be darker than the street rain')
  }
})

test('procedural activation, map selection, phase changes, stingers and device priority', async t => {
  const original = { map: mapId, context: globalThis.AudioContext, document: globalThis.document }
  t.after(() => {
    activateMap(original.map)
    globalThis.AudioContext = original.context
    globalThis.document = original.document
  })
  const listeners = new Map()
  globalThis.document = {
    hidden: false,
    addEventListener: (type, cb) => listeners.set(type, cb),
    removeEventListener: type => listeners.delete(type)
  }
  let contexts = 0, ctx
  const sources = [], oscillators = [], filters = []
  const param = () => ({
    value: 0,
    setValueAtTime(value) { this.value = value },
    linearRampToValueAtTime(value) { this.value = value },
    exponentialRampToValueAtTime(value) { this.value = value },
    setTargetAtTime(value) { this.value = value }
  })
  function node() {
    return {
      gain: param(), pan: param(), delayTime: param(), playbackRate: param(), frequency: param(),
      Q: param(), threshold: param(), ratio: param(), knee: param(), attack: param(), release: param(),
      start(at) { this.startTime = at }, stop(at) { this.stopTime = at },
      connect(output) { this.output = output; return output }, disconnect() {}, setPeriodicWave() {}
    }
  }
  globalThis.AudioContext = class {
    constructor() { ctx = this; contexts++ }
    sampleRate = 16000
    currentTime = 0
    state = 'running'
    createGain = node
    createDynamicsCompressor = node
    createDelay = node
    createPeriodicWave = node
    createStereoPanner = node
    createBiquadFilter() { const f = node(); filters.push(f); return f }
    createBufferSource() { const s = node(); sources.push(s); return s }
    createOscillator() { const osc = node(); oscillators.push(osc); return osc }
    createBuffer(_channels, size) {
      const samples = new Float32Array(size)
      return { getChannelData: () => samples }
    }
    async resume() {}
    async close() { this.state = 'closed' }
  }
  for (const id of ['cape', 'ridge']) {
    activateMap(id)
    const n = contexts
    const audio = createAudio()
    listeners.get('keydown')({ isTrusted: false })
    assert.equal(contexts, n)
    listeners.get('pointerdown')({ isTrusted: true })
    await audio.unlock()
    assert.equal(contexts, n + 1)
    assert.equal(listeners.size, 1)
    const layer = sources.at(-1)
    assert.deepEqual(layer.buffer.getChannelData(0), renderBed(id === 'ridge', 1))
    const count = oscillators.length
    audio.update({ phase: 'menu' }, 0.01)
    assert.equal(oscillators.length, count + 4)
    const score = oscillators.at(-1).output.output.output
    assert.equal(score.gain.value, 1)
    const weather = layer.output.output
    ctx.currentTime = 11
    const before = sources.length
    audio.update({ phase: 'live', device: { remaining: 4 } }, 0.01)
    assert.equal(oscillators.length, count + 4)
    assert.equal(score.gain.value, 0)
    const ducked = weather.gain.value
    assert.equal(sources.length, before + 1, 'Only an objective ping may start during an uplink')
    audio.update({ phase: 'live' }, 0.01)
    assert.ok(weather.gain.value > ducked)
    assert.equal(sources.length, before + 2)
    assert.equal(filters.at(-1).frequency.value, id === 'ridge' ? 116 : 1150)
    assert.ok(sources.at(-1).stopTime > 15)
    audio.play('win')
    audio.play('win')
    assert.equal(oscillators.length, count + 8, 'The musical accent must reject duplicate events')
    audio.setVolume(0)
    const muted = sources.length
    ctx.currentTime = 120
    audio.update({ phase: 'menu' }, 0.01)
    audio.play('fire')
    assert.equal(sources.length, muted)
    assert.equal(oscillators.length, count + 8)
    await audio.dispose()
    assert.equal(ctx.state, 'closed')
    assert.equal(listeners.size, 0)
  }
})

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
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<title>Audio test</title>' })
    if (!['/client/audio.js', '/client/ambience.js', '/client/flypast-audio.js', '/shared/gear.js',
      '/shared/arena.js', '/shared/cape.js', '/shared/ridge.js'].includes(path)) return route.abort()
    return route.fulfill({ path: fileURLToPath(new URL('..' + path, import.meta.url)) })
  })
  await page.goto('http://parallax.test/')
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
      'hurt', 'link', 'unlink', 'win', 'loss', 'buy', 'click', 'start', 'empty']
    for (const cue of cues) {
      const before = sources
      game.play(cue, { gun: 'gust', head: true })
      if (sources === before) silent.push(cue)
    }
    const before = sources
    const state = { alive: true, grounded: true, phase: 'live', speed: 5, device: { remaining: 4 } }
    for (let i = 0; i < 60; i++) game.update(state, 1 / 60)
    const autoCues = sources - before
    game.setVolume(0)
    const muted = sources
    game.play('fire')
    await game.dispose()
    game.play('click')
    await game.dispose()
    return { running, closed: context.state, contexts, silent, stops, autoCues, quiet: sources === muted }
  })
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
      burst: rms(5.5), pass: rms(6.2, 0.09, right), deck: rms(6.8)
    }
  })
  t.diagnostic(JSON.stringify(mix, (_key, n) => typeof n === 'number' ? +n.toFixed(4) : n))
  assert.ok(mix.peak <= 1, 'Expected finite audio samples without clipping')
  assert.ok(mix.shots.every(level => level > 0.035))
  assert.ok(mix.leftRatio > 5 && mix.rightRatio > 5)
  assert.ok(mix.far < mix.shots[0] * 0.65)
  assert.ok(mix.burst > 0.08 && mix.pass > 0.03 && mix.deck > 0.001)
  assert.ok(mix.quiet < 0.0001)
  const ridge = await page.evaluate(async () => {
    const { createAudio } = await import('/client/audio.js')
    const filters = []
    let clock = 0, sources = 0, context
    globalThis.AudioContext = class extends OfflineAudioContext {
      constructor() { super(2, 16000 * 17, 16000); context = this }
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
    const { activateMap } = await import('/shared/arena.js')
    activateMap('ridge')
    const game = createAudio()
    await game.unlock()
    game.play('step')
    clock = 0.25
    game.play('land')
    clock = 0.55
    game.play('fire', { distance: 3.7 })
    const before = sources
    clock = 1
    game.update({ phase: 'menu' }, 1 / 60)
    clock = 4.5
    game.update({ phase: 'live' }, 1 / 60)
    clock = 10.1
    game.update({ phase: 'live' }, 1 / 60)
    const thunder = sources - before
    const maxHz = Math.max(...filters.map(filter => filter.frequency.value))
    const rendered = await context.startRendering()
    const samples = rendered.getChannelData(0)
    const power = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length
    function rms(start, end) {
      const part = samples.subarray(start * 16000, end * 16000)
      return Math.sqrt(part.reduce((sum, s) => sum + s * s, 0) / part.length)
    }
    return { thunder, maxHz, power, music: rms(2.4, 4.1), rain: rms(6, 9), roll: rms(10.7, 12.3) }
  })
  assert.ok(ridge.maxHz > 0 && ridge.maxHz < 8000, 'Keep filter cutoffs below Nyquist at 16 kHz')
  assert.equal(ridge.thunder, 1)
  assert.ok(ridge.music > 1.5 * ridge.rain && ridge.rain > 0.001)
  assert.ok(ridge.roll > ridge.rain, 'Expected a distant thunder roll')
  assert.ok(ridge.power > 0 && ridge.power < 1)
  assert.deepEqual(errors, [])
})
