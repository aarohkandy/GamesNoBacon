import { GEAR } from '../shared/gear.js'
import { mapId } from '../shared/arena.js'
import { createAmbience } from './ambience.js'

// Original synthesized light bursts, arena cues and local ambience.
// The short mono sounds are rendered once, then shared by every player.
const TAU = Math.PI * 2
const RATE = 32000
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const between = (a, b) => a + Math.random() * (b - a)

function lowPass(ctx, hz) {
  const filter = ctx.createBiquadFilter()
  // Bluetooth headset modes can change the output rate to 16 kHz or lower.
  // Leave a little space below Nyquist so the cutoff stays in the usable band.
  filter.frequency.value = Math.min(hz, ctx.sampleRate * 0.48)
  return filter
}

function soundBuffer(ctx, seconds, draw) {
  const buffer = ctx.createBuffer(1, Math.ceil(seconds * RATE), RATE)
  const data = buffer.getChannelData(0)

  // Damped partial with an exponential pitch glide. Frequencies are in Hz.
  function note(at, gain, frequency, decay, bend = 0, glide = 0.02, attack = 0.001) {
    const start = Math.floor(at * RATE)
    const end = Math.min(data.length, start + Math.ceil(6 * decay * RATE))
    for (let i = start; i < end; i++) {
      const t = (i - start) / RATE
      const cycles = frequency * t + bend * glide * (1 - Math.exp(-t / glide))
      data[i] += gain * Math.min(1, t / attack) * Math.exp(-t / decay) * Math.sin(TAU * cycles)
    }
  }

  // Difference of two low passes gives a band of noise for cloth, air and grit.
  function brush(at, gain, low, high, decay, attack = 0.001) {
    const start = Math.floor(at * RATE)
    const end = Math.min(data.length, start + Math.ceil(6 * decay * RATE))
    const a = 1 - Math.exp(-TAU * low / RATE)
    const b = 1 - Math.exp(-TAU * high / RATE)
    let slow = 0
    let fast = 0
    for (let i = start; i < end; i++) {
      const t = (i - start) / RATE
      const white = Math.random() * 2 - 1
      slow += (white - slow) * a
      fast += (white - fast) * b
      data[i] += gain * (fast - slow) * Math.min(1, t / attack) * Math.exp(-t / decay)
    }
  }

  draw(note, brush)
  const fade = Math.min(400, data.length)
  for (let i = 0; i < fade; i++) data[data.length - 1 - i] *= i / fade
  for (let i = 0; i < data.length; i++) data[i] = Math.tanh(data[i])
  return buffer
}

const gear = {
  // body thump, crack brightness, thump length, strength
  pulse: [95, 9800, 0.05, 0.82],
  gust: [120, 11500, 0.035, 0.62],
  vector: [85, 9000, 0.06, 0.9],
  prism: [62, 7600, 0.11, 1.15],
}

// A dry crack and a sub thump: no ring and no rising tone.
function tag(ctx, gun) {
  const [thump, bright, body, force] = gear[gun]
  return soundBuffer(ctx, 0.04 + body * 5, (note, brush) => {
    brush(0, 3.2 * force, 1800, bright, 0.0035, 0.0001)
    brush(0.001, 1.7 * force, 500, bright * 0.7, 0.016)
    note(0, 0.95 * force, thump * 0.55, body, thump * 1.6, 0.012)
    brush(0.004, 0.75 * force, 90, 1100, body)
  })
}

