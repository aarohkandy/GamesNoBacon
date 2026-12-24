// What the player hears, from recordings (public/sound, public/score): guns, bodies, impacts, the city and
// the music. Everything is fetched, decoded and built behind the loading screen; the first click only
// wakes the context. Order of loudness: threat to you, your own hit and kill, enemy footsteps, far guns,
// the place, music.
//
//   master ── ceiling ── speakers
//     ├ self    (the blow that lands on you, your hit and kill marks: never muffled)
//     └ dulled  (closes as you die)
//         ├ world  (guns, bodies, impacts, footsteps and place beds through space.js, the city)
//         ├ beds ── music, ambience      (step back for enemy feet and voices)
//         └ voice                        (client/voice.js)
import { GEAR } from '../shared/gear.js'
import { rooms } from '../shared/storm.js'
import { boxes as ridgeBoxes } from '../shared/ridge.js'
import { createBank, SOUND_FILES, GUN_FILES } from './audio-bank.js'
import { createSpeech } from './voice.js'
import { createCity } from './audio-city.js'
import { night } from './nights.js'
import { createSpace } from './space/space.js'
import { createShotSound } from './shot-sound.js'
import { hitSurface } from './shot-surface.js'
import { createScore } from './score/score.js'
import { createBoySound, BOY_SOUNDS } from './boy-sound.js'

/** The mixer's way in for radar.js: a short look-there from the round's event. */
export const eventCue = { play: null }

/** What a call may say about where and how; every field has a sensible absence.
 * @typedef {{pan?:number, distance?:number, gun?:string, head?:boolean, walk?:boolean, duration?:number, surface?:string, foot?:number, site?:string, at?:number[], to?:number[], hit?:boolean, wall?:number, match?:boolean, strength?:number, kill?:boolean, urgent?:boolean, id?:string, lit?:boolean, kind?:string, delay?:number, attack?:number, won?:boolean, night?:string, seconds?:number, line?:any, side?:string, name?:string, any?:boolean, text?:string, cut?:boolean, settled?:boolean, file?:string, shout?:boolean, shells?:boolean, again?:boolean, speed?:number, fresh?:(text:string)=>boolean}} Cue */
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const between = (a, b) => a + Math.random() * (b - a)
const level = db => 10 ** (db / 20)

// Gains by gun: your own, another's up close, the distant recording, the tail.
const GUNS = {
  pulse: { own: 0.55, near: 0.7, far: 0.55, tail: 0.95 },
  gust: { own: 0.72, near: 0.72, far: 0.4, tail: 1.1 },
  vector: { own: 0.68, near: 0.85, far: 0.55, tail: 1.3 },
  prism: { own: 0.55, near: 0.72, far: 0.55, tail: 1.2 },
  coach: { own: 0.68, near: 0.85, far: 0.52, tail: 1.15 }
}
// The action you hear after your own shot: file, when, how loud.
const ACTION = {
  pulse: ['gun_pistol_slide', 0.045, 0.3],
  gust: ['gun_thompson_dry', 0.034, 0.5],
  vector: ['gun_carbine_bolt', 0.042, 0.35],
  prism: ['gun_mosin_cycle', 0.27, 0.75]
}
// Fractions of the reload at which the hands reach each piece.
const RELOAD = {
  pulse: [['magout', 0.2], ['magin', 0.62], ['slideback', 0.78], ['slide', 0.86]],
  gust: [['magout', 0.18], ['magin', 0.62], ['bolt', 0.83]],
  vector: [['magout', 0.2], ['magin', 0.62], ['rack', 0.82]],
  prism: [['boltup', 0.02], ['boltback', 0.09], ['round_1', 0.32], ['round_2', 0.47], ['round_1', 0.61],
    ['boltforward', 0.78], ['boltdown', 0.87]],
  coach: [['open', 0.05], ['shell_1', 0.36], ['shell_2', 0.55], ['shut', 0.8]]
}
// Music against the rest, by what is going on. Live layers stay under the place, footsteps come first.
const MUSIC = { menu: 0.5, buy: 0.15, quiet: 0.035, contact: 0.08, last: 0.05, after: 0.32 }
// Nights with a song of their own (client/score/night-songs.py): one loop each, as loud as the contact stems,
// so the quieter moments are the same loop turned down. The other nights and quick matches play the map's.
export const SONG = { Tuesday: 'night_tuesday', Wednesday: 'night_wednesday', Sunday: 'night_sunday' }
const SONG_LEVEL = { buy: 0.4, quiet: 0.4, contact: 1, last: 0.56 }
// Wind on top of the place's own, on the nights that have it.
const WIND = { Wednesday: 0.09, Thursday: 0.08, Sunday: 0.06 }
const STILL = { storm: 0, cape: 0.04, ridge: 0.1 }
const UNDER_FOOT = { puddle: 'water', wood: 'wood', metal: 'metal', snow: 'snow' }
const decks = ridgeBoxes.filter(b => b.kind === 'canopy' && b.y > 3)

function lowPass(ctx, hz) {
  const filter = ctx.createBiquadFilter()
  // Bluetooth headset modes can change the output rate to 16 kHz or lower.
  filter.frequency.value = Math.min(hz, ctx.sampleRate * 0.45)
  return filter
}

// Last thing before the speakers: untouched below -6 dBFS, bent smoothly above, never past -3.
function ceiling(ctx) {
  const shaper = ctx.createWaveShaper()
  shaper.curve = Float32Array.from({ length: 2049 }, (_, i) => {
    const x = i / 1024 - 1, a = Math.abs(x)
    return a <= 0.5 ? x : Math.sign(x) * (0.5 + 0.208 * Math.tanh((a - 0.5) / 0.208))
  })
  return shaper
}

// A small room's answer, for shots fired while you stand in one.
function roomImpulse(ctx) {
  const rate = ctx.sampleRate, buffer = ctx.createBuffer(2, Math.ceil(rate * 0.5), rate)
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c)
    let low = 0
    for (let i = Math.floor(rate * 0.006); i < data.length; i++) {
      low += 0.45 * (Math.random() * 2 - 1 - low)
      data[i] = low * Math.exp(-i / rate * 13)
    }
    for (const [at, gain] of [[0.009, 0.6], [0.017, -0.45], [0.028, 0.3], [0.041, -0.2]]) {
      data[Math.floor((at + c * 0.0021) * rate)] += gain
    }
  }
  return buffer
}

