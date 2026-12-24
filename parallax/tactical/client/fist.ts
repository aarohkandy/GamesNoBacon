// BLACKOUT fist detector (DESIGN item 1). Pure: no DOM, no camera, no clock of its own.
//   const d = createFistDetector({ receiver, targets })
//   const events = d.push(frame)   // once per camera frame, frame.time = capture time (ms)
//   const light  = d.state(nowMs)  // once per render frame
// createCameraSource() in camera-source.ts wraps it around the webcam; it is re-exported here.
// Contract: light-events.js. Landmarks are MediaPipe image coords (unmirrored); mirroring happens here.
import { TIERS, idleHand, tierFor } from './light-events.js'
import { throwFeatures, throwScore, type Glance } from './throw-gate.js'
import type { Landmark } from '../../src/tracking'

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore -- the .ts ending lets Node load this file without a build
export { createCameraSource } from './camera-source.ts'

/** Every threshold. Tune here, or pass `config` (the practice page edits it live). */
export const FIST = {
  // openness o = mean over four fingers of |tip-wrist| / |mcp-wrist|
  closed: 1.34, open: 1.5, flat: 1.6, fullOpen: 1.85,
  closedFinger: 1.65,   // any one finger this straight = not a fist (pointing, OK sign)
  // clear intent: a hand is raised, then holds a fist, then throws it open
  raisedY: .75, loweredY: .78, raisedMs: 100,  // palm height in picture heights; desk and lap hands do nothing
  fistMs: 150,          // the median of this long must be a fist, three fingers of four curled
  sureFist: 1.2,        // this tight, and a throw lost to blur still counts
  shrunk: .75,          // an 'open' hand much smaller than the fist was is a fist half out of the picture
  // where a face is, mirrored picture coords: a fist found there has to be tracked a while before it counts
  faceX: .12, faceTop: .2, faceBottom: .65, faceMs: 300,
  sizeOfHand: .55,      // of the player's own open hand: anything smaller is not one of theirs
  armSize: .06,         // smaller than this (wrist to knuckle, picture heights) is a shape on a chin, not a fist
  riseMs: 250, openFrames: 2,      // a slower throw: fist to open this fast, open for two frames
  // a throw opens the hand, not a finger: three of the four must be out, and have come well out from the fist.
  // (Measured on 88 minutes of real people pointing, clicking and swiping: this is what tells them apart.)
  fingerOpen: 1.5, fingerRise: .4,
  // and what the rules let through is put to the learned gate (throw-gate.ts). 0 turns it off.
  gate: .5,
  // A throw with something it can hit (options.targets) within throwReach hand sizes of where the fist was is put
  // to the judge at `gate`; with nothing there it is asked to be surer. A missed throw costs more than a stray one.
  throwReach: 2.5, farGate: .7,
  // a throw is motion. One frame with the fist opening fast (or the hand rushing at the camera) lights the
  // palm; the next frame confirms the shot, or takes it back.
  windupRise: .22, windupStep: .18, windupGrow: 1.18,
  // the light follows the hand's closing from the very first frame, whatever the rules say about firing
  glowFrom: .15, glowCharge: .09,
  zWeight: 1,           // how much of MediaPipe's depth to use in distances. 0 = flat picture only
  rise: .38,            // o must climb this far above the fist's median to fire
  minCharge: .15,       // s
  limbo: 600,           // ms allowed between closed and open before the charge drains
  // optional per-player calibration: closed = F + kClosed (O-F), open = F + kOpen (O-F)
  kClosed: .25, kOpen: .55, spread: .4, holdMs: 250,
  // the light net (src/light-net.js), a second pair of eyes for hands MediaPipe loses: clenched, blurred, dim
  netFist: .45, netOpen: .45,  // this sure, and it is a fist, or an open hand
  netBirth: .45,               // this sure of a fist (and twice as sure as of anything else) starts a hand MediaPipe never saw
  netSpeck: .075,              // MediaPipe hands smaller than this that the net sees nothing at are not hands
  netOver: .5,                // this sure of a fist, it outvotes a half-open reading of the same hand
  netReach: 2.5,               // how far (hand sizes) from where a hand was last it may be found again
  // loss and bad frames
  holdLost: 400, returnDist: 2.5, sizeJump: .4, wristJump: 2, continuity: 110,
  // a charged fist survives motion blur this long, and may come back further off
  holdArmed: 1000, returnArmed: 3.5, holdProof: 150,  // only a fist held this long (ms) earns it
  // things that are not the player's hand: a speck beside a real one, a small shape that never moves
  oneHand: .9, crossed: .08,  // nearer than this many hand sizes is one hand; left of the other is 'left'
  twin: .55, stillSize: .07, stillMs: 1000, stillMove: .015, keepSide: 500,
  // where the hand is: a constant-velocity predictor. A reading within `noise` hand sizes of the prediction is
  // jitter (trusted alpha), one far off is movement (trusted fully).
  noise: .05, alpha: .3, jump: .25,
  cameraLag: 25, maxLead: 60,  // ms of prediction: camera delay plus data age, capped
  leadFrom: 1.0, leadFull: 3.5,  // hand sizes per second: below the first there is no lead, so a still hand is still
  snapDeg: 9,
  // give
  giveDeg: 10, giveRise: .30, giveWindow: 170,
  // both fists
  // Side by side is enough: palms this far apart or closer, counted in the larger hand (knuckles to the camera a fist
  // reads small, and two fists pushed into one another are seen worse than two with a finger of air between them).
  joinDist: 3, joinGrace: 700, joinGap: 200,
  // Talking hands come together too: held this long (ms), and two hands flying out of one fist are both wide open
  // and much the same size (smallest over largest).
  joinMs: 1100, bigOpen: 1.7, bigSame: .6,
  // shield
  // a shield is a flat upright palm held still in the upper two thirds, with no fist just before. Below the
  // middle it must have been lifted there just now: a hand that has simply been resting is not a shield.
  shieldDeg: 30, shieldY: .667, shieldHigh: .5, shieldRise: .1, riseWindow: 2000, shieldSpeed: .15, shieldMs: 160, shieldAfterBurstMs: 350, shieldAfterFist: 300,
  shieldDrop: 1.4, shieldDropY: .72, shieldDropDeg: 55, speedWindow: 200,
  // Lock and go: an open hand resting on something it can hit (options.targets) sends its light there by itself,
  // with no fast movement for the camera to catch. Closing the hand holds fire. Lengths are the player's own hand
  // sizes (wrist to knuckle), so it is the same near and far. lockMs 0 turns it off.
  lockMs: 550, lockReach: .85, lockSpeed: .8,   // ms of rest · hand sizes from it · hand sizes a second still "resting"
  lockGap: 250,                              // ms the hand may go unseen on the way (dim rooms)
  lockOpen: 1.5, lockTilt: 35,               // fingers out and hand upright (degrees): a talking hand is seldom both
  lockY: .8, lockLeave: .6,                  // palm height it may rest at · hand sizes it moves before it can fire again
  // lean, in shoulder widths
  leanOn: .28, leanOff: .18, leanStill: .15, leanDrift: 4, poseLost: 700,
}
export type FistConfig = typeof FIST

