// The Relay Club band (plays/band.js): one short warm piece in four parts, made here as samples so that no file is
// loaded and every part is one loop of exactly the same length. They are started on one WebAudio clock and only
// their loudness changes, so whoever joins is in time. No imports: node renders the proof clip from the same code.

export const RATE = 32000, BPM = 96, BEAT = 60 / BPM, BARS = 8, LOOP = BARS * 4 * BEAT
/** The four players, in the order they sit from left to right. */
export const PARTS = ['trumpet', 'piano', 'drum', 'bass']
export const PAN = [-.45, -.15, .18, .5]
const SWING = 2 / 3
const hz = m => 440 * 2 ** ((m - 69) / 12)

// F major, two bars of each: F Dm Gm C / Am Dm Gm C
const CHORDS = [[57, 60, 64, 67], [53, 57, 60, 64], [58, 62, 65, 69], [58, 62, 64, 69], [55, 60, 64, 67], [53, 57, 60, 64], [58, 62, 65, 69], [58, 62, 64, 67]]
const WALK = [[41, 45, 48, 50], [38, 41, 45, 44], [43, 46, 50, 47], [48, 46, 45, 43], [45, 48, 52, 49], [50, 48, 45, 42], [43, 45, 46, 47], [48, 46, 43, 40]]
// the tune: [beat in the bar, beats long, note]
const TUNE = [
  [[0, 1.5, 69], [1 + SWING, .33, 72], [2, 1.8, 76]],
  [[0, 1, 74], [1, .66, 72], [1 + SWING, 2, 69]],
  [[0, 1.5, 70], [1 + SWING, .33, 74], [2, 1, 77], [3, .66, 76], [3 + SWING, .33, 74]],
  [[0, 2.5, 76], [3, .66, 67], [3 + SWING, .33, 69]],
  [[0, 1.5, 72], [1 + SWING, .33, 76], [2, 1.8, 79]],
  [[0, 1, 77], [1, .66, 76], [1 + SWING, 2, 74]],
  [[0, 1, 70], [1, 1, 69], [2, .66, 70], [2 + SWING, 1.3, 74]],
  [[0, 2.4, 72], [3, .9, 67]],
]

function noise(seed) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 1073741823.5 - 1
}
const buffer = seconds => new Float32Array(Math.round(seconds * RATE))
// add one note at `at` seconds: fn(t) for `long` seconds
function put(out, at, long, fn) {
  const from = Math.round(at * RATE), n = Math.min(out.length - from, Math.round(long * RATE))
  for (let i = 0; i < n; i++) out[from + i] += fn(i / RATE)
}
const sin = Math.sin, exp = Math.exp, TAU = 2 * Math.PI
const ramp = (t, long, up, down) => Math.min(1, t / up, Math.max(0, (long - t) / down))

// ---- the instruments ----
function epiano(out, at, note, long, loud) {
  const f = hz(note)
  put(out, at, long + .25, t => {
    const bright = 1.5 * exp(-t * 5) + .25
    const tone = sin(TAU * f * t + bright * sin(TAU * f * t)) + .25 * sin(TAU * 2 * f * t) * exp(-t * 3) + .07 * sin(TAU * 7.03 * f * t) * exp(-t * 30)
    return loud * tone * exp(-t * 1.3) * ramp(t, long + .25, .006, .25) * (1 + .1 * sin(TAU * 4.4 * t))
  })
}
function upright(out, at, note, long, loud, rnd) {
  const f = hz(note)
  put(out, at, long + .1, t => {
    const tone = sin(TAU * f * t) + .55 * sin(TAU * 2 * f * t) * exp(-t * 3) + .3 * sin(TAU * 3 * f * t) * exp(-t * 6) + .12 * sin(TAU * 4 * f * t) * exp(-t * 9)
    return loud * Math.tanh(1.5 * tone * exp(-t * 2.4) + .5 * rnd() * exp(-t * 180)) * ramp(t, long + .1, .008, .1)
  })
}
function horn(out, at, note, long, loud, rnd) {
  const f = hz(note), H = [1, .72, .55, .38, .22, .13, .07]
  let phase = 0
  put(out, at, long + .12, t => {
    // the lip finds the note from just under it, then a slow vibrato
    const bend = 1 - .018 * exp(-t * 28) + .006 * sin(TAU * 5.3 * t) * Math.min(1, Math.max(0, t - .28) * 3)
    phase += TAU * f * bend / RATE
    const open = Math.min(1, t / .09)
    let tone = 0
    for (let k = 0; k < H.length; k++) tone += H[k] * (k ? open ** (k * .6) : 1) * sin(phase * (k + 1))
    return loud * (tone * .5 + .025 * rnd() * exp(-t * 12)) * ramp(t, long + .12, .035, .14) * (.8 + .2 * exp(-t * 4))
  })
}
function kick(out, at, loud) {
  put(out, at, .4, t => loud * sin(TAU * (50 * t + 3.2 * (1 - exp(-t * 28)))) * exp(-t * 11) * Math.min(1, t / .002))
}
function brush(out, at, loud, rnd, long = .16) {
  let a = 0, b = 0
  put(out, at, long * 2.5, t => {
    const x = rnd()
    a += .5 * (x - a)
    b += .12 * (a - b)
    return loud * ((a - b) * 1.6 * exp(-t / (long * .5)) + .35 * sin(TAU * 190 * t) * exp(-t * 30)) * Math.min(1, t / .006)
  })
}
function hat(out, at, loud, rnd, decay = 45) {
  let last = 0
  put(out, at, 4 / decay, t => {
    const x = rnd(), d = x - last
    last = x
    return loud * d * .55 * exp(-t * decay)
  })
}
function cymbal(out, at, long, up, loud, rnd) {
  let last = 0
  put(out, at, long, t => {
    const x = rnd(), d = x - last
    last = x
    return loud * d * .4 * (t < up ? (t / up) ** 3 : exp(-(t - up) * 2.6))
  })
}
function strings(out, at, note, long, loud) {
  const f = hz(note)
  let low = 0
  put(out, at, long + .5, t => {
    let saw = 0
    for (const d of [.996, 1, 1.0045]) saw += (f * d * t) % 1 * 2 - 1
    low += .16 * (saw / 3 - low)
    return loud * low * ramp(t, long + .5, .5, .5)
  })
}

