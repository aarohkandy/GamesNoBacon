// The camera check, rules only: what to ask for next, what is wrong, and when a step has really happened.
//   const check = createCheck({ profile })    // a saved {F, O}, or null
//   const view = check.push(input, t)         // once a drawn frame; see camera-check.d.ts
// Two steps, both done by the player: show an open hand, then hold the palm on the lamp until its light goes.
// After a while without success it says the likeliest reason and offers a way out. Nobody is trapped: a step not done
// in HELP ms says how to help (the page is made bright as a lamp, camera-view.js), and in GO ms it is done for the
// player. A click (input.pass) does the step too: the mouse works beside the hands.
// Words ask for what to do, and never claim to know what an unseen hand is doing.
import { FIST } from './fist.ts'
import { words, HELP_AT, GO_AT } from './hand-help.js'
import { personSeen } from './camera-light.js'

/** Where the lamp to hold the palm on hangs in the mirrored picture, as fractions of it: below a face, at the chest. */
export const TARGET = { x: .5, y: .62 }
// the game's own palm rules (fist.ts), so what passes here passes there
const HOLD_ON = FIST.lockMs ?? 450, REACH = FIST.lockReach ?? .85, STILL = FIST.lockSpeed ?? .8
const LOCK_OPEN = FIST.lockOpen ?? 1.5, LOCK_GAP = FIST.lockGap ?? 250
const READ = 600          // ms the step is up before the ring starts, so it is read before it is done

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
const AFTER = { dark: 700, nohands: 1500, turned: 1100, far: 800, near: 800, edge: 700 }
const STAYS = 700, BLINK = 250    // a cue stays this long; a fault gone for less than BLINK never went
const CLEAR = 200                 // a hand good for this long takes the cue away at once
const GAP = 220                   // a hold survives this long without a good frame
const ALONE = 700, HOLD = 550, SLOW_HOLD = 1400
const STUCK = 8000, SLOW_NOTE = 500
const HELP = HELP_AT * 1000, GO = GO_AT * 1000, DIM = 75 // the light on the player: a dim or dark room reads 34 to 57, a lit one 90 and up
const OPEN = 1.5, LOOSE = .12     // an open hand; how far a reading may drift back before it stops counting
const SIDES = /** @type {const} */ (['left', 'right'])