export type Tier = 'spark' | 'lance' | 'full' | 'big'
export type Aim = { yaw: number; pitch: number }
export type Side = 'left' | 'right'
export type LightEvent =
  | { type: 'close'; hand: Side; aim: Aim; t: number }
  | { type: 'burst'; hand: Side | 'both'; tier: Tier; charge: number; aim: Aim; t: number; by?: 'lock' }
  | { type: 'give'; hand: Side; open: number; aim: Aim; t: number }
  | { type: 'shield'; hand: Side; on: boolean; aim: Aim; t: number }
  | { type: 'fizzle'; hand: Side; t: number }
export type Hand = {
  present: boolean; open: number; charge: number; shield: boolean; joined: boolean; aim: Aim
  /** Camera only: raised high enough and long enough to make a fist that counts. */
  ready?: boolean
  /** Camera only: 0 open .. 1 closed, from the very frame the fingers start to close. */
  closing?: number
  /** Camera only: 1 while a throw has started and its shot is not yet confirmed (the palm flash). */
  flare?: number
  /** Camera only: resting on something: p 0..1 of the way until the light leaves by itself, aim = that thing. */
  lock?: { p: number; aim: Aim }
  /** Camera only: palm centre in mirrored picture coords 0..1 (= screen coords), predicted to now; size = wrist-to-knuckle in picture heights. */
  at?: { x: number; y: number; size: number }
  /** With the follow zoom `at` is within the player's reach box (= screen); this is the same palm in the camera's picture. */
  cam?: { x: number; y: number; size: number }
  landmarks?: Landmark[]
}
export type LightState = { left: Hand; right: Hand; lean: -1 | 0 | 1; lostMs: number }
export type Profile = { F: number; O: number }
export type Glimpse = { x: number; y: number; size: number; p: number[] }
export type Frame = {
  time: number
  hands: Landmark[][]
  /** metric 3D points per hand, same order as `hands` */
  world?: Landmark[][]
  poses?: Landmark[][]
  /** What the light net saw: hand centres in picture coords 0..1, size in picture heights, p = [fist, half, open]. */
  seen?: Glimpse[]
  sourceWidth?: number
  sourceHeight?: number
  /** The player's reach box in the picture, fractions of it (src/follow.ts). Aim, throws and sizes are measured in it. */
  reach?: { x: number; y: number; w: number; h: number }
}
export type FistOptions = {
  /** True when something at this aim can be given light (director). */
  receiver?: (aim: Aim) => boolean
  /** Chests to snap to (director). */
  targets?: () => Aim[]
  profile?: Profile | null
  config?: Partial<FistConfig>
  /** width / height of the screen the hands are drawn on */
  screenAspect?: () => number
  /** The bench's ear on the gate: every throw the rules let through, as the gate sees it. */
  judged?: (candidate: { t: number; hand: Side; features: number[] }) => void
}

const DEG = Math.PI / 180
const TIPS = [8, 12, 16, 20], MCPS = [5, 9, 13, 17], PALM = [0, 5, 9, 13, 17]
const TAN = Math.tan(36 * Math.PI / 180) // half the walking camera's vertical field of view

/** Openness per finger from how far its joints are bent, in 3D, so a hand pointing at the camera still reads.
 *  Same scale as the distance ratio: straight about 1.9, fist about 0.9. */
export function jointOpenness(w: Landmark[]) {
  return MCPS.map(mcp => {
    const chain = [0, mcp, mcp + 1, mcp + 2, mcp + 3].map(i => w[i])
    const bones = chain.slice(1).map((q, i) => [q.x - chain[i].x, q.y - chain[i].y, (q.z ?? 0) - (chain[i].z ?? 0)])
    let bend = 0
    for (let i = 1; i < bones.length; i++) {
      const a = bones[i - 1], b = bones[i]
      const cos = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(a[0], a[1], a[2]) * Math.hypot(b[0], b[1], b[2]) || 1)
      bend += Math.acos(clamp(cos, -1, 1)) / DEG
    }
    // measured on the tracker: open fingers bend 35..85 degrees in all, a fist 125..170
    return clamp(2.15 - bend / 140, .8, 1.95)
  })
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const median = (v: number[]) => v.length ? [...v].sort((a, b) => a - b)[v.length >> 1] : 9
type Point = { x: number; y: number; z: number }
type Seen = {
  raw: Landmark[]; p: Point[]; S: number; wrist: Point; palm: Point
  o: number; maxFinger: number; curled: number; tilt: number; ratios: number[]
  /** Openness per finger from the joint angles of the 3D points, when the tracker gave them. */
  joints: number[] | null
  /** Known only from the light net: no fingers, only fist, open or in between. */
  blind?: boolean
}

/** x and z are multiplied by the aspect, so every distance is in frame heights. */
function measure(raw: Landmark[], aspect: number, zWeight: number, world?: Landmark[]): Seen | null {
  if (raw.length < 21) return null
  const p: Point[] = raw.map(q => ({ x: q.x * aspect, y: q.y, z: (q.z ?? 0) * aspect * zWeight }))
  if (!p.every(q => Number.isFinite(q.x + q.y + q.z))) return null
  const dist = (a: number, b: number) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y, p[a].z - p[b].z)
  const S = dist(0, 9)
  if (S < .04) return null // specks the tracker finds on chins and collars
  let ratios = TIPS.map((tip, i) => dist(tip, 0) / Math.max(dist(MCPS[i], 0), S * .3))
  // A hand aimed down the lens is foreshortened in the picture, so there its joint angles are read instead.
  // Everywhere else the picture is steadier: 3D guesses at a clenched fist often read as half open.
  const axis = world && world.length >= 21 ? [world[9].x - world[0].x, world[9].y - world[0].y, (world[9].z ?? 0) - (world[0].z ?? 0)] : null
  if (axis && Math.abs(axis[2]) > .7 * Math.hypot(axis[0], axis[1], axis[2])) {
    ratios = jointOpenness(world!)
  }
  const o = ratios.reduce((a, b) => a + b, 0) / 4, maxFinger = Math.max(...ratios)
  const curled = ratios.filter(r => r < FIST.open).length
  const palm = { x: 0, y: 0, z: 0 }
  for (const i of PALM) { palm.x += p[i].x / 5; palm.y += p[i].y / 5; palm.z += p[i].z / 5 }
  const tilt = Math.abs(Math.atan2(p[9].x - p[0].x, p[0].y - p[9].y)) / DEG
  const joints = world && world.length >= 21 ? jointOpenness(world) : null
  return { raw, p, S, wrist: p[0], palm, o, maxFinger, curled, tilt, ratios, joints }
}

