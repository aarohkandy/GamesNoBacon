// BLACKOUT sound: short CC0 recordings (public/audio/fx and space, see ATTRIBUTION.md), no constant noise, no voice.
//
// const sound = createSound()            options: { context, base } (tests pass an OfflineAudioContext)
// sound.unlock()                         call from a click or key; everything is silent before it
// sound.ready                            promise: the recordings are decoded (after unlock)
// sound.setMix({ambience, voices, effects})  the settings sliders, 0..1 each
// sound.setVolume(0..1)   sound.scene('rain' | 'ship' | 'off')   sound.dispose()
// Every frame:
//   sound.listen({x, z}, yaw)            player position and camera yaw (same yaw as render pose)
//   sound.frame(lightState, dt)          the mantle warming, glass ticks at .8 and 1.5 s, tremble after 3 s, shield, drips
// On input events (LightEvent from fist.ts or mouse-light.js):
//   sound.event(e)                       burst (by e.tier), shield, fizzle; others are ignored
//   sound.burst(tier)  sound.shield(on)  sound.catch(aimYaw)  sound.fizzle()
// World (positions are {x, z} in map coordinates):
//   sound.crew(crew.update(...))         plays hit, lamp-hit, blocked, stopped, scared, lit and sound events
//   sound.windup(type, pos, seconds=1.2) types: prybar visor thrower stripped frightened snuffer line torch
//   sound.step(type, pos)                one footstep, panned and attenuated; call on each stride
// Story:
//   sound.thump(pos)  light landing on a person     sound.glint(pos)  steel catching a lamp, before a blow
//   sound.bell()      a lamp thrown back off the shield    sound.cut(s)  the held breath before the big one
//   sound.muffle(s)   struck: ears dull and ring           sound.ting(0..1) / sound.wake()  a place's lamp taking
//   sound.radio(text, who) -> seconds    the hand radio keying up and dropping; the words are voice.js's job
//   sound.hush(seconds=2)                drop the drips for a quiet moment (GIVE)
// The ferry road: sound.ferry('hold' | 'drop' | 'throw' | 'land' | 'rain'), called on the object you hold (client/ferry.js).
// The throw is answered by the street: sound.room() names the echo from the walls round the listener.
import { boxes, mapId } from '../shared/arena.js'
import { visible } from '../shared/physics.js'

const DUCK = 10 ** (-18 / 20)
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const between = (a, b) => a + Math.random() * (b - a)
const pick = list => list[Math.floor(Math.random() * list.length)]

const FILES = ['crack1', 'thump1', 'thump2', 'air1', 'air2', 'airbig', 'boom', 'flame', 'catchlight', 'ignite', 'match',
  'glass', 'tick', 'cloth1', 'cloth2', 'cloth3', 'spray', 'iron1', 'iron2', 'iron3', 'clang1', 'clang2', 'sit', 'blow',
  'key', 'squelch']
// Sprites of public/audio/space: [takes, seconds a take].
const SPRITES = { breath: [6, 1.9], creak: [8, 2], drip: [10, .5], drop_glass: [12, .2], drop_stone: [12, .2],
  step_boot: [10, .45], step_water: [10, .55] }

// The throw: flashbulb, transformer thump, air, how much the street gives back.
const BURST = {
  spark: { crack: .58, thump: .46, air: .2, echo: .22 },
  lance: { crack: .68, thump: .6, air: .32, echo: .3 },
  full: { crack: .82, thump: .82, air: .45, echo: .4 },
  big: { crack: .95, thump: .95, air: .6, echo: .55 }
}

// Echoes off the walls: [seconds, gain, side -1..1]; then a thin tail [seconds, gain, lowpass Hz].
const ROOMS = {
  // Walls three metres either side: the slap crosses back and forth.
  lane: { taps: Array.from({ length: 12 }, (_, i) => [.019 * (i + 1) + (i % 3) * .002, .75 * .76 ** i, i % 2 ? .8 : -.8]), tail: [.6, .07, 3200] },
  // Far fronts: a few separate answers.
  square: { taps: [[.097, .42, -.6], [.158, .3, .7], [.236, .2, -.2], [.318, .13, .4]], tail: [1.1, .04, 2400] },
  street: { taps: [[.036, .45, -.7], [.061, .34, .7], [.112, .24, -.3], [.174, .12, .5]], tail: [.7, .05, 2800] },
  // Under a walkway: many close returns, dark.
  alley: { taps: Array.from({ length: 22 }, (_, i) => [.006 + i * .0047 + (i * 7 % 5) * .0011, .5 * .89 ** i, (i % 5 - 2) / 2]), tail: [1, .12, 1900] },
  // Open deck: hard steel underfoot and one bulkhead, then nothing.
  deck: { taps: [[.012, .5, 0], [.031, .34, -.5], [.074, .18, .8]], tail: [.3, .05, 5200] }
}