export function createAudio(arena = 'cape') {
  let gunfire
  let ctx, master, dulled, dulledGain, self, world, beds, musicOut, voiceBus, roomSend, echo
  let space, score, bank, city, speech, port, boy
  let volume = 0.8, music = 1, voiceLevel = 1
  let musicTarget = MUSIC.menu, stem = '', endingUntil = 0, finale = false
  let travel = 0, side = 1, heard = -Infinity, dull = 0, closed = false, indoors = false, round = '', breath = null, breathe = 0
  /** @type {any} */
  let sceneMusic
  let scene = [], morningOn = false
  let rain = -1, key = '', duckedUntil = 0
  let loaded = Promise.resolve()
  const voices = new Set()
  const reloadSounds = new Set()
  const tails = new Map()
  let ownShot = null
  // Where the listener is. One object and one matrix for the life of the page: update() runs every frame.
  const ear = { x: 0, y: 0, z: 0, yaw: 0, set: false, surface: 'stone' }
  const head = { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1.6, 0, 1] } }
  const prefix = arena === 'storm' ? '' : arena + '-'
  const STEMS = { menu: 'menu', buy: prefix + 'quiet', quiet: prefix + 'quiet', contact: prefix + 'contact', last: prefix + 'last' }

  function unlock() {
    if (closed) return Promise.resolve()
    if (!ctx) build()
    return ctx ? ctx.resume() : Promise.resolve()
  }

  // Opening the device and making the room's echoes takes 126 ms on an M3, a frozen frame on the first
  // click. Done behind the loading screen instead: the context waits, suspended, and the click resumes it.
  function build() {
    if (ctx || closed) return
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Context) {
      console.warn('Crosswind audio requires Web Audio support.')
      return
    }
    ctx = new Context({ latencyHint: 'interactive' })
    const gain = (value, to) => {
      const node = ctx.createGain()
      node.gain.value = value
      if (to) node.connect(to)
      return node
    }
    master = gain(volume)
    if (ctx.createWaveShaper) master.connect(ceiling(ctx)).connect(ctx.destination)
    else master.connect(ctx.destination)
    self = gain(1, master)
    dulledGain = gain(1, master)
    dulled = lowPass(ctx, 20000)
    dulled.connect(dulledGain)
    world = gain(1, dulled)
    // Two gates for the hush round the boy's cable (boy-sound.js): the city's air, and the music in it.
    const airGate = gain(1, dulled), musicGate = gain(1)
    beds = gain(1, airGate)
    musicGate.connect(beds)
    voiceBus = gain(voiceLevel, dulled)
    musicOut = gain(musicTarget * music, musicGate)
    if (ctx.createConvolver) {
      const verb = ctx.createConvolver()
      verb.buffer = roomImpulse(ctx)
      roomSend = gain(1, verb)
      verb.connect(gain(0.55, world))
    }
    // The crack, the walls that stand round you, the tail down the street (shot-sound.js).
    if (ctx.createBuffer) {
      gunfire = createShotSound(ctx, { out: world, self, arena })
      echo = gunfire.walls
    }
    const page = globalThis.location
    if (ctx.createConvolver && ctx.decodeAudioData && page) {
      const base = new URL('/sound/', page.href)
      space = createSpace(ctx, world, { base })
      space.scene(arena === 'storm' ? 'blackwater' : arena)
      bank = createBank(ctx, base)
      score = createScore(ctx, new URL('/score/', page.href), musicOut)
      city = createCity({ ctx, bank, space, out: world, beds, arena, base, hear })
      speech = createSpeech({ ctx, out: voiceBus, base: page.href, place: (at, wall) => voice().place(at, wall), duck: s => makeRoom(s, 0.55) })
      loaded = Promise.all([
        space.load(),
        speech.load(),
        bank.load([...SOUND_FILES, ...BOY_SOUNDS]).then(() => city.start()),
        score.load([...new Set([...Object.values(STEMS), 'won', 'lost', 'matchwon', 'matchlost'])])
      ]).then(() => {}, err => console.warn('Some sounds could not be loaded.', err))
      boy = createBoySound({ ctx, bank, hear, out: world, music: musicGate.gain, air: airGate.gain, speech })
    }
  }

  // One recording, once. Returns what is needed to fade it, or nothing if it is not there.
  function hear(buffer, to, amount, { rate = 1, delay = 0, pan = 0, sweep = 0, lp = 0, length = 0, offset = 0, attack = 0 } = {}) {
    // Under load the least important go first; what concerns you is always heard.
    if (!buffer || !to || (voices.size >= 110 && to !== self)) return null
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = rate
    const gain = ctx.createGain()
    gain.gain.value = amount
    let end = source
    if (lp && lp < 15000) end = end.connect(lowPass(ctx, lp))
    end = end.connect(gain)
    const start = ctx.currentTime + delay
    if (pan || sweep) {
      const position = ctx.createStereoPanner()
      if (sweep) {
        position.pan.setValueAtTime(clamp(-sweep, -1, 1), start)
        position.pan.linearRampToValueAtTime(clamp(sweep, -1, 1), start + 0.11)
      } else position.pan.value = clamp(pan, -1, 1)
      end = end.connect(position)
    }
    end.connect(to)
    const voice = { source, gain, out: end }
    voices.add(voice)
    source.onended = () => {
      source.disconnect()
      end.disconnect()
      voices.delete(voice)
      reloadSounds.delete(voice)
    }
    if (offset || length) source.start(start, offset)
    else source.start(start)
    if (attack) {
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(amount, start + attack)
    }
    if (length) {
      // Cut short, with a fade so that the cut does not click.
      gain.gain.setValueAtTime(amount, start + length * 0.6)
      gain.gain.linearRampToValueAtTime(0, start + length)
      source.stop(start + length)
    }
    return voice
  }
  const take = group => bank?.pick(group)
  const file = name => bank?.get(name)

  function fade(voice, to, time) {
    if (voice) voice.gain.gain.setTargetAtTime(to, ctx.currentTime, time)
  }

  // Ambience and music step back so that a man's feet or a voice are not lost in them.
  function makeRoom(seconds = 0.7, amount = 0.45) {
    const now = ctx.currentTime
    if (now + seconds < duckedUntil) return
    duckedUntil = now + seconds
    const g = beds.gain
    g.cancelScheduledValues?.(now)
    g.setTargetAtTime(amount, now, 0.03)
    g.setTargetAtTime(1, now + seconds, 0.3)
  }

  const underRoof = () => arena === 'storm' ? rooms.some(r => Math.abs(ear.x - r.x) < r.w / 2 && Math.abs(ear.z - r.z) < r.d / 2)
    : arena === 'ridge' && decks.some(r => Math.abs(ear.x - r.x) < r.w / 2 && Math.abs(ear.z - r.z) < r.d / 2)

  // How far off a thing is, preferring where it stands to what the caller measured.
  const range = (at, distance) => at && ear.set ? Math.hypot(at[0] - ear.x, at[2] - ear.z) : distance ?? 0

  /* Guns: the shot, its action, the tail of the place you stand in, the case on the ground. */

  function tail(gun, stream, amount, pan, delay = 0) {
    const buffer = take(`gun_${gun}_tail`)
    if (!buffer || amount < 0.01) return
    // One tail per shooter: a burst restarts it, so that twenty never pile into a roar.
    const last = tails.get(stream)
    if (last) {
      last.gain.gain.setTargetAtTime(0, ctx.currentTime + delay, 0.04)
      last.source.stop(ctx.currentTime + delay + 0.25)
    }
    const snow = arena === 'ridge'
    tails.set(stream, hear(buffer, world, amount * (indoors ? 0.3 : snow ? 0.55 : 1), {
      rate: between(0.94, 1.06), delay: delay + 0.012, pan: pan * 0.5, lp: indoors ? 1300 : snow ? 1900 : 0
    }))
  }

  function casing(gun, delay, pan, amount) {
    const surface = ear.surface
    hear(take('casing'), world, amount * (surface === 'snow' ? 0.22 : surface === 'puddle' ? 0.55 : 1), {
      delay: delay + between(0, 0.14), pan,
      rate: between(0.9, 1.1) * (gun === 'pulse' ? 1.12 : surface === 'wood' ? 0.86 : 1),
      lp: surface === 'snow' ? 900 : surface === 'wood' ? 4200 : surface === 'puddle' ? 2600 : 0
    })
  }

  /** @param {Cue} o */
  function shot(o) {
    const { gun: id = 'pulse', distance = 0, pan = 0, wall = 0, at, to, hit } = o
    const gun = GUN_FILES[id] ? id : 'pulse', name = GUN_FILES[gun], mix = GUNS[gun]
    const d = range(at, distance), own = !distance && !at
    // A few decibels and a few per cent apart, so that a burst is never one sample stuttering.
    const rate = between(0.97, 1.03), amount = level(between(-1.3, 0.7))
    const close = take(`gun_${name}_close`) ?? take('gun_pistol_close')
    if (own) {
      heard = ctx.currentTime
      // The last shot's ring gives way to this one's crack.
      if (ownShot) fade(ownShot, ownShot.gain.gain.value * 0.4, 0.03)
      ownShot = hear(close, world, mix.own * amount, { rate, delay: between(0, 0.006) })
      gunfire?.own(gun, ownShot, ear, indoors)
      // The rain and the music give way to your own gun for a moment.
      makeRoom(0.3, 0.55)
      const action = ACTION[gun]
      if (action) hear(file(action[0]), world, action[2] * amount, { rate: between(0.96, 1.05), delay: action[1] + between(-0.004, 0.008), pan: 0.12 })
      if (indoors && roomSend) hear(close, roomSend, mix.own * 0.8, { rate })
      else if (echo && arena !== 'ridge') hear(close, echo, mix.own * 0.55, { rate })
      tail(name, 'own' + name, mix.tail * amount, 0)
      // Where the case is seen to fly it rings when it lands (shellLand).
      if (gun !== 'coach' && !o.shells) casing(gun, gun === 'prism' ? 0.75 : 0.46, 0.4, 0.55)
    } else {
      if (d < 30) heard = ctx.currentTime
      if (d < 12) space?.duck(-6, 0.15, 0.4)
      const travel = d / 340 + between(0, 0.009)
      // Near: the close take. Far: the distant recording. In between: both.
      const far = clamp((d - 12) / 26, 0, 1)
      const near = Math.cos(far * Math.PI / 2) * (wall ? 0.22 : 1)
      const away = wall ? Math.max(0.55, Math.sin(far * Math.PI / 2)) : Math.sin(far * Math.PI / 2)
      const muffled = wall ? 0.85 : 1
      let report = null
      if (near > 0.02) {
        report = hear(close, world, mix.near * near * amount * muffled / (1 + d * 0.09), {
          rate, delay: travel, pan: pan * 0.85, lp: wall ? 900 : 17000 / (1 + d * 0.07)
        })
        if (indoors && roomSend) hear(close, roomSend, mix.near * near / (1 + d * 0.15), { rate, delay: travel })
      }
      if (away > 0.02) {
        const boom = hear(take(`gun_${name}_distant`), world, mix.far * away * amount * muffled / (1 + Math.max(0, d - 20) * 0.022), {
          rate, delay: travel, pan: pan * 0.7, lp: wall ? 1100 : 0
        })
        report ??= boom
      }
      if (d < 90) gunfire?.other(gun, report, d, pan, wall, travel)
      if (d < 34) tail(name, name + Math.round(pan * 2) + Math.round(d / 8), mix.tail * muffled / (1 + d * 0.1), pan, travel)
      if (d < 7 && !wall && gun !== 'coach' && !o.shells) casing(gun, travel + 0.46, pan, 0.3 / (1 + d * 0.2))
    }
    if (to && !hit) strike(to, at, own)
  }

  // Where a round that found nobody ends: brick, boards, iron, water or snow, sometimes a whine off it.
  function strike(to, from, own) {
    const [x, y, z] = to
    const d = range(to, 0)
    if (d > 45) return
    // The same judge as the picture's (shot-surface.js): chips and knock agree.
    const eye = from ?? [ear.x, ear.y + 1.6, ear.z]
    const met = hitSurface({ x, y, z }, { x: x - eye[0], y: y - eye[1], z: z - eye[2] })
    const kind = met?.material === 'stone' ? 'brick' : met?.material ?? (arena === 'ridge' ? 'wood' : 'brick')
    const flight = own ? d / 700 : from ? Math.hypot(x - from[0], z - from[2]) / 700 : 0
    impact({ kind, at: to, delay: flight + d / 340 })
  }

  function sideOf(at) {
    const x = at[0] - ear.x, z = at[2] - ear.z
    return (x * Math.cos(ear.yaw) - z * Math.sin(ear.yaw)) / (Math.hypot(x, z) || 1)
  }

  /** @param {Cue} o */
  function impact(o) {
    const { kind = 'brick', at, distance, pan, delay = 0, wall = 0 } = o
    const d = range(at, distance)
    const where = { delay, pan: (at && ear.set ? sideOf(at) : pan ?? 0) * 0.85, rate: between(0.92, 1.08), lp: wall ? 900 : 16000 / (1 + d * 0.06) }
    const amount = 0.85 / (1 + d * 0.11) * (wall ? 0.45 : 1)
    hear(take(kind), world, amount, where)
    if ((kind === 'brick' || kind === 'metal') && Math.random() < 0.17) {
      hear(take('ricochet'), world, amount * 0.8, { ...where, delay: delay + 0.02 })
    }
  }

  // A round going past your head: the loudest warning there is.
  function nearMiss(pan) {
    const edge = pan > 0.05 ? 1 : pan < -0.05 ? -1 : Math.random() < 0.5 ? -1 : 1
    hear(take('crack'), self, between(1.45, 1.75), { rate: between(0.92, 1.1), pan: edge * 0.7 })
    hear(take('whizz'), self, between(1.1, 1.4), { rate: between(0.9, 1.15), delay: 0.012, sweep: edge * 0.9 })
    makeRoom(0.5)
  }

  /* Bodies: what you land, what lands on you, and men falling. */

  // Your round finding a man. Held back a moment and your own report dipped, so that it is not buried in it.
  function landed(headshot, distance = 8) {
    const far = 1 / (1 + Math.max(0, distance - 15) * 0.015)
    if (ownShot) fade(ownShot, ownShot.gain.gain.value * 0.45, 0.02)
    const at = 0.055
    gunfire?.knock(headshot, 0.85 * far, at)
    if (headshot) {
      hear(take('badge'), self, 0.9 * far, { delay: at, rate: between(0.96, 1.06) })
      hear(take('wood'), self, 0.75 * far, { delay: at, rate: between(1.6, 1.8), length: 0.09 })
      hear(take('helmet'), self, 0.35 * far, { delay: at + 0.008, rate: between(1.05, 1.2) })
    } else {
      hear(take('wool'), self, 1.05 * far, { delay: at, rate: between(0.94, 1.04) })
      hear(take('flesh'), self, 0.95 * far, { delay: at + 0.006, rate: between(0.9, 1.02) })
    }
  }

  /** @param {Cue} o */
  function struck(o) {
    const { head: headshot, pan = 0, distance = 8, kill, wall = 0 } = o
    const amount = 1.1 / (1 + distance * 0.13) * (wall ? 0.4 : 1)
    const where = { delay: distance / 340, pan: pan * 0.85, lp: wall ? 900 : 16000 / (1 + distance * 0.07), rate: between(0.93, 1.05) }
    hear(take('wool'), world, amount, where)
    if (headshot) hear(take('helmet'), world, amount * 0.8, where)
    if (kill) hear(take('death'), world, amount * 0.9, { ...where, delay: where.delay + 0.09, rate: between(0.92, 1.08) })
    else if (Math.random() < 0.45) hear(take('hurt'), world, amount * 0.6, { ...where, delay: where.delay + 0.11, rate: between(0.92, 1.08) })
  }

  /** @param {Cue} o */
  function hurt(o, dead) {
    const { head: headshot, pan = 0, strength = 0.35 } = o
    heard = ctx.currentTime
    const s = clamp(strength, 0, 1), aside = pan * 0.6
    hear(take('wool'), self, 0.95 + s * 0.5, { pan: aside, rate: 1.0 - s * 0.18 })
    hear(take('flesh'), self, 0.75 + s * 0.45, { pan: aside, rate: 0.92 - s * 0.14 })
    if (headshot) hear(take('helmet'), self, 0.7, { pan: aside, rate: 0.82 })
    // The breath knocked out of you, or the last of it.
    if (dead) hear(take('death'), self, 0.8, { delay: 0.09, rate: between(0.95, 1.03) })
    else hear(take('hurt'), self, 0.55 + s * 0.4, { delay: 0.12, rate: between(0.95, 1.05) })
    makeRoom(dead ? 2 : 0.8, 0.3)
  }

  const bodyGroup = surface => surface === 'wood' ? 'bodyWood' : surface === 'puddle' || surface === 'asphalt' ? 'bodyWet' : 'bodyStone'
  function body(surface, amount, where) {
    const snow = surface === 'snow'
    hear(take(bodyGroup(surface)), where.to, amount, { ...where, lp: snow ? 700 : where.lp })
    if (snow) hear(take('snow'), where.to, amount * 0.8, { ...where, rate: 0.6 })
  }

  /* Everything else the match says. */

  function reload(gun, duration, distance, pan) {
    const name = GUN_FILES[gun] ? gun : 'pulse'
    const length = clamp(duration ?? GEAR[name].reload, 0.45, 5)
    const quiet = 1 / (1 + distance * 0.2)
    const put = voice => { if (voice && !distance) reloadSounds.add(voice) }
    for (const [part, fraction] of RELOAD[name]) {
      const early = name === 'gust' && part === 'magout'
      put(hear(file(`gun_${GUN_FILES[name]}_${part}`), world, (early ? 0.45 : 0.8) * quiet, {
        delay: length * fraction, pan: pan || 0.1, rate: between(0.97, 1.03)
      }))
    }
    space?.play('cloth', { delay: 0.04, gain: 0.55 * quiet, pan, wall: 0 })
  }

  function cancelReload() {
    for (const voice of reloadSounds) {
      // A few milliseconds of fade: a source cut mid-wave is a click.
      voice.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.008)
      voice.source.stop(ctx.currentTime + 0.05)
    }
    reloadSounds.clear()
  }

  // Each change to the city, placed where it happens. The delays are part of the sound.
  /** @param {Cue} o */
  function change(o) {
    const { id, distance = 10, pan = 0, wall = 0 } = o
    const amount = (wall ? 0.5 : 1) / (1 + distance * 0.055), aside = pan * 0.85
    const lp = wall ? 1100 : 15000 / (1 + distance * 0.04)
    const put = (buffer, gain, delay = 0, rate = 1, length = 0) =>
      hear(buffer, world, gain * amount, { delay: delay + distance / 340, rate, pan: aside, lp, length })
    makeRoom(2, 0.5)
    if (id === 'hydrant') {
      put(file('city_steam_burst'), 1.1, 0, 0.75)
      put(take('water'), 1, 0.02, 0.6)
      put(file('city_steam_hiss'), 0.8, 0.12, 0.6, 3.2)
    } else if (id === 'chandlery' || id === 'bond') {
      put(file('city_fire_close'), 1.6, 0, 1.15, 2.6)
      put(file('city_steam_burst'), 0.5, 0, 0.55)
      for (const at of [0.08, 0.31, 0.62, 1.1]) put(take('wood'), 0.9, at, between(0.5, 0.75))
    } else if (id === 'crane' || id === 'net') {
      const fall = id === 'crane' ? 1.2 : 0.9
      put(take('crack'), 0.8, id === 'crane' ? 0.5 : 0.05, 0.5)
      put(take('metal'), 0.4, 0.2, 0.45)
      put(take('bodyWood'), 1.5, fall, 0.55)
      put(take('wood'), 1.1, fall + 0.04, 0.5)
      put(take('kit'), 0.9, fall + 0.09, 0.7)
      put(take('wood'), 0.6, fall + 0.3, 0.72)
    } else if (id === 'fusebox') {
      put(take('crack'), 1, 0, 0.62)
      put(take('metal'), 0.8, 0.03, 1.4)
      put(take('crack'), 0.5, 0.21, 0.9)
      put(file('gun_shotgun_shut'), 0.8, 0.45, 0.55)
    } else if (id === 'sluice') {
      put(take('metal'), 0.8, 0, 0.35)
      put(file('gun_mosin_boltback'), 0.9, 0.18, 0.35)
      put(take('water'), 1, 0.45, 0.55)
      put(file('city_steam_hiss'), 0.9, 0.5, 0.45, 3)
    } else if (id === 'shutter') {
      put(take('metal'), 0.5, 0.1, 0.7)
      put(take('metal'), 1.4, 0.6, 0.38)
      put(take('kit'), 1, 0.62, 0.6)
      put(take('metal'), 0.5, 0.78, 0.5)
    } else if (id === 'column') {
      put(file('city_steam_burst'), 1.2, 0, 0.9)
      put(take('metal'), 0.9, 0, 0.55)
      put(file('city_steam_hiss'), 0.9, 0.2, 0.8, 3)
      put(take('water'), 0.8, 0.5, 0.7)
    } else if (id === 'drift') {
      put(take('wood'), 0.9, 0.1, 0.45)
      put(take('wood'), 0.6, 0.5, 0.55)
      put(take('bodyStone'), 1.5, 0.9, 0.42)
      put(take('snow'), 1.3, 0.92, 0.45)
      put(take('snow'), 1, 1.12, 0.55)
    }
  }

  // The round's event, said from where it is: short, hardly fading with distance, so the head turns.
  // Changes to the city have their own sound (change, above).
  /** @param {Cue} o */
  function lookThere({ id, at }) {
    const pan = ear.set ? sideOf(at) * 0.9 : 0, amount = 1 / (1 + range(at, 0) * 0.02)
    const put = (buffer, gain, delay = 0, rate = 1, length = 0) => hear(buffer, world, gain * amount, { delay, rate, pan, length })
    makeRoom(1.2, 0.5)
    if (id === 'tram') {
      put(take('metal'), 0.8, 0, 0.5)
      put(file('city_tram_motor'), 1, 0.08, 1.2, 1.2)
    } else if (id === 'flare') {
      put(file('city_steam_burst'), 1, 0, 1.7, 0.9)
    } else if (id === 'crate' || id === 'dressings') {
      put(take('kit'), 1.3, 0, 0.7)
      put(take('wood'), 1, 0.12, 0.6)
    } else if (id === 'post') {
      for (const delay of [0, 0.09, 0.3, 0.39]) put(file('gun_carbine_dry'), 1, delay, 1.2)
    }
  }

  // The big banner on the quick match in Blackwater: let fall 0.7 s into a round, snapping taut at 1.25 s,
  // and the street behind its shutters answering.
  function banner() {
    const at = [-4.7, 8, -6], distance = range(at, 12), pan = ear.set ? sideOf(at) * 0.8 : 0
    const amount = 1 / (1 + distance * 0.035)
    const put = (buffer, gain, delay, rate, extra) => hear(buffer, world, gain * amount, { delay, rate, pan, ...extra })
    space?.play('cloth', { delay: 0.7, rate: 0.5, gain: 1.6 * amount, pan, wall: 0 })
    // Wet canvas: a weight coming up short, the slap of it and the water thrown off.
    put(take('bodyWet'), 1, 1.25, 0.62)
    put(take('wool'), 1.05, 1.25, 0.5)
    put(take('water'), 0.4, 1.28, 0.7, { lp: 4200 })
    // A STAND-IN for the cheer: men heard through doors, swelling, and a few shouts from the windows.
    put(file('city_hall_doors'), 1.7, 1.4, 1.3, { offset: between(1, 12), attack: 0.25, length: 2.2 })
    for (let i = 0; i < 6; i++) {
      put(take('hurt'), between(0.08, 0.14), 1.45 + i * 0.13 + between(0, 0.1), between(1.15, 1.45),
        { pan: between(-0.9, 0.9), lp: 2100, attack: 0.04, length: 0.3 })
    }
    makeRoom(3.2, 0.5)
  }

  // The story's scenes (client/story.js). What the morning starts is kept, so that a skip ends it.
  function endScene() {
    clearTimeout(sceneMusic)
    for (const voice of scene) {
      voice.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15)
      voice.source.stop(ctx.currentTime + 0.6)
    }
    scene = []
    if (morningOn) stem = ''
    morningOn = false
  }
  // Monday after the week, 25.5 s (client/story.js): tram 17 comes down Clock Avenue ringing and stops at
  // the barricade, or the depot gate stays chained. The last letter is read over it from 15.2 s.
  function morning(won) {
    endScene()
    morningOn = true
    score?.set(null).catch(err => console.warn('Could not play the score.', err))
    const put = (buffer, amount, delay, extra) => {
      const voice = hear(buffer, self, amount, { delay, ...extra })
      if (voice) scene.push(voice)
    }
    if (won) {
      // The recording of a tram going by is loudest 9.5 s in, as this one passes the camera.
      put(file('city_tram_pass'), 0.75, 0, { attack: 2, length: 16 })
      put(file('city_tram_motor'), 0.4, 11, { attack: 2, length: 8.5 })
      put(file('city_tram_idle'), 0.3, 18, { attack: 1, length: 5.5 })
      for (const [t, amount] of [[2, 0.14], [2.9, 0.14], [11, 0.3], [11.7, 0.3]]) put(file('city_tram_bell'), amount, t)
    } else {
      for (const [t, rate] of [[10, 0.42], [11.3, 0.38], [12.2, 0.45], [14.6, 0.4]]) put(take('metal'), 0.3, t, { rate, pan: 0.25, lp: 3000 })
    }
    sceneMusic = setTimeout(() => {
      setMusicLevel(MUSIC.after * 0.6)
      score?.sting(won ? 'matchwon' : 'matchlost').catch(err => console.warn('Could not play the score.', err))
    }, 14800)
  }

  function sting(name, match) {
    finale = match
    if (!match) endingUntil = ctx.currentTime + 13
    setMusicLevel(MUSIC.after, 0.3)
    score?.set(null).then(() => score.sting((match ? 'match' : '') + name)).catch(err => console.warn('Could not play the score.', err))
    stem = ''
    if (match && name === 'won' && night.key === 'Sunday') city?.broadcast(15)
  }

  function setMusicLevel(value, time = 0.6) {
    if (value === musicTarget && time) return
    musicTarget = value
    musicOut?.gain.setTargetAtTime(value * music, ctx.currentTime, time || 0.05)
  }

  /** @param {Cue} [opts] */
  function play(name, opts = {}) {
    if (!ctx || !volume || closed) return
    const { pan = 0, distance = 0, gun = 'pulse' } = opts
    if (reloadSounds.size && !distance && ['reload', 'swap', 'eliminated', 'fire', 'start'].includes(name)) cancelReload()
    switch (name) {
      case 'fire': return shot(opts)
      case 'shellLand': {
        const d = range(opts.at, 0)
        if (d < 16 && !opts.again && opts.surface !== 'snow' && opts.surface !== 'puddle' && opts.surface !== 'water') {
          hear(take('casing'), world, 0.4 / (1 + d * 0.22), { pan: ear.set ? sideOf(opts.at) * 0.8 : 0, rate: between(0.92, 1.1), delay: d / 340, lp: opts.surface === 'wood' ? 4200 : 0 })
        }
        return gunfire?.shell(opts.at, ear, opts.surface, opts.speed, opts.again)
      }
      case 'impact': {
        const kind = UNDER_FOOT[opts.surface] ?? 'brick'
        return impact({ ...opts, kind })
      }
      case 'pass': return nearMiss(pan)
      case 'step': {
        const own = !distance && !opts.at
        if (!own && range(opts.at, distance) < 18) {
          makeRoom()
          speech?.quiet(0.5)
        }
        space?.step(opts.surface, {
          // Another man's feet are information: well up on your own.
          own, gain: (opts.walk ? 0.4 : 1) * (own ? 1.15 : 2.1), wet: opts.surface === 'asphalt' ? 0.3 : 0,
          ...(opts.at ? { at: opts.at, wall: opts.wall } : { pan, distance })
        })
        return
      }
      case 'land':
        space?.step(opts.surface, { own: true, gain: 2.3 })
        body(opts.surface, 0.22, { to: world, rate: 1.25, lp: 2600 })
        return
      case 'reload': return reload(gun, opts.duration, distance, pan)
      case 'swap':
        space?.play('cloth', { gain: 0.8, pan: 0.1 })
        hear(file(`gun_${GUN_FILES[gun] ?? 'pistol'}_dry`) ?? file('gun_pistol_dry'), world, 0.5, { delay: 0.14, rate: between(0.8, 0.9) })
        return
      case 'empty':
        hear(file(`gun_${GUN_FILES[gun] ?? 'pistol'}_dry`) ?? file('gun_pistol_dry'), world, 0.9, { rate: between(0.97, 1.03) })
        return
      case 'say': return speech?.say({ ...opts, line: opts.line })
      case 'broadcast': return speech?.broadcast({ text: opts.text, cut: opts.cut })
      case 'remember': return speech?.remember(opts.file)
      case 'letter': return speech?.letter({ line: opts.line, won: opts.won, settled: opts.settled })
      case 'hit': speech?.quiet(0.5); return landed(opts.head, opts.distance)
      case 'kill':
        speech?.quiet(0.7)
        landed(opts.head, opts.distance)
        // One small strike of the tram conductor's bell, and no more.
        hear(file('city_tram_bell'), self, 0.2, { delay: 0.15, rate: 1.3, length: 0.6 })
        return
      case 'struck': return struck(opts)
      case 'hurt': speech?.quiet(0.8); return hurt(opts, false)
      case 'eliminated': speech?.quiet(2); speech?.stopReading(); return hurt(opts, true)
      case 'fall':
        body(opts.surface, 1.1, { to: self, rate: between(0.92, 0.98) })
        space?.play('cloth', { delay: 0.02, gain: 0.9 })
        return
      case 'gunDrop': {
        const rate = gun === 'pulse' ? 1.3 : gun === 'prism' ? 0.85 : 1
        hear(take('kit'), self, 0.55, { rate, pan: 0.35 })
        hear(take('metal'), self, 0.2, { rate: rate * 1.2, delay: 0.13, pan: 0.42, length: 0.15 })
        return
      }
      case 'bodyFall': {
        const amount = 1 / (1 + distance * 0.11) * (opts.wall ? 0.4 : 1)
        body(opts.surface, amount, { to: world, pan: pan * 0.85, delay: distance / 340, rate: between(0.9, 1.05), lp: opts.wall ? 700 : 5200 / (1 + distance * 0.06) })
        return
      }
      case 'wireKey': {
        if (distance > 30) return
        const amount = (opts.urgent ? 1.6 : 1.1) / (1 + distance * 0.14) * (opts.wall ? 0.4 : 1)
        const where = { pan: pan * 0.85, lp: opts.wall ? 1200 : 0, length: 0.05 }
        hear(file('gun_pistol_dry'), world, amount, { ...where, rate: 1.9 })
        hear(file('gun_pistol_dry'), world, amount * 0.8, { ...where, rate: 1.55, delay: 0.055 })
        return
      }
      case 'planting':
      case 'cutting': {
        // Meant to be heard across a site, and to bring someone running.
        const amount = (distance ? 2 : 0.8) / (1 + distance * 0.11) * (opts.wall ? 0.4 : 1)
        const where = { pan: pan * 0.85, lp: 16000 / (1 + distance * 0.08) }
        if (name === 'planting') {
          for (const [i, delay] of [0, 0.1, 0.19].entries()) hear(file(`gun_mosin_round_${1 + i % 2}`), world, amount, { ...where, delay, rate: between(1.1, 1.3) })
        } else {
          for (const delay of [0, 0.21]) hear(file('gun_carbine_magout'), world, amount * 0.7, { ...where, delay, rate: between(1.35, 1.5), length: 0.12 })
        }
        return
      }
      case 'ticket':
        hear(file('gun_carbine_dry'), self, 0.55, { delay: 0.14, rate: 1.6 })
        hear(file('gun_pistol_dry'), self, 0.4, { delay: 0.2, rate: 1.25 })
        return
      case 'lastBell':
        hear(file('city_tram_bell'), self, 0.2, { delay: 0.1, rate: 0.72 })
        return
      case 'siteCall':
      case 'siteAck': {
        // The key of a field telephone: two clicks to ask, one to answer, higher for site B.
        const rate = (opts.site === 'B' ? 1.4 : 1) * (name === 'siteAck' ? 0.85 : 1)
        const click = file(name === 'siteAck' ? 'gun_pistol_dry' : 'gun_carbine_dry')
        hear(click, self, 0.8, { rate })
        hear(click, self, 0.6, { rate: rate * 1.12, delay: 0.08 })
        return
      }
      case 'click':
        hear(file('gun_pistol_dry'), self, 0.45, { rate: 1.5 })
        return
      case 'buy':
        hear(take('kit'), self, 0.35, { rate: 1.25 })
        hear(file('gun_carbine_rack'), self, 0.45, { delay: 0.16 })
        return
      case 'start':
        hear(file('city_tram_bell'), world, 0.22, { rate: 0.92 })
        return
      case 'link':
        for (const delay of [0, 0.07, 0.3]) hear(file('gun_shotgun_shut'), world, 0.6, { delay, rate: 0.8 })
        return
      case 'unlink':
        hear(file('gun_shotgun_open'), world, 0.7, { rate: 0.85 })
        hear(file('gun_pistol_dry'), world, 0.6, { delay: 0.2, rate: 0.7 })
        return
      case 'win': return sting('won', opts.match)
      case 'loss': return sting('lost', opts.match)
      // The officer's whistle on the night of the two boys: the ship's horn, far too high.
      case 'whistle':
        hear(file('city_horn_ship'), world, 0.45, { rate: 2.7 })
        hear(file('city_horn_ship'), world, 0.45, { rate: 2.9, delay: 0.35 })
        return
      case 'horn':
        // From the water, one long blast.
        hear(file('city_horn_ship'), world, 0.75, { pan: ear.set ? sideOf([-60, 0, 0]) * 0.6 : -0.3 })
        makeRoom(5, 0.4)
        return
      case 'lamps':
        hear(file('gun_shotgun_shut'), world, 0.85, { rate: opts.lit ? 0.55 : 0.48 })
        hear(take('metal'), world, 0.4, { delay: 0.02, rate: 0.5 })
        if (!opts.lit) hear(take('crack'), world, 0.3, { delay: 0.05, rate: 0.7 })
        return
      case 'tramBell':
        city?.ring(pan)
        return
      case 'change': return change(opts)
      case 'eventPlace': return lookThere(opts)
      case 'strand':
      case 'spared':
      case 'boyCut': return boy?.play(name, opts)
      case 'banner': return banner()
      // The shot of the night's landmark: its own sound once, close.
      case 'opening': return city?.opening(opts.night)
      case 'morning': return morning(opts.won)
      case 'morningEnd': return endScene()
    }
  }

  function update(state, dt) {
    if (!ctx || ctx.state !== 'running' || closed) return
    const now = ctx.currentTime
    const { phase, speed, grounded, walk, alive } = state
    const at = state.ear
    if (at) {
      ear.x = at.x
      ear.y = at.y
      ear.z = at.z
      ear.yaw = at.yaw
      ear.set = true
      const m = head.matrixWorld.elements, c = Math.cos(at.yaw), s = Math.sin(at.yaw)
      m[0] = c; m[2] = -s; m[8] = s; m[10] = c; m[12] = at.x; m[13] = at.y + 1.6; m[14] = at.z
      space?.listener(head)
    }
    ear.surface = state.surface ?? ear.surface
    const roofed = ear.set && underRoof()
    if (roofed !== indoors) {
      indoors = roofed
      space?.indoors(indoors ? 1 : 0)
    }
    // The night brings its own weather and its own one named sound.
    const falling = morningOn ? 0 : night.row.rain ?? (arena === 'storm' ? 1 : 0)
    if (falling !== rain) {
      rain = falling
      space?.rain(rain)
    }
    if (night.key !== key) {
      key = night.key
      city?.night(key)
      if (SONG[key]) score?.load([SONG[key]])
      if (key === 'Sunday') speech?.ready('broadcast_')
      space?.bed('wind_gust', WIND[key] ?? STILL[arena] ?? 0)
    }
    // A match beginning ends any scene still sounding.
    if (morningOn && phase !== 'menu') endScene()
    const layer = phase === 'buy' ? 'buy' : phase === 'menu' ? (morningOn ? null : 'menu')
      : phase === 'live' ? (state.last ? 'last' : now - heard < 8 ? 'contact' : 'quiet') : null
    if (layer) {
      const song = layer !== 'menu' && SONG[key]
      const wanted = song || STEMS[layer]
      if (wanted !== stem) {
        stem = wanted
        score?.set(stem).catch(err => console.warn('Could not play the score.', err))
      }
      // A match's ending keeps its level until the results are left behind.
      if (finale && (layer === 'menu' || layer === 'buy')) {
        finale = false
        city?.silence()
      }
      if (!finale && now >= endingUntil) setMusicLevel(MUSIC[layer] * (song ? SONG_LEVEL[layer] : 1))
    } else if (finale && state.remaining < 3) setMusicLevel(0)
    if (phase !== 'live' && reloadSounds.size) cancelReload()
    // A new round is the buy time coming round again; a pause in between is not one.
    // Badly hurt: your own breathing in time with the picture's 2.4 s, louder as health goes, gone once well.
    const hp = phase === 'live' ? state.hp ?? 100 : 100
    if (hp <= 40 && alive !== false) {
      if (now >= breathe) {
        breathe = now + 2.4
        breath = hear(file('breath'), self, 0.3 + (40 - hp) / 80, { length: 1.9 })
      }
    } else if (breathe) {
      breath?.source.stop()
      breath = null
      breathe = 0
    }
    if (phase !== 'menu') {
      if (phase === 'buy' && round !== 'buy' && arena === 'storm' && night.key === 'quick') play('banner')
      round = phase
    }
    city?.update(state, now)
    boy?.update(state, dt)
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
  }

  function setVolume(value) {
    if (!Number.isFinite(value)) return
    volume = clamp(value, 0, 1)
    if (master) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.015)
  }

  function setMusic(value) {
    if (!Number.isFinite(value)) return
    music = clamp(value, 0, 1)
    if (musicOut) setMusicLevel(musicTarget, 0)
  }

  function setVoice(value) {
    if (!Number.isFinite(value)) return
    voiceLevel = clamp(value, 0, 1)
    if (voiceBus) voiceBus.gain.setTargetAtTime(voiceLevel, ctx.currentTime, 0.05)
  }

  // Dying: the world closes over, to 600 Hz and 6 dB down. Called every frame.
  function muffle(k) {
    if (!ctx) return
    const to = clamp(k, 0, 1)
    if (to === dull || (Math.abs(to - dull) < 0.02 && to > 0 && to < 1)) return
    dull = to
    const top = Math.min(20000, ctx.sampleRate * 0.45)
    dulled.frequency.setTargetAtTime(top * (600 / top) ** to, ctx.currentTime, 0.04)
    dulledGain.gain.setTargetAtTime(level(-6 * to), ctx.currentTime, 0.04)
  }

  // Last man standing: the city holds its breath.
  function duck(on) {
    space?.volume(on ? 0.5 : 1)
    city?.hush(on)
  }

  // The way in for client/voice.js: one context, the voice bus, a place in the world, room around a line.
  function voice() {
    if (!ctx || closed) return null
    port ??= {
      ctx,
      output: voiceBus,
      /** Ambience and music lean back while someone talks. */
      duck(seconds = 2) { makeRoom(seconds, 0.55) },
      /** A node to play into for a man at `at` [x,y,z]; call free() when he has finished. */
      place(at, wall = 0) {
        const input = lowPass(ctx, wall ? 1300 : 15000), gain = ctx.createGain(), panner = ctx.createPanner()
        gain.gain.value = wall ? 0.55 : 1
        panner.panningModel = 'equalpower'
        panner.refDistance = 4
        panner.rolloffFactor = 0.8
        panner.positionX.value = at[0]
        panner.positionY.value = at[1] + 1.6
        panner.positionZ.value = at[2]
        input.connect(gain).connect(panner).connect(voiceBus)
        return { input, free() { input.disconnect(); gain.disconnect(); panner.disconnect() } }
      }
    }
    return port
  }

  function dispose() {
    closed = true
    clearTimeout(sceneMusic)
    boy?.dispose()
    city?.dispose()
    space?.dispose()
    score?.stop(0.1)
    speech?.dispose()
    voices.clear()
    reloadSounds.clear()
    master = null
    return ctx && ctx.state !== 'closed' ? ctx.close() : Promise.resolve()
  }

  eventCue.play = cue => play('eventPlace', cue)
  if (globalThis.document) setTimeout(build, 0)
  return {
    unlock, setVolume, setMusic, setVoice, play, muffle, duck, update, voice, dispose,
    /** Settles when every file is in (or has failed). */
    get loaded() { return loaded }
  }
}