// A small room: four combs and two allpasses.
function room(dry, wet) {
  const sum = new Float32Array(dry.length)
  for (const [d, g] of [[1116, .77], [1277, .75], [1491, .73], [1617, .71]]) {
    const line = new Float32Array(d)
    let damp = 0
    for (let i = 0, p = 0; i < dry.length; i++, p = (p + 1) % d) {
      const y = line[p]
      damp = y * .7 + damp * .3
      line[p] = dry[i] + damp * g
      sum[i] += y * .25
    }
  }
  for (const d of [389, 131]) {
    const line = new Float32Array(d)
    for (let i = 0, p = 0; i < sum.length; i++, p = (p + 1) % d) {
      const y = line[p], x = sum[i] + y * .5
      line[p] = x
      sum[i] = y - x * .5
    }
  }
  for (let i = 0; i < dry.length; i++) dry[i] += sum[i] * wet
  return dry
}
// the room's tail past the end of the loop belongs to its beginning
function loop(long) {
  const n = Math.round(LOOP * RATE), out = long.slice(0, n)
  for (let i = n; i < long.length; i++) out[i - n] += long[i]
  return out
}
// each part to its own loudness: the balance is set here, once
function level(data, rms) {
  let sum = 0, peak = 1e-9
  for (const v of data) sum += v * v
  const k = rms / Math.sqrt(sum / data.length || 1e-9)
  for (const v of data) peak = Math.max(peak, Math.abs(v * k))
  const g = k * Math.min(1, .6 / peak)
  for (let i = 0; i < data.length; i++) data[i] *= g
  return data
}

function part(name) {
  const out = buffer(LOOP + 2), rnd = noise(1 + name.length * 977)
  for (let bar = 0; bar < BARS; bar++) {
    const at = beat => (bar * 4 + beat) * BEAT
    if (name === 'piano') {
      for (const [beat, long, loud] of [[0, 1.4, 1], [1 + SWING, .9, .7], ...bar % 2 ? [[3 + SWING, .3, .55]] : []]) {
        CHORDS[bar].forEach((note, i) => epiano(out, at(beat) + i * .012, note, long * BEAT, .2 * loud))
      }
    } else if (name === 'bass') {
      WALK[bar].forEach((note, i) => upright(out, at(i), note, .92 * BEAT, i % 2 ? .5 : .62, rnd))
      if (bar % 4 === 3) upright(out, at(3 + SWING), WALK[bar][3] + 1, .3 * BEAT, .3, rnd)
    } else if (name === 'trumpet') {
      for (const [beat, long, note] of TUNE[bar]) horn(out, at(beat), note, long * BEAT * .94, .3, rnd)
    } else if (name === 'drum') {
      kick(out, at(0), .8)
      kick(out, at(2), .6)
      if (bar % 4 === 3) kick(out, at(2 + SWING), .45)
      brush(out, at(1), .55, rnd)
      brush(out, at(3), .62, rnd)
      for (let b = 0; b < 4; b++) {
        hat(out, at(b), .3, rnd, 38)
        if (b % 2 || bar % 2) hat(out, at(b + SWING), .17, rnd)
      }
      if (bar === BARS - 1) for (const b of [2 + SWING, 3 + SWING / 2, 3 + SWING]) brush(out, at(b), .35, rnd, .08)
    } else if (name === 'swell') {
      // under all four: high strings, a tambourine on the two and four, and a cymbal that opens each half
      for (const note of CHORDS[bar]) strings(out, at(0), note + 12, 4 * BEAT, .14)
      for (const b of [1, 3]) hat(out, at(b), .22, rnd, 22)
      if (bar % 4 === 3) cymbal(out, at(2), 3 * BEAT, 2 * BEAT, .5, rnd)
    }
  }
  return loop(room(out, name === 'bass' ? .06 : name === 'drum' ? .12 : .24))
}
// What one of them plays the moment your hand finds them: heard at once, wherever the tune is.
function hello(name) {
  const out = buffer(1.2), rnd = noise(77)
  if (name === 'trumpet') horn(out, 0, 72, .45, .3, rnd)
  else if (name === 'piano') [57, 60, 64, 67].forEach((n, i) => epiano(out, i * .035, n + 12, .7, .16))
  else if (name === 'bass') upright(out, 0, 41, .7, .7, rnd)
  else { brush(out, 0, .7, rnd); kick(out, 0, .6); cymbal(out, 0, 1, .02, .3, rnd) }
  return level(room(out, .2), name === 'bass' ? .09 : .055)
}

