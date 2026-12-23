// Blackwater. Bake the weather into a few independent mono layers so thousands
// of drops and sparks cost only three looping sources during the match.
const RATE = 16000
const TAU = Math.PI * 2
const random = (min, max) => min + Math.random() * (max - min)
const white = () => 2 * Math.random() - 1

function texture(ctx, duration, paint) {
  const buffer = ctx.createBuffer(1, Math.ceil(duration * RATE), RATE)
  const data = buffer.getChannelData(0)
  paint(data)
  const fade = Math.round(RATE * 0.055)
  for (let i = 0; i < fade; ++i) {
    data[i] *= i / fade
    data[data.length - 1 - i] *= i / fade
  }
  return buffer
}

// Each splash has a little pitched bubble, followed by an unpitched spray.
function splash(data, at, duration, level, hz) {
  const start = Math.floor(at * RATE)
  const length = duration * RATE
  const count = Math.min(data.length - start, length)
  const angular = TAU * hz / RATE
  for (let i = 0; i < count; ++i) {
    const t = i / length
    const ring = Math.sin(angular * i * (1 + 0.19 * t))
    data[start + i] += level * (ring * 0.61 + white() * 0.39) * (1 - t) ** 3
  }
}

function rain(ctx, duration) {
  return texture(ctx, duration, data => {
    let air = 0, gust = 0, spray = 0
    for (let i = 0; i < data.length; ++i) {
      const noise = white()
      air += 0.023 * (noise - air)
      gust += 0.144 * (noise - gust)
      spray += 0.68 * (noise - spray)
      const t = TAU * i / data.length
      const wind = 1.16 + 0.51 * Math.sin(t) + 0.29 * Math.sin(t * 3)
      data[i] = (gust - air) * wind + (spray - gust) * (0.37 + wind * 0.14)
    }
    // The two sides have different loop lengths. A gutter will pour on one
    // side as the other subsides, punctuated by drops on street metal.
    for (let t = 0; t < duration; t += random(0.009, 0.04)) {
      splash(data, t, random(0.005, 0.025), random(0.21, 0.62), random(980, 3900))
    }
    for (let t = 0.18; t < duration; t += random(0.72, 2.1)) {
      splash(data, t, 0.069, 1.05, random(550, 1320))
      const end = t + random(0.11, 0.67)
      for (let drop = t + 0.033; drop < end; drop += random(0.002, 0.022)) {
        splash(data, drop, random(0.009, 0.04), random(0.22, 0.72), random(650, 2900))
      }
    }
  })
}

function embers(ctx) {
  return texture(ctx, 6.7, data => {
    let slow = 0, fast = 0
    for (let i = 0; i < data.length; ++i) {
      const noise = white()
      slow += 0.021 * (noise - slow)
      fast += 0.12 * (noise - fast)
      const flame = 1.04 + 0.23 * Math.sin(i * 0.0014) + 0.34 * Math.cos(i * 0.00065)
      data[i] = (fast - slow) * flame + noise * 0.048
    }
    // Bursts of small sparks and the occasional much louder split.
    for (let i = 0; i < data.length; i += Math.floor(random(470, 3400))) {
      const level = Math.random() < 0.23 ? 1.18 : 0.49
      for (let j = 0; j < 740 && i + j < data.length; ++j) {
        const age = j / RATE
        const envelope = Math.exp(-age * 165) + 0.38 * Math.exp(-Math.abs(age - 0.016) * 450)
        data[i + j] += level * envelope * (white() + 0.25 * Math.sin(j * 0.23))
      }
    }
  })
}

function thunder(ctx) {
  return texture(ctx, 6.2, data => {
    let sub = 0, bass = 0, mid = 0
    for (let i = 0; i < data.length; ++i) {
      const noise = white()
      sub += 0.011 * (noise - sub)
      bass += 0.043 * (noise - bass)
      mid += 0.175 * (noise - mid)
      const t = i / RATE
      const roll = (1 - t / 6.2) ** 2 * (0.85 + 0.18 * Math.sin(t * 8) + 0.19 * Math.sin(t * 3.1))
      const crack = Math.exp(-Math.abs(t - 0.2) * 14) + 0.43 * Math.exp(-Math.abs(t - 0.48) * 17)
      data[i] = Math.tanh((bass - sub) * 5.8 * roll + (mid - bass) * 1.33 * crack)
    }
  })
}

