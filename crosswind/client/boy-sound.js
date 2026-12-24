// The boy in the balloon's basket, as he is heard (Wednesday; round2/leads/crosswind/WOW.md): each
// strand parting, the rigging taking it, him, the winch that takes him back, and the hush round the cut.
//   audio.js:  createBoySound({ctx, ...}) in build(); .play(name, event) and .update(state, dt)
// One-shots follow the events (shared/night-rules.js); everything that lasts follows game.deed each
// frame, so a pause, a new round or leaving the match puts it right by itself.
import { BOY } from '../shared/night-rules.js'
import { cableTop } from './nights/Wednesday.js'

/** Decoded behind the loading screen with the rest (audio-bank.js), and only when he is in the game. */
export const BOY_SOUNDS = BOY ? ['creak', 'wind_howl', 'voice_man_effort_1', 'voice_man_effort_2'] : []

/** A player's `action` while his hands are on her cable (shared/night-rules.js). */
export const CABLE = 'Cut the balloon cable'
/** What his hands need to know (main.js writes it, weapon-view.js reads it). */
// jaws: where on the screen the cutters' jaws are (boy-hands.js), and when that was last drawn.
export const boyHands = { boy: false, strands: 0, cut: false, jaws: { x: 0, y: 0, at: -1e9 } }

// creak: eight ship and timber creaks in 2 s slots. breath: 1.9 s slots, of which 3 and 5 are low voices.
const CREAK = 2, BREATH = 1.9, BOY_BREATHS = [3, 5]
// Music and words stay away this long after he is cut loose.
const HUSH = 8
// As he goes up: seconds after the cut, how loud, how dull, which creak.
const RISING = [[.9, .95, 5200, 6], [2.2, .7, 3200, 1], [3.9, .48, 2000, 4], [5.8, .3, 1300, 7], [7.6, .16, 900, 3]]
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const between = (a, b) => a + Math.random() * (b - a)

/**
 * @param {{ctx:any, bank:any, hear:(buffer:any, to:any, amount:number, how?:any)=>any, out:any,
 *   music:any, air:any, speech?:any}} o  out: where he is heard; music and air: AudioParams this may close
 */
