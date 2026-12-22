import { GEAR } from '../shared/gear.js'
import { createStorm } from './audio-storm.js'

// Original synthesized sports gear, arena cues and local ambience.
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
  // low resonance, air band, pitch sweep, tail, strength
  pulse: [105, 3100, 600, 0.056, 0.78],
  gust: [138, 5100, 830, 0.034, 0.69],
  vector: [82, 3900, 395, 0.073, 0.93],
  prism: [64, 2400, 265, 0.114, 1.12],
}

function tag(ctx, gun) {
  const [base, air, chirp, tail, force] = gear[gun]
  return soundBuffer(ctx, 0.16 + tail * 5, (note, brush) => {
    brush(0, 1.3 * force, 670, 10800, 0.012)
    note(0, force, base, tail, 260, 0.011)
    note(0.001, 0.45, base * 1.95, tail * 0.61, 420, 0.008)
    brush(0.002, 1.18 * force, 90, air, tail * 0.62)
    note(0.004, 0.3, chirp * 0.55, 0.031, chirp * 1.63, 0.019)
    brush(0.016, 0.58, 1250, 8300, 0.011)
    brush(0.028, 0.52, 130, 1370, tail * 1.12, 0.012)
    if (gun === 'prism') {
      note(0.023, 0.15, 630, 0.118, 490, 0.041)
      note(0.032, 0.1, 945, 0.085, 735, 0.041)
      brush(0.061, 0.5, 300, 5100, 0.076)
    } else if (gun === 'vector') {
      note(0.021, 0.21, 235, 0.036, 220, 0.018)
      brush(0.041, 0.53, 410, 7400, 0.021)
    } else if (gun === 'pulse') {
      note(0.035, 0.14, 531, 0.052, 335, 0.034)
    } else {
      note(0.013, 0.17, 1145, 0.023, -440, 0.016)
    }
  })
}

// Blackwater's 1947 arms: muzzle crack, chest thump, the action working and
// a slap off the brick across the street.
const reports = {
  // body Hz, tail seconds, strength, buffer seconds
  pulse: [128, 0.07, 0.8, 0.8], gust: [112, 0.055, 0.74, 0.7],
  vector: [86, 0.11, 0.98, 1], prism: [58, 0.19, 1.2, 1.5],
}

function report(ctx, gun) {
  const [base, tail, force, seconds] = reports[gun]
  return soundBuffer(ctx, seconds, (note, brush) => {
    brush(0, 3.4 * force, 1100, 15000, 0.0045, 0.0001)
    brush(0.001, 2.3 * force, 140, 3800, 0.022)
    note(0, 1.15 * force, base, tail * 0.75, 240, 0.011)
    note(0.002, 0.6 * force, base * 0.52, tail, 60, 0.03)
    brush(0.014, 1.05 * force, 55, 760, tail, 0.006)
    brush(0.094, 0.36 * force, 240, 2300, 0.055, 0.004)
    brush(0.19, 0.2 * force, 160, 1400, tail * 1.25, 0.018)
    brush(0.052, 0.5, 1700, 9000, 0.005)
    note(0.053, 0.1, 2250, 0.011)
    if (gun === 'prism') {
      // Bolt up and back, then forward and down.
      for (const [at, hz] of [[0.25, 1500], [0.34, 980], [0.45, 1250], [0.55, 1750]]) {
        brush(at, 0.62, 900, 7200, 0.009)
        note(at, 0.11, hz, 0.014)
      }
    }
    // The spent case rings on the cobbles.
    for (const [at, gain] of [[0.47, 0.07], [0.56, 0.035]]) {
      note(at, gain, 3900, 0.028)
      note(at, gain * 0.7, 5870, 0.02)
    }
  })
}

const signals = {
  hit: [0.16, (n, b) => {
    b(0, 1.5, 260, 2600, 0.02)
    n(0, 0.55, 165, 0.032, 120, 0.01)
    b(0, 0.7, 3200, 11000, 0.005)
    n(0.003, 0.3, 1480, 0.02)
  }],
  // Tram conductor's double ding.
  kill: [0.9, (n, b) => {
    b(0, 0.9, 90, 1100, 0.03)
    for (const [at, hz] of [[0, 1318], [0.11, 1760]]) {
      n(at, 0.34, hz, 0.17)
      n(at, 0.16, hz * 2.41, 0.07)
      n(at, 0.12, hz * 1.005, 0.21)
    }
  }],
}