function railClack(data, at, level) {
  const start = Math.floor(at * RATE)
  let impact = 0
  for (let j = 0; j < 2400 && start + j < data.length; ++j) {
    const t = j / RATE
    impact += 0.41 * (white() - impact)
    const frame = 0.35 * Math.sin(TAU * 148 * t) + 0.2 * Math.sin(TAU * 393 * t)
    data[start + j] += level * (1.4 * impact + frame) * Math.exp(-t * 31)
  }
}

function departureBell(ctx) {
  return texture(ctx, 1.8, data => {
    for (const at of [0.055, 0.41]) {
      const start = Math.floor(at * RATE)
      for (let i = start; i < data.length; ++i) {
        const t = (i - start) / RATE
        const body = Math.sin(TAU * 716 * t) + 0.65 * Math.sin(TAU * 720 * t)
        const rim = 0.19 * Math.sin(TAU * 1928 * t) + 0.14 * Math.sin(TAU * 2656 * t)
        data[i] += 0.37 * body * Math.exp(-t * 3.7) + rim * Math.exp(-t * 9.7)
      }
      railClack(data, at, 0.25)
    }
  })
}

function traction(ctx) {
  // The pitch and the interval between wheel pairs both follow the movement
  // snapshot. Whole cycles keep the electrical hum continuous at the loop seam.
  const buffer = texture(ctx, 2, data => {
    let chassis = 0, wheel = 0
    for (let i = 0; i < data.length; ++i) {
      const sample = white()
      wheel += 0.26 * (sample - wheel)
      chassis += 0.035 * (sample - chassis)
      data[i] = 0.54 * (wheel - chassis)
    }
    for (const at of [0.17, 0.81, 1.52]) {
      railClack(data, at, 0.5)
      railClack(data, at + 0.128, 0.32)
    }
  })
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; ++i) {
    const phase = TAU * i / RATE
    const hum = 0.19 * Math.sin(91 * phase) + 0.08 * Math.sin(182 * phase)
    const whine = Math.sin(455 * phase + 0.38 * Math.sin(13 * phase))
    data[i] += hum + whine * (0.075 + 0.019 * Math.sin(5 * phase))
  }
  return buffer
}

function brake(ctx) {
  return texture(ctx, 0.95, data => {
    let air = 0
    for (let i = 0; i < data.length; ++i) {
      const t = i / RATE
      const noise = white()
      air += 0.22 * (noise - air)
      const scrape = Math.sin(TAU * (1250 * t - 370 * t * t)) * 0.14
      data[i] = (scrape + 0.32 * (noise - air)) * Math.exp(-t * 5.8)
    }
    railClack(data, 0.079, 0.84)
    railClack(data, 0.195, 0.55)
    railClack(data, 0.42, 0.26)
  })
}

function createTram(ctx, destination) {
  const bell = sound(ctx, 'bell'), running = sound(ctx, 'traction'), stop = sound(ctx, 'brake')
  const bus = ctx.createGain()
  const position = ctx.createStereoPanner()
  bus.gain.value = 0
  bus.connect(position).connect(destination)
  let motor, drive, lastSpeed = -1, level = 0, pan = 0, ringingUntil = 0
  let parked = false

  function play(buffer, output = bus, loop = false) {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = loop
    source.connect(output)
    source.start(ctx.currentTime)
    return source
  }

  return ({ tram, tramDist, tramPan, phase = 'live' }) => {
    const now = ctx.currentTime
    const paused = phase === 'menu' && tram
    if (tram?.moving && phase === 'live') {
      const progress = Math.max(0, Math.min(1, tram.transition))
      // Normalized velocity of the simulation's smoothstep travel curve.
      const speed = 4 * progress * (1 - progress)
      if (!motor) {
        // A reconnect in the middle of a trip should not announce a departure.
        if (parked || progress < 0.12) play(bell)
        drive = ctx.createGain()
        drive.gain.value = 0
        drive.connect(bus)
        motor = play(running, drive, true)
        lastSpeed = -1
      }
      if (Math.abs(lastSpeed - speed) > 0.008) {
        const pitch = 0.67 + speed * 0.86
        if (lastSpeed < 0) motor.playbackRate.value = pitch
        else motor.playbackRate.setTargetAtTime(pitch, now, 0.072)
        drive.gain.setTargetAtTime(0.47 + speed * 0.65, now, 0.075)
        lastSpeed = speed
      }
    } else if (motor && !paused) {
      drive.gain.setTargetAtTime(0, now, 0.036)
      motor.stop(now + 0.2)
      motor = null
      if (tram && !tram.moving && tram.transition >= 0.95) {
        play(stop)
        ringingUntil = now + stop.duration
      }
    }
    parked = !!tram && !tram.moving
    if (!motor && now >= ringingUntil && !level) return
    const active = tram && !paused && (motor || now < ringingUntil)
    const target = active ? 5.6 / (1 + Math.max(0, tramDist ?? 0) * 0.115) : 0
    if (Math.abs(level - target) > 0.025 || (!target && level)) {
      bus.gain.setTargetAtTime(target, now, 0.05)
      level = target
    }
    const direction = Math.max(-0.9, Math.min(0.9, tramPan ?? 0))
    if (Math.abs(direction - pan) > 0.017) {
      position.pan.setTargetAtTime(direction, now, 0.042)
      pan = direction
    }
  }
}

