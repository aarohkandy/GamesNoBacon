// The camera check, rules only: what to ask for next, what is wrong, and when a step has really happened.
//   const check = createCheck({ profile })    // a saved {F, O}, or null
//   const view = check.push(input, t)         // once a drawn frame; see camera-check.d.ts
// Nothing is passed by waiting. After a while without success it says the likeliest reason and offers a way out.
// Words ask for what to do, and never claim to know what an unseen hand is doing.
// The throw is taught first. A camera that misses it is not the player's fault: after a few seconds the hand
// resting on the same lamp is offered, which in the game sends light by itself.
import { FIST } from './fist.ts'
import { words } from './hand-help.js'

/** Where the lamp to throw at hangs in the mirrored picture, as fractions of it: below a face, at the chest. */
export const TARGET = { x: .5, y: .62 }
const REST_AFTER = 5000   // ms of the throw step without a caught throw before the resting hand is offered
const REST_READ = 600     // ms the offer is up before the ring starts, so it is read before it is done
const DARK = 'Turn a lamp towards you.'

/** [goes wrong beyond, is put right back at]. The gap between the two keeps a noisy reading from flickering.
 *  dark, fps, far, near and the side edges start where hand-help.js speaks (a test holds them to it).
 *  far and near are hand sizes in the camera's picture; away and close are shoulder widths in picture heights,
 *  which still tell how near the player is when no hand can be found.
 *  @type {Record<'dark' | 'slow' | 'far' | 'near' | 'side' | 'top' | 'low' | 'away' | 'close', [number, number]>} */
export const LIMITS = {
  dark: [45, 52], slow: [14, 16], far: [.038, .043], near: [.32, .28], away: [.17, .19], close: [1.25, 1.1],
  side: [.05, .075], top: [.06, .09], low: [.8, .77]  // low: below the chest a fist does not count (FIST.loweredY)
}
/** ms a fault must last before it is worth a word */
const AFTER = { dark: 700, nohands: 1500, turned: 1100, far: 800, near: 800, edge: 700, onehand: 1000, notclosed: 1700, nothrow: 0 }
const STAYS = 700, BLINK = 250    // a cue stays this long; a fault gone for less than BLINK never went
const CLEAR = 200                 // a hand good for this long takes the cue away at once
const GAP = 220                   // a hold survives this long without a good frame
const ALONE = 1400, LONE_FIST = 500, ALONE_TWO = 4000, HOLD = 550, SLOW_HOLD = 1400
const STUCK = 8000, LATE_THROW = 450, STALE_THROW = 3500, SLOW_NOTE = 500
const OPEN = 1.5, LOOSE = .12     // an open hand; how far a reading may drift back before it stops counting
const SIDES = /** @type {const} */ (['left', 'right'])
const median = values => [...values].sort((a, b) => a - b)[values.length >> 1]

const WORDS = {
  asking: ['Turn on your camera.', 'Choose Allow when your browser asks.'],
  waking: ['Finding you.', 'Stay where you are while tracking loads.'],
  loading: ['Still getting ready.', 'Tracking is slow to load. Wait, or use the mouse.'],
  ready: ['You are set.', 'In the game, make a fist to gather light.'],
  skipped: ['Carry on.', 'Lift your hands whenever you are ready.'],
  find: ['Show me your hands.', 'Open, facing the camera, about chest height.'],
  fists: ['Make two fists.', 'Fold all four fingers in, then hold.'],
  holding: ['Hold them there.', 'Keep still for a moment.'],
  throw: [words('fist', true), words('atIt', true)],
  armed: [words('open', true), 'All your fingers wide at once, toward the camera.'],
  rest: [words('rest', true), ''],
  denied: ['Allow the camera.', 'Click the camera icon in the address bar, then reload.'],
  mac: ['Let your browser see.', 'System Settings, Privacy & Security, Camera: switch your browser on.'],
  windows: ['Let your browser see.', 'Windows Settings, Privacy, Camera: switch your browser on.'],
  system: ['Let your browser see.', 'In your system settings, give your browser the camera.'],
  missing: ['Plug in a camera.', 'Or play with the mouse. It does everything.'],
  busy: ['Free up your camera.', 'Close other video apps.'],
  frozen: ['Wake your camera.', 'The picture stopped. Close other video apps.'],
  failed: ['Try that once more.', 'Hand tracking did not load. The mouse works.'],
  dark: [DARK, 'Then the camera can see your hands.'],
  nohands: ['Looking for your hands.', 'Hold them open and still, facing the camera.'],
  onehand: ['Looking for your other hand.', 'Or just hold still. One is enough.'],
  turned: ['Spread your fingers.', 'All four straight, palm to the camera.'],
  near: ['Sit back a little.', 'Leave some room around both hands.'],
  far: ['Come a little closer.', 'Your hands look very small from here.'],
  side: ['Bring your hands in.', 'Keep each whole hand inside the picture.'],
  top: ['Lower your hands a little.', 'Their tops are leaving the picture.'],
  low: ['Raise your hands.', 'A little higher, up to your chest.'],
  notclosed: ['Close your hands.', 'Fold all four fingers in, tight.'],
  slowopen: ['Once more, much faster.', words('open', true)]
}
const SLOW_NOTICE = 'The camera is running slowly, so hold each pose longer.'
/** The words a fault is shown with, and the code it is reported as. */
const CODE = { side: 'edge', top: 'edge', low: 'edge', slowopen: 'nothrow' }

