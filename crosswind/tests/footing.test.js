import assert from 'node:assert/strict'
import test from 'node:test'
import { createAudio } from '../client/audio.js'
import { surfaceAt } from '../client/footing.js'
import { grain, sampleGrain } from '../client/rainstreet-maps.js'

test('footing follows authored floors, inspection covers, rails and mountain decks', () => {
  const points = [
    ['storm', -11.8, 15.7, 'wood'], ['storm', 16, 12, 'stone'],
    ['storm', 23, -10, 'stone'], ['storm', -7, 20, 'stone'],
    ['storm', 3.9, 11.1, 'metal'], ['storm', -0.72, 14, 'metal'],
    ['storm', -11, 1.22, 'metal'], ['storm', 6.26, 17.4, 'metal'],
    ['storm', 2, 5, 'asphalt'], ['storm', 2, 8, 'puddle'],
    ['cape', 0, 29, 'stone'], ['cape', -25, -11, 'metal'], ['cape', -8, 26.9, 'metal'],
    ['ridge', -3, 29, 'snow'], ['ridge', 0, 2, 'metal'], ['ridge', 22, -10, 'metal']
  ]
  for (const [map, x, z, expected] of points) {
    assert.equal(surfaceAt(map, x, z), expected, [map, x, z].join(' '))
  }
  assert.equal(surfaceAt('storm', null, null), undefined)
})

test('CPU puddle samples follow the wet-street texture across a repeating seam', () => {
  const texture = grain()
  const { width, height, data } = texture.image
  for (const channel of [0, 1]) {
    const left = data[(width - 1) * 4 + channel] / 255
    const right = data[channel] / 255
    assert.equal(sampleGrain(-0.5 / width, 0.5 / height, channel), left)
    assert.equal(sampleGrain(1 + 0.5 / width, 0.5 / height, channel), right)
    assert.ok(Math.abs(sampleGrain(0, 0.5 / height, channel) - (left + right) / 2) < 1e-8)
  }
  texture.dispose()
})

// Record the sources scheduled by the real mixer without playing sound.
class AudioNodeStub {
  constructor() {
    for (const id of ['gain', 'frequency', 'playbackRate', 'pan', 'delayTime', 'threshold', 'ratio',
      'knee', 'attack', 'release']) {
      this[id] = {
        value: 1,
        setTargetAtTime(value) { this.value = value },
        cancelScheduledValues() { this.cancelled = true },
        setValueAtTime(value) { this.value = value }
      }
    }
  }
  connect(node) { this.next = node; return node }
}

async function mixer(t) {
  const previous = globalThis.AudioContext
  const starts = []
  let master
  globalThis.AudioContext = class {
    currentTime = 0
    state = 'running'
    sampleRate = 16000
    destination = new AudioNodeStub()
    createGain() {
      const gain = new AudioNodeStub()
      master ??= gain
      return gain
    }
    createDynamicsCompressor() { return new AudioNodeStub() }
    createStereoPanner() { return new AudioNodeStub() }
    createBiquadFilter() { return new AudioNodeStub() }
    createDelay() { return new AudioNodeStub() }
    createBuffer(_channels, length, rate) {
      const samples = new Float32Array(length)
      return { duration: length / rate, getChannelData: () => samples }
    }
    createBufferSource() {
      const node = new AudioNodeStub()
      node.start = () => starts.push(node)
      return node
    }
    async resume() {}
    async close() { this.state = 'closed' }
  }
  const audio = createAudio('storm')
  t.after(async () => {
    if (previous) globalThis.AudioContext = previous
    else delete globalThis.AudioContext
    await audio.dispose()
  })
  audio.setVolume(.8)
  await audio.unlock()
  starts.length = 0
  return { audio, starts, master }
}

test('footsteps and landings have separate material cues, with an anonymous default', async t => {
  const { audio, starts } = await mixer(t)
  const steps = new Set(), landings = new Set()
  for (const surface of ['stone', 'asphalt', 'puddle', 'wood', 'snow', 'metal']) {
    audio.play('step', { surface })
    const step = starts.at(-1).buffer
    steps.add(step)
    const samples = step.getChannelData(0)
    const rms = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length)
    assert.ok(rms > 0.025 && rms < 0.18, surface + ' footfall RMS ' + rms)
    audio.play('land', { surface })
    landings.add(starts.at(-1).buffer)
  }
  assert.equal(steps.size, 6)
  assert.equal(landings.size, 6)
  const state = { phase: 'live', grounded: true, alive: true, speed: 5, surface: 'wood' }
  starts.length = 0
  for (let i = 0; i < 60; ++i) audio.update(state, 1 / 60)
  assert.equal(starts.length, 2)
  const [left, right] = starts
  assert.equal(left.buffer, right.buffer)
  assert.ok(left.playbackRate.value < right.playbackRate.value)
  assert.ok(left.next.next.pan.value < 0 && right.next.next.pan.value > 0)
  audio.play('step', { pan: -0.7, distance: 8 })
  const hidden = starts.at(-1).buffer
  assert.equal(steps.has(hidden), false)
  audio.update({ ...state, sheltered: true, surface: 'puddle' }, 0)
  audio.play('step', { pan: 0.7, distance: 8 })
  assert.equal(starts.at(-1).buffer, hidden)
})

test('site radio confirmations are brief and distinguish both site and intent', async t => {
  const { audio, starts } = await mixer(t)
  for (const name of ['siteCall', 'siteAck']) {
    for (const site of ['A', 'B']) audio.play(name, { site })
  }
  assert.equal(starts.length, 4)
  assert.notEqual(starts[0].buffer, starts[2].buffer)
  for (const i of [0, 2]) {
    assert.ok(starts[i].buffer.duration < 0.2)
    assert.ok(starts[i].playbackRate.value < starts[i + 1].playbackRate.value)
  }
})

test('returning the volume to zero silences the mixer and stops new cues', async t => {
  const { audio, starts, master } = await mixer(t)
  assert.equal(master.gain.value, .8)
  audio.play('click')
  assert.equal(starts.length, 1)
  audio.setVolume(0)
  assert.ok(master.gain.cancelled)
  assert.equal(master.gain.value, 0)
  await audio.unlock()
  audio.play('fire')
  audio.update({ phase: 'live', device: { remaining: 2 }, flash: 1, weatherTime: 20 }, .05)
  assert.equal(starts.length, 1)
})
