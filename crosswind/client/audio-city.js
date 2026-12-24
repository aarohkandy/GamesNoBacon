// The city's own sounds: fires, the tram, gulls, horns, steam, thunder, the bar's gramophone and the
// one thing each night is known by. Positions are fixed panners, so nothing is worked out per frame.
const between = (a, b) => a + Math.random() * (b - a)
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

// Usable seconds of each loop; the files carry half a second of wrap-around at both ends.
const LOOP = { city_fire_close: 12, city_fire_far: 12, city_tram_motor: 10, city_tram_idle: 6, city_steam_hiss: 7, gutter: 20 }

// What can be heard of each night's named thing (LANDMARKS.md). at: metres; every: seconds apart.
const MARKS = {
  Monday: [{ loop: 'city_tram_idle', at: [-2.2, 11.8, -37.3], rate: 1.45, gain: 0.75, ref: 7 }],
  Tuesday: [{ sprite: 'creak', at: [-8.2, 11.9, -36.7], every: [5, 11], rate: 0.65, gain: 2.2 },
    { sprite: 'drop_stone', at: [-9.8, 1, -37.5], every: [3, 8], rate: 0.7, gain: 1.4 }],
  Wednesday: [{ sprite: 'creak', at: [-7, 33, -33], every: [5, 10], rate: 0.55, gain: 4 },
    { sprite: 'cloth', at: [-7, 24, -31], every: [3, 7], rate: 0.5, gain: 4 }],
  Friday: [{ sprite: 'creak', at: [5.3, 23, -2.4], every: [6, 12], rate: 0.45, gain: 3.5 },
    { loop: 'gutter', at: [5.3, 2, -2.4], rate: 1.1, gain: 0.5, ref: 5 }],
  Saturday: [{ loop: 'city_steam_hiss', at: [0, 37, 66], rate: 0.65, gain: 1.3, ref: 20 },
    { file: 'city_steam_burst', at: [0, 37, 66], every: [9, 18], rate: 0.8, gain: 1.4, ref: 20 }],
  Sunday: [{ sprite: 'creak', at: [4, 14.9, -32.6], every: [4, 9], rate: 0.75, gain: 2.8 },
    { sprite: 'drop_tin', at: [4, 1, -30], every: [3, 8], rate: 0.65, gain: 1.6 }],
  storm: [{ sprite: 'cloth', at: [-5.3, 9, -6], every: [2, 5], rate: 0.5, gain: 2.2 }],
  // The horn stays under the guns and footsteps: 10 dB down from where it was, half as often.
  cape: [{ file: 'city_horn_ship', at: [-55, 8, -1], every: [90, 180], rate: 0.78, gain: 0.25, open: 0.095, ref: 30 }],
  ridge: [{ sprite: 'creak', at: [-5, 7.7, 6.4], every: [7, 15], rate: 0.5, gain: 2.2 }]
}
// Parachute flares over the Cape (nights/Thursday.js): one pops every nine seconds, in turn.
const FLARES = [[-44, 20, -9], [-32, 26, 4], [-20, 30, 18], [-6, 30, 28], [8, 27, 32]]
const STOVES = [[-7.2, 1.2, -3.2], [28.7, 1.2, -17]]

function thunderBuffer(ctx) {
  const rate = 16000, buffer = ctx.createBuffer(1, Math.ceil(6.2 * rate), rate), data = buffer.getChannelData(0)
  let sub = 0, bass = 0, mid = 0
  for (let i = 0; i < data.length; ++i) {
    const noise = 2 * Math.random() - 1
    sub += 0.011 * (noise - sub)
    bass += 0.043 * (noise - bass)
    mid += 0.175 * (noise - mid)
    const t = i / rate
    const roll = (1 - t / 6.2) ** 2 * (0.85 + 0.18 * Math.sin(t * 8) + 0.19 * Math.sin(t * 3.1))
    const crack = Math.exp(-Math.abs(t - 0.2) * 14) + 0.43 * Math.exp(-Math.abs(t - 0.48) * 17)
    data[i] = Math.tanh((bass - sub) * 5.8 * roll + (mid - bass) * 1.33 * crack) * Math.min(1, i / 800, (data.length - i) / 800)
  }
  return buffer
}