const WORDS = {
  asking: ['Turn on your camera.', 'Choose Allow when your browser asks.'],
  waking: ['Finding you.', 'Stay where you are while tracking loads.'],
  loading: ['Still getting ready.', 'Tracking is slow to load. Wait, or use the mouse.'],
  ready: ['Yes, that.', ''],
  lamp: ['Turn on a lamp near you.', 'Or click to go on.'],
  skipped: ['Carry on.', 'Lift your hands whenever you are ready.'],
  find: [words('raise', true), ''],
  palm: [words('onLamp', true), ''],
  denied: ['Allow the camera.', 'Click the camera icon in the address bar, then reload.'],
  mac: ['Let your browser see.', 'System Settings, Privacy & Security, Camera: switch your browser on.'],
  windows: ['Let your browser see.', 'Windows Settings, Privacy, Camera: switch your browser on.'],
  system: ['Let your browser see.', 'In your system settings, give your browser the camera.'],
  missing: ['Plug in a camera.', 'Or play with the mouse. It does everything.'],
  busy: ['Free up your camera.', 'Close other video apps.'],
  frozen: ['Wake your camera.', 'The picture stopped. Close other video apps.'],
  failed: ['Try that once more.', 'Hand tracking did not load. The mouse works.'],
  // what is missing, in one plain sentence
  dark: ["It's dark.", 'Turn on a room light.'],
  nohands: ["I can't see your hand.", 'Lift it up.'],
  turned: ['Open your fingers.', 'Show your flat palm.'],
  near: ['Move back a little.', ''],
  far: ['Come a little closer.', ''],
  side: ['Move your hand inward.', ''],
  top: ['Lower your hand a little.', ''],
  low: ['Lift your hand higher.', '']
}
const SLOW_NOTICE = 'The camera is running slowly, so hold each pose longer.'
/** The words a fault is shown with, and the code it is reported as. */
const CODE = { side: 'edge', top: 'edge', low: 'edge' }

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
  let step, skipped, hold, holdStart, holdSeen, oneSince, oneSeen,
    stepStart, stuck, frames, seenIn, shown, words, shownAt, since, last, goodSince, hereSince,
    flags, away, close, dimmed, slowed, slowSince, wasActive, wakeSince, found, goodLast, hereLast,
    rest, trails, began, born, awaySince, awayWhy, auto, noCamera

  function retry() {
    skipped = false
    flags = { left: {}, right: {} }
    away = close = dimmed = slowed = wasActive = false
    slowSince = wakeSince = -1
    found = { left: false, right: false }
    auto = noCamera = false
    enter('find')
  }

  function enter(next) {
    step = next
    hold = false
    holdStart = holdSeen = oneSince = oneSeen = goodSince = hereSince = -1
    stepStart = began = born = awaySince = -1
    stuck = false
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
    return { stage, title, line, auto, help: false, progress: 0, fault: null, note: '', actions: ['mouse'], good: { left: false, right: false }, hands: { left: 'unseen', right: 'unseen' }, profile, art: '', restP: 0, restHand: null, rested: false, ...extra }
  }

  function advance(t) {
    enter(step === 'find' ? 'palm' : 'ready')
    stepStart = t
  }

  /** Done for the player: the next step, and nothing said of failing. From the camera itself, on with the game. */
  function goOn(t, mouse) {
    if (step === 'find') { advance(t); auto = true; return null }
    skipped = true
    auto = true
    step = 'ready'
    noCamera = mouse
    return done()
  }

  function drop() {
    hold = false
    rest = null
  }

  /** The palm on the lamp: open, on it and still for as long as the game asks.
   *  Returns 0..1, and 1 only as it goes: never without a hand on the lamp in that very frame.
   *  ponytail: no palm tilt test, the check is not told it; there is nothing else here to hit by mistake. */
  function resting(light, hands, t, aspect, fps) {
    const gap = Math.max(LOCK_GAP, 2500 / (fps || 30))
    let on = null
    for (const side of SIDES) {
      if (!hands[side]) continue
      const at = light[side].cam ?? light[side].at, trail = trails[side]
      if (trail.length && t - trail.at(-1).t > gap) trail.length = 0
      trail.push({ t, x: at.x * aspect, y: at.y })
      while (trail.length > 2 && t - trail[1].t >= 200) trail.shift()
      const [from] = trail, to = trail.at(-1), ms = t - from.t
      const still = ms < 120 || Math.hypot(to.x - from.x, to.y - from.y) / at.size / (ms / 1000) <= STILL
      const away = Math.hypot((at.x - TARGET.x) * aspect, at.y - TARGET.y) / at.size
      if (away <= REACH * (rest?.side === side ? 1.3 : 1) && hands[side].o >= LOCK_OPEN && still && (!on || rest?.side === side)) on = side
    }
    if (rest && t - rest.last > gap) rest = null
    if (on) {
      if (rest?.side !== on) rest = { side: on, from: t, last: t, seen: 0, frames: 0 }
      rest.last = t
      rest.seen++
    }
    if (!rest) return 0
    rest.frames++
    const p = (t - rest.from) / HOLD_ON
    // a hand glimpsed now and then is not a hand resting
    if (p >= 1 && rest.seen * 2 < rest.frames) { rest = null; return 0 }
    return Math.min(p, on ? 1 : .99)
  }

  /** The hold of the find step: one open hand is enough. Returns 0..1. */
  function holding(hands, t, slow, fps) {
    const good = SIDES.filter(s => hands[s]?.good)
    // two missed frames, however slow the camera
    const gap = Math.max(GAP, 2500 / (fps || 30))
    if (good.length) {
      if (oneSince < 0 || t - oneSeen > gap) oneSince = t
      oneSeen = t
    }
    if (hold && t - holdSeen > gap) drop()
    const wait = ALONE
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
      seenIn++
    }
    if (hold) {
      frames++
      // a hand glimpsed now and then is not a hand held still
      if (t - holdStart >= length && seenIn < frames / 2) drop()
      else if (holdSeen === t && t - holdStart >= length) {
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
    // how light the player is, not the window behind them, where the tracker has said
    const luma = personSeen() ?? input.luma ?? 255
    const { stream, model, light } = input
    const ways = input.canRetry === false ? ['mouse'] : ['retry', 'mouse']
    const hard = stream !== 'on' && stream !== 'asking' ? stream : model === 'failed' ? 'failed' : null
    // a click does the step: at once, whatever the camera sees
    if (input.pass && stream !== 'asking') {
      if (hard || model !== 'ready') { step = 'palm'; return goOn(t, !!hard) }
      if (step === 'find') { advance(t); auto = false; return push({ ...input, pass: false }, t) }
      step = 'ready'
      return done()
    }
    // a camera that comes and goes starts its waits again each time: twice the wait is the end of it
    if (born < 0) born = t
    if (t - born >= 2 * GO) { step = 'palm'; return goOn(t, !!hard) }
    if (hard || stream === 'asking' || model !== 'ready') {
      // a camera that never comes is not waited for: without one the mouse has the night
      const why = hard ?? (stream === 'asking' ? 'asking' : 'waking')
      if (awaySince < 0 || why !== awayWhy) awaySince = t, awayWhy = why
      if (t - awaySince >= GO) { step = 'palm'; return goOn(t, !!hard) }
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
      dimmed = beyond(dimmed, luma, LIMITS.dark, true)
      cue(dimmed ? 'dark' : null, t)
      return view('waking', late ? 'loading' : 'waking', { actions: late ? ways : ['mouse'], ...(shown ? { title: words[0], line: words[1], fault: shown } : {}) })
    }
    if (!wasActive) {
      wasActive = true
      clear()
      stepStart = t
    }
    awaySince = -1
    if (stepStart < 0) stepStart = t
    if (began < 0) began = t
    if (t - stepStart >= STUCK) stuck = true
    if (t - began >= GO) {
      const view = goOn(t, false)
      if (view) return view
    }

    dimmed = beyond(dimmed, luma, LIMITS.dark, true)
    away = beyond(away, input.span ?? 1, LIMITS.away, true)
    close = beyond(close, input.span ?? 0, LIMITS.close)
    const fps = input.fps ?? 30
    slowed = fps > 0 && beyond(slowed, fps, LIMITS.slow, true)
    if (!slowed) slowSince = -1
    else if (slowSince < 0) slowSince = t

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
      const shape = s.o >= OPEN - loose
      flags[side].shape = shape
      hands[side] = { o: s.o, size: s.size, where, shape, good: !where && shape }
    }
    const there = SIDES.filter(s => hands[s])
    const good = SIDES.filter(s => hands[s]?.good)
    // a slow camera misses a frame or two: that is not the hand going away
    const lull = Math.max(GAP, 2500 / (fps || 30))
    const gone = last => !slowed || t - last > lull
    if (there.length) { if (hereSince < 0) hereSince = t; hereLast = t } else if (gone(hereLast)) hereSince = -1
    if (good.length) { if (goodSince < 0) goodSince = t; goodLast = t } else if (gone(goodLast)) goodSince = -1

    let progress = 0, restP = 0
    const stepBefore = step
    if (step === 'palm') {
      if (t - stepStart >= READ) restP = resting(light, hands, t, input.aspect ?? 4 / 3, fps)
      if (restP >= 1) advance(t)
    } else progress = holding(hands, t, slowed, fps)
    if (step === 'ready') return done()
    // the next step starts clean, on the next frame
    const moved = step !== stepBefore

    let raw = null
    if (!moved) {
      const misplaced = ['far', 'near', 'side', 'low', 'top'].find(k => there.some(s => hands[s].where === k))
      const wrong = step === 'palm' && good.length ? null : misplaced ?? (there.some(s => !hands[s].shape) ? 'turned' : null)
      // hands are found in a dim room too (dark-picture.js): a hand in view is told what it is doing wrong
      if (!there.length && dimmed) raw = 'dark'
      // input.lit: the screen is lighting a player who is still dim (camera-light.js). A lit room is not "dark".
      else if (!there.length) raw = away ? 'far' : close ? 'near' : input.lit && luma < 75 ? 'dark' : 'nohands'
      else if (wrong) raw = wrong
      else if (!good.length && dimmed) raw = 'dark'
      cue(raw, t)
    }
    // no bar fills under hands that are not doing it
    if (!good.length) progress = 0
    const slow = slowSince >= 0 && t - slowSince >= SLOW_NOTE
    const help = began >= 0 && t - began >= HELP
    // in the dark the advice is the lamp; otherwise what was being said stays, and the click is offered under it
    const unlit = luma < DIM && (!shown || shown === 'nohands' || shown === 'dark')
    const state = h => !h ? 'unseen' : h.where || (h.o >= OPEN - LOOSE ? 'open' : h.o <= 1.2 ? 'closed' : 'half')
    return view(step, step, {
      ...(shown ? { title: words[0], line: words[1] } : {}),
      ...(help ? { title: unlit ? WORDS.lamp[0] : shown ? words[0] : WORDS[step][0], line: WORDS.lamp[1] } : {}),
      help,
      // a slow camera is a side note: it never takes the place of what to do
      fault: shown ?? (slow ? 'slow' : null),
      note: slow ? SLOW_NOTICE : '',
      art: step === 'palm' && !shown ? 'rest' : '',
      restP,
      restHand: restP > 0 ? rest.side : null,
      progress,
      actions: stuck ? [...(input.canRetry === false ? [] : ['retry']), 'defaults', 'mouse'] : step === 'find' ? ['mouse'] : ['skip', 'mouse'],
      good: { left: !!hands.left?.good, right: !!hands.right?.good },
      hands: { left: state(hands.left), right: state(hands.right) }
    })
  }

  function done() {
    return view('ready', skipped ? 'skipped' : 'ready', { progress: skipped ? 0 : 1, actions: [], good: skipped ? { left: false, right: false } : { ...found }, mouse: noCamera })
  }

  retry()
  return {
    push,
    retry,
    /** Play without learning. The view resolves this as choice 'defaults', never 'hands'. */
    useDefaults() {
      skipped = true
      step = 'ready'
    }
  }
}