const samples = {
  pass: [0.26, (n, b) => {
    b(0, 0.9, 730, 8300, 0.041, 0.028)
    b(0.034, 0.77, 140, 2200, 0.049, 0.017)
  }],
  step: [0.23, (n, b) => {
    b(0, 0.82, 65, 720, 0.031)
    n(0, 0.28, 86, 0.03, 101, 0.012)
    b(0.025, 0.39, 450, 3100, 0.042, 0.009)
    b(0.048, 0.2, 1800, 7700, 0.022)
  }],
  wet: [0.32, (n, b) => {
    n(0, 0.13, 75, 0.034, 57, 0.022, 0.008)
    b(0, 0.79, 72, 680, 0.069, 0.014)
    b(0.015, 0.4, 620, 2900, 0.06, 0.023)
    // A soft splash and runoff follow the sole striking the wet pavement.
    b(0.047, 0.25, 950, 5100, 0.051, 0.024)
    n(0.061, 0.038, 1440, 0.021, -810, 0.033)
    n(0.089, 0.031, 1250, 0.015, -550, 0.028)
  }],
  wetLand: [0.46, (n, b) => {
    n(0, 0.37, 52, 0.064, 63, 0.024, 0.005)
    b(0, 1.12, 62, 620, 0.093, 0.007)
    b(0.024, 0.56, 530, 2600, 0.098, 0.027)
    b(0.061, 0.36, 970, 4200, 0.046, 0.012)
  }],
  land: [0.37, (n, b) => {
    n(0, 0.52, 52, 0.074, 87)
    b(0, 1.12, 42, 820, 0.066)
    b(0.038, 0.81, 180, 3400, 0.072)
    b(0.11, 0.3, 1700, 4600, 0.052, 0.012)
  }],
  latch: [0.17, (n, b) => {
    b(0, 0.76, 1500, 10100, 0.008)
    n(0, 0.29, 323, 0.021, 340, 0.007)
    n(0.004, 0.13, 1800, 0.018)
    b(0.023, 0.58, 400, 3600, 0.017)
  }],
  slide: [0.39, (n, b) => {
    b(0, 0.53, 900, 5600, 0.093, 0.049)
    b(0.077, 0.35, 250, 2700, 0.061, 0.013)
    n(0.082, 0.11, 410, 0.026, -237)
    b(0.155, 0.47, 770, 4900, 0.016)
  }],
  hit: [0.18, (n, b) => {
    b(0, 1.05, 2400, 12200, 0.014)
    n(0, 0.41, 865, 0.028, -341, 0.009)
    n(0.015, 0.24, 1260, 0.023)
  }],
  head: [0.36, (n, b) => {
    b(0, 0.93, 1900, 9700, 0.014)
    n(0, 0.38, 1590, 0.068, 318, 0.002)
    n(0, 0.21, 2444, 0.041)
    n(0.013, 0.35, 1046, 0.079)
  }],
  hurt: [0.29, (n, b) => {
    n(0, 0.7, 67, 0.057, 152)
    b(0, 1.28, 80, 1430, 0.056)
    b(0, 0.72, 1700, 6900, 0.017)
  }],
  eliminated: [0.74, (n, b) => {
    n(0, 0.49, 45, 0.16, 240, 0.086)
    b(0, 0.94, 60, 1200, 0.125)
    b(0.12, 0.36, 80, 650, 0.117, 0.03)
  }],
  ping: [0.17, (n) => {
    n(0, 0.37, 1046.5, 0.035, 30, 0.003, 0.003)
    n(0, 0.092, 2093, 0.032)
  }],
  key: [0.78, (n) => {
    n(0, 0.35, 523.25, 0.148, 4, 0.023, 0.005)
    n(0, 0.095, 1046.5, 0.07)
    n(0, 0.05, 1569.75, 0.052)
    n(0.014, 0.12, 522, 0.136, 0, 0.02, 0.008)
  }],
}

const music = {
  lift: [-12, -2, 5, 10],
  charge: [0, 12, 7, 14],
  link: [0, 7, 12],
  unlink: [12, 7, 0],
  win: [-12, -5, 0, 4, 7],
  loss: [0, -2, -5, -12],
  start: [-12, -5],
  kill: [7, 12],
  buy: [0, 7],
}

