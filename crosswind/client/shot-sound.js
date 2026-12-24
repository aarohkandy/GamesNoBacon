// The sound of a shot in this street, on top of the recording (audio.js): the crack at the front of
// it, the push in the chest, the slap off the walls that stand round you now, and a long tail down
// the street. Also the ring of a case on the setts and the knock of a round going home. All of it is
// made by code at load: no file is fetched.
import { boxes } from '../shared/arena.js'

// crack, thump, how low the thump sits (1 is the pistol's), tail
const GUNS = {
  pulse: { crack: .8, thump: .42, weight: 1.12, tail: .5 },
  gust: { crack: .66, thump: .38, weight: 1.04, tail: .34 },
  vector: { crack: .86, thump: .46, weight: .94, tail: .52 },
  prism: { crack: 1, thump: .66, weight: .76, tail: .75 },
  coach: { crack: .82, thump: .72, weight: .7, tail: .68 }
}
const SPEED = 343
// Eight ways round the compass, and how many taps of the street are kept ringing.
const WAYS = Array.from({ length: 8 }, (_, i) => [Math.sin(i * Math.PI / 4), -Math.cos(i * Math.PI / 4)])
const TAPS = 7

// How far to the first wall that stands higher than a man, going (dx, dz) from (x, z).
export function wallAt(x, z, dx, dz, list = boxes, limit = 60) {
  let near = Infinity
  for (const b of list) {
    if ((b.y || 0) > 1.6 || b.h + (b.y || 0) < 2.4 || b.w < .6 && b.d < .6) continue
    let lo = 0, hi = limit
    for (const [at, way, mid, half] of [[x, dx, b.x, b.w / 2], [z, dz, b.z, b.d / 2]]) {
      if (Math.abs(way) < 1e-6) {
        if (Math.abs(at - mid) > half) { lo = Infinity; break }
        continue
      }
      let a = (mid - half - at) / way, c = (mid + half - at) / way
      if (a > c) [a, c] = [c, a]
      lo = Math.max(lo, a)
      hi = Math.min(hi, c)
    }
    if (lo <= hi && lo > .3 && lo < near) near = lo
  }
  return near
}

// What the walls round (x, z) send back: seconds late, how loud, how dull, from which side.
export function reflections(x, z, yaw, list = boxes) {
  const far = WAYS.map(([dx, dz]) => wallAt(x, z, dx, dz, list))
  const taps = []
  far.forEach((d, i) => {
    if (d > 55) return
    const [dx, dz] = WAYS[i]
    taps.push({ d: 2 * d, gain: .9 / (1 + d * .16), pan: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) * .85 })
  })
  // Two walls facing each other throw it over once more: the flutter of a narrow street.
  for (let i = 0; i < 4; i++) {
    const there = far[i] + far[i + 4]
    if (there < 40) taps.push({ d: 2 * there + far[i], gain: .42 / (1 + there * .09), pan: (i % 2 ? .5 : -.5) })
  }
  return taps.sort((a, b) => b.gain - a.gain).slice(0, TAPS)
    .map(t => ({ delay: Math.min(.95, t.d / SPEED), gain: t.gain, pan: t.pan, hz: 6500 / (1 + t.d * .045) }))
}

function make(ctx, name, seconds, fill, channels = 1) {
  const rate = ctx.sampleRate, buffer = ctx.createBuffer(channels, Math.ceil(rate * seconds), rate)
  for (let c = 0; c < channels; c++) fill(buffer.getChannelData(c), rate, c)
  buffer.name = 'syn_' + name
  return buffer
}

// Fixed seeds: the same sounds on every visit.
function noise(seed) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2147483648) - 1
}

// The split second that says "gun": a few milliseconds of bright noise and a short rasp after it.
const crack = (ctx, seed) => make(ctx, 'crack', .12, (data, rate) => {
  const random = noise(seed)
  let before = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / rate, n = random()
    const edge = Math.min(1, t / .00025) * (Math.exp(-t / .0055) + .3 * Math.exp(-t / .028))
    data[i] = Math.tanh((n - before * .6) * edge * 2.6) * .95 * Math.min(1, (.12 - t) / .02)
    before = n
  }
})