const RMS = { trumpet: .085, piano: .07, drum: .062, bass: .11, swell: .045 }
let made = null
/** Every part as samples: made once (about a third of a second), behind the loading screen. */
export function samples() {
  return made ||= {
    parts: PARTS.map(name => level(part(name), RMS[name])),
    hello: PARTS.map(hello),
    swell: level(part('swell'), RMS.swell),
  }
}
/** How loud a part sounds at a level of 0..1. */
export const gainOf = v => v <= 0 ? 0 : .12 + 1.05 * v * v + .15 * v
export const SWELL = 1.15, MASTER = .95

let playing = null
/** The band that is sounding, or null. The choice after it may `bandDuck(.5)` it; leaving the place stops it. */
export const bandNow = () => playing
export const bandDuck = (k, seconds = .6) => playing?.duck(k, seconds)
export const bandStop = (seconds = 2) => playing?.stop(seconds)

/** `ctx` an AudioContext, `out` where the band goes. All loops start together, silent. */
export function createBand(ctx, out, onStop = () => {}) {
  playing?.stop(0)
  const { parts, hello: hellos, swell } = samples()
  const master = ctx.createGain()
  master.gain.value = MASTER
  master.connect(out)
  const wrap = data => {
    const b = ctx.createBuffer(1, data.length, RATE)
    b.getChannelData(0).set(data)
    return b
  }
  const shots = hellos.map(wrap), start = ctx.currentTime + .03
  const panned = i => {
    if (!ctx.createStereoPanner) return master
    const p = ctx.createStereoPanner()
    p.pan.value = PAN[i] ?? 0
    p.connect(master)
    return p
  }
  const pans = PARTS.map((_, i) => panned(i))
  const lines = [...parts, swell].map((data, i) => {
    const source = ctx.createBufferSource(), gain = ctx.createGain()
    source.buffer = wrap(data)
    source.loop = true
    gain.gain.value = 0
    source.connect(gain).connect(pans[i] || master)
    source.start(start)
    return { source, gain }
  })
  const to = (param, value, tc) => {
    const t = ctx.currentTime
    param.cancelScheduledValues(t)
    param.setTargetAtTime(value, t, Math.max(.005, tc))
  }
  let stopped = false
  const band = {
    /** Beats since the start, on the sound's own clock: what the lights and the players move to. */
    beat: () => Math.max(0, ctx.currentTime - start) / BEAT,
    set(i, gain, tc = .04) { if (!stopped) to(lines[i].gain.gain, gain, tc) },
    swell(on) { if (!stopped) to(lines[PARTS.length].gain.gain, on ? SWELL : 0, on ? .5 : .2) },
    hello(i, loud = 1) {
      if (stopped) return
      const source = ctx.createBufferSource(), gain = ctx.createGain()
      source.buffer = shots[i]
      gain.gain.value = loud
      source.connect(gain).connect(pans[i])
      source.start()
    },
    duck(k, seconds = .6) { if (!stopped) to(master.gain, MASTER * k, seconds / 3) },
    stop(seconds = 2) {
      if (stopped) return
      stopped = true
      to(master.gain, 0, seconds / 4)
      for (const { source } of lines) source.stop(ctx.currentTime + seconds + .05)
      if (playing === band) playing = null
      onStop()
    }
  }
  return playing = band
}