// Anonymous steps always use the neutral sole. Only visible players supply a
// ground material, so a sound behind a wall cannot identify a particular room.
const footfalls = {
  stone: 'stone', asphalt: 'wetStep', puddle: 'splash', wood: 'wood', metal: 'metal', snow: 'snow'
}

const samples = {
  pass: [0.26, (n, b) => {
    b(0, 0.9, 730, 8300, 0.041, 0.028)
    n(0, 0.22, 463, 0.047, 1560, 0.032, 0.024)
    b(0.034, 0.77, 140, 2200, 0.049, 0.017)
  }],
  step: [0.23, (n, b) => {
    b(0, 0.82, 65, 720, 0.031)
    n(0, 0.28, 86, 0.03, 101, 0.012)
    b(0.025, 0.39, 450, 3100, 0.042, 0.009)
    b(0.048, 0.2, 1800, 7700, 0.022)
  }],
  stone: [0.24, (n, b) => {
    n(0, 0.26, 88, 0.035, 154, 0.008)
    b(0, 0.88, 100, 990, 0.034)
    b(0.006, 0.48, 1400, 6800, 0.015)
    n(0.038, 0.13, 419, 0.019, 64, 0.005)
    b(0.04, 0.46, 540, 3100, 0.029, 0.003)
  }],
  wetStep: [0.27, (n, b) => {
    n(0, 0.26, 95, 0.029, 115, 0.013)
    b(0, 0.8, 64, 740, 0.039)
    b(0.009, 0.43, 750, 5900, 0.047, 0.009)
    b(0.058, 0.34, 370, 3900, 0.033, 0.006)
  }],
  splash: [0.34, (n, b) => {
    n(0, 0.24, 79, 0.038, 160, 0.013)
    b(0, 0.75, 87, 860, 0.04)
    b(0.007, 0.44, 490, 6400, 0.068, 0.016)
    b(0.068, 0.41, 1050, 4900, 0.048, 0.018)
    n(0.024, 0.13, 605, 0.023, -317, 0.016)
    n(0.061, 0.11, 970, 0.014, -430, 0.009)
    n(0.089, 0.07, 1550, 0.012, -610, 0.006)
    n(0.127, 0.057, 1120, 0.013, -480, 0.009)
  }],
  wood: [0.31, (n, b) => {
    n(0, 0.31, 107, 0.047, 49, 0.008)
    n(0.002, 0.17, 229, 0.031)
    b(0, 0.65, 95, 1380, 0.019)
    b(0.042, 0.36, 420, 3100, 0.029)
    n(0.054, 0.085, 333, 0.05, -59, 0.026, 0.011)
  }],
  metal: [0.36, (n, b) => {
    b(0, 0.64, 80, 1150, 0.034)
    b(0.002, 0.48, 990, 7100, 0.017)
    n(0, 0.24, 137, 0.052, 60, 0.008)
    n(0.001, 0.13, 413, 0.062)
    n(0.002, 0.088, 1089, 0.046)
    n(0.003, 0.054, 1874, 0.036)
    b(0.045, 0.37, 1020, 4100, 0.016)
    n(0.046, 0.067, 427, 0.043)
  }],
  snow: [0.32, (n, b) => {
    n(0, 0.13, 75, 0.034, 57, 0.022, 0.008)
    b(0, 0.79, 72, 680, 0.069, 0.014)
    b(0.015, 0.4, 620, 2900, 0.06, 0.023)
    // Short overlapping cracks as the boot compresses the crust.
    for (const at of [0.024, 0.038, 0.065, 0.073, 0.112]) {
      b(at, 0.17, 1150, 4700, 0.009)
    }
  }],
  snowLand: [0.46, (n, b) => {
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
  siteCall: [0.19, (n, b) => {
    b(0, 0.24, 1060, 6400, 0.011)
    n(0.004, 0.33, 654, 0.029, -81, 0.005)
    n(0.069, 0.32, 982, 0.033, -53, 0.009)
    b(0.091, 0.15, 830, 4500, 0.018)
  }],
  siteAck: [0.15, (n, b) => {
    b(0, 0.17, 770, 4900, 0.014)
    n(0.003, 0.32, 982, 0.021)
    n(0.045, 0.29, 777, 0.026, 42, 0.008)
    b(0.057, 0.13, 1430, 5500, 0.011)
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
  bell: [3.25, (n) => {
    n(0, 0.31, 372, 0.61)
    n(0, 0.15, 376, 0.68)
    n(0, 0.27, 886, 0.29)
    n(0, 0.14, 1526, 0.18)
    n(0, 0.16, 191, 0.46)
  }],
  cableBell: [2.95, (n, b) => {
    for (const [at, hz] of [[0, 681], [0.49, 510]]) {
      b(at, 0.09, 160, 1850, 0.023)
      n(at, 0.24, hz, 0.53, 3, 0.016, 0.008)
      n(at, 0.12, hz + 2.7, 0.42)
      n(at, 0.11, hz * 2.68, 0.19)
      n(at, 0.085, hz * 0.5, 0.31)
    }
  }],
  gull: [1.03, (n, b) => {
    for (const [at, hz, length] of [[0, 1130, 0.18], [0.37, 1010, 0.23]]) {
      n(at, 0.23, hz, length, -375, 0.043, 0.05)
      n(at, 0.09, hz * 2.01, length * 0.84, -750, 0.043, 0.06)
      n(at + 0.1, 0.21, hz * 0.61, length * 0.82, hz * 0.39, 0.18, 0.09)
      b(at, 0.27, 680, 1550, length, 0.06)
    }
  }],
}

const music = {
  link: [0, 7, 12],
  unlink: [12, 7, 0],
  win: [-12, -5, 0, 4, 7],
  loss: [0, -2, -5, -12],
  start: [-12, -5],
  kill: [7, 12],
  buy: [0, 7],
}

function outdoors(ctx, bus, pan, length, alpine) {
  const rate = 16000
  const size = Math.ceil(length * rate)
  const buffer = ctx.createBuffer(1, size, rate)
  const data = buffer.getChannelData(0)
  let wind = 0
  let sand = 0
  let rumble = 0
  let whistle = 0
  let resonance = 0
  for (let i = 0; i < size; i++) {
    const white = Math.random() * 2 - 1
    const phase = TAU * i / size
    const swell = (1 + Math.sin(phase * 2) * 0.52 + Math.cos(phase * 3) * 0.29)
    wind += (white - wind) * 0.115
    sand += (white - sand) * 0.49
    rumble += (white - rumble) * 0.024
    const edge = Math.min(1, i / 2000, (size - i) / 2000)
    if (alpine) {
      // A moving band of wind resonance, like air moving past the lift cables.
      const tuning = 0.13 + 0.034 * swell + pan * 0.025
      whistle += tuning * (white - resonance - 0.12 * whistle)
      resonance += tuning * whistle
      data[i] = edge * ((wind - rumble) * (0.65 + 0.42 * swell) + whistle * 0.046 * swell)
    } else {
      data[i] = edge * ((wind - rumble) * (0.47 + swell) + (sand - wind) * 0.21 * swell)
    }
  }
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  const position = ctx.createStereoPanner()
  position.pan.value = pan
  source.connect(position).connect(bus)
  source.start(0, Math.random() * length)
}

export function createAudio(arena = 'cape') {
  const alpine = arena === 'ridge'
  let storm
  let ctx, master, world, effects, ambience
  let volume = 0.8
  let travel = 0
  let side = 1
  let nextBird = Infinity
  let nextBell = Infinity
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
    if (master) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.015)
  }

  function unlock() {
    if (closed) return Promise.resolve()
    if (ctx) return ctx.resume()
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Context) {
      console.warn('Crosswind audio requires Web Audio support.')
      return Promise.resolve()
    }
    ctx = new Context({ latencyHint: 'interactive' })
    const ready = ctx.resume()
    master = ctx.createGain()
    master.gain.value = volume
    master.connect(ctx.destination)
    effects = ctx.createDynamicsCompressor()
    effects.threshold.value = -13
    effects.ratio.value = 6
    effects.knee.value = 9
    effects.attack.value = 0.002
    effects.release.value = 0.104
    effects.connect(master)

    world = ctx.createGain()
    world.connect(effects)
    // Quiet staggered wall reflections give the open courtyards some depth.
    const air = lowPass(ctx, alpine ? 1850 : 2850)
    world.connect(air)
    for (const [delay, pan, amount] of [[0.047, -0.68, 0.112], [0.081, 0.73, 0.08], [0.147, -0.18, 0.045]]) {
      const echo = ctx.createDelay(0.25)
      echo.delayTime.value = delay
      const pos = ctx.createStereoPanner()
      pos.pan.value = pan
      const gain = ctx.createGain()
      gain.gain.value = alpine ? amount * 0.55 : amount
      air.connect(echo).connect(pos).connect(gain).connect(effects)
    }
    ambience = ctx.createGain()
    ambience.gain.value = 0
    ambience.gain.setTargetAtTime(0.055, ctx.currentTime, 0.7)
    ambience.connect(effects)
    if (arena === 'storm') {
      storm = createStorm(ctx, ambience)
    } else {
      outdoors(ctx, ambience, -0.78, 10.7, alpine)
      outdoors(ctx, ambience, 0.71, 13.3, alpine)
      if (!alpine) nextBird = ctx.currentTime + between(3, 8)
      nextBell = ctx.currentTime + between(11, 28)
    }
    return ready
  }

  function emit(id, amount, pitch = 1, delay = 0, pan = 0, distance = 0, spatial = false) {
    // Preserve local feedback when all ten players fire at once.
    if (distance > 5 && voices.size >= 45) return
    if (!bank.has(id)) {
      const period = arena === 'storm'
      bank.set(id, Object.hasOwn(gear, id) ? (period ? report : tag)(ctx, id)
        : soundBuffer(ctx, ...(period && signals[id] || samples[id])))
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
    tail.connect(spatial ? world : effects)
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

  /** @param {{pan?:number, distance?:number, gun?:string, head?:boolean, walk?:boolean, duration?:number, surface?:string, foot?:number, site?:string}} [opts] */
  function play(name, opts = {}) {
    if (!ctx || !volume || closed) return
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
      case 'step': {
        const sample = footfalls[opts.surface] ?? 'step'
        const foot = opts.foot ?? 0
        const pace = between(0.958, 1.042) + 0.048 * foot
        const weight = (opts.walk ? 0.21 : 0.53) * (1 - 0.042 * foot)
        emit(sample, weight, pace, 0, pan, distance, true)
        break
      }
      case 'land': {
        const surface = footfalls[opts.surface]
        if (surface === 'snow') {
          emit('snowLand', 0.65, pitch, 0, pan, distance, true)
        } else {
          emit('land', surface ? 0.5 : 0.65, pitch, 0, pan, distance, true)
          if (surface) emit(surface, 0.62, pitch * 0.83, 0.034, pan, distance, true)
        }
        break
      }
      case 'siteCall':
      case 'siteAck':
        emit(name, 0.52, opts.site === 'B' ? 1.19 : 1)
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
        part('ping', 0.23, 0.75, 0.95)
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
        if (name === 'kill' && arena === 'storm') {
          if (head) emit('head', 0.48)
          return void emit('kill', 0.72)
        }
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
    if (!ctx || ctx.state !== 'running' || closed) return
    const now = ctx.currentTime
    const { phase, speed, grounded, walk, alive, device } = state
    if (lastPhase !== phase) {
      ambience.gain.setTargetAtTime(phase === 'menu' ? 0.065 : 0.036, now, 0.75)
      if (phase !== 'live') cancelReload()
      lastPhase = phase
    }
    storm?.(state)
    if (now >= nextBird) {
      emit('gull', 0.067, between(0.83, 1.07), 0, between(-0.9, 0.9), 0, true)
      nextBird = now + between(18, 39)
    }
    if (now >= nextBell) {
      emit(alpine ? 'cableBell' : 'bell', 0.073, between(0.8, 0.96), 0, between(-0.6, 0.6), 0, true)
      nextBell = now + between(38, 74)
    }
    if (alive && grounded && speed > 0.55 && phase === 'live') {
      travel += speed * Math.min(dt, 0.12)
      const stride = (walk ? 1.36 : 1.88) * (1 + 0.023 * side)
      if (travel >= stride) {
        travel %= stride
        side *= -1
        play('step', { walk, pan: side * 0.13, foot: side, surface: state.surface })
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

  function dispose() {
    closed = true
    bank.clear()
    voices.clear()
    reloadSounds.clear()
    master = null
    return ctx && ctx.state !== 'closed' ? ctx.close() : Promise.resolve()
  }

  return { unlock, setVolume, play, update, dispose }
}