/** A hand only the light net saw, as the rules see hands. `o` is the openness its verdict stands for. */
function guess(x: number, y: number, S: number, o: number): Seen {
  const palm = { x, y, z: 0 }, ratios = [o, o, o, o]
  return { raw: [], p: [], S, wrist: { x, y: y + .7 * S, z: 0 }, palm, o, maxFinger: o, curled: o < FIST.open ? 4 : 0, tilt: 0, ratios, joints: null, blind: true }
}

/** Constant velocity in two dimensions (units: picture heights). The noise is the hand's own size times
 *  `noise`, so a near hand and a far one are steadied alike. */
export function createPredictor(cfg: Pick<FistConfig, 'noise' | 'alpha' | 'cameraLag' | 'maxLead' | 'leadFrom' | 'leadFull'>) {
  let x = 0, y = 0, vx = 0, vy = 0, S = 0, t = -Infinity, decel = 0
  return {
    step(mx: number, my: number, size: number, now: number) {
      const dt = (now - t) / 1000
      t = now
      if (!(dt > 0) || dt > .3) { x = mx; y = my; S = size; vx = vy = decel = 0; return }
      const speed = Math.hypot(vx, vy)
      const rx = mx - x - vx * dt, ry = my - y - vy * dt
      const off = Math.hypot(rx, ry) / (cfg.noise * S)
      const a = clamp(cfg.alpha + (1 - cfg.alpha) * (off - 1) / 2, cfg.alpha, .9)
      const b = a * a / (2 - a)
      x += vx * dt + a * rx; y += vy * dt + a * ry
      vx += b * rx / dt; vy += b * ry / dt
      decel = Math.max(0, speed - Math.hypot(vx, vy)) / dt
      S += .5 * (size - S)
    },
    /** Position `ms` after the last reading, plus the camera's own delay. Slow or slowing: little or none. */
    at(ms: number) {
      const speed = Math.hypot(vx, vy)
      const gate = clamp((speed / (S || 1) - cfg.leadFrom) / (cfg.leadFull - cfg.leadFrom), 0, 1)
      let lead = Math.min(ms + cfg.cameraLag, cfg.maxLead) * clamp(1 - (ms - 150) / 250, 0, 1) / 1000
      if (decel > 0) lead = Math.min(lead, speed / (2 * decel)) // it stops there
      return { x: x + vx * lead * gate, y: y + vy * lead * gate, size: S }
    },
    get x() { return x }, get y() { return y }, get vx() { return vx }, get vy() { return vy }
  }
}

function createTrack(side: Side, cfg: FistConfig) {
  return {
    side, born: -1, realAt: -Infinity,  // when MediaPipe itself last saw it
    spot: createPredictor(cfg),
    jumped: false, windup: -1, fistAim: null as Aim | null, closing: 0,
    anchor: { x: 0, y: 0, t: -1 }, still: false,
    seen: null as Seen | null, t: -Infinity, aspect: 4 / 3,
    aim: { yaw: 0, pitch: 0 } as Aim,
    spots: [] as { t: number; x: number; y: number }[],
    lows: [] as { t: number; o: number }[],
    raisedAt: -1, closedAt: -Infinity,
    heights: [] as { t: number; y: number }[], liftedAt: -Infinity, steadyAt: 0,
    recent: [] as { t: number; o: number; curled: number; max: number }[],  // the last fistMs of real frames
    glances: [] as Glance[],                                               // the last half second, for the gate
    fingers: [] as number[],                                               // each finger's openness in the fist
    fist: [] as number[], fistX: 0, fistS: 0, fistSpot: { x: 0, y: 0, S: 1 }, fistAt: -1, openAt: -1, opened: 0, quick: false,  // the armed fist and its throw
    prev: 9, armedAt: -1, low: 9, lowAt: 0, limboAt: -1, giving: false,
    lockFrom: -1, lockSeen: 0, lockMiss: 0, lockOn: null as Aim | null, speed: Infinity,
    spent: null as { x: number; y: number } | null,                        // where this hand last fired from
    shield: false, flatAt: -1, burstAt: -Infinity,
    looseFrom: -1,                                                         // raised and not open since (both fists)
  }
}
type Track = ReturnType<typeof createTrack>