/** @param {{ context?: BaseAudioContext, base?: string | URL }} [options] */
export function createSound({ context, base } = {}) {
  let ctx, out, ears, master, buses = null, duck, world, thrown, loading, held, gathering, dripAt = 0, dripping = true
  let rising = null, volume = .8, place = 'rain', charge = 0, closed = false, echoRoom = null
  const mix = { ambience: 1, voices: 1, effects: 1 }
  // the ferry road: the street held silent by the raised hand, and what is different about its throw and bells
  let hushed = null, passing = false, ferrying = false, softThrow = false, hiss = null, heldAt = 0, wasHeld = false
  const ear = { x: 0, z: 0, yaw: 0 }
  const clips = new Map(), rooms = new Map(), backwards = new Map()

  const node = (make, props, to) => {
    const n = ctx[make]()
    for (const [key, value] of Object.entries(props)) {
      if (n[key]?.setValueAtTime) n[key].value = value
      else n[key] = value
    }
    if (to) n.connect(to)
    return n
  }
  const gain = (value, to) => node('createGain', { gain: value }, to)
  const panner = (pan, to) => node('createStereoPanner', { pan: clamp(pan, -1, 1) }, to)
  const filter = (type, hz, q, to) => node('createBiquadFilter',
    { type, frequency: Math.min(hz, ctx.sampleRate * .45), Q: q }, to)

  // One recording (or one take of a sprite) at `delay` seconds from now. Silent until it has loaded.
  /** @param {string} name
   *  @param {{ delay?: number, level?: number, to?: AudioNode, rate?: number, take?: number, dur?: number, attack?: number, release?: number, reverse?: boolean }} [how] */
  function play(name, { delay = 0, level = 1, to = world, rate = 1, take, dur, attack = 0, release = .03, reverse = false } = {}) {
    let buffer = clips.get(name)
    if (!buffer) return
    if (reverse) buffer = reversed(name, buffer)
    const sprite = SPRITES[name]
    const offset = sprite ? (take ?? Math.floor(Math.random() * sprite[0])) * sprite[1] : 0
    const length = Math.min(dur ?? Infinity, sprite ? sprite[1] : buffer.duration / rate)
    const at = ctx.currentTime + delay, g = gain(level, to)
    if (attack) {
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(level, at + attack)
    }
    if (dur !== undefined) {
      g.gain.setValueAtTime(level, at + Math.max(attack, length - release))
      g.gain.linearRampToValueAtTime(0, at + length)
    }
    const source = node('createBufferSource', { buffer, playbackRate: rate }, g)
    source.start(at, offset)
    source.stop(at + length + .02)
    return source
  }
  // A swell that ends on the blow: the same recording run backwards.
  function reversed(name, buffer) {
    if (!backwards.has(name)) {
      const copy = ctx.createBuffer(1, buffer.length, buffer.sampleRate)
      copy.getChannelData(0).set(Float32Array.from(buffer.getChannelData(0)).reverse())
      backwards.set(name, copy)
    }
    return backwards.get(name)
  }

  function impulse(kind) {
    if (rooms.has(kind)) return rooms.get(kind)
    const { taps, tail: [rt, level, hz] } = ROOMS[kind], rate = ctx.sampleRate
    const buffer = ctx.createBuffer(2, Math.ceil((rt + .05) * rate), rate)
    let seed = 7
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1)
    const smooth = 1 - Math.exp(-2 * Math.PI * hz / rate)
    for (let c = 0; c < 2; c++) {
      const d = buffer.getChannelData(c)
      let low = 0
      for (let i = Math.floor(.03 * rate); i < d.length; i++) {
        low += smooth * (random() - low)
        d[i] = low * level * .06 * Math.exp(-6.9 * i / rate / rt)
      }
      // Each wall gives back a smeared millisecond or two, of unit energy times its gain.
      for (const [at, amount, side] of taps) {
        const n = Math.floor(.0016 * rate)
        const grain = Float32Array.from({ length: n }, (_, i) => (low += smooth * (random() - low)) * Math.exp(-3 * i / n))
        const energy = Math.sqrt(grain.reduce((s, v) => s + v * v, 0)) || 1
        const share = amount * Math.sqrt((1 + (c ? side : -side)) / 2) / energy
        const start = Math.floor(at * rate)
        for (let i = 0; i < n && start + i < d.length; i++) d[start + i] += grain[i] * share
      }
    }
    rooms.set(kind, buffer)
    return buffer
  }

  // What the walls round the listener make of a throw.
  function room() {
    if (place === 'ship' || mapId === 'cape') return 'deck'
    const { x, z } = ear
    if (boxes.some(b => b.kind === 'canopy' && Math.abs(x - b.x) < b.w / 2 + 1 && Math.abs(z - b.z) < b.d / 2 + 1)) return 'alley'
    const far = Array.from({ length: 8 }, (_, i) => {
      const dx = Math.sin(i * Math.PI / 4), dz = Math.cos(i * Math.PI / 4)
      let d = 1.5
      while (d < 18 && visible(x, z, x + dx * d, z + dz * d, 1.5, 1.5)) d += 1.5
      return d
    })
    if (far.slice(0, 4).some((d, i) => d + far[i + 4] <= 9)) return 'lane'
    return far.filter(d => d >= 13.5).length >= 5 ? 'square' : 'street'
  }
  function echo(amount) {
    const kind = room()
    if (kind !== echoRoom) {
      // A new convolver for a new room: swapping the buffer of one that is ringing clicks.
      thrown.verb?.disconnect()
      thrown.send.disconnect()
      thrown.send.connect(thrown.dry)
      thrown.verb = node('createConvolver', { normalize: false, buffer: impulse(kind) }, thrown.wet)
      thrown.send.connect(thrown.verb)
      echoRoom = kind
    }
    thrown.wet.gain.setValueAtTime(amount, ctx.currentTime)
  }

  const level = () => globalThis.document?.hidden ? 0 : volume
  const applyVolume = () => master?.gain.setTargetAtTime(level(), ctx.currentTime, .015)

  function build() {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext
    ctx = context || new Context({ latencyHint: 'interactive' })
    // Soft ceiling: linear under .75, never past .95 however many sounds stack.
    const curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const x = i / 1024 - 1, a = Math.abs(x)
      return a < .75 ? x : Math.sign(x) * (.75 + .2 * Math.tanh((a - .75) / .2))
    })
    out = node('createWaveShaper', { curve }, ctx.destination)
    ears = filter('lowpass', 20000, .5, out)
    master = gain(level(), ears)
    buses = { ambience: gain(mix.ambience, master), voices: gain(mix.voices, master), effects: gain(mix.effects, master) }
    duck = gain(1, buses.ambience)
    world = gain(1, buses.effects)     // everything that steps back for a moment after your own throw
    const send = gain(1)
    thrown = { send, dry: gain(1, buses.effects), wet: gain(0, buses.effects), verb: null }
    send.connect(thrown.dry)
    globalThis.document?.addEventListener('visibilitychange', applyVolume)
    load()
  }

  function load() {
    const root = new URL(base ?? '/audio/', globalThis.location?.href)
    const all = [...FILES.map(n => [n, 'fx/' + n]), ...Object.keys(SPRITES).map(n => [n, 'space/' + n])]
    loading = Promise.all(all.map(async ([name, path]) => {
      try {
        const reply = await fetch(new URL(path + '.m4a', root))
        if (!reply.ok) throw new Error('HTTP ' + reply.status)
        const data = await ctx.decodeAudioData(await reply.arrayBuffer())
        if (!closed) clips.set(name, data)
      } catch (error) {
        console.warn('Parallax sound missing: ' + path, error)
      }
    }))
  }

  // Everything but the sound itself, ahead of the click that lets it start. False without Web Audio.
  function prepare() {
    if (closed || ctx) return !closed
    if (!context && !globalThis.AudioContext && !globalThis.webkitAudioContext) {
      console.warn('Parallax audio requires Web Audio support.')
      return false
    }
    build()
    // The echoes of the first throw, one at a time, long before it.
    if (!context) Object.keys(ROOMS).forEach((kind, i) => setTimeout(() => closed || impulse(kind), 400 + i * 120))
    return true
  }

  function unlock() {
    if (!prepare()) return Promise.resolve()
    // An offline context resumes itself by rendering.
    return context ? Promise.resolve() : ctx.resume()
  }

  function setVolume(value) {
    if (!Number.isFinite(value)) return
    volume = clamp(value, 0, 1)
    if (ctx) applyVolume()
  }

  function setMix(next) {
    for (const key in mix) {
      if (!Number.isFinite(next?.[key])) continue
      mix[key] = clamp(next[key], 0, 1)
      buses?.[key].gain.setTargetAtTime(mix[key], ctx.currentTime, .015)
    }
  }

  // drips false: soundscape.js places the ship's water and groans itself.
  function scene(name, drips = true) {
    // leaving in the middle of the ferry road must not leave the street silent
    release()
    if (name === 'off') ferrying = softThrow = wasHeld = false
    place = name
    dripping = drips
  }

  // Down fast, hold, back over `release`.
  function dip(bus, floor, hold, release) {
    const t = ctx.currentTime, g = bus.gain
    g.cancelScheduledValues(t)
    g.setTargetAtTime(floor, t, .012)
    g.setValueAtTime(floor, t + hold)
    g.linearRampToValueAtTime(1, t + hold + release)
  }
  function hush(seconds = 2) {
    if (ctx) dip(duck, DUCK / 2, seconds, .8)
  }

  function burst(tier = 'spark') {
    if (!ctx) return
    // the ferry road's one tongue of light leaves with a breath of gas, not a flashbulb
    if (softThrow) {
      softThrow = false
      stopGather()
      echo(.35)
      play('air1', { level: .3, rate: .7, to: thrown.send })
      play('ignite', { level: .26, rate: .8, to: thrown.send })
      return
    }
    const { crack, thump, air, echo: wet } = BURST[tier] || BURST.spark
    const to = thrown.send, rate = between(.96, 1.04), big = tier === 'big'
    dip(duck, DUCK, .4, .6)
    dip(world, .4, .25, .45)
    stopGather()
    echo(wet)
    play('crack1', { level: crack, rate, to })
    play(big || tier === 'full' ? 'thump2' : 'thump1', { delay: .004, level: thump, rate: tier === 'spark' ? 1.2 : rate, to })
    play(pick(['air1', 'air2']), { delay: .015, level: air, rate, to })
    if (big) {
      play('crack1', { delay: .011, level: crack * .6, rate: rate * .86, to })
      play('boom', { delay: .01, level: .7, to })
      play('airbig', { delay: .02, level: .5, to })
    }
  }

  function fizzle() {
    if (!ctx) return
    stopGather()
    const source = play('flame', { level: .22, dur: .4, release: .35 })
    source?.playbackRate.linearRampToValueAtTime(.55, ctx.currentTime + .4)
    play('catchlight', { delay: .05, level: .14, rate: .7 })
  }

  function loop(name, to, rate) {
    const source = node('createBufferSource', { buffer: clips.get(name), loop: true, loopStart: .5, loopEnd: 5.5, playbackRate: rate }, to)
    source.start(ctx.currentTime, between(.5, 5))
    return source
  }

  function stopGather() {
    charge = 0
    if (!gathering) return
    const t = ctx.currentTime
    gathering.level.gain.setTargetAtTime(0, t, .012)
    for (const source of gathering.sources) source.stop(t + .08)
    gathering = null
  }

  // A gas mantle taking: the pop of it catching, then the flame opening up as the fist holds.
  function gather(seconds, pan) {
    if (!seconds) return stopGather()
    if (!clips.has('flame')) return
    const t = ctx.currentTime
    if (!gathering) {
      const pos = panner(0, buses.effects), level = gain(0, pos)
      const tremble = gain(1, level), low = filter('lowpass', 600, .7, tremble)
      const flame = loop('flame', low, .9)
      const lfo = node('createOscillator', { frequency: 11 }), depth = gain(0, tremble.gain)
      lfo.connect(depth)
      lfo.start(t)
      gathering = { level, low, flame, depth, pos, sources: [flame, lfo] }
      play('catchlight', { level: .22, to: pos })
    }
    const full = clamp(seconds / 1.5, 0, 1)
    gathering.level.gain.setTargetAtTime(.16 + .7 * full, t, .08)
    gathering.low.frequency.setTargetAtTime(600 + 6400 * full * full, t, .08)
    gathering.flame.playbackRate.setTargetAtTime(.85 + .35 * full, t, .08)
    gathering.depth.gain.setTargetAtTime(seconds > 3 ? .35 : 0, t, .2)
    gathering.pos.pan.setTargetAtTime(clamp(pan, -.6, .6), t, .08)
    for (const [mark, rate] of [[.8, 1], [1.5, 1.45]]) {
      if (charge < mark && seconds >= mark) play('tick', { level: .34, rate, to: gathering.pos })
    }
    charge = seconds
  }

  // Lock and go: a wet glass rim climbing an octave while the hand rests, cut off by the throw itself.
  const PARTIALS = [[1, 1], [1.5, .3], [2.004, .2]]
  function locking(p, pan) {
    const t = ctx.currentTime
    if (!p) {
      if (!rising) return
      rising.level.gain.setTargetAtTime(0, t, .02)
      for (const osc of rising.oscs) osc.stop(t + .15)
      rising = null
      return
    }
    if (!rising) {
      const level = gain(0, panner(clamp(pan, -.6, .6), buses.effects))
      const oscs = PARTIALS.map(([times, share]) => node('createOscillator', { frequency: 370 * times }, gain(share, level)))
      for (const osc of oscs) osc.start(t)
      rising = { level, oscs }
    }
    rising.oscs.forEach((osc, i) => osc.frequency.setTargetAtTime(370 * PARTIALS[i][0] * 2 ** p, t, .03))
    rising.level.gain.setTargetAtTime(.025 + .085 * p * p, t, .03)
  }

  function shield(on) {
    if (!ctx || !!on === !!held) return
    const t = ctx.currentTime
    if (!on) {
      held.level.gain.setTargetAtTime(0, t, .05)
      held.source?.stop(t + .3)
      held = null
      return
    }
    const level = gain(0, buses.effects)
    level.gain.setTargetAtTime(.09, t, .08)
    held = { level, source: clips.has('flame') ? loop('flame', filter('lowpass', 1400, .7, level), .7) : null }
    play('air2', { level: .3, rate: .75, to: buses.effects })
    play('tick', { delay: .05, level: .22, rate: .7, to: buses.effects })
  }

  function caught(aimYaw = 0) {
    if (!ctx) return
    const to = panner(Math.sin(aimYaw), buses.effects)
    play('blow', { level: .2, rate: 1.5, to })                             // palm closing on it
    play('tick', { level: .5, to })                                        // glass
    play('glass', { delay: .012, level: .26, rate: 1.3, dur: .7, release: .5, to })
    play('ignite', { delay: .03, level: .4, rate: 1.2, to })                // the warmth goes in
  }

  // Panning and distance from the listener; sounds behind you are duller.
  function at(pos) {
    const dx = (pos?.x ?? ear.x) - ear.x, dz = (pos?.z ?? ear.z) - ear.z
    const d = Math.hypot(dx, dz)
    const sin = Math.sin(ear.yaw), cos = Math.cos(ear.yaw)
    const behind = d > .1 && (-sin * dx - cos * dz) / d < -.2
    const g = gain((behind ? .8 : 1) / (1 + Math.max(0, d - 1.5) * .16), world)
    const pan = panner(d > .1 ? (cos * dx - sin * dz) / d : 0, g)
    return filter('lowpass', behind ? 1500 : 11000 / (1 + d * .1), .5, pan)
  }

  // Light arriving on a coat: a short low blow, one bright knock of glass, the cloth takes it. The same for
  // every throw. Not on the street's bus, which steps back after your own throw and would swallow the hit.
  function thump(pos) {
    if (!ctx) return
    const dx = (pos?.x ?? ear.x) - ear.x, dz = (pos?.z ?? ear.z) - ear.z, d = Math.hypot(dx, dz)
    const near = 1 / (1 + Math.max(0, d - 4) * .06)
    const to = panner(d > .1 ? (Math.cos(ear.yaw) * dx - Math.sin(ear.yaw) * dz) / d : 0, gain(near, buses.effects))
    play('thump1', { level: .8, rate: between(1.35, 1.45), dur: .4, release: .25, to })
    play('tick', { level: .55, rate: between(.82, .88), to })
    play(pick(['cloth1', 'cloth2', 'cloth3']), { delay: .012, level: .45, rate: between(.92, 1.08), to })
    play('spray', { delay: .05, level: .1, rate: between(.95, 1.2), to })
  }
  function glint(pos) {
    if (ctx) play('clang1', { level: .5, rate: 2.3, dur: .22, release: .18, to: at(pos) })
  }
  function bell() {
    if (!ctx) return
    play('glass', { level: .3, dur: .8, release: .65, to: buses.effects })
    play('clang2', { level: .28, rate: .9, dur: .5, release: .4, to: buses.effects })
  }
  // Every sound out of the street for a moment.
  function cut(seconds = .3) {
    // (while the ferry road holds the rain the street is what goes: this side keeps the flame)
    if (!ctx || hushed || passing) return
    const t = ctx.currentTime, g = master.gain
    g.cancelScheduledValues(t)
    g.setTargetAtTime(0, t, .012)
    g.setTargetAtTime(level(), t + seconds, .006)
  }
  // The rain coming down all at once: a short roar of noise and a clatter of drops, gone in three seconds.
  function downpour(level) {
    if (!hiss) {
      hiss = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 3.4), ctx.sampleRate)
      const d = hiss.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    const t = ctx.currentTime, g = gain(0, buses.effects)
    const source = node('createBufferSource', { buffer: hiss }, filter('highpass', 500, .5, filter('lowpass', 6500, .5, g)))
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(level, t + .1)
    g.gain.setTargetAtTime(level * .55, t + .1, .35)
    g.gain.setTargetAtTime(0, t + .9, .6)
    source.start(t)
    source.stop(t + 3.3)
    for (let i = 0; i < 22; i++) play('drop_stone', { delay: i * .05 + between(0, .05), level: level * between(1.2, 3), rate: between(.8, 1.3), to: panner(between(-1, 1), buses.effects) })
    play('spray', { level: level * 2.2, rate: .8, to: buses.effects })
  }
  // Take the street's sound away, or give it back. `from` is the object the game holds (soundscape.js wraps this
  // one, and its cut() is what reaches the rain bed, the gutter and the music).
  function hushStreet(from) {
    hushed = from
    wasHeld = true
    heldAt = ctx.currentTime
    passing = true
    from.cut?.(30)
    passing = false
  }
  function release() {
    if (!hushed) return
    const from = hushed
    hushed = null
    passing = true
    from.cut?.(.02)
    passing = false
  }
  function ferry(stage) {
    if (!ctx) return
    ferrying = true
    if (stage === 'hold') hushStreet(this ?? { cut })
    else if (stage === 'drop') {
      if (!hushed) return
      release()
      downpour(.09)
    } else if (stage === 'throw') {
      softThrow = true
      // a second and a half of flame going away from you
      play('airbig', { level: .2, rate: .55, to: buses.effects })
      play('flame', { level: .4, rate: 1.15, dur: 1.55, attack: .15, release: .7, to: buses.effects })?.playbackRate.linearRampToValueAtTime(.7, ctx.currentTime + 1.5)
    } else if (stage === 'rain') {
      release()
      // (two plain shots never held it: nothing comes back that had not stopped)
      if (wasHeld) downpour(.19)
      wasHeld = false
    }
  }
  function muffle(seconds = 1) {
    if (!ctx) return
    const t = ctx.currentTime, f = ears.frequency
    f.cancelScheduledValues(t)
    f.setValueAtTime(520, t)
    f.setValueAtTime(520, t + seconds * .5)
    f.exponentialRampToValueAtTime(20000, t + seconds * 1.4)
    // The ring in your own ears: the one tone that is not a recording.
    const ring = gain(0, out), osc = node('createOscillator', { frequency: 3900 }, ring)
    ring.gain.setValueAtTime(0, t + .05)
    ring.gain.linearRampToValueAtTime(.025 * volume, t + .1)
    ring.gain.exponentialRampToValueAtTime(.0001, t + .1 + seconds)
    osc.start(t)
    osc.stop(t + .2 + seconds)
  }
  function ting(amount = 0) {
    if (ctx) play('glass', { level: .24, rate: .9 + amount * .5, dur: 1, release: .7, to: buses.effects })
  }
  // A match, the gas taking, the glass warming.
  function wake() {
    if (!ctx) return
    const to = buses.effects
    play('match', { level: .36, to })
    play('ignite', { delay: .42, level: .4, to })
    play('boom', { delay: .5, level: .2, rate: 1.3, to })
    play('glass', { delay: .75, level: .1, rate: .75, to })
  }

  const boot = (delay, to, weight) => play('step_boot', { delay, level: .5 * weight, to })
  function step(type, pos) {
    if (!ctx) return
    const to = at(pos)
    if (type === 'stripped') play('step_water', { level: .6, rate: 1.15, to })   // bare and wet, to be found by ear
    else if (type === 'line') [0, .035, .07].forEach(d => boot(d, to, .7))
    else boot(0, to, type === 'visor' ? 1.2 : type === 'frightened' ? .35 : 1)
  }

  // Each plays over `s` seconds and peaks just before the strike.
  const WINDUP = {
    // Steel dragged up off wet stone.
    prybar: (to, s) => {
      const length = clips.get('iron3')?.duration ?? .8, rate = length / (s * .95)
      play('iron3', { level: .4, rate: clamp(rate, .5, 1.4), reverse: true, delay: Math.max(0, s * .95 - length / clamp(rate, .5, 1.4)), to })
      play('clang1', { delay: s * .92, level: .22, rate: 1.3, dur: .3, release: .2, to })
    },
    // Mask slammed down, then one long breath behind it.
    visor: (to, s) => {
      play('clang2', { level: .4, rate: .75, dur: .25, release: .18, to })
      play('breath', { delay: s * .3, level: 1.6, rate: .8, to })
    },
    // Lamp swung on its handle: three whooshes, faster, glass clinking.
    thrower: (to, s) => [0, .42, .76].forEach((when, i) => {
      play('air1', { delay: s * when, level: .34 + i * .14, rate: .8 + i * .17, to })
      play('tick', { delay: s * (when + .12), level: .2, rate: 1.2 + i * .1, to })
    }),
    // Sharp breath in, no tools.
    stripped: (to, s) => play('breath', { delay: s * .35, level: 1.9, rate: 1.2, attack: s * .3, to }),
    // Two small shaky breaths. Not an attack.
    frightened: (to, s) => [0, .45].forEach(when => play('breath', { delay: s * when, level: 1.1, rate: 1.4, dur: .45, release: .2, to })),
    // Iron hood creaking on its pole, then the cap knocking.
    snuffer: (to, s) => {
      play('creak', { level: .6, rate: .8, to })
      play('clang2', { delay: s * .92, level: .42, rate: .55, to })
    },
    // Three pairs of boots stamp together, tarpaulin snaps.
    line: (to, s) => {
      for (const when of [0, .4, .8]) for (const d of [0, .03, .06]) boot(s * when + d, to, .9)
      play('cloth1', { delay: s * .9, level: .6, rate: 1.2, to })
    },
    // Switch clack, then the work lamp catching and swelling to glare.
    torch: (to, s) => {
      play('key', { level: .5, rate: 1.5, to })
      play('ignite', { level: .6, reverse: true, delay: Math.max(0, s * .85 - .86), to })
      play('key', { delay: s * .85, level: .5, rate: 1.2, to })
    }
  }
  function windup(type, pos, seconds = 1.2) {
    if (ctx) (WINDUP[type] || WINDUP.prybar)(at(pos), seconds)
  }

  function breaks(to) {
    play('clang1', { level: .24, rate: 2, dur: .2, release: .15, to })
    for (let i = 0; i < 6; i++) play('drop_glass', { delay: Math.random() * .12, level: .3, rate: between(.9, 1.7), to })
  }
  // Iron on wet stone, a bounce, and somebody sitting down.
  function fallen(pos) {
    const to = at(pos), one = pick(['iron1', 'iron2', 'iron3'])
    play(one, { delay: .15, level: .46, rate: between(.92, 1.06), to })
    play(one, { delay: .44, level: .16, rate: 1.12, dur: .3, release: .2, to })
    play('sit', { delay: .55, level: .34, to })
  }
  function crew(events) {
    if (!ctx || !events) return
    for (const e of events) {
      const pos = e, who = e.kind
      if (e.type === 'sound') {
        const cue = e.name || e.sound
        if (cue === 'windup') windup(who, pos, e.duration)
        else if (cue === 'step') step(who, pos)
        else if (cue === 'throw') play('air1', { level: .55, rate: .8, to: at(pos) })
        else if (cue === 'break') breaks(at(pos))
        else if (cue === 'ring') play('clang2', { level: .45, rate: 1.15, to: at(pos) })   // off the welding mask
        else if (cue === 'glance') play('clang1', { level: .25, rate: 1.4, dur: .3, release: .2, to: at(pos) })
      } else if (e.type === 'hit') {
        // Struck: a close dull blow and your breath going out.
        play('blow', { level: .4, to: buses.effects })
        play('cloth1', { level: .4, to: buses.effects })
        play('breath', { delay: .1, level: 1.3, rate: 1.15, to: buses.effects })
      } else if (e.type === 'lamp-hit' || e.type === 'blocked') {
        // The glass itself is the 'break' sound event.
        play('blow', { level: e.type === 'blocked' ? .3 : .6, rate: .85, to: buses.effects })
      } else if (e.type === 'stopped') fallen(pos)
      else if (e.type === 'scared') play('breath', { level: 1.4, rate: 1.3, to: at(pos) })
      else if (e.type === 'lit') {
        const to = at(pos)
        play('catchlight', { level: .3, to })
        play('tick', { delay: .08, level: .25, rate: .8, to })
      }
    }
  }

  function event(e) {
    if (e.type === 'burst') burst(e.tier)
    else if (e.type === 'shield') shield(e.on)
    else if (e.type === 'fizzle') fizzle()
  }

  function frame(light, dt) {
    if (!ctx || !light) return
    if (hushed && ctx.currentTime - heldAt > 30) release()
    const { left = {}, right = {} } = light
    const lead = (left.charge || 0) > (right.charge || 0) ? left : right
    // the resting hand takes the same gas flame as a fist, and the tone climbs over it
    const resting = (left.lock?.p || 0) > (right.lock?.p || 0) ? left : right, p = resting.lock?.p || 0
    gather(lead.charge || p * 1.2, Math.sin((p ? resting.lock.aim : lead.aim)?.yaw || 0))
    locking(p, Math.sin(resting.lock?.aim.yaw || 0))
    shield(left.shield || right.shield)
    // Not a bed: single drops off things near you, and on the ship the odd groan of the hull.
    if (place !== 'off' && dripping && (dripAt -= dt) <= 0) {
      dripAt = between(.7, 3)
      const to = panner(between(-.9, .9), duck)
      if (place === 'ship' && Math.random() < .12) play('creak', { level: .18, rate: .55, to })
      else play(place === 'ship' ? 'drip' : 'drop_stone', { level: .16, rate: between(.85, 1.2), to })
    }
  }

  function listen(position, yaw = 0) {
    ear.x = position.x
    ear.z = position.z
    ear.yaw = yaw
  }

  // The hand radio keys up and drops around the subtitle. Returns how long the line lasts.
  function radio(text, who = 'Iri') {
    const words = String(text || '').split(/\s+/).filter(Boolean)
    if (!ctx || !words.length) return 0
    const seconds = .3 + words.length * .3
    if (/iri/i.test(who)) {
      play('key', { level: .3, to: buses.voices })
      play('squelch', { delay: seconds, level: .2, to: buses.voices })
    }
    return seconds
  }

  // A place's ending (places-art/finale.js): three to five seconds of its own, a few voices made here and the
  // recordings above. `voice`: one swelling note, from `hz` to `to`, `at` seconds from now.
  function voice(hz, at, long, level, { type = 'sine', to = hz, attack = .02, cut = 0, pan = 0 } = {}) {
    const from = ctx.currentTime + at, end = from + long
    let into = panner(pan, buses.effects)
    if (cut) into = filter('lowpass', cut, .7, into)
    const g = gain(0, into), osc = node('createOscillator', { type, frequency: hz }, g)
    g.gain.setValueAtTime(0, from)
    g.gain.linearRampToValueAtTime(level, from + attack)
    g.gain.exponentialRampToValueAtTime(.001, end)
    if (to !== hz) {
      osc.frequency.setValueAtTime(hz, from)
      osc.frequency.exponentialRampToValueAtTime(to, end)
    }
    osc.start(from)
    osc.stop(end + .05)
  }
  const horn = (hz, at, long, level, pan = 0) => [1, 1.26].forEach(k => voice(hz * k, at, long, level, { type: 'sawtooth', attack: .25, cut: hz * 6, pan }))
  const struck = (hz, at, level, pan = 0) => [[1, 1], [2.76, .45], [5.4, .2]].forEach(([k, l]) => voice(hz * k, at, 2.4 / k + .5, level * l, { attack: .005, pan }))
  const FINALES = {
    // the ferry answers. After the ferry road's throw: one small bell to a post, twelve deep and going away,
    // in step with them (places-art/south-quay.js), and the horn from the far end.
    'south-quay': () => {
      if (!ferrying) { horn(92, 1.3, 2.8, .09); [0, 1, 2, 3, 4, 5].forEach(i => struck(523 * 2 ** (i / 6), .3 + i * .35, .035, -.5 + i * .2)); return }
      ferrying = false
      ;[0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26].forEach((n, i) => struck(587 * 2 ** (n / 24), .3 + i * .18, .04 * (1 - .06 * i), .35 * Math.sin(i * 2.4) * (1 - i / 14)))
      horn(92, 2.5, 2.8, .09)
    },
    'orchid-row': () => [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24].forEach((n, i) => struck(392 * 2 ** (n / 12), .2 + i * .29, .05, Math.sin(i * 2.1) * .7)),
    // the furnace takes
    'needle-lane': () => {
      play('boom', { level: .7, rate: .8, to: buses.effects })
      play('ignite', { delay: .2, level: .8, rate: .6, to: buses.effects })
      voice(55, .1, 4.5, .16, { type: 'sawtooth', to: 110, attack: 2, cut: 420 })
      ;[1.4, 2.2, 3].forEach((at, i) => play('iron' + (i + 1), { delay: at, level: .2, rate: .6, to: buses.effects }))
    },
    // one boat after another
    'north-quay': () => [[147, -.7], [110, .6], [196, .1], [131, -.3], [165, .8]].forEach(([hz, pan], i) => horn(hz, .2 + i * .75, 1.5, .05, pan)),
    // the clock strikes for the first time since nine
    concourse: () => [330, 262, 294, 196, 196, 196].forEach((hz, i) => struck(hz, .2 + i * .7, .11)),
    'relay-club': () => {
      for (let i = 0; i < 9; i++) voice(130, .2 + i * .48, .35, .3, { to: 42 })
      ;[523, 659, 784, 988, 1175, 1568].forEach((hz, i) => struck(hz, .5 + i * .5, .025, i % 2 ? .6 : -.6))
    },
    // her own whine, climbing
    turbine: () => {
      voice(34, 0, 6, .2, { type: 'sawtooth', to: 170, attack: 3, cut: 700 })
      voice(68.5, 0, 6, .08, { type: 'sawtooth', to: 341, attack: 3.5, cut: 1100 })
      play('airbig', { delay: 2.2, level: .5, rate: .6, to: buses.effects })
      play('boom', { level: .5, rate: .7, to: buses.effects })
    },
    'flight-deck': () => {
      ;[196, 294, 392, 494].forEach((hz, i) => voice(hz, .2 + i * .5, 4.5 - i * .5, .045, { attack: 1.2 }))
      for (let i = 0; i < 9; i++) struck(784 * 2 ** ([0, 2, 4, 7, 9][i % 5] / 12), .6 + i * .33, .018, -.8 + i * .2)
    },
    // flares away, and the harbour answers
    'port-meridian': () => {
      for (let i = 0; i < 6; i++) {
        const at = .1 + i * .55, pan = Math.sin(i * 2.4) * .7
        voice(420, at, .9, .05, { type: 'triangle', to: 1500, attack: .5, pan })
        play('boom', { delay: at + .95, level: .45, rate: 1.1 + .1 * (i % 3), to: buses.effects })
        play('spray', { delay: at + 1, level: .12, to: buses.effects })
      }
      horn(73, 2.4, 3.4, .1)
    }
  }
  function finale(id) { if (ctx) FINALES[id]?.() }

  function dispose() {
    closed = true
    globalThis.document?.removeEventListener('visibilitychange', applyVolume)
    const old = ctx
    ctx = gathering = held = rising = null
    clips.clear()
    return old && !context && old.state !== 'closed' ? old.close() : Promise.resolve()
  }

  return {
    prepare, unlock, setVolume, setMix, scene, listen, frame, event, burst, shield, catch: caught, fizzle,
    crew, windup, step, radio, hush, dispose, thump, glint, bell, cut, muffle, ting, wake, finale, room, ferry,
    get ready() { return loading ?? Promise.resolve() }
  }
}