export function createBoySound({ ctx, bank, hear, out, music, air, speech }) {
  const bus = ctx.createGain()
  bus.connect(out)
  // Where the listener is, for which side he is on and how far up he has got.
  const ear = { x: 0, y: 0, z: 0, yaw: 0, set: false }
  let wind = null, windAt = 0, musicAt = 1, airAt = 1
  let time = 0, round = -1, rose = 0, strain = 0, tick = 0, ping = 0, breathe = 0, breaths = 0, click = 0, relief = null

  function where() {
    if (!ear.set) return { pan: 0, far: 1, d: 9 }
    const x = cableTop.x - ear.x, y = cableTop.y - ear.y - 1.6, z = cableTop.z - ear.z
    const flat = Math.hypot(x, z) || 1, d = Math.hypot(flat, y)
    return { pan: clamp((x * Math.cos(ear.yaw) - z * Math.sin(ear.yaw)) / flat, -1, 1) * .65, far: 1 / (1 + Math.max(0, d - 10) * .045), d }
  }
  const take = group => bank.pick(group)
  const creak = (slot, amount, rate, how = {}) => hear(bank.get('creak'), bus, amount, {
    rate, offset: slot * CREAK, length: 1.95 / rate, attack: .02, ...how
  })
  const breath = (slot, amount, rate, how = {}) => hear(bank.get('breath'), bus, amount, {
    rate, offset: slot * BREATH, length: 1.85 / rate, ...how
  })

  // One wire strand going: the crack of it, the ring left in the others, the loose end lashing off.
  function snap(part) {
    const { pan } = where(), high = part === 2 ? 1.12 : 1
    hear(take('crack'), bus, 1.15, { rate: 1.25 * high, pan: pan * .3 })
    hear(take('metal'), bus, 1.05, { rate: 1.05 * high, pan: pan * .3, delay: .004 })
    hear(take('metal'), bus, .42, { rate: 2.15 * high, pan, delay: .018 })
    hear(take('whizz'), bus, .34, { rate: .75 * high, sweep: pan < 0 ? -.8 : .8, delay: .03 })
  }

  function parted(part) {
    if (part > 2) return // the third is the cut: see loose()
    snap(part)
    const { pan } = where()
    if (part === 1) {
      // The basket comes down and across on what is left: one long creak, then the jolt at the bottom.
      creak(6, 1.25, .62, { delay: .1, pan })
      creak(2, .75, .9, { delay: .75, pan })
      hear(bank.get('voice_man_effort_2'), bus, .95, { rate: 1.09, delay: .46, pan })
    } else {
      creak(1, 1.05, .72, { delay: .08, pan })
      // He sees which way it is going.
      breath(5, 1.6, 1.3, { delay: .42, pan })
      breathe = time + 1.9
      speech?.quiet(3)
    }
    strain = 0
  }

  // The last strand: the whole cable goes, and then there is only wind.
  function loose() {
    const { pan } = where()
    hear(take('crack'), bus, 1.7, { rate: .82, pan: pan * .2 })
    hear(take('crack'), bus, 1.0, { rate: 1.4, delay: .006 })
    hear(take('metal'), bus, 1.35, { rate: .62, delay: .004 })
    hear(take('metal'), bus, .6, { rate: 1.7, delay: .03, pan })
    hear(bank.get('gun_shotgun_shut'), bus, .9, { rate: .5, delay: .012 })
    // The cable whips away up past you.
    hear(take('whizz'), bus, .75, { rate: .55, delay: .05, sweep: .9 })
    hear(take('whizz'), bus, .4, { rate: .9, delay: .24, sweep: -.7 })
    hear(bank.get('voice_man_effort_1'), bus, .5, { rate: 1.16, delay: .34, pan })
    speech?.quiet(HUSH + 1)
    rose = 0
  }

  // He is let stay: the winch takes the strain and starts hauling him back.
  function spared() {
    hear(bank.get('gun_shotgun_shut'), bus, .85, { rate: .52 })
    hear(take('metal'), bus, .3, { rate: .6, delay: .02 })
    creak(4, .6, .8, { delay: .18, pan: where().pan })
    relief = time + 1.3
    click = 0
  }

  /** @param {'strand'|'spared'|'boyCut'} name @param {{part?:number}} [e] */
  function play(name, e = {}) {
    if (!BOY) return
    if (name === 'strand') parted(e.part ?? 1)
    else if (name === 'spared') spared()
    else if (name === 'boyCut') loose()
  }

  // A gain walked toward its mark; nothing is written to the graph while it is there already.
  function toward(param, was, to, seconds) {
    if (was !== to) param.setTargetAtTime(to, ctx.currentTime, seconds)
    return to
  }

  function blow(level, seconds) {
    if (!wind && level) {
      const buffer = bank.get('wind_howl')
      if (!buffer) return
      const source = ctx.createBufferSource(), gain = ctx.createGain()
      source.buffer = buffer
      source.loop = true
      source.loopStart = .5
      source.loopEnd = .5 + 24
      gain.gain.value = 0
      source.connect(gain).connect(bus)
      source.start(ctx.currentTime, .5 + Math.random() * 20)
      wind = { source, gain }
      windAt = 0
    }
    if (wind) windAt = toward(wind.gain.gain, windAt, level, seconds)
  }

  /** Every frame: {deed, time, ear, phase, holding} from main.js; a menu or no match lets everything go. */
  function update(state, dt) {
    if (!BOY) return
    const deed = state.phase !== 'menu' && state.deed?.rule === 'cable' && state.deed.boy !== undefined ? state.deed : null
    time = state.time ?? time + dt
    if (state.ear) {
      ear.x = state.ear.x; ear.y = state.ear.y; ear.z = state.ear.z; ear.yaw = state.ear.yaw
      ear.set = true
    }
    const live = !!deed && state.phase === 'live'
    const strands = deed?.strands ?? 0, cut = deed?.cut ?? null
    // Cut with him in it (boyGone rounds fly empty: deed.boy is false there and no strand has parted).
    const since = cut != null && strands === 3 ? Math.max(0, time - cut) : null
    // Whether the man listening has his own hands on it (the rule keeps whose hands to itself).
    const holding = live && cut == null && !!state.holding
    const asking = live && cut == null && strands > 0 && (deed.spared == null || holding)
    if (state.round !== round) {
      round = state.round
      rose = strain = breathe = 0
      relief = null
    }

    const gone = live && since != null && since < HUSH
    musicAt = toward(music, musicAt, gone || (asking && strands > 1) ? 0 : asking && holding ? .5 : 1,
      gone ? .06 : asking ? .45 : live && since != null ? 1.6 : .4)
    airAt = toward(air, airAt, gone ? .12 : asking && strands > 1 ? .5 : 1, gone ? .05 : .5)
    blow(gone ? .8 : live && since != null && since < HUSH + 4 ? .25 : asking ? strands > 1 ? .34 : .16 : 0,
      since != null ? since < HUSH ? .5 : 1.8 : 1)

    // Him, breathing, while his life is in somebody's hands.
    if (asking && deed.boy) {
      if (!breathe) breathe = time + 1.4
      if (time >= breathe) {
        const { pan, far } = where()
        breath(BOY_BREATHS[breaths++ % 2], (strands > 1 ? 1.7 : 1.2) * far, strands > 1 ? 1.14 : 1, { pan, lp: 6500 })
        breathe = time + (strands > 1 ? between(1.5, 1.8) : between(2.1, 2.5))
      }
    } else breathe = 0

    // The last strand is slow: the wires creak higher and closer together, and single threads ping.
    if (holding && strands === 2) {
      strain += dt
      const k = clamp(strain / 3, 0, 1)
      if (time >= tick) {
        const slot = [3, 4, 5, 7][Math.floor(strain * 3) % 4]
        creak(slot, .7 + .75 * k, 1.3 + .75 * k, { length: .6, offset: CREAK * slot + .25, pan: .15 })
        tick = time + .62 - .32 * k
      }
      if (time >= ping) {
        hear(take('metal'), bus, .24 + .42 * k, { rate: between(2.2, 3), length: .1, pan: between(-.3, .3) })
        ping = time + between(.14, .36) * (1.2 - k)
      }
    } else tick = ping = 0

    // Let stay: the pawl clicking over as he is wound back up, and his breath let out.
    if (live && cut == null && deed.spared != null) {
      const t = time - deed.spared
      if (t > .5 && t < 4 && time >= click) {
        hear(bank.get('gun_pistol_dry'), bus, .42, { rate: between(.56, .62) })
        if (Math.random() < .2) creak(2, .3, 1.1, { length: .7, pan: where().pan })
        click = time + .17 + .1 * clamp((t - 3) / 1, 0, 1)
      }
      if (relief != null && time >= relief) {
        relief = null
        if (deed.boy && !holding) breath(3, 1.5 * where().far, .9, { pan: where().pan })
      }
    } else relief = null

    // Cut loose: the rigging, further off each time, until there is nothing of him to hear.
    if (since == null) rose = 0
    else if (rose < RISING.length && since >= RISING[rose][0]) {
      const [at, amount, lp, slot] = RISING[rose++]
      if (live && since < at + .6) creak(slot, amount, .6, { pan: where().pan, lp, attack: .15 })
    }
  }

  function dispose() {
    wind?.source.stop()
    wind = null
    bus.disconnect()
  }

  return { play, update, dispose }
}