export function createFistDetector(options: FistOptions = {}) {
  const cfg: FistConfig = { ...FIST, ...options.config }
  let profile: Profile | null = options.profile ?? null
  let tracks: Record<Side, Track | null> = { left: null, right: null }
  let out: LightEvent[] = []
  let started = -1, lastHand = -1
  // how big this player's hand is, learned from the frames where it is plainly an open one
  let handSize = 0
  // where each side's real hand was last, so that something else cannot walk off with its name
  let lastSeen: Partial<Record<Side, { t: number; wrist: Point; S: number }>> = {}
  // both fists
  let joinedUntil = -1, joinStart = -1, bigReady = -Infinity, merged = 0
  // lean
  let lean: -1 | 0 | 1 = 0, neutral: number | null = null, poseAt = -Infinity
  let box: Frame['reach']
  // calibration
  let fistSince = -1, openSince = -1, F = 9, O = 0

  const thresholds = () => profile && profile.O - profile.F > cfg.spread
    // learning a player's hands only ever loosens what counts: one tight fist must not rule out the next
    ? { closed: Math.max(cfg.closed, profile.F + cfg.kClosed * (profile.O - profile.F)), open: Math.max(cfg.open, profile.F + cfg.kOpen * (profile.O - profile.F)), full: profile.O }
    : { closed: cfg.closed, open: cfg.open, full: cfg.fullOpen }

  /** Aim straight through a point of the screen. */
  function screenAim(x: number, y: number): Aim {
    x = clamp(x, 0, 1); y = clamp(y, 0, 1)  // a hand can be outside the reach box
    const yaw = Math.atan((x * 2 - 1) * TAN * (options.screenAspect?.() || 16 / 9))
    return { yaw, pitch: Math.atan((1 - y * 2) * TAN * Math.cos(yaw)) }
  }
  /** A real, held fist: a one-off noisy reading does not count. */
  const charged = (track: Track) => track.armedAt >= 0 && track.t - track.armedAt >= cfg.holdProof && track.seen!.o < thresholds().closed
  const holdFor = (track: Track) => charged(track) ? cfg.holdArmed : cfg.holdLost
  /** Where the palm is now, in mirrored picture coords. */
  function predict(track: Track, now: number) {
    const at = track.spot.at(now - track.t)
    return { x: clamp(at.x / track.aspect, 0, 1), y: clamp(at.y, 0, 1), size: at.size }
  }

  function disarm(track: Track) {
    track.recent.length = track.fist.length = 0
    track.fistAt = track.openAt = -1
    track.opened = 0
    track.armedAt = track.limboAt = -1
    track.low = 9
    track.giving = false
    track.lows.length = 0
    track.windup = -1
    track.fistAim = null
  }
  function fizzle(track: Track, t: number) {
    if (track.armedAt >= 0) out.push({ type: 'fizzle', hand: track.side, t })
    disarm(track)
  }
  function setShield(track: Track, on: boolean, t: number) {
    if (track.shield === on) return
    track.shield = on
    out.push({ type: 'shield', hand: track.side, on, aim: track.aim, t })
  }

  /** Where the fist pointed the last time it was closed (a throw carries the hand off), snapped to a chest. */
  function shotAim(track: Track): Aim {
    const aim = track.fistAim ?? track.aim
    let best = cfg.snapDeg * DEG
    let snapped = aim
    for (const target of options.targets?.() ?? []) {
      const gap = Math.hypot(target.yaw - aim.yaw, target.pitch - aim.pitch)
      if (gap < best) { best = gap; snapped = target }
    }
    return { yaw: snapped.yaw, pitch: snapped.pitch }
  }

  /** The last word on a throw. Only real tracker points (which come with 3D ones) can be judged. A big one has
   *  its own proof, the two fists held together. */
  function passes(track: Track, t: number) {
    const { x, y, S } = track.fistSpot
    const near = !options.targets || options.targets().some(target => reach(target, x, y, S, track.aspect) <= cfg.throwReach)
    const least = near || bigArmed(t) ? cfg.gate : cfg.farGate
    if (!least || !track.seen!.joints) return true
    const features = throwFeatures(track.glances, (t - track.armedAt) / 1000)
    options.judged?.({ t, hand: track.side, features })
    return throwScore(features) >= least
  }

  function burst(track: Track, t: number) {
    const charge = Math.max(cfg.minCharge, (t - track.armedAt) / 1000)
    const aim = shotAim(track)
    out.push({ type: 'burst', hand: track.side, tier: tierFor(charge) as Tier, charge, aim, t })
    track.burstAt = t
    track.spent = { x: track.spot.x, y: track.spot.y }
    track.lockFrom = -1
    disarm(track)
  }

  const bigArmed = (t: number) => joinStart >= 0 && t <= joinedUntil && t - joinStart >= cfg.joinMs && t >= bigReady
  function big(t: number) {
    const sides = [tracks.left, tracks.right].filter((x): x is Track => !!x)
    const aims = sides.map(track => shotAim(track))
    const aim = aims.length
      ? { yaw: aims.reduce((a, b) => a + b.yaw, 0) / aims.length, pitch: aims.reduce((a, b) => a + b.pitch, 0) / aims.length }
      : { yaw: 0, pitch: 0 }
    out.push({ type: 'burst', hand: 'both', tier: 'big', charge: (t - joinStart) / 1000, aim, t })
    for (const track of sides) { disarm(track); track.burstAt = t }
    bigReady = t + TIERS.big.cooldown * 1000
    joinStart = joinedUntil = -1
    merged = 0
  }

  /** Hand sizes between a place in the picture (x and y in picture heights, mirrored) and the thing at this aim. */
  function reach(aim: Aim, x: number, y: number, size: number, aspect: number) {
    const sx = (Math.tan(aim.yaw) / (TAN * (options.screenAspect?.() || 16 / 9)) + 1) / 2
    const sy = (1 - Math.tan(aim.pitch) / (Math.cos(aim.yaw) * TAN)) / 2
    return Math.hypot(sx * aspect - x, sy - y) / size
  }

  /** Lock and go. A gap of lockGap is bridged with the last reading. One shot a thing: to shoot it again the hand
   *  has to move on or close. A shield still goes up as it always did: a palm on somebody is both. */
  function lock(track: Track, t: number) {
    const seen = track.seen!
    if (t - track.t > cfg.lockGap) { track.lockFrom = -1; return }
    if (track.t === t) {
      const x = track.spot.x, y = track.spot.y, S = seen.S
      if (track.spent && (seen.o < thresholds().closed || Math.hypot(x - track.spent.x, y - track.spent.y) > cfg.lockLeave * S)) track.spent = null
      let on: Aim | null = null, best = cfg.lockReach * (track.lockFrom >= 0 ? 1.3 : 1)
      for (const target of options.targets?.() ?? []) {
        const d = reach(target, x, y, S, track.aspect)
        if (d <= best) { best = d; on = target }
      }
      const resting = track.speed === Infinity || track.speed * track.aspect / S <= cfg.lockSpeed
      if (on && resting && !track.spent && track.armedAt < 0 && seen.o >= cfg.lockOpen && (seen.blind || seen.tilt <= cfg.lockTilt) &&
          seen.palm.y < cfg.lockY && !options.receiver?.(track.aim)) {
        if (track.lockFrom < 0) { track.lockFrom = t; track.lockSeen = 0 }
        track.lockSeen++
        track.lockMiss = 0
        track.lockOn = on
      // one odd frame decides nothing, two do
      } else if (track.lockFrom >= 0 && ++track.lockMiss >= 2) track.lockFrom = -1
    }
    if (track.lockFrom < 0 || track.lockMiss || track.lockSeen < 3 || t - track.lockFrom < cfg.lockMs) return
    const aim = track.lockOn!
    out.push({ type: 'burst', hand: track.side, tier: 'lance', charge: TIERS.lance.min, aim: { yaw: aim.yaw, pitch: aim.pitch }, t, by: 'lock' })
    track.burstAt = t
    track.spent = { x: track.spot.x, y: track.spot.y }
    track.lockFrom = -1
    disarm(track)
  }

  function calibrate(o: number, t: number) {
    if (profile) return
    if (F > 8 || openSince < 0) {
      if (o < cfg.closed) {
        if (fistSince < 0) fistSince = t
        if (t - fistSince >= cfg.holdMs) F = Math.min(F, o)
      } else fistSince = -1
    }
    if (F < 9 && o >= cfg.open) {
      if (openSince < 0) { openSince = t; O = o }
      O = (O + o) / 2
      if (t - openSince >= cfg.holdMs && O - F > cfg.spread) profile = { F, O }
    } else openSince = -1
  }

  function update(track: Track, seen: Seen, aspect: number, t: number) {
    const prev = track.seen?.o ?? seen.o
    track.prev = prev
    const th = thresholds()
    const before = track.t, fresh = t - before
    if (track.born < 0) track.born = t
    track.seen = seen
    track.t = t
    if (!seen.blind) track.realAt = t
    if (fresh > cfg.holdLost) track.glances.length = 0
    track.glances.push({ t, o: seen.o, ratios: seen.ratios, joints: seen.joints, S: seen.S, x: seen.palm.x, y: seen.palm.y, tilt: seen.tilt })
    while (t - track.glances[0].t > 600) track.glances.shift()

    // position (a single wild frame is ignored; two in a row are believed) and aim
    track.aspect = aspect
    const mx = aspect - seen.palm.x
    const ahead = Math.min(fresh, cfg.maxLead) / 1000
    const wild = fresh < 150 && Math.hypot(mx - track.spot.x - track.spot.vx * ahead, seen.palm.y - track.spot.y - track.spot.vy * ahead) > cfg.jump
    if (wild && !track.jumped) track.jumped = true
    else {
      track.jumped = false
      track.spot.step(mx, seen.palm.y, seen.S, t)
    }
    track.aim = screenAim(track.spot.x / aspect, track.spot.y)

    // palm speed in frame widths per second, over a window so jitter averages out
    if (fresh > cfg.holdLost) track.spots.length = 0
    track.spots.push({ t, x: seen.palm.x / aspect, y: seen.palm.y / aspect })
    while (track.spots.length > 2 && t - track.spots[1].t >= cfg.speedWindow) track.spots.shift()
    const from = track.spots[0]
    const speed = t - from.t >= cfg.speedWindow * .6
      ? Math.hypot(seen.palm.x / aspect - from.x, seen.palm.y / aspect - from.y) / ((t - from.t) / 1000) : Infinity

    const o = seen.o
    track.speed = speed
    if (!seen.blind) calibrate(o, t)
    const openRef = th.open + .12
    track.closing = seen.palm.y < cfg.loweredY ? clamp((openRef - o) / (openRef - th.closed + .08), 0, 1) : 0

    const height = seen.palm.y
    track.heights.push({ t, y: height })
    while (track.heights.length > 1 && t - track.heights[0].t > cfg.riseWindow) track.heights.shift()
    if (track.heights.some(h => h.y - height >= cfg.shieldRise)) track.liftedAt = t
    if (!seen.blind && o >= th.open && height < cfg.loweredY) handSize = handSize ? handSize + .1 * (seen.S - handSize) : seen.S
    const inFace = Math.abs(.5 - seen.palm.x / aspect) < cfg.faceX && height > cfg.faceTop && height < cfg.faceBottom
    // tracked without a break since when (a shape on a face comes and goes)
    if (fresh > cfg.continuity * 1.5) track.steadyAt = t
    if (height < cfg.raisedY) { if (track.raisedAt < 0) track.raisedAt = t }
    else if (height > cfg.loweredY) track.raisedAt = -1
    if (o < th.closed) track.closedAt = t
    // beside a fist, a hand that is merely not open counts as the other one
    if (o < th.open && seen.maxFinger < cfg.closedFinger && track.raisedAt >= 0 && seen.S >= cfg.armSize) { if (track.looseFrom < 0) track.looseFrom = t }
    else track.looseFrom = -1

    if (track.shield) {
      if (o < cfg.shieldDrop || seen.palm.y > cfg.shieldDropY || seen.tilt > cfg.shieldDropDeg) {
        setShield(track, false, t)
        track.flatAt = -1
      } else {
        track.lows.length = 0
        return
      }
    }

    const fist = o < th.closed && seen.maxFinger < cfg.closedFinger
    if (track.armedAt < 0) {
      const recent = track.recent
      if (fresh > cfg.holdLost) recent.length = 0
      recent.push({ t, o, curled: seen.curled, max: seen.maxFinger })
      while (recent.length > 1 && t - recent[1].t >= cfg.fistMs - 10) recent.shift()
      // one flickering finger or one odd frame decides nothing: the whole stretch must read as a fist
      if (fist && seen.S >= Math.max(cfg.armSize, cfg.sizeOfHand * handSize) && (!inFace || t - track.steadyAt >= cfg.faceMs) && recent[0].o < th.closed && track.raisedAt >= 0 && t - track.raisedAt >= cfg.raisedMs && recent.length >= 2 && t - recent[0].t >= cfg.fistMs - 10 &&
          median(recent.map(s => s.o)) < th.closed && median(recent.map(s => s.curled)) >= 3 && median(recent.map(s => s.max)) < cfg.closedFinger) {
        track.armedAt = recent[0].t
        track.fist = recent.filter(s => s.o < th.closed).map(s => s.o)
        track.fistAt = t
        track.fistX = seen.palm.x
        track.fistS = seen.S
        track.low = median(track.fist)
        track.fingers = [...seen.ratios]
        track.fistAim = track.aim
        track.fistSpot = { x: track.spot.x, y: track.spot.y, S: seen.S }
        track.lows.push({ t, o })
        out.push({ type: 'close', hand: track.side, aim: track.aim, t })
      }
    } else {
      // lowered to the desk or lap: the fist is given up
      if (o < th.closed && track.raisedAt < 0) { fizzle(track, t); return }
      track.low = Math.min(track.low, Math.max(o, track.prev))
      track.lows.push({ t, o })
      while (track.lows.length > 1 && t - track.lows[1].t >= cfg.giveWindow) track.lows.shift()
      const climbed = o - Math.min(...track.lows.map(s => s.o))
      if (o <= track.low + .12) track.lowAt = t
      const opening = o > th.closed
      // GIVE is context first: someone can receive, and the hand is opening slowly.
      const gentle = opening && climbed < cfg.giveRise && !!options.receiver?.(track.aim)
      const full = o >= th.open && o - track.low >= cfg.rise
      // A throw goes from the fist to open quickly and stays there. A moving fist never gets there,
      // and a spike that is gone on the next frame is not believed. Frames lost to blur do not count against it.
      const level = median(track.fist)
      if (o <= Math.min(level + .12, th.closed)) {
        track.fistAt = t
        track.fistAim = track.aim
        track.fistSpot = { x: track.spot.x, y: track.spot.y, S: seen.S }
        track.fingers = track.fingers.map((v, i) => v + .35 * (seen.ratios[i] - v))
        track.fist.push(o)
        if (track.fist.length > 30) track.fist.shift()
      }
      if (o >= th.open && (track.opened || o - level >= cfg.rise) && seen.S >= cfg.shrunk * track.fistS) {
        if (!track.opened++) {
          track.openAt = t
          // the opening may be hidden by blur, but only an unmistakable fist is excused that
          track.quick = t - track.fistAt <= cfg.riseMs || track.fistAt === before && level <= cfg.sureFist
        }
      } else track.opened = 0
      // Motion: one frame of fast opening lights the palm, the next one confirms it or takes it back.
      const rise = o - level
      const second = (v: number[]) => [...v].sort((a, b) => a - b)[1]
      const wholeHand = second(seen.ratios) >= Math.min(cfg.fingerOpen, th.open) && second(seen.ratios.map((v, i) => v - track.fingers[i])) >= cfg.fingerRise
      let thrown = wholeHand && track.quick && track.opened >= cfg.openFrames
      // a flash that is not confirmed within two frames was not a throw
      if (track.windup >= 0 && (rise < cfg.windupRise || t - track.windup > 90)) track.windup = -1
      if (track.windup >= 0) {
        if (wholeHand && rise >= .8 * cfg.rise && o >= th.open - .05) thrown = true
      } else if (!gentle && !track.giving && fresh < 110 && rise >= cfg.windupRise && track.prev < th.open && level < th.closed - .09 && seen.S >= cfg.shrunk * track.fistS &&
          (o - track.prev >= cfg.windupStep || seen.S >= cfg.windupGrow * track.fistS)) {
        track.windup = t
      }
      if (track.giving && !opening) { disarm(track); return }
      if (gentle && full) track.giving = true
      if (track.giving || (gentle && t - track.lowAt >= cfg.giveWindow)) {
        const open = clamp((o - th.closed) / (th.full - th.closed), 0, 1)
        out.push({ type: 'give', hand: track.side, open, aim: track.aim, t })
        track.spent = { x: track.spot.x, y: track.spot.y }  // the hand that has just given does not then throw at whoever stands there
        if (open >= 1) disarm(track)
        return
      }
      if (thrown && passes(track, t)) {
        if (bigArmed(t)) big(t)
        else burst(track, t)
        return
      }
      if (track.windup >= 0) return
      if (opening) {
        if (track.limboAt < 0) track.limboAt = t
        else if (t - track.limboAt > cfg.limbo) fizzle(track, t)
      } else track.limboAt = -1
      return
    }

    // shield: a flat, upright, raised, still palm
    const flat = !seen.blind && o >= Math.min(cfg.flat, th.full) && seen.tilt <= cfg.shieldDeg &&
      seen.palm.y < cfg.shieldY && (seen.palm.y < cfg.shieldHigh || t - track.liftedAt < cfg.riseWindow) && speed < cfg.shieldSpeed &&
      t - track.closedAt >= cfg.shieldAfterFist
    if (!flat) track.flatAt = -1
    else {
      if (track.flatAt < 0) track.flatAt = t
      const wait = t - track.burstAt < 1000 ? cfg.shieldAfterBurstMs : cfg.shieldMs
      if (t - track.flatAt >= wait) setShield(track, true, t)
    }
  }

  function updateLean(pose: Landmark[], aspect: number, t: number) {
    const nose = pose[0], a = pose[11], b = pose[12]
    if (!nose || !a || !b || Math.min(a.visibility ?? 1, b.visibility ?? 1, nose.visibility ?? 1) < .5) return
    const width = Math.abs(a.x - b.x) * aspect
    if (width < .08) return
    const dt = Math.min(1, (t - poseAt) / 1000)
    poseAt = t
    const x = (1 - nose.x) * aspect
    if (neutral === null) neutral = x
    const off = (x - neutral) / width
    if (lean === 0) {
      if (Math.abs(off) > cfg.leanOn) lean = off > 0 ? 1 : -1
    } else if (off * lean < cfg.leanOff) lean = 0
    if (Math.abs(off) < cfg.leanStill) neutral += (x - neutral) * (1 - Math.exp(-dt / cfg.leanDrift))
  }

  /** Feed one camera frame. Returns the events it caused. */
  function push(frame: Frame): LightEvent[] {
    out = []
    const t = frame.time
    if (started < 0) started = t
    let aspect = frame.sourceWidth && frame.sourceHeight ? frame.sourceWidth / frame.sourceHeight : 4 / 3
    const pose = frame.poses?.[0]
    if (pose) updateLean(pose, aspect, t)
    else if (t - poseAt > cfg.poseLost) lean = 0

    // from here on everything is measured within the player's reach, so it is the same at any distance
    const picture = frame.hands, own = box = frame.reach
    if (own) {
      aspect *= own.w / own.h
      frame = { ...frame, hands: picture.map(h => h.map(p => ({ x: (p.x - own.x) / own.w, y: (p.y - own.y) / own.h, z: (p.z ?? 0) / own.w }))),
        seen: frame.seen?.map(g => ({ ...g, x: (g.x - own.x) / own.w, y: (g.y - own.y) / own.h, size: g.size / own.h })) }
    }
    const th = thresholds()
    const measured = frame.hands.map((h, i) => {
      const s = measure(h, aspect, cfg.zWeight, frame.world?.[i])
      if (s) s.raw = picture[i]  // drawers lay the points on the camera's picture
      return s
    }).filter((s): s is Seen => !!s)
    // a much smaller shape overlapping a hand is a piece of it, or a face behind it
    const all = measured.filter(s => !measured.some(big => big !== s && s.S < cfg.twin * big.S &&
      Math.hypot(s.palm.x - big.palm.x, s.palm.y - big.palm.y) < 1.5 * big.S))
    const glimpses = (frame.seen ?? []).map(g => ({ x: g.x * aspect, y: g.y, S: g.size, fist: g.p[0], open: g.p[2], used: false }))
    // a speck MediaPipe calls a hand and the net sees nothing at (a collar, a poster) must not take a hand's place
    if (frame.seen) for (let i = all.length - 1; i >= 0; i--) {
      const s = all[i]
      if (s.S < cfg.netSpeck && !glimpses.some(g => Math.hypot(s.palm.x - g.x, s.palm.y - g.y) < 1.5 * g.S)) all.splice(i, 1)
    }
    for (const g of glimpses) {
      // the same hand as one MediaPipe reports: it only speaks up when it is sure of a fist and that reading is not
      const same = all.find(s => Math.hypot(s.palm.x - g.x, s.palm.y - g.y) < 1.2 * Math.max(s.S, g.S))
      if (!same) continue
      g.used = true
      if (g.fist >= cfg.netOver && g.fist > g.open && same.o >= th.closed && same.o < th.open) {
        same.o = same.maxFinger = th.closed - .15
        same.curled = 4
        same.ratios = [same.o, same.o, same.o, same.o]
        same.joints = null
      }
    }

    // drop tracks that have been gone too long
    for (const side of ['left', 'right'] as const) {
      const track = tracks[side]
      if (track && t - track.t > holdFor(track)) {
        // a joined hand hidden behind its partner is not a loss
        if (t > joinedUntil) fizzle(track, t)
        setShield(track, false, t)
        tracks[side] = null
      }
    }

    // Fists pressed together are often seen as a single fist. Two open hands flying apart from it is the big one.
    const armed = [tracks.left, tracks.right].filter((x): x is Track => !!x && x.armedAt >= 0)
    const other = armed.length === 1 ? tracks[armed[0].side === 'left' ? 'right' : 'left'] : null
    if (armed.length === 1 && !(other && t - other.t <= cfg.joinGap && t - other.born > cfg.joinGap) && all.length === 2 && all.every(s => s.o >= cfg.bigOpen) && Math.min(all[0].S, all[1].S) >= cfg.bigSame * Math.max(all[0].S, all[1].S) &&
        t >= bigReady && t - armed[0].armedAt >= cfg.joinMs) {
      const { fistX, seen: from } = armed[0], [a, b] = all
      // one to each side of where the one fist was made
      if (Math.abs(1 - fistX / aspect - .5) < .2 && (a.palm.x - fistX) * (b.palm.x - fistX) < 0 &&
          Math.abs(a.palm.x - b.palm.x) > 2 * from!.S) {
        out.push({ type: 'burst', hand: 'both', tier: 'big', charge: (t - armed[0].armedAt) / 1000, aim: shotAim(armed[0]), t })
        bigReady = t + TIERS.big.cooldown * 1000
        tracks = { left: null, right: null }
        lastSeen = {}
        joinStart = joinedUntil = -1
      }
    }

    // identity = nearest previous wrist, closest pairs first
    const pairs: { side: Side; i: number; d: number }[] = []
    for (const side of ['left', 'right'] as const) {
      const track = tracks[side]
      if (!track?.seen) continue
      const last = track.seen
      all.forEach((s, i) => {
        const armed = charged(track)
        // A fist thrown to the side vanishes for a moment (edge-on, blurred) and comes back where it was
        // heading, which can be well away from where it was last seen.
        const gap = t - track.t
        const ahead = armed && gap > cfg.continuity && gap <= cfg.riseMs ? gap / 1000 : 0
        const d = Math.min(Math.hypot(s.wrist.x - last.wrist.x, s.wrist.y - last.wrist.y),
          Math.hypot(s.wrist.x - last.wrist.x + track.spot.vx * ahead, s.wrist.y - last.wrist.y - track.spot.vy * ahead))
        const near = t - track.t <= cfg.continuity
          ? d <= cfg.wristJump * (armed ? 1.5 : 1) * last.S && Math.abs(s.S / last.S - 1) <= cfg.sizeJump * (armed ? 2 : 1)
          : d <= (armed ? cfg.returnArmed : cfg.returnDist) * last.S
        if (near) pairs.push({ side, i, d })
      })
    }
    pairs.sort((a, b) => a.d - b.d)
    const taken = new Set<number>(), matched = new Map<Side, Seen>()
    for (const { side, i } of pairs) {
      if (taken.has(i) || matched.has(side)) continue
      taken.add(i)
      matched.set(side, all[i])
    }
    // Hands MediaPipe has lost: the net looks where each was last (and where it was heading).
    const lost: [Side, Seen][] = []
    for (const side of ['left', 'right'] as const) {
      const track = tracks[side]
      if (!track?.seen || matched.has(side)) continue
      const last = track.seen, ahead = Math.min(t - track.t, cfg.riseMs) / 1000
      const hx = aspect - track.spot.x - track.spot.vx * ahead, hy = track.spot.y + track.spot.vy * ahead
      let best = null, far = cfg.netReach * last.S
      for (const g of glimpses) {
        if (g.used) continue
        const d = Math.min(Math.hypot(g.x - last.palm.x, g.y - last.palm.y), Math.hypot(g.x - hx, g.y - hy))
        if (d < far) { far = d; best = g }
      }
      if (!best) continue
      // unarmed, only a fist is worth holding on to: anything else the net says there is a shape, not this hand
      // (and an open one that is gathering its light)
      if (track.armedAt < 0 && !(best.fist >= cfg.netFist && best.fist > best.open) &&
        !(track.lockFrom >= 0 && best.open >= cfg.netOpen && best.open > best.fist)) continue
      best.used = true
      const o = best.fist >= cfg.netFist && best.fist > best.open ? th.closed - .25
        : best.open >= cfg.netOpen && best.open > best.fist ? th.open + .3 : (th.closed + th.open) / 2
      lost.push([side, guess(best.x, best.y, last.S, o)])
    }

    all.forEach((s, i) => {
      if (taken.has(i)) return
      // Near a hand that is not otherwise accounted for: it is that hand, moved fast or grown (coming up from
      // the lap). Never a second one. A charged fist is left to the stricter rule above.
      const moved = (['left', 'right'] as const).find(side => {
        const last = !matched.has(side) && tracks[side]?.seen
        return last && Math.hypot(s.wrist.x - last.wrist.x, s.wrist.y - last.wrist.y) <= cfg.returnArmed * last.S
      })
      if (moved) {
        if (tracks[moved]!.armedAt < 0) matched.set(moved, s)
        return
      }
      // the same hand reported twice, or a second track about to be laid over one that is there
      const onTop = (m: Seen) => Math.hypot(m.palm.x - s.palm.x, m.palm.y - s.palm.y) < cfg.oneHand * Math.max(m.S, s.S)
      if ([...matched.values()].some(onTop) || (['left', 'right'] as const).some(side => {
        const track = tracks[side]
        return track?.seen && t - track.t <= cfg.holdLost && onTop(track.seen)
      })) return
      const home: Side = 1 - s.wrist.x / aspect < .5 ? 'left' : 'right'
      const free = (side: Side) => {
        const last = lastSeen[side]
        return !tracks[side] && !(last && t - last.t < cfg.keepSide && Math.hypot(s.wrist.x - last.wrist.x, s.wrist.y - last.wrist.y) > cfg.returnArmed * last.S)
      }
      const other: Side = home === 'left' ? 'right' : 'left'
      const side = free(home) ? home : free(other) ? other : null
      if (!side) return
      tracks[side] = createTrack(side, cfg)
      matched.set(side, s)
    })

    for (const [side, s] of lost) if (!matched.has(side)) matched.set(side, s)
    // and a fist MediaPipe never found at all (a dim room, knuckles first)
    for (const g of glimpses) {
      // only a raised one: resting hands in a lap read half closed, and must not take a side's name
      if (g.used || g.y >= cfg.raisedY || g.fist < cfg.netBirth || g.fist <= 2 * g.open) continue
      if ([...matched.values()].some(m => Math.hypot(m.palm.x - g.x, m.palm.y - g.y) < 1.5 * Math.max(m.S, g.S))) continue
      const home: Side = 1 - g.x / aspect < .5 ? 'left' : 'right', away: Side = home === 'left' ? 'right' : 'left'
      const side = !tracks[home] ? home : !tracks[away] ? away : null
      if (!side) continue
      tracks[side] = createTrack(side, cfg)
      matched.set(side, guess(g.x, g.y, g.S, th.closed - .25))
    }

    if (joinStart >= 0 && t > joinedUntil) joinStart = joinedUntil = -1

    if (matched.size || all.length) lastHand = t
    for (const [side, s] of matched) {
      const track = tracks[side]!, a = track.anchor
      // small and motionless for a second (a shape on a chin, a picture on a wall) is not a hand
      if (a.t < 0 || s.S >= cfg.stillSize || Math.hypot(s.palm.x - a.x, s.palm.y - a.y) > cfg.stillMove) {
        track.anchor = { x: s.palm.x, y: s.palm.y, t }
        track.still = false
      } else if (t - a.t > cfg.stillMs) track.still = true
      if (track.still && track.armedAt < 0) {
        setShield(track, false, t)
        track.seen = s
        track.t = t
        continue
      }
      lastSeen[side] = { t, wrist: s.wrist, S: s.S }
      update(track, s, aspect, t)
    }

    // whatever they were called when they appeared, of two hands the one on the player's left is the left one
    const a = tracks.left, b = tracks.right
    if (a?.seen && b?.seen && t - a.t <= cfg.joinGap && t - b.t <= cfg.joinGap && (b.seen.palm.x - a.seen.palm.x) / aspect > cfg.crossed) {
      setShield(a, false, t)
      setShield(b, false, t)
      a.side = 'right'
      b.side = 'left'
      tracks = { left: b, right: a }
      lastSeen = {}
    }

    for (const track of [tracks.left, tracks.right]) if (track?.seen && cfg.lockMs) lock(track, t)

    // a throw that started and then blurred out of sight was still a throw
    for (const track of [tracks.left, tracks.right]) {
      if (track && track.windup >= 0 && track.t < t && t - track.windup < 100 && track.seen!.o >= th.open && passes(track, track.t)) {
        if (bigArmed(t)) big(t)
        else burst(track, t)
      }
    }

    // both fists: close together, one armed and the other armed or at least not open (the tracker often reads one
    // of the two as half closed); either one's throw then fires the big one
    const { left: l, right: r } = tracks
    if (l && r && t - l.t <= cfg.joinGap && t - r.t <= cfg.joinGap) {
      const gap = Math.hypot(l.seen!.palm.x - r.seen!.palm.x, l.seen!.palm.y - r.seen!.palm.y) / Math.max(l.seen!.S, r.seen!.S)
      const since = (a: Track, b: Track) => a.armedAt < 0 ? Infinity : b.armedAt >= 0 ? Math.max(a.armedAt, b.armedAt) : b.looseFrom < 0 ? Infinity : Math.max(a.armedAt, b.looseFrom)
      const from = Math.min(since(l, r), since(r, l))
      if (gap <= cfg.joinDist && from < Infinity) {
        if (joinStart < 0) joinStart = from
        joinedUntil = t + cfg.joinGrace
      // fists plainly pulled apart again
      } else if (gap > cfg.joinDist * 1.5 && l.seen!.o < th.open && r.seen!.o < th.open) joinStart = joinedUntil = -1
    }

    // merged hands read as one and may not match either track
    merged = bigArmed(t) && all.length && all.every(s => s.o >= th.open) ? merged + 1 : 0
    if (merged >= 2) big(t)
    return out
  }

  function state(now: number): LightState {
    const th = thresholds()
    const hand = (side: Side): Hand => {
      const track = tracks[side]
      if (!track?.seen || track.still || now - track.t > holdFor(track)) return idleHand()
      // a shape only the net sees is not drawn as a hand until it has made a fist that counts
      if (track.seen.blind && track.armedAt < 0 && track.t - track.realAt > cfg.holdLost) return idleHand()
      // held through a gap: the hand stays where it last was rather than dropping away
      const at = predict(track, now)
      return {
        present: true, at,
        cam: box && (p => ({ x: 1 - box!.x - (1 - p.x / track.aspect) * box!.w, y: box!.y + p.y * box!.h, size: p.size * box!.h }))(track.spot.at(now - track.t)),
        open: track.windup >= 0 ? 1 : clamp((track.seen.o - th.closed) / (th.full - th.closed), 0, 1),
        // armed: seconds held. Not yet: a faint start of it, from the first closing frame.
        charge: track.armedAt >= 0 ? (now - track.armedAt) / 1000 : track.closing > cfg.glowFrom && !track.shield ? track.closing * cfg.glowCharge : 0,
        closing: track.closing,
        flare: track.windup >= 0 ? 1 : 0,
        shield: track.shield,
        lock: track.lockFrom >= 0 ? { p: clamp((now - track.lockFrom) / cfg.lockMs, 0, 1), aim: track.lockOn! } : undefined,
        joined: joinStart >= 0 && now <= joinedUntil,
        ready: track.raisedAt >= 0 && now - track.raisedAt >= cfg.raisedMs,
        aim: screenAim(at.x, at.y),
        // none for a hand only the light net can see: drawers that want points must find none, not an empty list
        landmarks: track.seen.raw.length ? track.seen.raw : undefined,
      }
    }
    return { left: hand('left'), right: hand('right'), lean, lostMs: lastHand < 0 ? (started < 0 ? 0 : now - started) : Math.max(0, now - lastHand) }
  }

  /** A caught lamp jumps that fist to FULL. */
  function fill(hand: Side | 'both') {
    for (const side of hand === 'both' ? ['left', 'right'] as const : [hand]) {
      const track = tracks[side]
      if (track && track.armedAt >= 0) track.armedAt = track.t - TIERS.full.min * 1000
    }
  }

  function reset() {
    out = []
    box = undefined
    tracks = { left: null, right: null }
    joinStart = joinedUntil = -1
    lean = 0
    neutral = null
    lastHand = started = -1
    lastSeen = {}
    handSize = 0
  }

  return {
    push, state, reset, fill, config: cfg,
    get profile() { return profile },
    set profile(value: Profile | null) { profile = value; F = 9; O = 0; fistSince = openSince = -1 },
    /** The last reading of each hand, for the bench. */
    seen: (side: Side) => tracks[side]?.seen ?? null,
    /** Raw openness per hand, for the practice readout. */
    openness: () => ({ left: tracks.left?.seen?.o ?? null, right: tracks.right?.seen?.o ?? null }),
    thresholds,
  }
}
