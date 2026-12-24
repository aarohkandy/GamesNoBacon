// Places, bodies and music for the story: kit/space.js and kit/score.js beside sound.js.
// main.js wraps its createSound() in wrap() and calls update() once a frame. The files are in public/audio/.
import { visible } from '../shared/physics.js'
import { createSpace } from './kit/space.js'
import { createScore } from './kit/score.js'
import { emergency } from './night.js'

const MUSIC = .6
const TITLE = 6.8 // the title song alone carries the title: about -24 dBFS at the default volume
const UNDER = .28 // the music while someone speaks: about 11 dB down
const QUIET = 6 // seconds without music after a lamp takes
const POWER = { spark: .25, lance: .6, full: 1 }
// South Quay and Orchid Row have `rain`; every other pair of places has its own kind of piece.
const DISTRICT = { 'needle-lane': 'works', 'north-quay': 'works', concourse: 'ward', 'relay-club': 'ward', turbine: 'aphelion', 'flight-deck': 'sleep', 'port-meridian': 'port' }
const CLOSE = 9 // metres: from here the fight layer joins
const SURFACE = { stripped: 'water', visor: 'boot', line: 'boot' } // the bare wet slap is found by ear
// What a place sounds like when the music pauses: recordings only, about -43 dBFS together, rain only where it rains.
// HEARD is one sound at a time, far or near: [sprite, seconds apart at least, at most, how]. `lamp` is the great lamp.
const STREET = { rain_open: .045, gutter: .022 }
const BEDS = {
  'needle-lane': { furnace: .07, wind_gust: .09, wind_howl: .13 },
  concourse: { wind_howl: .26, water_lap: .17 },
  turbine: { furnace: .08, motor: .025, wind_howl: .13 },
  'port-meridian': { water_lap: .27, water_hull: .12, wind_howl: .16 },
  lamp: { water_lap: .14 }
}
const HEARD = {
  'needle-lane': [['flags', 7, 15, { gain: .4, distance: 6 }]],
  turbine: [['steam', 8, 17, { gain: .35, distance: 10 }], ['shudder', 16, 30, { gain: .3, distance: 10 }]],
  'port-meridian': [['creak', 4, 9, { gain: .8, distance: 5, rate: .85 }], // the mooring ropes
    ['foghorn', 18, 30, { gain: 1.1, distance: 45 }], ['wave', 11, 20, { gain: .5, distance: 20 }]]
}
const BED_NAMES = new Set([STREET, ...Object.values(BEDS)].flatMap(Object.keys))
const warn = error => console.warn('Parallax music or ambience unavailable.', error)
const between = (a, b) => a + Math.random() * (b - a)

