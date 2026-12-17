// Run with node tests/audio.browser.mjs. No microphone, server, or output files needed.
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import ts from 'typescript'

const source = ts.transpileModule(await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 },
}).outputText

const browser = await chromium.launch({ headless: true, args: ['--mute-audio'], channel: process.env.PARALLAX_BROWSER_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type())) errors.push(message.text())
  })
  const results = await page.evaluate(async source => {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
    const { Soundscape } = await import(url)
    URL.revokeObjectURL(url)
    const p = { x: -57, y: 0, z: -64 }
    const realContexts = []
    window.AudioContext = class extends AudioContext {
      constructor(options) {
        super(options)
        realContexts.push(this)
      }
    }
    const live = new Soundscape()
    live.update(0.1, p, 4, 0, false)
    live.play('ui')
    live.note(69)
    live.unlock()
    live.setMuted(true)
    live.unlock()
    const beforeUnlock = realContexts.length
    live.setMuted(false)
    live.unlock()
    live.play('ui')
    await realContexts[0].resume()
    const started = realContexts[0].state
    live.dispose()
    await new Promise(resolve => setTimeout(resolve, 50))
    const closed = realContexts[0].state

    // Advance a real browser audio graph in small blocks, without playing the test through speakers.
    const rate = 24000
    const ctx = new OfflineAudioContext(2, 19 * rate, rate)
    let active = 0, maxActive = 0, total = 0
    for (const method of ['createOscillator', 'createBufferSource']) {
      const create = ctx[method].bind(ctx)
      ctx[method] = () => {
        const node = create()
        active++
        total++
        maxActive = Math.max(maxActive, active)
        node.addEventListener('ended', () => active--)
        return node
      }
    }
    const resume = ctx.resume.bind(ctx)
    ctx.resume = ctx.close = () => Promise.resolve()
    window.AudioContext = function () { return ctx }
    const audio = new Soundscape()
    audio.setMuted(false)
    audio.unlock()
    audio.setMuted(true)
    const cues = ['tag', 'hit', 'clear', 'talk', 'advance', 'secret', 'jump', 'land', 'hurt', 'ui']
    const stops = Array.from({ length: 110 }, (_, i) => ctx.suspend(0.1 * (i + 1)))
    const rendering = ctx.startRendering()
    let tagSources, beforeSteps, afterSteps, mutedBells, invalidBells, strike, repeated, chord
    for (let i = 0; i < stops.length; i++) {
      await stops[i]
      if (i === 3 || i === 67) audio.setMuted(false)
      if (i === 51) audio.setMuted(true)
      if (i === 1) {
        const before = total
        audio.note(69)
        mutedBells = total - before
      }
      if (i === 11) {
        const before = total
        for (const midi of [-1, 128, 1.2, NaN, Infinity]) audio.note(midi)
        invalidBells = total - before
        audio.note(69)
        strike = total - before
        for (let n = 0; n < 500; n++) audio.note(69)
        repeated = total - before - strike
      }
      if (i === 15) {
        const before = total
        for (const midi of [62, 66, 69]) audio.note(midi)
        chord = total - before
      }
      if (i === 10) {
        const before = total
        for (let n = 0; n < 500; n++) audio.play('tag')
        tagSources = total - before
      }
      if (i >= 17 && i < 47 && i % 3 === 2) audio.play(cues[(i - 17) / 3])
      if (i === 70) beforeSteps = total
      if (i === 92) afterSteps = total
      if (i === 99) audio.play('finish')
      const onDeck = i < 69
      audio.update(0.1, onDeck ? p : { x: 72, y: 8, z: -44 }, i > 69 ? 7 : 0,
        i > 82 ? 1 : 0, i >= 47 && i <= 56, i * 0.046, i < 95)
      await resume()
    }
    const rendered = await rendering
    await new Promise(resolve => setTimeout(resolve, 20))
    const left = rendered.getChannelData(0)
    const right = rendered.getChannelData(1)
    const rms = (from, to, diff = false) => {
      let sum = 0
      for (let i = Math.round(from * rate); i < Math.round(to * rate); i++) sum += (left[i] - (diff ? right[i] : 0)) ** 2
      return Math.sqrt(sum / ((to - from) * rate))
    }
    // The first isolated strike should be stronger at A4 than either neighboring semitone.
    const amplitude = hz => {
      let sin = 0, cos = 0
      const count = Math.round(0.25 * rate)
      for (let i = 0; i < count; i++) {
        const sample = left[Math.round(1.23 * rate) + i]
        const phase = i * 2 * Math.PI * hz / rate
        sin += sample * Math.sin(phase)
        cos += sample * Math.cos(phase)
      }
      return 2 * Math.hypot(sin, cos) / count
    }
    let peak = 0
    for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
    audio.dispose()
    return {
      beforeUnlock, started, closed, contextCount: realContexts.length, tagSources,
      mutedBells, invalidBells, strike, repeated, chord,
      a4: amplitude(440), nearby: Math.max(amplitude(415.3), amplitude(466.16)),
      maxActive, active, total, stepsAndScore: afterSteps - beforeSteps, peak,
      initialSilence: rms(0, 0.3), mute: rms(5.9, 6.6), ambience: rms(0.6, 1),
      action: rms(1.1, 4.6), stereo: rms(0.6, 4.6, true), finale: rms(11, 13),
    }
  }, source)
  console.log(results)
  assert.deepEqual(errors, [])
  assert.equal(results.beforeUnlock, 0)
  assert.equal(results.contextCount, 1)
  assert.equal(results.started, 'running')
  assert.equal(results.closed, 'closed')
  assert.equal(results.initialSilence, 0)
  assert.ok(results.mute < 1e-6)
  assert.ok(results.ambience > 0.001 && results.stereo > 0.001)
  assert.ok(results.action > 0.005 && results.finale > 0.005)
  assert.ok(results.peak < 0.99 && results.peak > 0.05)
  assert.equal(results.mutedBells, 0)
  assert.equal(results.invalidBells, 0)
  assert.equal(results.strike, 4)
  assert.equal(results.repeated, 0)
  assert.equal(results.chord, 12)
  assert.ok(results.a4 > 0.02 && results.a4 > results.nearby * 3)
  assert.equal(results.tagSources, 3)
  assert.ok(results.stepsAndScore >= 10)
  assert.ok(results.maxActive <= 66)
  assert.equal(results.active, 2, 'only the two looping air beds should remain')
} finally {
  await browser.close()
}