/** The detector goes on reporting a hand it has lost for up to a second. A reading counts only while it is
 *  new: every camera frame makes a new reading, so one that has not changed for a few frames is a memory.
 *  fresh(side, detector.seen(side), now, fps) -> the reading, or null. */
export function createFresh() {
  const last = {}
  return function fresh(side, reading, t, fps = 30) {
    if (!reading) return null
    if (last[side]?.reading !== reading) last[side] = { reading, t }
    return t - last[side].t <= Math.max(110, 2000 / (fps || 30)) ? reading : null
  }
}

export function createCheck({ profile = null } = {}) {
  let step, learned, skipped, O, fists, palms, hold, holdStart, holdSeen, oneSince, oneSeen, alone,
    stepStart, stuck, frames, seenIn, shown, words, shownAt, since, last, goodSince, hereSince, fist, opened, slowThrow,
    flags, away, close, dimmed, slowed, slowSince, wasActive, wakeSince, found, goodLast, hereLast,
    offeredAt, rest, trails, rested

  function retry() {
    learned = profile
    skipped = false
    O = 0
    palms = []
    fists = []
    alone = false
    flags = { left: {}, right: {} }
    away = close = dimmed = slowed = wasActive = false
    slowSince = wakeSince = -1
    found = { left: false, right: false }
    rested = false
    enter('find')
  }

  function enter(next) {
    step = next
    hold = false
    holdStart = holdSeen = oneSince = oneSeen = goodSince = hereSince = -1
    fist = { left: -1, right: -1 }
    opened = { left: -1, right: -1 }
    slowThrow = false
    stepStart = -1
    stuck = false
    offeredAt = -1
    rest = null
    trails = { left: [], right: [] }
    clear()
  }

  function clear() {
    shown = words = null
    shownAt = 0
    since = {}
    last = {}
  }

  const beyond = (was, value, [on, off], under) => under ? value < (was ? off : on) : value > (was ? off : on)

  /** What is wrong with where this hand is, or ''. */
  function placed(side, at, low) {
    const f = flags[side]
    f.far = beyond(f.far, at.size, LIMITS.far, true)
    f.near = beyond(f.near, at.size, LIMITS.near)
    f.side = beyond(f.side, Math.min(at.x, 1 - at.x), LIMITS.side, true)
    f.top = beyond(f.top, at.y, LIMITS.top, true)
    f.low = beyond(f.low, low, LIMITS.low)
    return f.far ? 'far' : f.near ? 'near' : f.side ? 'side' : f.low ? 'low' : f.top ? 'top' : ''
  }

  /** Debounce: a fault must last and a cue stays, but a hand that is plainly right takes it away. */
  function cue(raw, t) {
    const fault = raw && (CODE[raw] ?? raw)
    if (fault) {
      if (since[fault] === undefined || t - last[fault] > BLINK) since[fault] = t
      last[fault] = t
    }
    const good = goodSince >= 0 && goodLast === t && t - goodSince >= CLEAR
    // "looking for your hands" is untrue as soon as one is there to be seen
    const here = hereSince >= 0 && hereLast === t && t - hereSince >= CLEAR
    if (shown && shown !== fault && (good || shown === 'nohands' && here)) clear()
    else if (shown && !fault && t - shownAt >= STAYS && t - last[shown] > BLINK) clear()
    else if (good && !fault) since = {}
    // two things wrong by turns: the words stay on the first until it has really gone
    const old = !shown || t - shownAt >= STAYS
    if (fault && fault !== shown && old && (!shown || t - last[shown] > BLINK) && t - since[fault] >= AFTER[fault]) {
      shown = fault
      words = WORDS[raw]
      shownAt = t
    } else if (fault && fault === shown && old && words !== WORDS[raw]) {
      words = WORDS[raw]
      shownAt = t
    }
  }

  function view(stage, key, extra = {}) {
    const [title, line] = WORDS[key]
    return { stage, title, line, progress: 0, fault: null, note: '', actions: ['mouse'], good: { left: false, right: false }, hands: { left: 'unseen', right: 'unseen' }, profile: learned, art: '', restP: 0, restHand: null, rested, ...extra }
  }

  function advance(t) {
    if (step === 'find' && !profile) {
      O = median(palms)
      fists = []
      enter('fists')
    } else if (step === 'fists') {
      const F = median(fists)
      learned = O - F > .4 ? { F, O } : null
      enter('throw')
    } else enter('ready')
    stepStart = t
  }

  function drop() {
    hold = false
    rest = null
    if (step === 'find') palms = []
    if (step === 'fists') fists = []
  }

  /** The resting hand, by the game's own lock rules (fist.ts): open, on the lamp and still for lockMs.
   *  Returns 0..1, and 1 only as it goes: never without a hand on the lamp in that very frame.
   *  ponytail: no palm tilt test, the check is not told it; there is nothing else here to hit by mistake. */
  function resting(light, hands, t, aspect, fps) {
    const gap = Math.max(FIST.lockGap, 2500 / (fps || 30))
    let on = null
    for (const side of SIDES) {
      if (!hands[side]) continue
      const at = light[side].cam ?? light[side].at, trail = trails[side]
      if (trail.length && t - trail.at(-1).t > gap) trail.length = 0
      trail.push({ t, x: at.x * aspect, y: at.y })
      while (trail.length > 2 && t - trail[1].t >= 200) trail.shift()
      const [from] = trail, to = trail.at(-1), ms = t - from.t
      const still = ms < 120 || Math.hypot(to.x - from.x, to.y - from.y) / at.size / (ms / 1000) <= FIST.lockSpeed
      const away = Math.hypot((at.x - TARGET.x) * aspect, at.y - TARGET.y) / at.size
      if (away <= FIST.lockReach * (rest?.side === side ? 1.3 : 1) && hands[side].o >= FIST.lockOpen && still && (!on || rest?.side === side)) on = side
    }
    if (rest && t - rest.last > gap) rest = null
    if (on) {
      if (rest?.side !== on) rest = { side: on, from: t, last: t, seen: 0, frames: 0 }
      rest.last = t
      rest.seen++
    }
    if (!rest) return 0
    rest.frames++
    const p = (t - rest.from) / FIST.lockMs
    // a hand glimpsed now and then is not a hand resting
    if (p >= 1 && rest.seen * 2 < rest.frames) { rest = null; return 0 }
    return Math.min(p, on ? 1 : .99)
  }

  /** The hold of the find and fists steps. Returns 0..1. */
  function holding(hands, t, slow, fps) {
    const good = SIDES.filter(s => hands[s]?.good)
    // two missed frames, however slow the camera
    const gap = Math.max(GAP, 2500 / (fps || 30))
    if (good.length) {
      if (oneSince < 0 || t - oneSeen > gap) oneSince = t
      oneSeen = t
    }
    if (hold && t - holdSeen > gap) drop()
    // one hand is enough once the other is plainly not coming, and longer when it is there but wrong
    // (a clenched hand is the one the tracker loses most, so a lone fist is believed sooner)
    const wait = SIDES.every(s => hands[s]) ? ALONE_TWO : step === 'find' ? ALONE : alone ? 0 : LONE_FIST
    const solo = good.length === 1 && t - oneSince >= wait
    const length = slow ? SLOW_HOLD : HOLD
    if (good.length === 2 || solo) {
      if (!hold) {
        drop()
        hold = true
        holdStart = t
        frames = seenIn = 0
      }
      holdSeen = t
      for (const s of good) (step === 'find' ? palms : fists).push(hands[s].o)
      seenIn++
    }
    if (hold) {
      frames++
      // a hand glimpsed now and then is not a hand held still
      if (t - holdStart >= length && seenIn < frames / 2) drop()
      else if (holdSeen === t && t - holdStart >= length) {
        if (step === 'find') alone = good.length === 1
        for (const s of good) found[s] = true
        advance(t)
        return 0
      }
    }
    if (hold) return Math.min(1, (t - holdStart) / length)
    return good.length === 1 ? Math.min(.9, (t - oneSince) / (wait + length)) : 0
  }

  function push(input, t) {
    if (step === 'ready') return done()
    const { stream, model, light } = input
    const ways = input.canRetry === false ? ['mouse'] : ['retry', 'mouse']
    const hard = stream !== 'on' && stream !== 'asking' ? stream : model === 'failed' ? 'failed' : null
    if (hard || stream === 'asking' || model !== 'ready') {
      // nothing is counted while the camera or the tracking is away
      wasActive = false
      drop()
      if (hard) {
        clear()
        wakeSince = -1
        // blocked by the system, not the browser: only then are its settings the place to go
        const key = hard === 'denied' && input.blocked && input.blocked !== 'site' ? input.blocked : hard
        return view('trouble', key, { fault: hard, actions: ways })
      }
      if (stream === 'asking') {
        clear()
        wakeSince = -1
        return view('asking', 'asking')
      }
      if (wakeSince < 0) wakeSince = t
      const late = t - wakeSince >= STUCK
      dimmed = beyond(dimmed, input.luma ?? 255, LIMITS.dark, true)
      cue(dimmed ? 'dark' : null, t)
      return view('waking', late ? 'loading' : 'waking', { actions: late ? ways : ['mouse'], ...(shown ? { title: words[0], line: words[1], fault: shown } : {}) })
    }
    if (!wasActive) {
      wasActive = true
      clear()
      stepStart = t
    }
    if (stepStart < 0) stepStart = t
    if (t - stepStart >= STUCK) stuck = true

    dimmed = beyond(dimmed, input.luma ?? 255, LIMITS.dark, true)
    away = beyond(away, input.span ?? 1, LIMITS.away, true)
    close = beyond(close, input.span ?? 0, LIMITS.close)
    const fps = input.fps ?? 30
    slowed = fps > 0 && beyond(slowed, fps, LIMITS.slow, true)
    if (!slowed) slowSince = -1
    else if (slowSince < 0) slowSince = t

    const closed = Math.min(1.45, (O || 1.9) - .35)
    const hands = {}
    for (const side of SIDES) {
      const h = light?.[side], s = input.seen?.[side]
      if (!h?.present || !h.at || !s) {
        flags[side].shape = false
        continue
      }
      // on the picture for size and edges; within the player's own reach for how low (the two are one without zoom)
      let where = placed(side, h.cam ?? h.at, h.at.y)
      // a curled or flying hand measures short: distance was settled while finding
      if (where === 'far' && step !== 'find') where = ''
      const loose = flags[side].shape ? LOOSE : 0
      const shape = step === 'find' ? s.o >= OPEN - loose : step === 'fists' ? s.o <= closed + loose : true
      flags[side].shape = shape && step !== 'throw'
      hands[side] = { o: s.o, size: s.size, where, shape, good: !where && shape }
    }
    const there = SIDES.filter(s => hands[s])
    const good = SIDES.filter(s => hands[s]?.good)
    // a slow camera misses a frame or two: that is not the hand going away
    const lull = Math.max(GAP, 2500 / (fps || 30))
    const gone = last => !slowed || t - last > lull
    if (there.length) { if (hereSince < 0) hereSince = t; hereLast = t } else if (gone(hereLast)) hereSince = -1
    if (good.length) { if (goodSince < 0) goodSince = t; goodLast = t } else if (gone(goodLast)) goodSince = -1

    let progress = 0, armed = false, restP = 0
    const stepBefore = step
    if (step === 'throw') {
      // once offered it stays offered, and a throw still counts
      if (offeredAt < 0 && t - stepStart >= REST_AFTER) {
        offeredAt = t
        clear()
      }
      for (const side of SIDES) {
        const h = hands[side]
        if (h && h.o <= closed) {
          fist[side] = t
          opened[side] = -1
          slowThrow = false
        } else if (h && h.o >= OPEN && fist[side] >= 0) {
          // only an opening that was watched is a slow throw: a fist that left and came back open is not one
          if (t - fist[side] < STAYS) opened[side] = t
          fist[side] = -1
        }
        // a fist, or one just opened and not yet judged
        if (fist[side] >= 0 && t - fist[side] < STAYS || opened[side] >= 0 && t - opened[side] < LATE_THROW) armed = true
      }
      if (offeredAt >= 0 && t - offeredAt >= REST_READ) restP = resting(light, hands, t, input.aspect ?? 4 / 3, fps)
      if (input.burst || restP >= 1) {
        rested = !input.burst
        advance(t)
      }
      // a slow throw is worth a word for a few seconds, not for ever; not over the resting hand's offer
      else slowThrow = offeredAt < 0 && SIDES.some(s => opened[s] >= 0 && t - opened[s] >= LATE_THROW && t - opened[s] < STALE_THROW)
    } else progress = holding(hands, t, slowed, fps)
    if (step === 'ready') return done()
    // the next step starts clean, on the next frame
    const moved = step !== stepBefore

    let raw = null
    if (!moved) {
      const misplaced = ['far', 'near', 'side', 'low', 'top'].find(k => there.some(s => hands[s].where === k))
      // a throw makes one hand blur and fly: one hand still in place is enough there
      const wrong = step === 'throw' && good.length ? null
        : misplaced ?? (there.some(s => !hands[s].shape) ? (step === 'find' ? 'turned' : 'notclosed') : null)
      if (!good.length && dimmed) raw = 'dark'
      // input.lit: the picture is dim enough that the screen is lighting the player (camera-light.js)
      // the offer itself asks for a hand, so it stays up while there is none
      else if (!there.length) raw = away ? 'far' : close ? 'near' : input.lit ? 'dark' : offeredAt >= 0 ? null : 'nohands'
      else if (slowThrow) raw = 'slowopen'
      else if (wrong) raw = wrong
      else if (step === 'find' && good.length === 1) raw = 'onehand'
      cue(raw, t)
    }
    // no bar fills under hands that are not doing it
    if (!good.length) progress = 0
    // once both are doing it, stop asking for it
    const key = step === 'throw' ? offeredAt >= 0 ? 'rest' : armed ? 'armed' : 'throw' : good.length === 2 && progress > .3 && goodSince >= 0 && t - goodSince >= CLEAR && !shown ? 'holding' : step

    const slow = slowSince >= 0 && t - slowSince >= SLOW_NOTE
    const state = h => !h ? 'unseen' : h.where || (h.o <= closed ? 'closed' : h.o >= OPEN - LOOSE ? 'open' : 'half')
    return view(step, key, {
      ...(shown ? { title: words[0], line: words[1] } : {}),
      // a slow camera is a side note: it never takes the place of what to do
      fault: shown ?? (slow ? 'slow' : null),
      note: slow ? SLOW_NOTICE : (input.lit || dimmed) && shown !== 'dark' ? DARK : '',
      // the drawing beside the line: the throw, then the resting hand
      art: step === 'throw' && !shown ? offeredAt >= 0 ? 'rest' : 'atIt' : '',
      restP,
      restHand: restP > 0 ? rest.side : null,
      progress,
      actions: stuck ? [...(input.canRetry === false ? [] : ['retry']), 'defaults', 'mouse'] : step === 'find' ? ['mouse'] : ['skip', 'mouse'],
      good: { left: !!hands.left?.good, right: !!hands.right?.good },
      hands: { left: state(hands.left), right: state(hands.right) }
    })
  }

  function done() {
    return view('ready', skipped ? 'skipped' : 'ready', { progress: skipped ? 0 : 1, actions: [], good: skipped ? { left: false, right: false } : { ...found } })
  }

  retry()
  return {
    push,
    retry,
    /** Play without learning. The view resolves this as choice 'defaults', never 'hands'. */
    useDefaults() {
      learned = null
      skipped = true
      step = 'ready'
    }
  }
}