const loops = {
  drizzle: ctx => rain(ctx, 9.7), downpour: ctx => rain(ctx, 12.1),
  embers: ctx => embers(ctx), thunder: ctx => thunder(ctx),
  bell: departureBell, traction, brake
}
const made = new Map()
const sound = (ctx, name) => made.get(name) ?? made.set(name, loops[name](ctx)).get(name)
// The same buffers as separate jobs, so a caller can render them ahead of the first round.
export const stormSounds = (ctx, synthRain = true) => Object.keys(loops)
  .filter(name => synthRain || (name !== 'drizzle' && name !== 'downpour'))
  .map(name => () => sound(ctx, name))

export function createStorm(ctx, destination, synthRain = true) {
  const outdoorHz = Math.min(7300, ctx.sampleRate * 0.46)
  const roof = ctx.createBiquadFilter()
  roof.frequency.value = outdoorHz
  const exposure = ctx.createGain()
  roof.connect(exposure).connect(destination)

  function layer(buffer, level, pan, loop = true, delay = 0, speed = 1) {
    const source = ctx.createBufferSource()
    const position = ctx.createStereoPanner()
    const gain = ctx.createGain()
    source.buffer = buffer
    source.loop = loop
    source.playbackRate.value = speed
    position.pan.value = pan
    gain.gain.value = level
    source.connect(gain).connect(position).connect(roof)
    source.start(ctx.currentTime + delay, loop ? Math.random() * buffer.duration : 0)
    return { gain: gain.gain, pan: position.pan }
  }

  if (synthRain) {
    layer(sound(ctx, 'drizzle'), 1, -0.83)
    layer(sound(ctx, 'downpour'), 1, 0.82)
  }
  const fire = layer(sound(ctx, 'embers'), 0, 0)
  const rumble = sound(ctx, 'thunder')
  const updateTram = createTram(ctx, roof)
  let sheltered = false
  let level = 0, pan = 0
  let lastStrike = -Infinity
  return state => {
    const now = ctx.currentTime
    if (sheltered !== !!state.sheltered) {
      sheltered = !!state.sheltered
      roof.frequency.setTargetAtTime(sheltered ? 1050 : outdoorHz, now, 0.16)
      exposure.gain.setTargetAtTime(sheltered ? 0.42 : 1, now, 0.14)
    }
    const distance = Math.max(0, state.fireDist ?? Infinity)
    const target = 2.3 * Math.max(0, 1 - distance / 13) ** 2
    if (Math.abs(target - level) > 0.018 || (!target && level)) {
      level = target
      fire.gain.setTargetAtTime(level, now, 0.14)
    }
    const direction = Math.max(-0.87, Math.min(0.87, state.firePan ?? 0))
    if (level && Math.abs(direction - pan) > 0.025) {
      pan = direction
      fire.pan.setTargetAtTime(pan, now, 0.082)
    }
    updateTram(state)
    // A strike has two light pulses. Trigger a single roll after the first
    // pulse, using the same weather clock across clients for its travel time.
    if (state.flash > 0.08 && now - lastStrike > 8) {
      lastStrike = now
      const event = Math.round(state.weatherTime ?? now)
      const delay = 2.55 + 0.74 * Math.sin(event * 0.63)
      layer(rumble, 4.6, 0.38 * Math.sin(event), false, delay, random(0.84, 1.08))
    }
  }
}
