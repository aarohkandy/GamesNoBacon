// The camera check, rules only: what to ask for next, what is wrong, and when a step has really happened.
//   const check = createCheck({ profile })    // a saved {F, O}, or null
//   const view = check.push(input, t)         // once a drawn frame; see camera-check.d.ts
// Nothing is passed by waiting. After a while without success it says the likeliest reason and offers a way out.
import { STEPS, createCalibration } from './hand-calibrate.js'

/** [goes wrong beyond, is put right back at]. The gap between the two keeps a noisy reading from flickering.
 *  dark, fps, far, near and the side edges start where hand-help.js speaks (a test holds them to it).
 *  @type {Record<'dark' | 'slow' | 'far' | 'near' | 'side' | 'top' | 'low', [number, number]>} */
export const LIMITS = {
  dark: [45, 52], slow: [14, 16], far: [.07, .078], near: [.32, .28],
  side: [.05, .075], top: [.06, .09], low: [.8, .77]  // low: below the chest a fist does not count (FIST.loweredY)
}
/** ms a fault must last before it is worth a word */
const AFTER = { dark: 700, nohands: 1500, turned: 1100, far: 800, near: 800, edge: 700, slow: 500, onehand: 1000, notclosed: 1700, nothrow: 0 }
const STAYS = 700, BLINK = 250    // a cue stays this long; a fault gone for less than BLINK never went
const GAP = 220                   // a hold survives this long without a good frame
const ALONE = 1400, LONE_FIST = 500, ALONE_TWO = 4000, HOLD = 550, SLOW_HOLD = 1400
const STUCK = 8000, LATE_THROW = 450
const OPEN = 1.5                  // createCalibration's and the detector's open hand
const SIDES = /** @type {const} */ (['left', 'right'])
const median = values => [...values].sort((a, b) => a - b)[values.length >> 1]

const WORDS = {
  asking: ['Turn on your camera.', 'Choose Allow. The picture stays on this device.'],
  waking: ['Finding you.', 'Lift your hands. The picture stays on this device.'],
  ready: ['There you are.', 'Your hands carry the light.'],
  denied: ['Let me use the camera.', 'Allow it by the address bar, and in Mac Privacy settings.'],
  missing: ['Plug in a camera.', 'Or play with the mouse. It does everything.'],
  busy: ['Free up your camera.', 'Close other video apps, then try again.'],
  frozen: ['Start the camera again.', 'The picture stopped. Close other video apps, then retry.'],
  failed: ['Try that once more.', 'Hand tracking did not load. Retry, or use the mouse.'],
  dark: ['Turn on a light.', 'Put a lamp in front of you, not behind.'],
  slow: ['Find a brighter spot.', 'The camera is slow. Closing other video apps helps.'],
  nohands: ['Lift your hands.', 'Chest height, an arm’s length from the camera.'],
  onehand: ['Show both hands.', 'Or keep one still. One is enough.'],
  turned: ['Open your hands.', 'Fingers wide, palms facing the camera.'],
  sideways: ['Face your palms to me.', 'Flat to the camera, not sideways.'],
  near: ['Move back a little.', 'About an arm’s length from the camera.'],
  far: ['Come a little closer.', 'About an arm’s length from the camera.'],
  side: ['Bring your hand in.', 'Keep the whole hand inside the picture.'],
  top: ['Lower your hands a little.', 'Hold them in front of your chest.'],
  low: ['Raise your hands.', 'Up to chest height, palms to me.'],
  notclosed: ['Close them tight.', 'All four fingers into your palm, knuckles up.'],
  nothrow: ['Throw it open faster.', 'Make a fist, then fling your fingers wide.']
}
const INSTRUCT = { find: STEPS[0], fists: STEPS[1], throw: STEPS[2] }

