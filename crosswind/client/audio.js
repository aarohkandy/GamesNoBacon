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

// Blackwater's 1947 arms, each built in layers: muzzle crack, chest thump,
// the steel action, slaps off the brick opposite and a tail that darkens as it
// rolls down the street.
const reports = {
  // Service automatic: a hard, flat snap and a slide that clacks home.
  pulse: { seconds: 1.1, force: 0.84, base: 148, tail: 0.065, top: 15000, sub: 0.45,
    slaps: [[0.082, 0.34], [0.17, 0.16]], roll: 0.16,
    action: [[0.046, 2250, 0.5], [0.074, 1680, 0.42]], casing: 0.43 },
  // Dockyard machine pistol: dry, short and rattling, the open bolt slamming.
  gust: { seconds: 0.8, force: 0.74, base: 112, tail: 0.048, top: 9500, sub: 0.35,
    slaps: [[0.064, 0.3], [0.131, 0.14]], roll: 0.1,
    action: [[0.021, 640, 0.9], [0.052, 990, 0.7]], casing: 0.36 },
  // Carbine: a whip of a crack over a deep shove, two walls answering.
  vector: { seconds: 1.5, force: 1, base: 86, tail: 0.11, top: 16000, sub: 0.75,
    slaps: [[0.094, 0.42], [0.205, 0.27], [0.34, 0.13]], roll: 0.27,
    action: [[0.042, 1420, 0.55], [0.068, 2050, 0.4]], casing: 0.55 },
  // Signal rifle: the whole street hears it, then the bolt is worked.
  prism: { seconds: 2.4, force: 1.25, base: 56, tail: 0.2, top: 16000, sub: 1,
    slaps: [[0.11, 0.55], [0.24, 0.38], [0.43, 0.24], [0.68, 0.14]], roll: 0.5,
    action: [[0.6, 1500, 0.62], [0.72, 980, 0.66], [0.9, 1250, 0.62], [1.03, 1750, 0.7]], casing: 1.25 },
  // Coach gun: both hammers, one fat low boom off every wall. Shells stay in.
  coach: { seconds: 2.2, force: 1.3, base: 64, tail: 0.17, top: 8000, sub: 1.15,
    slaps: [[0.09, 0.6], [0.2, 0.42], [0.37, 0.22]], roll: 0.52,
    action: [[0.011, 520, 0.8]], casing: 0 },
}

function report(ctx, gun) {
  const { seconds, force, base, tail, top, sub, slaps, roll, action, casing } = reports[gun]
  return soundBuffer(ctx, seconds, (note, brush) => {
    // Crack, then the muzzle blast and the shove in the chest.
    brush(0, 4.2 * force, 1100, top, 0.0038, 0.0001)
    brush(0.001, 2.6 * force, 160, 4200, 0.019)
    brush(0.006, 1.3 * force, 70, 1300, tail * 0.7, 0.002)
    note(0, 1.2 * force, base, tail * 0.7, base * 2.2, 0.011)
    note(0.002, 0.75 * sub, base * 0.5, tail, 55, 0.03)
    for (const [at, gain] of slaps) {
      brush(at + between(-0.006, 0.006), gain * force * 1.5, 190, 2600 - at * 2500, 0.026, 0.002)
      note(at, gain * 0.25, base * 0.8, 0.05)
    }
    brush(0.05, roll * force * 1.7, 120, 1500, tail * 1.6, 0.03)
    brush(0.17, roll * force * 1.3, 60, 620, tail * 2.6, 0.12)
    for (const [at, hz, gain] of action) {
      brush(at, gain, 900, 8200, 0.0045, 0.0002)
      note(at, gain * 0.2, hz, 0.012)
      note(at + 0.002, gain * 0.09, hz * 2.37, 0.008)
    }
    // The spent case rings on the cobbles.
    for (const [at, gain] of casing ? [[casing, 0.075], [casing + 0.085, 0.04], [casing + 0.13, 0.022]] : []) {
      note(at, gain, between(3650, 4150), 0.028)
      note(at, gain * 0.7, between(5600, 6100), 0.02)
    }
  })
}