export function createCity({ ctx, bank, space, out, beds, arena, base, hear }) {
  const air = ctx.createGain()
  air.connect(beds)
  const rumble = thunderBuffer(ctx)
  let ready = false, closed = false, wanted = '', lastStrike = -Infinity, rang = -Infinity, flare = 0, spark = 0
  let marks = [], schedule = []
  const forever = []

  function panned(to, gain = 0) {
    const level = ctx.createGain(), position = ctx.createStereoPanner()
    level.gain.value = gain
    level.connect(position).connect(to)
    return { input: level, gain: level.gain, pan: position.pan, level: gain, side: 0 }
  }
  function placed(at, gain, ref = 3, to = air) {
    const level = ctx.createGain(), panner = ctx.createPanner()
    level.gain.value = gain
    panner.panningModel = 'equalpower'
    panner.distanceModel = 'inverse'
    panner.refDistance = ref
    panner.rolloffFactor = 1.1
    panner.positionX.value = at[0]
    panner.positionY.value = at[1]
    panner.positionZ.value = at[2]
    level.connect(panner).connect(to)
    return { input: level, end: panner }
  }
  function loop(name, to, rate = 1) {
    const buffer = bank.get(name)
    if (!buffer) return null
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.loopStart = 0.5
    source.loopEnd = 0.5 + (LOOP[name] ?? buffer.duration - 1)
    source.playbackRate.value = rate
    source.connect(to)
    source.start(ctx.currentTime, 0.5 + Math.random() * (source.loopEnd - 0.6))
    return source
  }

  // Loops that follow something that moves: the nearest fire and the tram.
  let fireNear, fireFar, motor, idle, motorSource, moving = false
  const every = (lo, hi, run) => ({ lo, hi, run, next: 0 })

  function ambient() {
    const list = []
    if (arena === 'cape') {
      list.push(every(9, 22, () => hear(bank.get('city_gulls'), air, between(0.08, 0.2), {
        offset: Math.floor(Math.random() * 6) * 1.6, length: 1.55, rate: between(0.92, 1.08), pan: between(-0.9, 0.9)
      })))
      list.push(every(50, 100, () => hear(bank.get('city_horn_tug'), air, 0.09, { pan: between(-0.8, 0.8), lp: 2200 })))
    }
    if (arena !== 'ridge') list.push(every(70, 140, () => hear(bank.get('city_horn_far'), air, 0.1, { pan: between(-0.7, 0.7) })))
    if (arena === 'storm') {
      list.push(every(45, 90, () => hear(bank.get('city_tram_bell_street'), air, 0.09, { pan: between(-0.8, 0.8), lp: 2600 })))
      // The overhead wires ticking and singing as they move.
      list.push(every(11, 28, () => hear(bank.pick('metal'), air, 0.035, { rate: between(0.26, 0.36), pan: between(-0.6, 0.6), lp: 2400, length: 1.1 })))
    }
    if (arena === 'ridge') list.push(every(20, 45, () => hear(bank.get('city_steam_burst'), air, 0.12, { rate: between(0.6, 0.8), pan: between(-0.8, 0.8), lp: 2600 })))
    return list
  }

  function night(key) {
    wanted = key
    if (!ready || closed) return
    for (const mark of marks) {
      mark.source?.stop()
      mark.node.input.disconnect()
      mark.node.end.disconnect()
    }
    marks = []
    schedule = ambient()
    if (key === 'Thursday') {
      schedule.push(every(9, 9, () => {
        const at = FLARES[flare++ % FLARES.length]
        flarePop(at)
      }))
    }
    for (const mark of MARKS[key === 'quick' ? arena : key] ?? []) {
      if (mark.sprite) {
        schedule.push(every(...mark.every, () => space.play(mark.sprite, { at: mark.at, gain: mark.gain, rate: mark.rate })))
        continue
      }
      const node = placed(mark.at, mark.gain, mark.ref)
      const entry = { node, source: mark.loop ? loop(mark.loop, node.input, mark.rate) : null }
      marks.push(entry)
      if (mark.file) schedule.push(every(...mark.every, () => hear(bank.get(mark.file), node.input, 1, { rate: mark.rate * between(0.95, 1.05) })))
    }
  }

  // A pop up there, then the hiss of it burning on its way down.
  let flareNode = null
  function flarePop(at) {
    flareNode ??= FLARES.map(spot => placed(spot, 1, 16))
    const node = flareNode[FLARES.indexOf(at)]
    hear(bank.get('city_steam_burst'), node.input, 0.8, { rate: 1.75, length: 0.35 })
    hear(bank.get('city_steam_hiss'), node.input, 0.55, { rate: 1.35, delay: 0.18, length: 4.5 })
  }

  async function start() {
    await Promise.all([
      bank.extra('gutter', new URL('gutter.m4a', base)),
      arena === 'storm' ? bank.extra('gramophone', new URL('/score/record_bar_gramophone.m4a', base)) : null,
      arena === 'storm' ? bank.extra('broadcast', new URL('/score/record_sunday_broadcast.m4a', base)) : null
    ])
    if (closed) return
    if (arena === 'storm') {
      fireNear = panned(air)
      fireFar = panned(air)
      motor = panned(air)
      idle = panned(air)
      for (const [name, to] of [['city_fire_close', fireNear], ['city_fire_far', fireFar], ['city_tram_idle', idle]]) {
        forever.push(loop(name, to.input))
      }
      motorSource = loop('city_tram_motor', motor.input)
      forever.push(motorSource)
      // A gramophone in the bar, heard through the set's own narrow voice.
      const record = bank.get('gramophone')
      if (record) {
        const node = placed([-19.5, 1.1, 22.5], 0.3, 2), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter()
        low.type = 'lowpass'
        low.frequency.value = 3200
        high.type = 'highpass'
        high.frequency.value = 280
        low.connect(high).connect(node.input)
        forever.push(loop('gramophone', low))
      }
    }
    if (arena === 'ridge') {
      for (const at of STOVES) forever.push(loop('city_steam_hiss', placed(at, 0.16, 1.6).input, 0.8))
    }
    ready = true
    night(wanted || 'quick')
  }

  function set(voice, level, side) {
    const now = ctx.currentTime
    if (Math.abs(level - voice.level) > 0.012 || (!level && voice.level)) {
      voice.level = level
      voice.gain.setTargetAtTime(level, now, 0.14)
    }
    if (level && Math.abs(side - voice.side) > 0.03) {
      voice.side = side
      voice.pan.setTargetAtTime(side, now, 0.08)
    }
  }

  /** Once, for the opening shot: whatever tonight's landmark does, heard now. A looping one already is. */
  function opening(key) {
    for (const mark of MARKS[key === 'quick' || !key ? arena : key] ?? []) {
      if (mark.sprite) space.play(mark.sprite, { at: mark.at, gain: mark.gain * 1.6, rate: mark.rate, delay: between(0.1, 0.5) })
      else if (mark.file) hear(bank.get(mark.file), air, mark.open ?? 0.3, { rate: mark.rate, delay: 0.2 })
    }
  }

  // Sunday won: the station is heard out, through a set's narrow voice. Ends when the match is left.
  let set_ = null
  function broadcast(delay) {
    const record = bank.get('broadcast')
    if (!record || set_) return
    const level = ctx.createGain(), low = ctx.createBiquadFilter(), source = ctx.createBufferSource()
    low.type = 'lowpass'
    low.frequency.value = 3400
    level.gain.value = 0.3
    source.buffer = record
    source.connect(low).connect(level).connect(beds)
    source.start(ctx.currentTime + delay)
    set_ = { source, level }
  }
  function silence() {
    if (!set_) return
    set_.level.gain.setTargetAtTime(0, ctx.currentTime, 0.3)
    set_.source.stop(ctx.currentTime + 1.5)
    set_ = null
  }

  function ring(pan = 0) {
    const now = ctx.currentTime
    if (now - rang < 1.5) return
    rang = now
    hear(bank.get('city_tram_bell'), out, 0.45, { pan: pan * 0.8 })
  }

  function update(state, now) {
    if (!ready) return
    for (let i = 0; i < schedule.length; i++) {
      const item = schedule[i]
      if (now < item.next) continue
      if (item.next) item.run()
      item.next = now + between(item.lo, item.hi)
    }
    if (fireNear) {
      const distance = Math.max(0, state.fireDist ?? Infinity), side = clamp(state.firePan ?? 0, -0.87, 0.87)
      const near = clamp(1 - distance / 13, 0, 1)
      set(fireNear, 1.5 * near * near, side)
      set(fireFar, 0.5 * clamp(1 - distance / 40, 0, 1), side * 0.6)
      // A strike has two light pulses; one roll of thunder follows the first.
      if (state.flash > 0.08 && now - lastStrike > 8) {
        lastStrike = now
        const event = Math.round(state.weatherTime ?? now)
        hear(rumble, air, 0.55, { delay: 2.55 + 0.74 * Math.sin(event * 0.63), pan: 0.38 * Math.sin(event), rate: between(0.84, 1.08) })
      }
      const tram = state.tram, running = !!tram?.moving && state.phase === 'live'
      if (running && !moving && tram.transition < 0.12) ring(state.tramPan)
      if (!running && moving && tram && tram.transition >= 0.95) {
        hear(bank.get('city_steam_burst'), out, 0.25 / (1 + (state.tramDist ?? 0) * 0.08), { rate: 1.2, pan: clamp(state.tramPan ?? 0, -0.9, 0.9) })
      }
      moving = running
      const reach = tram ? 1 / (1 + Math.max(0, state.tramDist ?? 0) * 0.09) : 0
      const direction = clamp(state.tramPan ?? 0, -0.9, 0.9)
      const speed = running ? 4 * clamp(tram.transition, 0, 1) * (1 - clamp(tram.transition, 0, 1)) : 0
      set(motor, running ? (0.7 + speed) * reach : 0, direction)
      set(idle, tram && !running ? 0.35 * reach : 0, direction)
      if (running && motorSource) motorSource.playbackRate.setTargetAtTime(0.75 + speed * 0.5, now, 0.08)
      // The trolley pole spitting on the wire.
      if (running && now >= spark) {
        spark = now + between(0.5, 1.8)
        hear(bank.pick('crack'), out, 0.3 * reach, { rate: between(1.5, 1.9), pan: direction, length: 0.07 })
      }
    }
  }

  function hush(on) {
    air.gain.setTargetAtTime(on ? 0.5 : 1, ctx.currentTime, on ? 0.12 : 0.6)
  }

  function dispose() {
    closed = true
    silence()
    for (const source of forever) source?.stop()
    for (const mark of marks) mark.source?.stop()
  }

  return { start, night, update, ring, hush, broadcast, silence, opening, dispose }
}