export function createCheck({ profile = null } = {}) {
  let step, learned, skipped, O, palms, hold, holdStart, holdSeen, oneSince, oneSeen, alone,
    stepStart, stuck, frames, seenIn, shown, words, shownAt, since, last, tally, fistAt, openedAt, slowThrow, flags, dimmed, slowed, wasActive, before

  function retry() {
    learned = profile
    skipped = false
    O = 0
    palms = []
    alone = false
    flags = { left: {}, right: {} }
    dimmed = slowed = wasActive = false
    before = null
    enter('find')
  }

  function enter(next) {
    step = next
    hold = null
    holdStart = holdSeen = oneSince = oneSeen = fistAt = openedAt = -1
    slowThrow = false
    stepStart = -1
    stuck = false
    // a slow camera is still slow in the next step
    if (shown !== 'slow') clear()
    tally = {}
    last = {}
  }

  function clear() {
    shown = words = null
    shownAt = 0
    since = {}
  }

  const beyond = (was, value, [on, off], under) => under ? value < (was ? off : on) : value > (was ? off : on)

  /** What is wrong with where this hand is, or ''. */
  function placed(side, at) {
    const f = flags[side]
    f.far = beyond(f.far, at.size, LIMITS.far, true)
    f.near = beyond(f.near, at.size, LIMITS.near)
    f.side = beyond(f.side, Math.min(at.x, 1 - at.x), LIMITS.side, true)
    f.top = beyond(f.top, at.y, LIMITS.top, true)
    f.low = beyond(f.low, at.y, LIMITS.low)
    return f.far ? 'far' : f.near ? 'near' : f.side ? 'side' : f.low ? 'low' : f.top ? 'top' : ''
  }

  /** The words a fault is shown with, and the code it is reported as. */
  const code = key => key === 'side' || key === 'top' || key === 'low' ? 'edge' : key === 'sideways' ? 'turned' : key

  /** Debounce: a fault must last, a cue stays, a good hand clears it at once. */
  function cue(raw, good, t) {
    const fault = raw && code(raw)
    if (fault) {
      if (since[fault] === undefined || t - last[fault] > BLINK) since[fault] = t
      last[fault] = t
    }
    if (shown && shown !== fault && good && shown !== 'slow') clear()
    else if (shown && !fault) clear()
    else if (good && !fault) since = {}
    // two things wrong by turns: the words stay on the first until it has really gone
    const free = !shown || t - shownAt >= STAYS && t - last[shown] > BLINK
    if (fault && fault !== shown && free && (t - since[fault] >= AFTER[fault] || stuck && !shown)) {
      shown = fault
      words = WORDS[raw]
      shownAt = t
    }
  }

  function view(stage, key, extra = {}) {
    const [title, line] = key ? WORDS[key] : [INSTRUCT[stage].title, INSTRUCT[stage].line]
    return { stage, title, line, progress: 0, fault: null, actions: ['mouse'], good: { left: false, right: false }, profile: learned, ...extra }
  }

  /** The learning is createCalibration's. Its own patience is never reached: it only ever sees one hold. */
  function learner() {
    const c = createCalibration()
    for (const [frame, t] of palms) c.push(frame, t)
    return c
  }

  function advance(t) {
    if (step === 'find' && !profile) {
      O = median(palms.flatMap(([f]) => [f.left.o, f.right.o]))
      enter('fists')
    } else if (step === 'fists') {
      learned = hold.profile
      enter('throw')
    } else enter('ready')
    stepStart = t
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
    if (hold && t - holdSeen > gap) {
      hold = null
      if (step === 'find') palms = []
    }
    // one hand is enough once the other is plainly not coming, and longer when it is there but wrong
    // (a clenched hand is the one the tracker loses most, so a lone fist is believed sooner)
    const wait = SIDES.every(s => hands[s]) ? ALONE_TWO : step === 'find' ? ALONE : alone ? 0 : LONE_FIST
    const solo = good.length === 1 && t - oneSince >= wait
    const length = slow ? SLOW_HOLD : HOLD
    if (good.length === 2 || solo) {
      if (!hold) {
        hold = learner()
        holdStart = t
        frames = seenIn = 0
      }
      holdSeen = t
      if (hold.step === (step === 'find' ? 'palms' : 'fists')) {
        const a = hands[good[0]], b = hands[good[1] ?? good[0]]
        const frame = { left: { o: a.o, size: a.size }, right: { o: b.o, size: b.size }, burst: false }
        hold.push(frame, t)
        if (step === 'find') palms.push([frame, t])
      }
      seenIn++
    }
    if (hold) {
      frames++
      // a hand glimpsed now and then is not a hand held still
      if (t - holdStart >= length && seenIn < frames / 2) {
        hold = null
        if (step === 'find') palms = []
      } else if (holdSeen === t && hold.step !== (step === 'find' ? 'palms' : 'fists') && t - holdStart >= length) {
        if (step === 'find') alone = good.length === 1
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
    const hard = stream !== 'on' && stream !== 'asking' ? stream : model === 'failed' ? 'failed' : null
    if (hard || stream === 'asking' || model !== 'ready') {
      // nothing is counted while the camera or the tracking is away
      wasActive = false
      hold = null
      if (step === 'find') palms = []
      if (hard) {
        clear()
        return view('trouble', hard, { fault: hard, actions: ['retry', 'mouse'] })
      }
      if (stream === 'asking') {
        clear()
        return view('asking', 'asking')
      }
      dimmed = beyond(dimmed, input.luma ?? 255, LIMITS.dark, true)
      cue(dimmed ? 'dark' : null, false, t)
      return view('waking', 'waking', shown ? { title: words[0], line: words[1], fault: shown } : {})
    }
    if (!wasActive) {
      wasActive = true
      clear()
      stepStart = t
    }
    if (stepStart < 0) stepStart = t
    const dt = before === null ? 0 : Math.min(100, t - before)
    before = t
    if (t - stepStart >= STUCK) stuck = true

    dimmed = beyond(dimmed, input.luma ?? 255, LIMITS.dark, true)
    const fps = input.fps ?? 30
    slowed = fps > 0 && beyond(slowed, fps, LIMITS.slow, true)

    const closed = Math.min(1.45, (O || 1.9) - .35)
    const hands = {}
    for (const side of SIDES) {
      const h = light?.[side], s = input.seen?.[side]
      if (!h?.present || !h.at || !s) continue
      let where = placed(side, h.at)
      // a curled or flying hand measures short: distance was settled while finding
      if (where === 'far' && step !== 'find') where = ''
      const shape = step === 'find' ? s.o >= OPEN : step === 'fists' ? s.o <= closed : true
      hands[side] = { o: s.o, size: s.size, where, shape, good: !where && shape }
    }

    let progress = 0
    const stepBefore = step
    if (step === 'throw') {
      for (const side of SIDES) {
        const h = hands[side]
        if (!h) continue
        if (h.o <= closed) {
          fistAt = t
          openedAt = -1
          slowThrow = false
        } else if (h.o >= OPEN && fistAt >= 0) {
          openedAt = t
          fistAt = -1
        }
      }
      if (input.burst) advance(t)
      else if (openedAt >= 0 && t - openedAt >= LATE_THROW) slowThrow = true
    } else progress = holding(hands, t, slowed, fps)
    if (step === 'ready') return done()
    // the next step starts clean, on the next frame
    const moved = step !== stepBefore

    const there = SIDES.filter(s => hands[s])
    const good = SIDES.filter(s => hands[s]?.good)
    let raw = null
    if (!moved) {
      const misplaced = ['far', 'near', 'side', 'low', 'top'].find(k => there.some(s => hands[s].where === k))
      // a throw makes one hand blur and fly: one hand still in place is enough there
      const wrong = step === 'throw' && good.length ? null
        : misplaced ?? (there.some(s => !hands[s].shape) ? (step === 'find' ? 'turned' : 'notclosed') : null)
      if (!good.length && dimmed) raw = 'dark'
      else if (!good.length && input.turned) raw = 'sideways'
      else if (!there.length) raw = 'nohands'
      else if (slowThrow) raw = 'nothrow'
      else if (wrong) raw = wrong
      else if (slowed) raw = 'slow'
      else if (step === 'find' && good.length === 1) raw = 'onehand'
      else if (step === 'throw' && stuck) raw = 'nothrow'
      // stuck with a flickering picture of things: name what was wrong most
      if (raw) tally[raw] = (tally[raw] ?? 0) + dt
      if (stuck && !shown && raw && !good.length) raw = Object.keys(tally).reduce((a, b) => tally[b] > tally[a] ? b : a)
      cue(raw, good.length > 0, t)
    }

    return view(step, null, {
      ...(shown ? { title: words[0], line: words[1] } : {}),
      fault: shown,
      progress,
      actions: stuck ? ['retry', 'defaults', 'mouse'] : step === 'find' ? ['mouse'] : ['skip', 'mouse'],
      good: { left: !!hands.left?.good, right: !!hands.right?.good }
    })
  }

  function done() {
    return view('ready', 'ready', { progress: 1, actions: [], good: { left: !skipped, right: !skipped } })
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