export function createAudio(arena = mapId) {
  const rain = arena === 'ridge'
  let ctx, master, world, effects, ambience, sfx
  const mix = { ambience: 1, music: 1, effects: 1 }
  let volume = 0.8
  let travel = 0
  let side = 1
  let nextTick = 0
  let lastPhase = ''
  let closed = false
  const bank = new Map()
  const voices = new Set()
  const reloadSounds = new Set()

  function cancelReload() {
    for (const source of reloadSounds) source.stop()
    reloadSounds.clear()
  }

  function setVolume(value) {
    if (!Number.isFinite(value)) return
    volume = clamp(value, 0, 1)
    applyVolume()
  }

  // The settings sliders, 0..1 each.
  function setMix(next) {
    for (const key in mix) if (Number.isFinite(next?.[key])) mix[key] = clamp(next[key], 0, 1)
    sfx?.gain.setTargetAtTime(mix.effects, ctx.currentTime, 0.015)
    ambience?.setMix(mix)
  }

  function applyVolume() {
    if (master) master.gain.setTargetAtTime(globalThis.document?.hidden ? 0 : volume, ctx.currentTime, 0.015)
  }

  // The menu can receive focus before the player joins a game. Never start on page load.
  function activate(event) {
    if (!event.isTrusted || event.repeat) return
    unlock().catch(error => console.warn('Menu audio could not start.', error))
  }

  function detachActivation() {
    globalThis.document?.removeEventListener('pointerdown', activate, true)
    globalThis.document?.removeEventListener('keydown', activate, true)
  }

  async function unlock() {
    if (closed) return Promise.resolve()
    detachActivation()
    if (ctx) return ctx.resume()
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Context) {
      console.warn('Parallax audio requires Web Audio support.')
      return Promise.resolve()
    }
    ctx = new Context({ latencyHint: 'interactive' })
    const ready = ctx.resume()
    master = ctx.createGain()
    master.gain.value = globalThis.document?.hidden ? 0 : volume
    master.connect(ctx.destination)
    effects = ctx.createDynamicsCompressor()
    effects.threshold.value = -13
    effects.ratio.value = 6
    effects.knee.value = 9
    effects.attack.value = 0.002
    effects.release.value = 0.104
    effects.connect(master)

    sfx = ctx.createGain()
    sfx.gain.value = mix.effects
    sfx.connect(effects)
    world = ctx.createGain()
    world.connect(sfx)
    // Quiet staggered wall reflections give the open courtyards some depth.
    const air = lowPass(ctx, rain ? 1850 : 2850)
    world.connect(air)
    for (const [delay, pan, amount] of [[0.047, -0.68, 0.112], [0.081, 0.73, 0.08], [0.147, -0.18, 0.045]]) {
      const echo = ctx.createDelay(0.25)
      echo.delayTime.value = delay
      const pos = ctx.createStereoPanner()
      pos.pan.value = pan
      const gain = ctx.createGain()
      gain.gain.value = rain ? amount * 0.55 : amount
      air.connect(echo).connect(pos).connect(gain).connect(sfx)
    }
    return ready
  }

  function emit(id, amount, pitch = 1, delay = 0, pan = 0, distance = 0, spatial = false) {
    // Preserve local feedback when all ten players fire at once.
    if (distance > 5 && voices.size >= 45) return
    if (!bank.has(id)) {
      bank.set(id, Object.hasOwn(gear, id) ? tag(ctx, id) : soundBuffer(ctx, ...samples[id]))
    }
    const source = ctx.createBufferSource()
    source.buffer = bank.get(id)
    source.playbackRate.value = pitch
    const gain = ctx.createGain()
    gain.gain.value = amount / (1 + distance * 0.105)
    source.connect(gain)
    let tail = gain
    if (distance > 3) {
      const cutoff = Math.max(1250, 13900 / (1 + distance * 0.13))
      tail = tail.connect(lowPass(ctx, cutoff))
    }
    const start = ctx.currentTime + delay + distance / 340
    if (pan || id === 'pass') {
      const position = ctx.createStereoPanner()
      const direction = clamp(pan, -1, 1)
      if (id === 'pass') {
        const edge = direction || (Math.random() < 0.5 ? -1 : 1)
        position.pan.setValueAtTime(-edge * 0.46, start)
        position.pan.linearRampToValueAtTime(edge, start + 0.082)
      } else {
        position.pan.value = direction
      }
      tail = tail.connect(position)
    }
    tail.connect(spatial ? world : sfx)
    voices.add(source)
    source.onended = () => {
      source.disconnect()
      tail.disconnect()
      voices.delete(source)
      reloadSounds.delete(source)
    }
    source.start(start)
    return source
  }

  /** @param {{pan?:number, distance?:number, gun?:string, head?:boolean, walk?:boolean, duration?:number}} [opts] */
  function play(name, opts = {}) {
    if (!ctx || !volume || closed || globalThis.document?.hidden) return
    ambience?.accent(name)
    const { pan = 0, distance = 0, gun = 'pulse', head = false } = opts
    if (reloadSounds.size && !distance && ['reload', 'swap', 'eliminated', 'fire', 'start'].includes(name)) {
      cancelReload()
    }
    const pitch = between(0.955, 1.052)
    switch (name) {
      case 'fire':
        emit(Object.hasOwn(gear, gun) ? gun : 'pulse', 0.83, pitch, 0, pan, distance, true)
        break
      case 'pass':
        emit('pass', 0.63, between(0.83, 1.18), 0, pan, 0, true)
        break
      case 'step':
        emit(rain ? 'wet' : 'step', opts.walk ? 0.21 : 0.53, between(0.85, 1.17), 0, pan, distance, true)
        break
      case 'land':
        emit(rain ? 'wetLand' : 'land', 0.65, pitch, 0, pan, distance, true)
        break
      case 'reload': {
        const length = clamp(opts.duration ?? GEAR[gun].reload, 0.45, 5)
        const part = (id, gain, rate, fraction) => {
          const source = emit(id, gain, rate, length * fraction, pan, distance, id !== 'ping')
          if (source && !distance) reloadSounds.add(source)
        }
        part('latch', 0.57, 0.92, 0)
        part('slide', 0.54, 1.1, 0.16)
        part('latch', 0.67, 0.72, 0.6)
        part('slide', 0.6, 1.34, 0.76)
        break
      }
      case 'swap':
        emit('slide', 0.53, 1.3)
        emit('latch', 0.38, pitch, 0.13)
        break
      case 'empty':
        emit('latch', 0.43, 1.48)
        break
      case 'click':
        emit('ping', 0.3, 1.58)
        break
      case 'hit':
        emit(head ? 'head' : 'hit', 0.75, pitch)
        break
      case 'hurt':
      case 'eliminated':
        emit(name, 0.85, pitch, 0, pan)
        break
      default: {
        if (!Object.hasOwn(music, name)) return
        const quick = name === 'kill' || name === 'buy'
        if (name === 'kill' && head) emit('head', 0.48)
        music[name].forEach((semitone, i) => {
          emit('key', quick ? 0.48 : 0.59, 2 ** (semitone / 12), i * (quick ? 0.065 : 0.138))
        })
      }
    }
  }

  function update(state, dt) {
    if (!ctx || ctx.state !== 'running' || closed || !volume || globalThis.document?.hidden) return
    const now = ctx.currentTime
    const { phase, speed, grounded, walk, alive, device } = state
    // Menus and the story have only the recorded song. This synthesized bed and its chords belong to
    // an arena match, so they are not even built before one.
    if (!ambience && phase !== 'menu') {
      ambience = createAmbience(ctx, effects, rain)
      ambience.setMix(mix)
    }
    ambience?.update(phase, device, state.flypast)
    if (lastPhase !== phase) {
      if (phase !== 'live') cancelReload()
      lastPhase = phase
    }
    if (alive && grounded && speed > 0.55 && phase === 'live') {
      travel += speed * Math.min(dt, 0.12)
      const stride = walk ? 1.36 : 1.88
      if (travel >= stride) {
        travel %= stride
        side *= -1
        play('step', { walk, pan: side * 0.13 })
      }
    } else {
      travel = 0.55
    }
    if (phase === 'live' && device && device.remaining > 0) {
      if (now >= nextTick) {
        const urgent = device.remaining < 5
        emit('ping', 0.56, urgent ? 1.5 : 1, 0, device.pan, device.distance)
        nextTick = now + (urgent ? 0.24 : device.remaining < 12 ? 0.5 : 1)
      }
    } else {
      nextTick = 0
    }
  }

  globalThis.document?.addEventListener('pointerdown', activate, true)
  globalThis.document?.addEventListener('keydown', activate, true)
  globalThis.document?.addEventListener('visibilitychange', applyVolume)

  function dispose() {
    closed = true
    detachActivation()
    globalThis.document?.removeEventListener('visibilitychange', applyVolume)
    bank.clear()
    voices.clear()
    reloadSounds.clear()
    master = null
    return ctx && ctx.state !== 'closed' ? ctx.close() : Promise.resolve()
  }

  return { unlock, setVolume, setMix, play, update, dispose }
}
