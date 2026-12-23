// BLACKOUT sound: everything is synthesized here, no files, no voice.
//
// const sound = createSound()            options: { context } (tests pass an OfflineAudioContext)
// sound.unlock()                         call from a click or key; everything is silent before it
// sound.setMix({ambience, voices, effects})  the settings sliders, 0..1 each
// sound.setVolume(0..1)   sound.scene('rain' | 'ship' | 'off')   sound.dispose()
// Every frame:
//   sound.listen({x, z}, yaw)            player position and camera yaw (same yaw as render pose)
//   sound.frame(lightState, dt)          gather hum, ticks at .8 and 1.5 s, tremble after 3 s, shield, ship drips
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
//   sound.radio(text, who) -> seconds    voice texture under a subtitle; 'Iri' gets the hand-radio squelch
//   sound.hush(seconds=2)                drop the rain for a quiet moment (GIVE)
import { renderBed } from './ambience.js'

const DUCK = 10 ** (-18 / 20)
const BED = .11
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const between = (a, b) => a + Math.random() * (b - a)

//            crack  thump  from  to   length
const BURST = {
  spark: [.45, .34, 120, 55, .13],
  lance: [.65, .55, 95, 42, .22],
  full: [.85, .72, 80, 33, .36],
  big: [.9, .9, 68, 27, .62]
}

