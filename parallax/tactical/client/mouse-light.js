// The mouse mirror of the camera: the same events and LightState (light-events.js).
// Position = aim. Left button held = the open palm: a shot after .35 s and one every .8 s after it (a quick click
// is one small shot). Held 1.5 s or more, letting go is the big one as well (2.5 s: the widest). Right button = block
// (press as a lamp arrives = catch; the next left click throws it). A place that takes the held light for itself
// (a flame carried) stops the beat. Space = a second held hand; both for 300 ms = joined. E = open slowly, whatever
// is held; with nothing held the hand gathers first. Shift+release does the same. A/D = lean.
import { TIERS, tierFor, idleHand } from './light-events.js'

const HALF = Math.tan(36 * Math.PI / 180) // the walking camera's 72 degree vertical fov
const JOIN = 300, GIVE = 1.2, GATHER = 350
const BEAT_FIRST = 350, BEAT = 800, BIG = 1.5, WIDEST = 2.5

export function createMouseSource({ target = window, size = () => ({ w: innerWidth, h: innerHeight }), now = () => performance.now() } = {}) {
  let events = [], aim = { yaw: 0, pitch: 0 }, shield = false, shift = false, joinedSince = null, bigReady = 0, gentleAt = null, joining = true, caught = null
  // the left button, as a palm: which hand it holds, when the next shot leaves, whether one has
  let press = null, last = null
  const since = { left: null, right: null }, giving = { left: null, right: null }, keys = new Set()

  function close(hand) {
    if (since[hand] !== null) return
    since[hand] = now()
    giving[hand] = null
    events.push({ type: 'close', hand, aim, t: since[hand] })
  }

  function open(hand, give) {
    const from = since[hand]
    if (from === null) return
    const beaten = press?.hand === hand && press.shot
    if (press?.hand === hand) press = null
    if (hand === caught) caught = null
    const t = now(), other = hand === 'left' ? 'right' : 'left'
    const joined = joinedSince !== null && t - joinedSince >= JOIN
    since[hand] = joinedSince = null
    if (hand === 'right') gentleAt = null
    if (give) { giving[hand] = 0; return }
    const charge = (t - from) / 1000
    const otherCharge = joined && since[other] !== null ? (t - since[other]) / 1000 : 0
    if (joined && Math.max(charge, otherCharge) >= TIERS.big.min && t >= bigReady) {
      bigReady = t + TIERS.big.cooldown * 1000
      since[other] = null
      events.push({ type: 'burst', hand: 'both', tier: 'big', charge: Math.max(charge, otherCharge), aim, t })
    // a hold the beat has spoken for ends quietly, unless it was long enough to be the big one
    } else if (!beaten || charge >= BIG) events.push({ type: 'burst', hand, tier: charge >= WIDEST ? 'big' : tierFor(charge), charge, aim, t })
  }

  // E: every closed fist opens slowly. An empty hand gathers a moment of light first, so one key always gives.
  function gentle() {
    if (since.left === null && since.right === null) {
      if (giving.left !== null || giving.right !== null) return
      close('right')
      gentleAt = now() + GATHER
    } else for (const hand of ['right', 'left']) open(hand, true)
  }

  function setShield(on) {
    if (on === shield) return
    shield = on
    const t = now()
    // Whichever hand is free: the left, or the right while Space holds the left shut.
    const hand = since.left === null || since.right !== null ? 'left' : 'right'
    // Pressing closes the hand (a catch), and a closed or raised palm shields.
    if (on && since[hand] === null) events.push({ type: 'close', hand, aim, t })
    events.push({ type: 'shield', hand, on, aim, t })
  }

  const listen = {
    mousemove(e) {
      const { w, h } = size()
      const yaw = Math.atan((e.clientX / w * 2 - 1) * HALF * w / h)
      aim = { yaw, pitch: Math.atan((1 - e.clientY / h * 2) * HALF * Math.cos(yaw)) }
    },
    mousedown(e) {
      if (e.target?.closest?.('button, a, input, dialog')) return
      listen.mousemove(e)
      shift = e.shiftKey
      if (e.button === 0) {
        const hand = caught ?? 'right'
        close(hand)
        press ??= { hand, next: now() + BEAT_FIRST, shot: false }
      }
      else if (e.button === 2) setShield(true)
    },
    mouseup(e) {
      if (e.button === 0) open(caught ?? 'right', e.shiftKey || shift)
      else if (e.button === 2) setShield(false)
    },
    keydown(e) {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shift = true
      else if (e.code === 'Space') {
        e.preventDefault?.()
        if (!e.repeat) close('left')
      } else if (e.code === 'KeyE') { if (!e.repeat) gentle() }
      else if (e.code === 'KeyA' || e.code === 'KeyD') keys.add(e.code)
    },
    keyup(e) {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shift = false
      else if (e.code === 'Space') { e.preventDefault?.(); open('left', shift) }
      else keys.delete(e.code)
    },
    contextmenu(e) { e.preventDefault() },
    blur() { reset() }
  }
  for (const [type, fn] of Object.entries(listen)) target.addEventListener(type, fn)

  // Drop everything without firing.
  function reset() {
    events = []
    since.left = since.right = giving.left = giving.right = joinedSince = gentleAt = press = last = null
    shield = shift = false
    caught = null
    keys.clear()
  }

  function update(dt, nowMs = now()) {
    // a place wrote a small steady light over the hand we handed it (road.js, the carried flame): it holds that
    // hand, so no shot leaves it
    const held = press && last ? last.light[press.hand].charge : 0
    const taken = !!press && !!last && held !== last.charge[press.hand] && held > 0 && held < 1.2
    if (gentleAt !== null && nowMs >= gentleAt) {
      gentleAt = null
      open('right', true)
    }
    if (joining && since.left !== null && since.right !== null) joinedSince ??= Math.max(since.left, since.right)
    else joinedSince = null
    const joined = joinedSince !== null && nowMs - joinedSince >= JOIN
    const light = { left: idleHand(), right: idleHand(), lean: Math.sign(Number(keys.has('KeyD')) - Number(keys.has('KeyA'))), lostMs: 0 }
    for (const hand of ['left', 'right']) {
      const state = light[hand]
      state.present = true
      state.aim = aim
      state.joined = joined
      if (since[hand] !== null) {
        state.open = 0
        state.charge = Math.max(.001, (nowMs - since[hand]) / 1000)
      } else if (giving[hand] !== null) {
        giving[hand] += dt / GIVE
        state.open = Math.min(1, giving[hand])
        events.push({ type: 'give', hand, open: state.open, aim, t: nowMs })
        if (giving[hand] >= 1) giving[hand] = null
      }
    }
    if (press && since[press.hand] !== null && nowMs >= press.next) {
      press.next = nowMs + BEAT
      if (!taken) {
        press.shot = true
        events.push({ type: 'burst', hand: press.hand, tier: 'lance', charge: TIERS.lance.min, aim, t: nowMs, by: 'lock' })
      }
    }
    light.left.shield = shield && since.left === null
    light.right.shield = shield && since.left !== null && since.right === null
    const out = events
    events = []
    last = { light, charge: { left: light.left.charge, right: light.right.charge } }
    return { events: out, light }
  }

  return {
    update, reset,
    // false: two held fists stay two (one light on each lamp), and no big burst comes of them.
    join(on) { joining = on !== false },
    // A caught lamp jumps the fist to FULL.
    // Caught on the right button, it sits in a hand no button is on: the left click has to reach it.
    fill(hand) {
      if (hand === 'both') return
      since[hand] = now() - TIERS.full.min * 1000
      if (shield) caught = hand
    },
    dispose() { for (const [type, fn] of Object.entries(listen)) target.removeEventListener(type, fn) }
  }
}