export function createSoundscape() {
  let ctx, mix, score, base = null, space = null, ship = false, volume = .8, setting = .8, stem = 'title'
  let people = new WeakMap(), fought = 0, threatened = 0, charging = false, gaveAt = 0, given = false, music = null
  const sliders = { ambience: 1, music: 1, voices: 1, effects: 1 }
  let hull = null, dripIn = 0, groanIn = 8 // the ship's own water and steel
  let placed = null, far = null, due = [] // the place whose beds are on, its own stray sounds, and when each is next
  let speech = null, pause = null, under = null, banding = false, spokenUntil = 0, quietFrom = 0 // the ways the music gets out of the way

  const level = () => document.hidden ? 0 : volume
  const musicLevel = () => MUSIC * sliders.music * (stem === 'title' ? TITLE : 1)
  function play(name) {
    if (name !== stem) {
      stem = name
      music?.gain.setTargetAtTime(musicLevel(), ctx.currentTime, .15) // and quickly down when the night starts
    }
    score?.set(name).catch(warn)
  }
  function open() {
    if (ctx) return true
    const Context = globalThis.AudioContext
    if (!Context) return false
    ctx = new Context()
    mix = ctx.createGain()
    mix.gain.value = level()
    mix.connect(ctx.destination)
    music = ctx.createGain()
    music.gain.value = musicLevel()
    speech = ctx.createGain()
    pause = ctx.createGain()
    under = ctx.createGain()
    music.connect(speech).connect(pause).connect(under).connect(mix)
    score = createScore(ctx, new URL('/audio/score/parallax/', location.href), music)
    return true
  }
  // Browsers only let sound start from a click or a key.
  function wake() {
    if (document.hidden || !open()) return
    ctx.resume().catch(warn)
    base?.unlock().catch(warn)
    play(stem)
  }
  addEventListener('pointerdown', wake, true)
  addEventListener('keydown', wake, true)
  document.addEventListener('visibilitychange', () => {
    if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(warn)
  })

  // The story mutes through wrap() while paused; leaving goes back to the player's own setting.
  function setVolume(value) {
    if (!Number.isFinite(value)) return
    volume = Math.max(0, Math.min(1, value))
    mix?.gain.setTargetAtTime(level(), ctx.currentTime, .015)
  }

  // Down quickly under a spoken line, and back slowly once nobody is speaking.
  function speak(seconds) {
    if (!speech || !(seconds > 0)) return
    const t = ctx.currentTime
    spokenUntil = Math.max(spokenUntil, t + seconds)
    speech.gain.cancelScheduledValues(t)
    speech.gain.setTargetAtTime(UNDER, t, .09)
    speech.gain.setTargetAtTime(1, spokenUntil, .9)
  }
  // Silence, then the music comes back: after `seconds`, over about four more.
  function rest(seconds, away = .25, back = 1.6) {
    if (!pause) return
    const t = ctx.currentTime
    pause.gain.cancelScheduledValues(t)
    if (seconds > 0) pause.gain.setTargetAtTime(0, t, away)
    pause.gain.setTargetAtTime(1, t + seconds, back)
    quietFrom = seconds > 0 ? t : 0
  }

  // The settings sliders. 100% is the designed mix, and space.js keeps its ambience at .7 of that.
  function levels() {
    music?.gain.setTargetAtTime(musicLevel(), ctx.currentTime, .05)
    space?.level('ambience', .7 * sliders.ambience)
    space?.level('effects', sliders.effects)
    for (const bus of [hull, far]) bus?.gain.setTargetAtTime(.7 * sliders.ambience, ctx.currentTime, .05)
  }
  function setMix(next) {
    for (const key in sliders) if (Number.isFinite(next?.[key])) sliders[key] = Math.max(0, Math.min(1, next[key]))
    levels()
    base?.setMix?.(sliders)
  }

  function clear() {
    space?.dispose()
    hull?.disconnect() // cuts a groan still ringing
    far?.disconnect()
    space = hull = far = placed = null
    groanIn = 8
    people = new WeakMap()
    fought = threatened = 0
    charging = given = false
    spokenUntil = 0
    rest(0, 0, .05)
    score?.fizzle()
    score?.layer('walk')
    setVolume(setting)
  }
  function enter(name) {
    if (!open()) return
    ship = name === 'ship'
    space ??= createSpace(ctx, mix, {
      base: new URL('/audio/space/', location.href),
      walls: (from, to) => visible(from[0], from[2], to[0], to[2], from[1], 1.2) ? 0 : 1
    })
    if (ship && !hull) (hull = ctx.createGain()).connect(mix)
    if (!far) (far = ctx.createGain()).connect(mix)
    placed = null // update() sets this place's beds
    levels()
    // The ship keeps sound.js's dry hull; the street gets the rain bed in place of sound.js's.
    if (ship) space.room('open')
    else space.scene('blackout')
    space.load('blackout').catch(warn)
  }

  function react(event) {
    if (!space) return
    if (event.type === 'burst') {
      charging = false
      space.duck(-18, .4, .6)
      // Both fists drop the band out; one plays the next note of the tune on the beat.
      ;(event.tier === 'big' ? score.big() : score.burst(POWER[event.tier] ?? .25)).catch(warn)
    } else if (event.type === 'fizzle') {
      charging = false
      score.fizzle()
    } else if (event.type === 'give') {
      // 'give' arrives every frame of one slow open: one note for the lot.
      const now = performance.now()
      if (now - gaveAt > 500) given = false
      gaveAt = now
      if (!given && event.open >= .25) {
        given = true
        score.give().catch(warn)
      }
    }
  }

  // Water falls through the pool of the work lamp nearest the player (night.js draws it there), and
  // now and then the hull groans, low and off to one side. A ship's creak, slowed and darkened.
  function aboard(camera, dt) {
    const e = camera.matrixWorld.elements
    const off = lamp => Math.hypot(lamp[0] - e[12], lamp[2] - e[14])
    if ((dripIn -= dt) <= 0) {
      dripIn = between(.7, 3)
      const [x, , z] = emergency.reduce((a, b) => off(b) < off(a) ? b : a)
      space.play('drip', { at: [x + between(-1.2, 1.2), .1, z + between(-1.2, 1.2)], gain: .4, dest: hull, reverb: 0 }).catch(warn)
    }
    if ((groanIn -= dt) <= 0) {
      groanIn = between(14, 32)
      const side = Math.random() < .5 ? -7 : 7
      space.play('creak', { at: [e[12] + e[0] * side, 0, e[14] + e[2] * side], wall: 0, rate: between(.5, .65), lp: 900, dest: hull, reverb: 0 }).catch(warn)
    }
  }

  function surround(id, dt) {
    if (id !== placed) {
      placed = id
      const beds = BEDS[id] ?? (ship ? {} : STREET)
      for (const name of BED_NAMES) space.bed(name, beds[name] ?? 0).catch(warn)
      due = (HEARD[id] ?? []).map(([, least]) => between(2, least))
    }
    for (const [i, [name, least, most, how]] of (HEARD[id] ?? []).entries()) {
      if ((due[i] -= dt) > 0) continue
      due[i] = between(least, most)
      space.play(name, { ...how, pan: between(-.6, .6), dest: far, reverb: 0 }).catch(warn)
    }
  }

  function update(camera, dt, crew, state, light) {
    if (!space) return
    space.listener(camera)
    if (ship) aboard(camera, dt)
    surround(state.phase.startsWith('lamp') ? 'lamp' : state.id, dt)
    for (const m of crew.members?.() || []) {
      let body = people.get(m)
      if (!body) people.set(m, body = space.person({ surface: ship ? 'metal' : SURFACE[m.look] ?? 'stone', wet: ship ? 0 : .4 }))
      body.update([m.x, 0, m.z], dt)
    }
    const up = crew.alive()
    const [x, z] = [camera.matrixWorld.elements[12], camera.matrixWorld.elements[14]]
    const close = (crew.members?.() || []).some(m => m.kind !== 'frightened' && m.state !== 'stopped' &&
      (m.state === 'windup' || m.state === 'recover' || Math.hypot(m.x - x, m.z - z) < CLOSE))
    // Held a few seconds, so the gap between two waves does not swap the layers twice.
    fought = close ? 4 : fought - dt
    const standing = Array.isArray(up) ? up.length : Number(up) || 0
    threatened = standing ? 4 : threatened - dt
    // Trouble does not wait for the quiet after a lamp: the music comes back for it.
    if (quietFrom && standing && ctx.currentTime - quietFrom > 2) rest(0, 0, .4)
    play(state.phase.startsWith('lamp') ? 'ending' : DISTRICT[state.id] ?? 'rain')
    score.layer(fought > 0 ? 'fight' : threatened > 0 ? 'danger' : 'walk')
    const gathering = Math.max(light?.left?.charge || 0, light?.right?.charge || 0) > 0
    if (gathering === charging) return
    charging = gathering
    if (gathering) score.charge().catch(warn)
    else score.fizzle()
  }

  function wrap(sound) {
    base = sound
    sound.setMix?.(sliders)
    return {
      ...sound,
      unlock() {
        wake()
        return sound.unlock()
      },
      setVolume(value) {
        sound.setVolume(value)
        setVolume(value)
      },
      scene(name) {
        if (name === 'off') {
          clear()
          play('title')
        } else enter(name)
        sound.scene(space && name === 'rain' ? 'off' : name, !hull)
      },
      // A subtitle came up. One with a name is spoken aloud; one without is only read.
      radio(text, who) {
        const seconds = sound.radio(text, who)
        if (who !== '') speak(Math.max(seconds || 0, 1 + .3 * String(text || '').split(/\s+/).length))
        return seconds
      },
      // For voice.js's `duck`, which knows exactly how long a take is.
      hush(seconds = 2) {
        sound.hush(seconds)
        speak(seconds)
      },
      // A place's lamp takes: the match and the gas are heard alone.
      wake() {
        sound.wake()
        rest(QUIET)
      },
      event(event) {
        sound.event(event)
        react(event)
      },
      // The half beat before both fists: the street and the tune hold their breath too.
      cut(seconds = .3) {
        sound.cut(seconds)
        if (!ctx) return
        const t = ctx.currentTime
        mix.gain.cancelScheduledValues(t)
        mix.gain.setTargetAtTime(0, t, .012)
        mix.gain.setTargetAtTime(level(), t + seconds, .006)
      },
      // At the great lamp the hands only play their notes.
      note: react,
      // The Relay Club band (plays/band.js) plays on this clock, under the volume slider; the score steps back for it.
      band: () => ctx ? { ctx, out: mix, duck: on => { banding = on; under.gain.setTargetAtTime(on ? .05 : 1, ctx.currentTime, .5) } } : null,
      // (and a held hand is conducting then, not gathering: no flame hiss over the tune)
      frame(light, dt) { sound.frame(banding ? { left: {}, right: {} } : light, dt) },
      // That burst stopped nobody: a dull thud, and the tune waits.
      miss() { if (space) score.miss().catch(warn) },
      // person() walks everyone, so sound.js's own footfall would double it.
      crew(events) { sound.crew(space ? events?.filter(e => !(e.type === 'sound' && e.name === 'step')) : events) }
    }
  }

  return {
    wrap, update, setMix,
    setVolume(value) {
      if (Number.isFinite(value)) setting = value
      setVolume(value)
    },
    title() { if (!space) play('title') },
    stop() {
      clear()
      play(null)
    }
  }
}