const thump = ctx => make(ctx, 'thump', .3, (data, rate) => {
  let phase = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / rate
    // High enough at the start that a laptop can say it: the push is felt at 100 to 300 Hz.
    phase += 2 * Math.PI * (64 + 250 * Math.exp(-t / .02)) / rate
    data[i] = Math.tanh(2.4 * Math.sin(phase) * Math.min(1, t / .001) * Math.exp(-t / .06)) * .85 * Math.min(1, (.3 - t) / .03)
  }
})

// A brass case on stone: a tick and three thin partials that do not agree with one another.
const ring = (ctx, seed, pitch) => make(ctx, 'ring', .34, (data, rate) => {
  const random = noise(seed)
  for (let i = 0; i < data.length; i++) {
    const t = i / rate
    let v = random() * Math.exp(-t / .0012) * .55
    for (const [hz, amount, fade] of [[2870, .5, .085], [4410, .34, .06], [7160, .2, .032]]) {
      v += Math.sin(2 * Math.PI * hz * pitch * t) * amount * Math.exp(-t / fade)
    }
    data[i] = v * .7 * Math.min(1, t / .0004)
  }
})

// A round going home: a dry knock under the recording of cloth and body.
const knock = ctx => make(ctx, 'knock', .14, (data, rate) => {
  const random = noise(77)
  let phase = 0, low = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / rate
    phase += 2 * Math.PI * (105 + 260 * Math.exp(-t / .012)) / rate
    low += .35 * (random() - low)
    data[i] = Math.tanh(2 * (Math.sin(phase) * Math.exp(-t / .028) + low * 1.4 * Math.exp(-t / .009))) * .85 * Math.min(1, t / .0006)
  }
})

// Down a street between brick fronts: a few hard answers, then a long wash that loses its top.
const street = (ctx, snow) => make(ctx, 'street', snow ? 1.2 : 2.1, (data, rate, c) => {
  const random = noise(311 + c * 97)
  const length = data.length / rate
  let low = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / rate
    if (t < .028) continue
    const k = Math.max(.04, .5 * Math.exp(-t / .5))
    low += k * (random() - low)
    data[i] = low * Math.exp(-t / (snow ? .18 : .42)) * .5 * Math.min(1, (length - t) / .2)
  }
  for (let n = 0; n < (snow ? 4 : 16); n++) {
    const at = .045 + Math.abs(random()) ** 1.4 * .62, strength = (random() > 0 ? 1 : -1) * 1.6 * Math.exp(-at / .28)
    let dull = 0
    for (let i = Math.floor(at * rate), j = 0; j < rate * .012 && i < data.length; i++, j++) {
      dull += (.7 - at) * (random() - dull)
      data[i] += dull * strength * Math.exp(-j / rate / .003)
    }
  }
  let energy = 0
  for (const v of data) energy += v * v
  const scale = 1 / Math.sqrt(energy || 1)
  for (let i = 0; i < data.length; i++) data[i] *= scale
}, 2)