/** @param {{ context?: BaseAudioContext }} [options] */
export function createSound({ context } = {}) {
  let ctx, out, ears, master, fx, bed, duck, noiseBuffer, hum, held, line, dripAt = 0, dripping = true
  let volume = .8, place = 'rain', charge = 0, closed = false, buses = null
  const mix = { ambience: 1, voices: 1, effects: 1 }
  const ear = { x: 0, z: 0, yaw: 0 }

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

  function envelope(at, level, attack, decay, to) {
    const g = gain(0, to)
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(level, at + attack)
    g.gain.exponentialRampToValueAtTime(.0001, at + attack + decay)
    return g
  }
  // A filtered burst of noise: cracks, splashes, cloth, breath, grit.
  function noise(at, level, type, hz, decay, to = fx, { q = .7, attack = .001, end = hz } = {}) {
    const source = node('createBufferSource', { buffer: noiseBuffer, loop: true })
    const f = filter(type, hz, q, envelope(at, level, attack, decay, to))
    if (end !== hz) f.frequency.exponentialRampToValueAtTime(end, at + attack + decay)
    source.connect(f)
    source.start(at, Math.random())
    source.stop(at + attack + decay + .02)
  }
  // A pitched body: thumps, knocks, metal and glass partials.
  function tone(at, level, hz, decay, to = fx, { end = hz, attack = .002, type = 'sine' } = {}) {
    const osc = node('createOscillator', { type, frequency: hz })
    if (end !== hz) {
      osc.frequency.setValueAtTime(hz, at)
      osc.frequency.exponentialRampToValueAtTime(end, at + attack + decay)
    }
    osc.connect(envelope(at, level, attack, decay, to))
    osc.start(at)
    osc.stop(at + attack + decay + .02)
  }
  const metal = (at, level, hz, decay, to) =>
    [1, 2.76, 5.4].forEach((m, i) => tone(at, level / (i + 1), hz * m, decay / (i + 1), to))

  const level = () => globalThis.document?.hidden ? 0 : volume
  const applyVolume = () => master?.gain.setTargetAtTime(level(), ctx.currentTime, .015)

  function build() {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext
    ctx = context || new Context({ latencyHint: 'interactive' })
    // Soft ceiling: linear under .7, never past .91 however many sounds stack.
    const curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const x = i / 1024 - 1, a = Math.abs(x)
      return a < .7 ? x : Math.sign(x) * (.7 + .25 * Math.tanh((a - .7) / .25))
    })
    out = node('createWaveShaper', { curve }, ctx.destination)
    ears = filter('lowpass', 20000, .5, out)
    master = gain(level(), ears)
    buses = { ambience: gain(mix.ambience, master), voices: gain(mix.voices, master), effects: gain(mix.effects, master) }
    fx = buses.effects
    duck = gain(1, buses.ambience)
    bed = gain(0, duck)
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    for (const rain of [true, false]) {
      const group = gain(place === (rain ? 'rain' : 'ship') ? BED : 0, bed)
      bed[rain ? 'rain' : 'ship'] = group
      for (const side of [-1, 1]) {
        const samples = renderBed(rain, side)
        const buffer = ctx.createBuffer(1, samples.length, 16000)
        buffer.getChannelData(0).set(samples)
        const loop = node('createBufferSource', { buffer, loop: true })
        // The ship is a dry hull: keep only the low end of the old turbine loop.
        loop.connect(rain ? panner(side * .8, group) : filter('lowpass', 420, .5, panner(side * .6, group)))
        loop.start(0, side < 0 ? .1 : 2.8)
      }
    }
    bed.gain.setValueAtTime(0, ctx.currentTime)
    bed.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.5)
    globalThis.document?.addEventListener('visibilitychange', applyVolume)
  }

  function unlock() {
    if (closed) return Promise.resolve()
    if (!ctx) {
      if (!context && !globalThis.AudioContext && !globalThis.webkitAudioContext) {
        console.warn('Parallax audio requires Web Audio support.')
        return Promise.resolve()
      }
      build()
    }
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
    place = name
    dripping = drips
    if (!ctx) return
    for (const key of ['rain', 'ship']) bed[key].gain.setTargetAtTime(name === key ? BED : 0, ctx.currentTime, .4)
  }

  // Down fast to -18 dB (or lower), hold, back over `release`.
  function dip(floor, hold, release) {
    const t = ctx.currentTime, g = duck.gain
    g.cancelScheduledValues(t)
    g.setTargetAtTime(floor, t, .012)
    g.setValueAtTime(floor, t + hold)
    g.linearRampToValueAtTime(1, t + hold + release)
  }
  function hush(seconds = 2) {
    if (ctx) dip(DUCK / 2, seconds, .8)
  }

  function burst(tier = 'spark') {
    if (!ctx) return
    const [crack, thump, from, to, length] = BURST[tier] || BURST.spark
    const t = ctx.currentTime
    dip(DUCK, .4, .6)
    stopHum()
    // Dry crack: all attack, no ring, no tail.
    noise(t, crack, 'highpass', 1700, .022, fx, { attack: .0004 })
    noise(t, crack * .8, 'bandpass', 3400, .007, fx, { q: 1.2, attack: .0003 })
    noise(t + .002, crack * .5, 'lowpass', 1400, .05)
    tone(t + .004, thump, from, length, fx, { end: to, attack: .004 })
    noise(t + .004, thump * .55, 'lowpass', 190, length * .7, fx, { attack: .004 })
    if (tier === 'big') {
      for (const side of [-.8, .8]) noise(t + .016 + side * .006, .4, 'bandpass', 2100, .05, panner(side, fx))
      noise(t + .02, .22, 'lowpass', 600, .8, fx, { attack: .02, end: 90 })
    }
  }

  function fizzle() {
    if (!ctx) return
    stopHum()
    noise(ctx.currentTime, .12, 'bandpass', 900, .2, fx, { end: 220 })
  }

  function stopHum() {
    charge = 0
    if (!hum) return
    const t = ctx.currentTime
    hum.level.gain.setTargetAtTime(0, t, .02)
    for (const source of hum.sources) source.stop(t + .15)
    hum = null
  }

  function gather(seconds, pan) {
    if (!seconds) return stopHum()
    const t = ctx.currentTime
    if (!hum) {
      const pos = panner(0, fx), level = gain(0, pos)
      const tremble = gain(1, level), low = filter('lowpass', 250, 3, tremble)
      const a = node('createOscillator', { type: 'sawtooth', frequency: 58 }, low)
      const b = node('createOscillator', { type: 'triangle', frequency: 87.4 }, low)
      const lfo = node('createOscillator', { frequency: 11 }), depth = gain(0, tremble.gain)
      lfo.connect(depth)
      for (const source of [a, b, lfo]) source.start(t)
      hum = { level, low, a, b, depth, pos, sources: [a, b, lfo] }
    }
    const full = clamp(seconds / 1.5, 0, 1)
    hum.level.gain.setTargetAtTime(.05 + .16 * full, t, .05)
    hum.a.frequency.setTargetAtTime(58 + 76 * full, t, .05)
    hum.b.frequency.setTargetAtTime(87.4 + 115 * full, t, .05)
    hum.low.frequency.setTargetAtTime(250 + 900 * full, t, .05)
    hum.depth.gain.setTargetAtTime(seconds > 3 ? .35 : 0, t, .2)
    hum.pos.pan.setTargetAtTime(clamp(pan, -.6, .6), t, .08)
    for (const [mark, hz] of [[.8, 1500], [1.5, 2200]]) {
      if (charge < mark && seconds >= mark) {
        noise(t, .3, 'bandpass', hz, .012, fx, { q: 4 })
        tone(t, .1, hz, .035)
      }
    }
    charge = seconds
  }

  function shield(on) {
    if (!ctx || !!on === !!held) return
    const t = ctx.currentTime
    if (!on) {
      held.level.gain.setTargetAtTime(0, t, .05)
      held.source.stop(t + .3)
      held = null
      return
    }
    const level = gain(0, fx)
    level.gain.setTargetAtTime(.11, t, .04)
    const source = node('createBufferSource', { buffer: noiseBuffer, loop: true }, filter('bandpass', 420, 2.5, level))
    source.start(t)
    held = { level, source }
    tone(t, .26, 130, .14, fx, { end: 70 })
  }

  function caught(aimYaw = 0) {
    if (!ctx) return
    const t = ctx.currentTime, to = panner(Math.sin(aimYaw), fx)
    noise(t, .5, 'lowpass', 1500, .05, to)          // palm closing on it
    tone(t, .14, 2310, .09, to)                     // glass
    tone(t + .012, .08, 3730, .06, to)
    tone(t + .02, .32, 98, .55, to, { end: 147, attack: .08 }) // the warmth goes in
  }

  // Panning and distance from the listener; sounds behind you are duller.
  function thump(pos) {
    if (!ctx) return
    const t = ctx.currentTime, to = at(pos)
    tone(t, .9, 78, .2, to, { end: 34, attack: .004 })
    noise(t, .5, 'lowpass', 420, .11, to)
    // water off the coat
    noise(t + .012, .28, 'highpass', 2600, .16, to, { attack: .008 })
  }
  function glint(pos) {
    if (!ctx) return
    const t = ctx.currentTime, to = at(pos)
    tone(t, .16, 5200, .16, to)
    tone(t + .004, .09, 7900, .1, to)
    noise(t, .2, 'bandpass', 6000, .09, to, { q: 8, end: 9000 })
  }
  function bell() {
    if (!ctx) return
    const t = ctx.currentTime
    metal(t, .34, 523, 1.6, fx)
    tone(t + .003, .14, 1046, 1.1)
  }
  // Every sound out of the street for a moment.
  function cut(seconds = .3) {
    if (!ctx) return
    const t = ctx.currentTime, g = master.gain
    g.cancelScheduledValues(t)
    g.setTargetAtTime(0, t, .012)
    g.setTargetAtTime(level(), t + seconds, .006)
  }
  function muffle(seconds = 1) {
    if (!ctx) return
    const t = ctx.currentTime, f = ears.frequency
    f.cancelScheduledValues(t)
    f.setValueAtTime(520, t)
    f.setValueAtTime(520, t + seconds * .5)
    f.exponentialRampToValueAtTime(20000, t + seconds * 1.4)
    tone(t + .05, .05, 3900, seconds, out, { attack: .05 })
  }
  function ting(amount = 0) {
    if (ctx) tone(ctx.currentTime, .16, 440 + 440 * amount, .5, fx, { attack: .01 })
  }
  function wake() {
    if (!ctx) return
    const t = ctx.currentTime
    ;[196, 294, 392].forEach((hz, i) => tone(t + i * .18, .2 / (i + 1), hz, 2.6, fx, { attack: .7 }))
    noise(t, .3, 'lowpass', 300, 1.2, fx, { attack: .5 })
  }

  function at(pos) {
    const dx = (pos?.x ?? ear.x) - ear.x, dz = (pos?.z ?? ear.z) - ear.z
    const d = Math.hypot(dx, dz)
    const sin = Math.sin(ear.yaw), cos = Math.cos(ear.yaw)
    const behind = d > .1 && (-sin * dx - cos * dz) / d < -.2
    const g = gain((behind ? .8 : 1) / (1 + Math.max(0, d - 1.5) * .16), fx)
    const pan = panner(d > .1 ? (cos * dx - sin * dz) / d : 0, g)
    return filter('lowpass', behind ? 1500 : 11000 / (1 + d * .1), .5, pan)
  }

  const boot = (t, to, weight) => {
    tone(t, .5 * weight, 85, .07, to, { end: 48 })
    noise(t, .5 * weight, 'lowpass', 650, .06, to)
    noise(t + .022, .22 * weight, 'bandpass', 2600, .07, to, { q: .8 })
  }
  const STEP = {
    prybar: (t, to) => { boot(t, to, 1); noise(t + .08, .12, 'bandpass', 3900, .12, to, { q: 6 }) },
    visor: (t, to) => { boot(t, to, 1.3); noise(t + .04, .08, 'bandpass', 1100, .05, to, { q: 5 }) },
    thrower: (t, to) => { boot(t, to, .9); tone(t + .07, .07, 2900, .06, to) },
    // Bare wet slap, bright and clear, so it can be found by ear.
    stripped: (t, to) => {
      noise(t, .75, 'bandpass', 1700, .045, to, { q: 1.1 })
      noise(t + .03, .3, 'bandpass', 4200, .09, to, { q: .9 })
      tone(t, .2, 140, .04, to, { end: 80 })
    },
    frightened: (t, to) => boot(t, to, .35),
    snuffer: (t, to) => { boot(t, to, .8); metal(t + .05, .05, 620, .12, to) },
    line: (t, to) => [0, .035, .07].forEach(d => boot(t + d, to, .8)),
    torch: (t, to) => boot(t, to, .9)
  }
  function step(type, pos) {
    if (ctx) (STEP[type] || STEP.prybar)(ctx.currentTime, at(pos))
  }

  // Each plays over `s` seconds and peaks just before the strike.
  const WINDUP = {
    // Steel dragged up off wet stone.
    prybar: (t, to, s) => {
      noise(t, 1.3, 'bandpass', 1300, s * .25, to, { q: 9, attack: s * .75, end: 3800 })
      metal(t + s * .9, .35, 410, .25, to)
    },
    // Mask slammed down, then one long breath behind it.
    visor: (t, to, s) => {
      noise(t, .6, 'bandpass', 900, .04, to, { q: 3 })
      tone(t, .4, 190, .09, to, { end: 120 })
      noise(t + s * .2, 1.4, 'bandpass', 520, s * .2, to, { q: 3, attack: s * .55, end: 700 })
    },
    // Lamp swung on its handle: three whooshes, faster, glass clinking.
    thrower: (t, to, s) => [0, .42, .76].forEach((when, i) => {
      noise(t + s * when, .7 + i * .2, 'bandpass', 380 + i * 160, s * .12, to, { q: 1.6, attack: s * .12 })
      tone(t + s * (when + .12), .12, 2650, .08, to)
      tone(t + s * (when + .12), .07, 4100, .05, to)
    }),
    // Sharp breath in, no tools.
    stripped: (t, to, s) => noise(t, .55, 'highpass', 1100, s * .15, to, { attack: s * .8, end: 3200 }),
    // Two small shaky breaths. Not an attack.
    frightened: (t, to, s) => [0, .45].forEach(when =>
      noise(t + s * when, 1, 'bandpass', 1100, .12, to, { q: 4, attack: .1, end: 1500 })),
    // Iron hood creaking on its pole, then the cap knocking.
    snuffer: (t, to, s) => {
      tone(t, .18, 92, s * .15, to, { end: 250, attack: s * .8, type: 'sawtooth' })
      metal(t + s * .92, .3, 236, .3, to)
    },
    // Three pairs of boots stamp together, tarpaulin snaps.
    line: (t, to, s) => {
      for (const when of [0, .4, .8]) for (const d of [0, .03, .06]) boot(t + s * when + d, to, .9)
      noise(t + s * .9, .4, 'bandpass', 750, .14, to)
    },
    // Switch clack, then the work lamp's filament winding up to glare.
    torch: (t, to, s) => {
      noise(t, .6, 'highpass', 2500, .012, to)
      tone(t, .14, 100, s * .12, to, { end: 200, attack: s * .85, type: 'square' })
      noise(t + s * .85, .5, 'highpass', 2500, .012, to)
    }
  }
  function windup(type, pos, seconds = 1.2) {
    if (ctx) (WINDUP[type] || WINDUP.prybar)(ctx.currentTime, at(pos), seconds)
  }

  function breaks(t, to) {
    noise(t, .7, 'highpass', 3200, .09, to)
    for (let i = 0; i < 6; i++) tone(t + Math.random() * .09, .09, between(2200, 6200), between(.04, .14), to)
  }
  function crew(events) {
    if (!ctx || !events) return
    for (const e of events) {
      const pos = e, who = e.kind, t = ctx.currentTime
      if (e.type === 'sound') {
        const cue = e.name || e.sound
        if (cue === 'windup') windup(who, pos, e.duration)
        else if (cue === 'step') step(who, pos)
        else if (cue === 'throw') noise(t, .9, 'bandpass', 600, .3, at(pos), { q: 1.5, attack: .08, end: 1500 })
        else if (cue === 'break') breaks(t, at(pos))
        else if (cue === 'ring') metal(t, .3, 870, .7, at(pos))   // spark off the welding mask
        else if (cue === 'glance') noise(t, .4, 'bandpass', 1300, .06, at(pos), { q: 2 })
      } else if (e.type === 'hit') {
        // Struck: a close dull blow and your breath going out.
        tone(t, .65, 110, .18, fx, { end: 42 })
        noise(t, .5, 'lowpass', 500, .12)
        noise(t + .09, .2, 'bandpass', 800, .28, fx, { q: 2, attack: .05, end: 500 })
      } else if (e.type === 'lamp-hit' || e.type === 'blocked') {
        // The glass itself is the 'break' sound event.
        tone(t, e.type === 'blocked' ? .3 : .6, 100, .2, fx, { end: 40 })
      } else if (e.type === 'stopped') {
        // Tool hits the wet ground, then the person sits.
        const to = at(pos)
        metal(t + .15, .25, between(330, 520), .35, to)
        metal(t + .34, .1, between(330, 520), .2, to)
        noise(t + .55, .3, 'lowpass', 800, .3, to, { attack: .08 })
      } else if (e.type === 'scared') {
        noise(t, .9, 'bandpass', 1500, .22, at(pos), { q: 3, attack: .06, end: 2600 })
      } else if (e.type === 'lit') {
        tone(t, .2, 196, 1.4, at(pos), { attack: .5 })
        tone(t + .15, .1, 294, 1.3, at(pos), { attack: .5 })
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
    const { left = {}, right = {} } = light
    const lead = (left.charge || 0) > (right.charge || 0) ? left : right
    gather(lead.charge || 0, Math.sin(lead.aim?.yaw || 0))
    shield(left.shield || right.shield)
    if (place === 'ship' && dripping && (dripAt -= dt) <= 0) {
      dripAt = between(.7, 3)
      const to = panner(between(-.9, .9), duck), t = ctx.currentTime
      if (Math.random() < .12) tone(t, .09, between(48, 70), 2.2, to, { end: 40, attack: .9, type: 'sawtooth' })
      else tone(t, .1, between(900, 1600), .07, to, { end: between(1800, 2600) })
    }
  }

  function listen(position, yaw = 0) {
    ear.x = position.x
    ear.z = position.z
    ear.yaw = yaw
  }

  // Syllables shaped like speech, never words. Returns how long it lasts.
  function radio(text, who = 'Iri') {
    const words = String(text || '').split(/\s+/).filter(Boolean)
    if (!ctx || !words.length) return 0
    const t = ctx.currentTime, iri = /iri/i.test(who)
    line?.gain.setTargetAtTime(0, t, .02)
    const own = line = gain(1, buses.voices)
    const mouth = filter('highpass', iri ? 380 : 150, .7, filter('lowpass', iri ? 2600 : 3400, .7, own))
    const seed = [...String(who)].reduce((n, c) => n + c.charCodeAt(0), 0)
    const voice = iri ? 205 : 105 + seed % 130
    let when = t + (iri ? .14 : 0)
    for (const word of words) {
      const syllables = Math.max(1, (word.match(/[aeiouy]+/gi) || []).length)
      for (let i = 0; i < syllables; i++) {
        const long = between(.09, .15), pitch = voice * between(.9, 1.12)
        for (const [lo, hi, amount] of [[380, 850, .5], [1100, 2100, .28]]) {
          tone(when, amount, pitch, long, filter('bandpass', between(lo, hi), 4, mouth),
            { end: pitch * between(.88, 1.06), attack: .022, type: 'sawtooth' })
        }
        when += long
      }
      when += /[.,?!]$/.test(word) ? .24 : .07
    }
    if (iri) {
      noise(t, .28, 'bandpass', 1900, .05, own)            // key up
      const hiss = node('createBufferSource', { buffer: noiseBuffer, loop: true },
        filter('bandpass', 1900, .6, gain(.035, own)))
      hiss.start(t + .04)
      hiss.stop(when + .08)
      noise(when + .06, .25, 'highpass', 1500, .08, own)   // squelch tail
      when += .14
    }
    return when - t
  }

  function dispose() {
    closed = true
    globalThis.document?.removeEventListener('visibilitychange', applyVolume)
    const old = ctx
    ctx = hum = held = line = null
    return old && !context && old.state !== 'closed' ? old.close() : Promise.resolve()
  }

  return {
    unlock, setVolume, setMix, scene, listen, frame, event, burst, shield, catch: caught, fizzle,
    crew, windup, step, radio, hush, dispose, thump, glint, bell, cut, muffle, ting, wake
  }
}