const signals = {
  // Body hit: a boot-heel thud into a wet greatcoat. No ring, no top end.
  hit: [0.22, (n, b) => {
    b(0, 3.2, 90, 850, 0.022, 0.002)
    b(0.004, 1.5, 250, 1500, 0.03, 0.004)
    n(0, 0.85, 92, 0.04, 110, 0.012)
  }],
  // Head hit: the crack of bone and a struck brass cap badge that rings on.
  head: [0.75, (n, b) => {
    b(0, 3.4, 900, 14000, 0.0028, 0.0001)
    b(0.002, 1.3, 300, 3200, 0.016)
    n(0, 0.6, 140, 0.024, 190, 0.008)
    n(0.004, 0.42, 2093, 0.13)
    n(0.004, 0.24, 2101, 0.17)
    n(0.004, 0.22, 3361, 0.082)
    n(0.004, 0.14, 5236, 0.05)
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
  // The conductor's punch going through card.
  ticket: [0.22, (n, b) => {
    b(0, 0.55, 2500, 9000, 0.022, 0.012)
    b(0.07, 1.6, 700, 6500, 0.006)
    n(0.07, 0.3, 940, 0.012)
    b(0.105, 1.1, 1500, 8000, 0.004)
  }],
  // One slow tram bell for the last one standing.
  lastBell: [3.6, (n, b) => {
    b(0, 0.7, 500, 4000, 0.008)
    n(0, 0.32, 523, 0.75, 0, 0.02, 0.002)
    n(0, 0.2, 526.5, 0.9)
    n(0, 0.2, 1247, 0.42)
    n(0, 0.1, 2093, 0.2)
    n(0, 0.16, 262, 0.8)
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
  // Hobnailed boot on cobble: iron heel, a gritty roll, then the toe.
  stone: [0.26, (n, b) => {
    b(0, 1.5, 1500, 7800, 0.0045, 0.0002)
    n(0, 0.1, 1730, 0.012)
    n(0.001, 0.3, 96, 0.03, 160, 0.007)
    b(0, 0.9, 110, 950, 0.024)
    b(0.02, 0.2, 2500, 7000, 0.02, 0.012)
    b(0.078, 0.8, 900, 5200, 0.006, 0.0004)
    n(0.078, 0.06, 2380, 0.008)
    b(0.08, 0.4, 200, 1500, 0.022, 0.003)
  }],
  // Wet setts and tar: a flat slap and water squeezed out from under it.
  wetStep: [0.29, (n, b) => {
    n(0, 0.27, 92, 0.028, 115, 0.012)
    b(0, 0.9, 80, 800, 0.032)
    b(0.003, 0.7, 1800, 9000, 0.008, 0.0005)
    b(0.014, 0.4, 2200, 8000, 0.045, 0.012)
    b(0.074, 0.45, 600, 4600, 0.018, 0.003)
    b(0.11, 0.16, 3000, 9500, 0.026, 0.015)
  }],
  splash: [0.42, (n, b) => {
    n(0, 0.22, 79, 0.038, 160, 0.013)
    b(0, 0.7, 87, 860, 0.04)
    b(0.006, 0.75, 700, 7500, 0.055, 0.009)
    b(0.07, 0.55, 300, 3600, 0.06, 0.028)
    b(0.13, 0.22, 1800, 8000, 0.05, 0.03)
    for (const [at, hz, gain] of [[0.028, 540, 0.14], [0.07, 920, 0.12], [0.11, 1480, 0.08], [0.17, 1120, 0.07], [0.23, 1730, 0.045]]) {
      n(at, gain, hz, 0.016, hz * 0.7, 0.02, 0.004)
    }
  }],
  // Bar floorboards: a hollow knock, the joist under it and a short creak.
  wood: [0.34, (n, b) => {
    n(0, 0.42, 112, 0.05, 60, 0.008)
    n(0.001, 0.22, 236, 0.036)
    n(0.002, 0.1, 418, 0.022)
    b(0, 1.1, 300, 2600, 0.006, 0.0003)
    b(0, 0.55, 90, 700, 0.022)
    n(0.076, 0.2, 131, 0.03)
    b(0.076, 0.6, 500, 3000, 0.008, 0.001)
    n(0.12, 0.045, 610, 0.045, -140, 0.05, 0.03)
    n(0.12, 0.03, 663, 0.04, -150, 0.05, 0.03)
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
  // Reload, piece by piece, timed to the hands on screen.
  magOut: [0.34, (n, b) => {
    b(0, 1.6, 1400, 9000, 0.004, 0.0002)
    n(0, 0.16, 1900, 0.012)
    b(0.03, 0.55, 500, 4200, 0.05, 0.035)
    n(0.13, 0.22, 310, 0.018, 90, 0.01)
    b(0.13, 0.8, 300, 2400, 0.012)
  }],
  magIn: [0.36, (n, b) => {
    b(0, 0.4, 700, 5200, 0.035, 0.03)
    b(0.085, 2.2, 200, 3600, 0.011, 0.0004)
    n(0.085, 0.42, 190, 0.026, 140, 0.008)
    n(0.087, 0.13, 1150, 0.02)
    b(0.15, 1.2, 1600, 8500, 0.004, 0.0002)
  }],
  // Drawn back against the spring, then let fly.
  rack: [0.4, (n, b) => {
    b(0, 1.7, 900, 8000, 0.006, 0.0003)
    b(0.012, 0.6, 1200, 6000, 0.03, 0.02)
    n(0.02, 0.07, 720, 0.04, 500, 0.03)
    b(0.17, 2.6, 500, 9500, 0.007, 0.0002)
    n(0.17, 0.3, 1320, 0.022)
    n(0.171, 0.17, 2870, 0.03)
    n(0.17, 0.25, 210, 0.02)
  }],
  // A cartridge thumbed into the box: brass on brass.
  round: [0.22, (n, b) => {
    b(0, 0.9, 2200, 9000, 0.003, 0.0002)
    n(0, 0.17, 3350, 0.022)
    n(0.001, 0.1, 5100, 0.016)
    b(0.05, 1.4, 600, 3800, 0.008)
    n(0.05, 0.14, 640, 0.014)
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

// The strike night beyond the street: rendered on first use, always far off.
const night = {
  // A coaster sounding off in the roads, two long blasts.
  horn: [5.2, (n, b) => {
    for (const [at, length] of [[0, 0.55], [2.1, 0.9]]) {
      for (const [hz, gain] of [[87, 0.34], [131, 0.22], [174.6, 0.17], [262, 0.07], [349, 0.035]]) {
        n(at, gain, hz, length, -4, 0.3, 0.28)
      }
      b(at, 0.12, 90, 500, length, 0.3)
    }
  }],
  buoy: [3.4, (n) => {
    for (const [at, gain] of [[0, 0.3], [0.86, 0.17], [1.42, 0.24]]) {
      n(at, gain, 437, 0.6)
      n(at, gain * 0.6, 441.5, 0.5)
      n(at, gain * 0.4, 1189, 0.24)
      n(at, gain * 0.22, 2033, 0.11)
    }
  }],
  // Swell slapping under the quay and sucking back.
  lap: [2.6, (n, b) => {
    for (const [at, gain] of [[0, 1], [0.52, 0.6], [1.24, 0.85]]) {
      b(at, 1.6 * gain, 90, 700, 0.17, 0.13)
      b(at + 0.14, 0.5 * gain, 700, 3200, 0.09, 0.07)
      n(at + 0.19, 0.08 * gain, 310, 0.03, 260, 0.05)
      n(at + 0.27, 0.05 * gain, 450, 0.022, 320, 0.04)
    }
  }],
  // Pickets two streets off, answering a caller: three beats and a roar.
  crowd: [3.6, (n, b) => {
    for (const [at, gain] of [[0.05, 0.8], [0.55, 0.85], [1.05, 1], [1.75, 0.7], [2.05, 1]]) {
      for (let voice = 0; voice < 9; voice++) {
        const f0 = between(104, 178), when = at + between(0, 0.07)
        for (const [formant, level] of [[470, 0.05], [640, 0.042], [1080, 0.022]]) {
          n(when, level * gain, f0 * Math.round(formant / f0), 0.1, between(-18, 6), 0.08, 0.05)
        }
      }
      b(at, 0.5 * gain, 300, 1100, 0.13, 0.06)
    }
  }],
  // A constable's pea whistle.
  whistle: [1.5, (n) => {
    for (const [start, end] of [[0, 0.24], [0.36, 1.05]]) {
      for (let at = start; at < end; at += 0.034) {
        n(at, 0.2, 2360 + between(-25, 25), 0.012, 0, 0.02, 0.006)
        n(at + 0.012, 0.11, 2790, 0.009, 0, 0.02, 0.005)
      }
    }
  }],
  dog: [1.2, (n, b) => {
    for (const [at, gain] of [[0, 1], [0.31, 0.8], [0.74, 0.55]]) {
      n(at, 0.3 * gain, 390, 0.045, 230, 0.03, 0.012)
      n(at, 0.14 * gain, 780, 0.035, 400, 0.03, 0.012)
      b(at, 1.1 * gain, 500, 1700, 0.04, 0.008)
    }
  }],
}

const music = {
  link: [0, 7, 12],
  unlink: [12, 7, 0],
  win: [-12, -5, 0, 4, 7],
  loss: [0, -2, -5, -12],
  start: [-12, -5],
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
  let take = 0
  let hush
  let nextNight = Infinity
  let far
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
    hush = ctx.createGain()
    ambience.connect(hush).connect(effects)
    if (arena === 'storm') {
      storm = createStorm(ctx, ambience)
      far = lowPass(ctx, 2300)
      far.connect(ambience)
      nextNight = ctx.currentTime + between(4, 8)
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
    const gun = Object.hasOwn(reports, id)
    // Three takes of each gun, so a burst is not one sample stuttering.
    const key = gun ? id + (take = (take + 1) % 3) : id
    if (!bank.has(key)) {
      bank.set(key, gun ? report(ctx, id) : soundBuffer(ctx, ...(signals[id] || samples[id])))
    }
    const source = ctx.createBufferSource()
    source.buffer = bank.get(key)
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

  // One distant happening somewhere across the port.
  function happen() {
    const pick = ['lap', 'lap', 'lap', 'horn', 'buoy', 'buoy', 'crowd', 'crowd', 'whistle', 'dog'][Math.floor(between(0, 10))]
    if (!bank.has(pick)) bank.set(pick, soundBuffer(ctx, ...night[pick]))
    const source = ctx.createBufferSource()
    source.buffer = bank.get(pick)
    source.playbackRate.value = between(0.94, 1.05)
    const gain = ctx.createGain()
    gain.gain.value = { lap: 2.2, horn: 2.6, buoy: 1.5, crowd: 2.8, whistle: 0.7, dog: 1.2 }[pick]
    const place = ctx.createStereoPanner()
    place.pan.value = between(-0.85, 0.85)
    source.connect(gain).connect(place).connect(far)
    source.onended = () => { source.disconnect(); place.disconnect() }
    source.start(ctx.currentTime)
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
        emit(Object.hasOwn(reports, gun) ? gun : 'pulse', 0.83, pitch, 0, pan, distance, true)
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
        // Fractions of the reload at which the hands reach each piece.
        const parts = gun === 'coach'
          ? [['rack', 0.5, 0.66, 0.06], ['round', 0.62, 0.55, 0.3], ['round', 0.55, 0.62, 0.36],
            ['magIn', 0.5, 1.25, 0.56], ['magIn', 0.55, 1.18, 0.68], ['rack', 0.72, 0.72, 0.84]]
          : gun === 'prism'
          ? [['rack', 0.55, 0.78, 0.05], ['round', 0.6, 1, 0.33], ['round', 0.55, 0.94, 0.47],
            ['round', 0.62, 1.05, 0.61], ['rack', 0.66, 0.9, 0.82]]
          : [['slide', 0.22, 0.8, 0.05], ['magOut', 0.6, gun === 'gust' ? 0.86 : 1, 0.2],
            ['magIn', 0.68, gun === 'vector' ? 0.9 : 1.04, 0.64],
            ['rack', 0.62, { pulse: 1.3, gust: 0.82 }[gun] ?? 1, 0.82]]
        for (const [id, gain, rate, fraction] of parts) {
          const source = emit(id, gain, rate, length * fraction, pan, distance, true)
          if (source && !distance) reloadSounds.add(source)
        }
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
        emit(head ? 'head' : 'hit', head ? 0.85 : 0.75, pitch)
        break
      case 'struck':
        emit(head ? 'head' : 'hit', 0.55, pitch, 0, pan, distance, true)
        break
      case 'ticket':
        emit('ticket', 0.5, 1, 0.14)
        break
      case 'lastBell':
        emit('lastBell', 0.42, 1, 0.1)
        break
      case 'hurt':
      case 'eliminated':
        if (head) emit('head', 0.6, 0.86)
        emit(name, 0.85, pitch, 0, pan)
        break
      default: {
        if (name === 'kill') {
          emit(head ? 'head' : 'hit', head ? 0.85 : 0.75, pitch)
          return void emit('kill', 0.62, 1, 0.07)
        }
        if (!Object.hasOwn(music, name)) return
        const quick = name === 'buy'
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
    if (now >= nextNight) {
      happen()
      nextNight = now + between(7, 17)
    }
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

  // Last man standing: the city holds its breath (ambience down 6 dB).
  function duck(on) {
    hush?.gain.setTargetAtTime(on ? 0.5 : 1, ctx.currentTime, on ? 0.12 : 0.6)
  }

  function dispose() {
    closed = true
    bank.clear()
    voices.clear()
    reloadSounds.clear()
    master = null
    return ctx && ctx.state !== 'closed' ? ctx.close() : Promise.resolve()
  }

  return { unlock, setVolume, play, duck, update, dispose }
}