/** out and self: the world bus of audio.js, and the one for what concerns you. */
export function createShotSound(ctx, { out, self = out, arena }) {
  const snow = arena === 'ridge'
  const cracks = [crack(ctx, 5), crack(ctx, 29), crack(ctx, 113)], thud = thump(ctx)
  const rings = [ring(ctx, 3, 1), ring(ctx, 9, 1.13), ring(ctx, 17, .91)], home = knock(ctx)
  const gain = (value, to) => {
    const node = ctx.createGain()
    node.gain.value = value
    if (to) node.connect(to)
    return node
  }
  // The walls: whatever is sent in comes back late, dulled and from their side.
  const walls = gain(1), taps = []
  if (ctx.createDelay && ctx.createStereoPanner) {
    for (let i = 0; i < TAPS; i++) {
      const delay = ctx.createDelay(1), dull = ctx.createBiquadFilter(), level = gain(0), side = ctx.createStereoPanner()
      walls.connect(delay).connect(dull).connect(level).connect(side).connect(out)
      taps.push({ delay, dull, level, side })
    }
  }
  // The tail down the street, one for everybody.
  const long = gain(1)
  if (ctx.createConvolver) {
    const verb = ctx.createConvolver()
    verb.normalize = false
    verb.buffer = street(ctx, snow)
    long.connect(verb).connect(gain(snow ? .45 : .8, out))
  }

  // These are a few hundredths of a second each: they are not counted with audio.js's voices, and have
  // their own small roof.
  let live = 0
  function play(buffer, amount, { rate = 1, delay = 0, pan = 0, lp = 0, to = out } = {}) {
    if (live >= 40 || amount < .004) return
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = rate
    let end = source
    if (lp) {
      const filter = ctx.createBiquadFilter()
      filter.frequency.value = Math.min(lp, ctx.sampleRate * .45)
      end = end.connect(filter)
    }
    end = end.connect(gain(amount))
    if (pan && ctx.createStereoPanner) {
      const side = ctx.createStereoPanner()
      side.pan.value = Math.max(-1, Math.min(1, pan))
      end = end.connect(side)
    }
    end.connect(to)
    live++
    source.onended = () => { live--; source.disconnect(); end.disconnect() }
    source.start(ctx.currentTime + delay)
  }

  let from = null
  function aim(ear, indoors) {
    if (!ear?.set) return
    if (from && from.indoors === indoors && Math.hypot(ear.x - from.x, ear.z - from.z) < 1 && Math.abs(ear.yaw - from.yaw) < .35) return
    from = { x: ear.x, z: ear.z, yaw: ear.yaw, indoors }
    const list = indoors ? [] : reflections(ear.x, ear.z, ear.yaw)
    taps.forEach((tap, i) => {
      const t = list[i]
      const now = ctx.currentTime
      tap.level.gain.setTargetAtTime(t ? t.gain * (snow ? .35 : 1) : 0, now, .005)
      if (!t) return
      tap.delay.delayTime.setTargetAtTime(t.delay, now, .005)
      tap.dull.frequency.setTargetAtTime(Math.min(t.hz * (snow ? .5 : 1), ctx.sampleRate * .45), now, .005)
      tap.side.pan.setTargetAtTime(t.pan, now, .005)
    })
  }

  const pick = list => list[Math.floor(Math.random() * list.length)]
  const vary = () => .95 + Math.random() * .1

  return {
    walls, aim,
    /** A voice that should carry down the street: your gun's, or a near man's. */
    carry(voice, amount) {
      if (!voice?.out?.connect || amount < .02) return
      const send = gain(amount, long)
      voice.out.connect(send)
    },
    own(id, voice, ear, indoors) {
      const g = GUNS[id] ?? GUNS.pulse
      aim(ear, indoors)
      play(pick(cracks), g.crack * vary(), { rate: vary() * (id === 'prism' ? .85 : 1) })
      play(thud, g.thump * vary(), { rate: vary() / g.weight * .95 })
      this.carry(voice, g.tail * (indoors ? .25 : 1))
    },
    /** Another man's gun: the push of it close by; far off, mostly what the street makes of it. */
    other(id, voice, distance, pan, wall, delay) {
      const g = GUNS[id] ?? GUNS.pulse
      if (distance < 30) {
        const amount = g.thump * .8 / (1 + distance * .12) * (wall ? .5 : 1)
        play(thud, amount, { rate: vary() / g.weight * .9, delay, pan: pan * .6, lp: wall ? 500 : 0 })
      }
      this.carry(voice, g.tail * Math.min(2.2, .7 + distance / 18))
    },
    shell(at, ear, surface, speed, again) {
      const x = at[0] - (ear.x ?? 0), z = at[2] - (ear.z ?? 0), d = Math.hypot(x, z)
      if (d > 16) return
      const soft = surface === 'snow' || surface === 'water'
      if (soft) return
      const amount = Math.min(1, speed / 3.5) * (again ? .45 : 1) * .5 / (1 + d * .22)
      const pan = (x * Math.cos(ear.yaw ?? 0) - z * Math.sin(ear.yaw ?? 0)) / (d || 1)
      play(pick(rings), amount, {
        rate: (.93 + Math.random() * .14) * (surface === 'wood' ? .62 : surface === 'metal' ? 1.18 : 1),
        pan: pan * .8, delay: d / SPEED, lp: surface === 'wood' ? 3600 : 0
      })
    },
    knock(head, amount, delay) {
      play(home, amount * (head ? .6 : .8), { delay, rate: vary() * (head ? 1.5 : 1), to: self })
    }
  }
}
