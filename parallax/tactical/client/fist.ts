// BLACKOUT hand detector (DESIGN item 1). Three acts: an open palm at somebody shoots, both hands up in front
// of the face block, a squeezed fist opened again is the same shot, stronger. Pure: no DOM, no camera, no clock of its own.
//   const d = createFistDetector({ receiver, targets })
//   const events = d.push(frame)   // once per camera frame, frame.time = capture time (ms)
//   const light  = d.state(nowMs)  // once per render frame
// createCameraSource() in camera-source.ts wraps it around the webcam; it is re-exported here.
// Contract: light-events.js. Landmarks are MediaPipe image coords (unmirrored); mirroring happens here.
import { TIERS, idleHand } from './light-events.js'
import type { Landmark } from '../../src/tracking'

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore -- the .ts ending lets Node load this file without a build
export { createCameraSource } from './camera-source.ts'

/** Every threshold. Tune here, or pass `config` (the practice page edits it live). */
export const FIST = {
  // openness o = mean over four fingers of |tip-wrist| / |mcp-wrist|
  closed: 1.34, open: 1.5, fullOpen: 1.85,
  closedFinger: 1.65,   // any one finger this straight = not a fist (pointing, OK sign)
  // a fist: a hand is raised, then holds it
  raisedY: .75, loweredY: .78, raisedMs: 100,  // palm height in picture heights; desk and lap hands do nothing
  fistMs: 150,          // the median of this long must be a fist, three fingers of four curled
  shrunk: .75,          // an 'open' hand much smaller than the fist was is a fist half out of the picture
  // where a face is, mirrored picture coords: a fist found there has to be tracked a while before it counts
  faceX: .12, faceTop: .2, faceBottom: .65, faceMs: 300,
  sizeOfHand: .55,      // of the player's own open hand: anything smaller is not one of theirs
  armSize: .06,         // smaller than this (wrist to knuckle, picture heights) is a shape on a chin, not a fist
  // the light follows the hand's closing from the very first frame
  glowFrom: .15, glowCharge: .09,
  // The palm: an open hand resting on something it can hit (options.targets) sends its light there, and goes on
  // sending it, one shot a beat, until the hand closes, drops or leaves. Lengths are the player's own hand sizes
  // (wrist to knuckle), so it is the same near and far.
  lockMs: 550, beatMs: 800, lockReach: .85, lockSpeed: 1.2,   // ms to gather · ms between shots · hand sizes · hand sizes a second still "resting"
  lockGap: 250,                              // ms the hand may go unseen on the way (dim rooms)
  lockOpen: 1.5, lockTilt: 18,               // fingers out and hand upright (degrees): a talking hand is seldom both
  // A palm that leans more, up to tiltMax, is not ignored: close (hand sizes) to what it is on, it counts at tiltRate.
  tiltMax: 35, tiltRate: .3, leanReach: .6,
  lockY: .8, lowOn: .9,                      // palm height it may rest at; lower, down to lowOn, if something is there
  // The beat goes on only while the palm stays put. Once that is broken, the same thing is shot again from the same
  // place only after rearmMs, or at once if the hand has moved lockLeave hand sizes, closed or dropped.
  lockLeave: .6, rearmMs: 3000,
  // How squarely the palm (or back) must face the camera, 0..1. Talking hands are seen mostly sideways or flat:
  // on real footage of people gesturing this one number is what keeps a shot from being an accident.
  lockFacing: .9, backFrom: .5, backSure: .6, // or turned this far, if the light net is this sure it is open
  speedWindow: 200,                          // ms over which a palm's speed is taken
  riseMs: 250,                               // how far ahead a fast hand is looked for after a short loss
  // A gather once begun remembers. Frames where the hand is lost, turned or half read count with the rest for up to
  // holdGather ms after the last good one (a hand gone altogether is dropped at holdLost), so long as cleanShare
  // of the frames MediaPipe did see were good. A palm
  // turned as far as stickFacing still adds, at stickRate.
  holdGather: 600, cleanShare: .5, stickFacing: .6, stickRate: .5,
  // The squeeze: a fist held this long and opened again makes the palm's next shot the big one; longer, wider.
  squeezeMs: 450, bigMs: 1300, squeezeKeep: 1800,
  // The reach: where a thing wants giving, an open hand resting on it gives: nothing for reachMs, then open
  // climbs 0..1 over giveMs, and again after giveRest.
  reachMs: 200, giveMs: 800, giveRest: 600,
  // where anything at all may be given to (the director says so: a long answer, the lesson, the last lamp) a palm
  // on a listed thing still sends, but only after this long: the reach has had its turn
  longMs: 1200,
  // The block: both hands up in front of the face, open or not, blurred or not.
  blockX: .24, blockTop: .1, blockY: .55,    // within this far of the middle (picture widths) and between these heights
  blockApart: 4,                             // no further apart than this many hand sizes
  blockMs: 450, blockHold: 350,              // ms to raise it · ms it outlives a hand lost or strayed
  zWeight: 1,           // how much of MediaPipe's depth to use in distances. 0 = flat picture only
  minCharge: .15,       // s
  limbo: 900,           // ms allowed between closed and open before the charge drains
  // optional per-player calibration: closed = F + kClosed (O-F), open = F + kOpen (O-F)
  kClosed: .25, kOpen: .55, spread: .4, holdMs: 250,
  // the light net (src/light-net.js), a second pair of eyes for hands MediaPipe loses: clenched, blurred, dim
  netBlock: .35,               // two shapes the net is this sure of, before the face, are two hands: enough for the block
  netFist: .45, netOpen: .3,  // this sure, and it is a fist, or an open hand
  // While the game is teaching (a target says `easy`) a raised open hand near it is enough: within easyReach hand
  // sizes, turned as far as backFrom. What those first shots read is how this player's hand reads to this camera,
  // and afterwards that much (less ownSlack, never under ownLeast) faces the camera squarely enough.
  easyReach: 4, ownLeast: .7, ownSlack: .05,
  netShut: .6,                 // this sure before a gathering hand MediaPipe lost counts as closed
  netOpenBirth: .35,           // a raised open hand only the net sees, on a target, is a hand (a dark room)
  netKeep: 1000,               // ms after MediaPipe last saw a hand that the net's open reading still follows it
  netBirth: .45,               // this sure of a fist (and twice as sure as of anything else) starts a hand MediaPipe never saw
  netSpeck: .075,              // MediaPipe hands smaller than this that the net sees nothing at are not hands
  netOver: .5,                // this sure of a fist, it outvotes a half-open reading of the same hand
  netReach: 2.5,               // how far (hand sizes) from where a hand was last it may be found again
  // loss and bad frames
  holdLost: 400, returnDist: 2.5, sizeJump: .4, wristJump: 2, continuity: 110,
  // a charged fist survives motion blur this long, and may come back further off
  holdArmed: 1000, returnArmed: 3.5, holdProof: 150,  // only a fist held this long (ms) earns it
  // A hand that turns up while the other is there is believed on its third sighting, or on its second if the third
  // would come later than sureMs (a slow camera). Until then it is not shown, and one miss at most is forgiven; for
  // youngMs after that it is not held through a loss. A flicker is so never a second hand.
  sureSeen: 3, sureMs: 150, sureGap: 50, youngMs: 300,
  // things that are not the player's hand: their own face (below), a speck beside a real one, a shape that never moves
  // The head, from the body (frame.body): this far round the nose, in shoulder widths. Something there, no bigger
  // than headBig of that, without spread fingers, is a hand only if one walked there, in steps of headStep hand sizes.
  headReach: .35, headBig: 1.5, headStep: 1.2, headKeep: 3000,
  oneHand: .9, crossed: .08,  // nearer than this many hand sizes is one hand; left of the other is 'left'
  twin: .55, stillSize: .07, stillMs: 1000, stillMove: .015, keepSide: 500,
  // where the hand is: a constant-velocity predictor. A reading within `noise` hand sizes of the prediction is
  // jitter (trusted alpha), one far off is movement (trusted fully).
  noise: .05, alpha: .3, jump: .25,
  cameraLag: 25, maxLead: 60,  // ms of prediction: camera delay plus data age, capped
  leadFrom: 1.0, leadFull: 3.5,  // hand sizes per second: below the first there is no lead, so a still hand is still
  // lean, in shoulder widths
  leanOn: .28, leanOff: .18, leanStill: .15, leanDrift: 4, poseLost: 700,
}
export type FistConfig = typeof FIST

export type Tier = 'spark' | 'lance' | 'full' | 'big'
/** `gather`: seconds an open palm must rest on this target before it sends, where the usual is lockMs.
 *  `easy`: the player is being taught on it, so ask less of the hand. */
export type Aim = { yaw: number; pitch: number; gather?: number; easy?: boolean }
/** An open palm gathering at a target: which hand, how far along, and the object targets() listed. */
export type Gathering = { hand: Side; k: number; target: Aim }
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
  /** Camera only: 1 while a shot is starting (the palm flash). */
  flare?: number
  /** Camera only: resting on something: p 0..1 of the way until the light leaves by itself, aim = that thing. */
  lock?: { p: number; aim: Aim }
  /** Camera only: palm centre in mirrored picture coords 0..1 (= screen coords), predicted to now; size = wrist-to-knuckle in picture heights. */
  at?: { x: number; y: number; size: number }
  /** With the follow zoom `at` is within the player's reach box (= screen); this is the same palm in the camera's picture. */
  cam?: { x: number; y: number; size: number }
  landmarks?: Landmark[]
}
export type LightState = { left: Hand; right: Hand; lean: -1 | 0 | 1; lostMs: number; gathering?: () => Gathering | null }
export type Profile = { F: number; O: number }
export type Glimpse = { x: number; y: number; size: number; p: number[] }
export type Frame = {
  time: number
  hands: Landmark[][]
  /** metric 3D points per hand, same order as `hands` */
  world?: Landmark[][]
  poses?: Landmark[][]
  /** The player's body as last looked at, in picture coords: says where their head is (lean is `poses`). */
  body?: Landmark[]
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
  /** 0..1: 1 = palm or back square to the camera, 0 = edge on or flat. */
  facing: number
  netOpen?: number  // how sure the light net is that this hand is open, when it looked at it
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
  let facing = 1
  if (world && world.length >= 21) {
    const v = (i: number) => [world[i].x - world[0].x, world[i].y - world[0].y, (world[i].z ?? 0) - (world[0].z ?? 0)]
    const a = v(5), b = v(17)
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    facing = Math.abs(n[2]) / (Math.hypot(n[0], n[1], n[2]) || 1)
  }
  return { raw, p, S, wrist: p[0], palm, o, maxFinger, curled, tilt, ratios, joints, facing }
}

/** A hand only the light net saw, as the rules see hands. `o` is the openness its verdict stands for. */
function guess(x: number, y: number, S: number, o: number): Seen {
  const palm = { x, y, z: 0 }, ratios = [o, o, o, o]
  return { raw: [], p: [], S, wrist: { x, y: y + .7 * S, z: 0 }, palm, o, maxFinger: o, curled: o < FIST.open ? 4 : 0, tilt: 0, ratios, joints: null, blind: true, facing: 1 }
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
    jumped: false, fistAim: null as Aim | null, closing: 0,
    anchor: { x: 0, y: 0, t: -1 }, still: false,
    seen: null as Seen | null, t: -Infinity, aspect: 4 / 3,
    aim: { yaw: 0, pitch: 0 } as Aim,
    spots: [] as { t: number; x: number; y: number }[],
    raisedAt: -1, steadyAt: 0,
    recent: [] as { t: number; o: number; curled: number; max: number }[],  // the last fistMs of real frames
    fist: [] as number[], fistS: 0, fistSpot: { x: 0, y: 0, S: 1 }, opened: 0,  // the armed fist and its opening
    armedAt: -1, limboAt: -1,
    // the palm: when it started gathering for the next shot, and on what
    lockFrom: -1, palmAt: 0, lockBad: 0, lockSeen: 0, lockOnAt: -1, lockMiss: 0, lockOn: null as Aim | null, speed: Infinity,
    spent: null as { x: number; y: number; t: number; on: Aim } | null,      // where this hand last fired from, at what
    // open and raised: holding light, since when
    upFrom: -1, shut: 0, wait: 1,
    // reaching: since when, on what, and the long answer given
    reachFrom: -1, reachSeen: 0, longAt: -1,
    big: null as { held: number; until: number } | null,                    // a squeeze waiting for its shot
    /** A place has taken this hand's light for itself (a flame carried): it does not shoot. */
    held: false,
    shield: false,
    /** Seen somewhere a face could not be, or with its fingers spread: it may go in front of the face. */
    came: false,
    /** Turned up while the other hand was there: when, how often seen since, and whether it is believed yet. */
    second: false, first: 0, sightings: 0, sure: true,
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
  // the block: up, since when both hands have been there, when they last were, and where it stands
  let blocking = false, blockFrom = -1, blockSeen = -1
  let blockAim: Aim = { yaw: 0, pitch: 0 }
  // lean
  let lean: -1 | 0 | 1 = 0, neutral: number | null = null, poseAt = -Infinity
  let box: Frame['reach']
  // the player's head in the picture: nose, and how far round it (picture heights)
  let head: { t: number; x: number; y: number; r: number } | null = null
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
    track.opened = 0
    track.armedAt = track.limboAt = -1
    track.fistAim = null
  }
  function fizzle(track: Track, t: number) {
    if (track.armedAt >= 0) out.push({ type: 'fizzle', hand: track.side, t })
    disarm(track)
  }

  /** Hand sizes between a place in the picture (x and y in picture heights, mirrored) and the thing at this aim. */
  function reach(aim: Aim, x: number, y: number, size: number, aspect: number) {
    const sx = (Math.tan(aim.yaw) / (TAN * (options.screenAspect?.() || 16 / 9)) + 1) / 2
    const sy = (1 - Math.tan(aim.pitch) / (Math.cos(aim.yaw) * TAN)) / 2
    return Math.hypot(sx * aspect - x, sy - y) / size
  }
  /** The listed thing nearest under a hand, within `most` hand sizes. */
  function under(x: number, y: number, size: number, aspect: number, most: number) {
    let on: Aim | null = null, best = Infinity
    for (const target of options.targets?.() ?? []) {
      const d = reach(target, x, y, size, aspect)
      if (d <= best && d <= (target.easy ? Math.max(most, cfg.easyReach) : most)) { best = d; on = target }
    }
    return on
  }
  // May anything at all be given to here? Then "give here" says nothing about where the hand is.
  const anywhere = () => !!options.receiver?.({ yaw: 1.4, pitch: -1.2 })

  // the facing of each shot sent at an easy target: this player's open hand, as this camera reads it
  const shown: number[] = []
  const squareEnough = () => shown.length
    ? Math.max(cfg.ownLeast, Math.min(cfg.lockFacing, [...shown].sort()[shown.length >> 1] - cfg.ownSlack)) : cfg.lockFacing

  /** The palm's shot: the usual one by 'lock', or the big one a squeeze left waiting. */
  function shoot(track: Track, charge: number, aim: Aim, t: number) {
    const big = track.big && t <= track.big.until ? track.big : null
    track.big = null
    const at = { yaw: aim.yaw, pitch: aim.pitch }
    if (aim.easy && !track.seen!.blind && shown.length < 40) shown.push(track.seen!.facing)
    out.push(big ? { type: 'burst', hand: track.side, tier: big.held * 1000 >= cfg.bigMs ? 'big' : 'full', charge: big.held, aim: at, t }
      : { type: 'burst', hand: track.side, tier: 'lance', charge, aim: at, t, by: 'lock' })
    track.spent = { x: track.spot.x, y: track.spot.y, t, on: aim }
    // the palm gathers again for the next beat
    track.lockFrom = t + cfg.beatMs - cfg.lockMs
    track.lockSeen = 3
    track.lockBad = 0
    track.lockMiss = 0
  }

  /** The squeeze opened. It sends nothing by itself (people close and open their hands all day): the palm that
   *  follows, resting on somebody as for any shot, sends the big one instead of the usual. */
  function release(track: Track, t: number) {
    const held = (t - track.armedAt) / 1000
    disarm(track)
    if (held * 1000 < cfg.squeezeMs) return
    track.big = { held, until: t + cfg.squeezeKeep }
    track.spent = null
    // where anything may be given to (the harbour at the end), a slow gift would answer first: it leaves at once
    if (anywhere() && !blocking) shoot(track, held, track.aim, t)
  }

  /** The open palm. Raised and open it holds light; resting on somebody it shoots them, and again every beat;
   *  resting on someone to be given light it gives. A gap of lockGap is bridged with the last reading. */
  function palm(track: Track, t: number) {
    const seen = track.seen!
    if (track.lockFrom >= 0 && t - track.lockOnAt > cfg.holdGather) track.lockFrom = -1
    if (t - track.t > cfg.lockGap) {
      track.upFrom = track.reachFrom = -1
      if (t - track.t > cfg.holdGather) track.lockFrom = -1
      return
    }
    if (track.t !== t) return
    const th = thresholds()
    const dt = Math.max(0, t - (track.palmAt || t))
    track.palmAt = t
    const low = track.lockFrom >= 0 || under(track.spot.x, track.spot.y, seen.S, track.aspect, cfg.lockReach) ? cfg.lowOn : cfg.loweredY
    const floor = Math.max(cfg.lockY, low)
    // open and raised: two frames of a closed hand end it, one odd frame does not
    if (seen.o < th.closed || seen.palm.y > low || track.armedAt >= 0) {
      if (++track.shut >= 2 || track.armedAt >= 0) { track.upFrom = track.lockFrom = track.reachFrom = -1; track.spent = null; return }
    } else track.shut = 0
    if (track.upFrom < 0) {
      if (!(seen.o >= cfg.lockOpen && seen.palm.y < floor)) return
      track.upFrom = t
    }
    const x = track.spot.x, y = track.spot.y, S = seen.S
    const resting = track.speed === Infinity || track.speed * track.aspect / S <= cfg.lockSpeed
    const open = seen.o >= cfg.lockOpen && seen.palm.y < floor && !blocking
    const receiving = open && !!options.receiver?.(track.aim), everywhere = receiving && anywhere()

    // the reach: a hand held to something that takes light. It catches what flies at it and gives what is asked.
    if (receiving && resting) {
      if (track.reachFrom < 0) {
        track.reachFrom = track.longAt = t
        track.reachSeen = 0
      }
      track.reachSeen++
      const since = (t - track.reachFrom) % (cfg.reachMs + cfg.giveMs + cfg.giveRest) - cfg.reachMs
      if (track.reachSeen >= 3 && since >= 0 && since < cfg.giveMs + 100)
        out.push({ type: 'give', hand: track.side, open: Math.min(1, since / cfg.giveMs), aim: track.aim, t })
    } else track.reachFrom = -1

    const on = open && (!receiving || everywhere) ? under(x, y, S, track.aspect, cfg.lockReach * (track.lockFrom >= 0 ? 1.3 : 1)) : null
    const square = seen.blind || seen.tilt <= cfg.lockTilt
    const upright = square || seen.tilt <= cfg.tiltMax && !!under(x, y, S, track.aspect, cfg.leanReach)
    const was = track.spent
    if (was && Math.hypot(x - was.x, y - was.y) > cfg.lockLeave * S) track.spent = null
    // (a beat already running is not stopped by this)
    const done = track.lockFrom < 0 && !!on && !!track.spent && t - track.spent.t < cfg.rearmMs && Math.hypot(on.yaw - track.spent.on.yaw, on.pitch - track.spent.on.pitch) < 6 * DEG
    // A long gather, once begun, asks only that the open palm stays on it: stillness for a second and a half is
    // more than a hand has in a dim room.
    const long = track.lockFrom >= 0 && !!track.lockOn?.gather
    // how much this frame counts: all of it square and upright, part of it turned or leaning
    const q = (long || square || on?.easy ? 1 : cfg.tiltRate) *
      (seen.facing >= (on?.easy ? cfg.backFrom : squareEnough()) || seen.facing >= cfg.backFrom && seen.netOpen! >= cfg.backSure ? 1 : track.lockFrom >= 0 && seen.facing >= cfg.stickFacing ? cfg.stickRate : 0)
    if (on && (long || resting && upright) && !done && !track.held && q > 0) {
      if (track.lockFrom < 0) { track.lockFrom = t; track.lockSeen = track.lockBad = 0 }
      else track.lockFrom += dt * (1 - q)
      track.lockSeen++
      track.lockMiss = 0
      track.lockOnAt = t
      track.lockOn = on
    } else if (track.lockFrom >= 0) {
      // not a good frame: it goes on counting until holdGather has passed without one (the top of this function)
      track.lockMiss++
      if (!seen.blind) track.lockBad++
    }
    const wait = track.wait = track.lockOn?.gather ? track.lockOn.gather * 1000 : everywhere ? cfg.longMs : cfg.lockMs
    if (track.lockFrom < 0 || track.lockMiss || track.lockSeen < 3 || track.lockSeen < cfg.cleanShare * (track.lockSeen + track.lockBad) || t - track.lockFrom < wait) return
    shoot(track, everywhere ? TIERS.lance.min + .2 : TIERS.lance.min, track.lockOn!, t)
  }

  /** Both hands up in front of the face. Where they are is all it asks, so two blurs will do. */
  function block(t: number) {
    const { left, right } = tracks
    const there = (k: Track | null) => k?.seen && t - k.t <= cfg.lockGap && k.seen.S >= cfg.armSize &&
      Math.abs(k.seen.palm.x / k.aspect - .5) <= cfg.blockX * (blocking ? 1.2 : 1) &&
      k.seen.palm.y >= cfg.blockTop && k.seen.palm.y <= cfg.blockY + (blocking ? .06 : 0)
    const both = there(left) && there(right) && Math.hypot(left!.seen!.palm.x - right!.seen!.palm.x, left!.seen!.palm.y - right!.seen!.palm.y)
      <= cfg.blockApart * Math.max(left!.seen!.S, right!.seen!.S)
    if (both) {
      if (blockFrom < 0) blockFrom = t
      blockSeen = t
      // the shield stands between the hands
      blockAim = screenAim((left!.spot.x / left!.aspect + right!.spot.x / right!.aspect) / 2, (left!.spot.y + right!.spot.y) / 2)
    } else if (t - blockSeen > (blocking ? cfg.blockHold : 120)) blockFrom = -1
    const on = blockFrom >= 0 && (blocking || !!both && t - blockFrom >= cfg.blockMs)
    blocking = on
    for (const side of ['left', 'right'] as const) {
      const track = tracks[side]
      if (!track || track.shield === on) continue
      track.shield = on
      if (on) track.lockFrom = track.reachFrom = -1
      out.push({ type: 'shield', hand: side, on, aim: blockAim, t })
    }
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
    const th = thresholds()
    const fresh = t - track.t
    if (track.born < 0) track.born = t
    track.seen = seen
    track.t = t
    if (!seen.blind) track.realAt = t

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
    if (!seen.blind && o >= th.open && height < cfg.loweredY) handSize = handSize ? handSize + .1 * (seen.S - handSize) : seen.S
    const inFace = Math.abs(.5 - seen.palm.x / aspect) < cfg.faceX && height > cfg.faceTop && height < cfg.faceBottom
    // tracked without a break since when (a shape on a face comes and goes)
    if (fresh > cfg.continuity * 1.5) track.steadyAt = t
    if (height < cfg.raisedY) { if (track.raisedAt < 0) track.raisedAt = t }
    else if (height > cfg.loweredY) track.raisedAt = -1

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
        track.fistS = seen.S
        track.fistAim = track.aim
        track.fistSpot = { x: track.spot.x, y: track.spot.y, S: seen.S }
        out.push({ type: 'close', hand: track.side, aim: track.aim, t })
      }
      return
    }
    // lowered to the desk or lap: the fist is given up
    if (o < th.closed && track.raisedAt < 0) { fizzle(track, t); return }
    const level = median(track.fist)
    if (o <= Math.min(level + .12, th.closed)) {
      track.fistAim = track.aim
      track.fistSpot = { x: track.spot.x, y: track.spot.y, S: seen.S }
      track.fist.push(o)
      if (track.fist.length > 30) track.fist.shift()
    }
    // opened again, fast or slowly: two frames of an open hand
    if (o >= th.open && seen.S >= cfg.shrunk * track.fistS) {
      if (++track.opened >= 2) release(track, t)
      return
    }
    track.opened = 0
    if (o > th.closed) {
      if (track.limboAt < 0) track.limboAt = t
      else if (t - track.limboAt > cfg.limbo) fizzle(track, t)
    } else track.limboAt = -1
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

  /** A track for a hand that just turned up. */
  function born(side: Side) {
    const track = createTrack(side, cfg)
    track.second = !!tracks[side === 'left' ? 'right' : 'left']
    track.sure = !track.second
    return track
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
    const [nose, ls, rs] = [0, 11, 12].map(i => frame.body?.[i])
    if (nose && ls && rs && Math.min(nose.visibility ?? 1, ls.visibility ?? 1, rs.visibility ?? 1) >= .5)
      head = { t, x: nose.x, y: nose.y, r: cfg.headReach * Math.hypot((ls.x - rs.x) * aspect, ls.y - rs.y) }
    else if (head && t - head.t > cfg.headKeep) head = null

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
    // A face read as a hand. What stands on the head is one only with its fingers spread, or if it came there:
    // a hand was a step away a moment ago and nothing else is nearer to where that hand was.
    const face = head && (own ? { x: (head.x - own.x) / own.w * aspect, y: (head.y - own.y) / own.h, r: head.r / own.h }
      : { x: head.x * aspect, y: head.y, r: head.r })
    const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)
    const plain = (at: { x: number; y: number }, S: number, spread: boolean) =>
      spread || !!face && (S > cfg.headBig * face.r || far(at, face) > face.r)
    const isHand = (at: { x: number; y: number }, S: number, spread: boolean) =>
      !face || plain(at, S, spread) ||
      (['left', 'right'] as const).some(side => {
        const k = tracks[side]
        if (!k?.seen || !k.came || t - k.t > cfg.holdLost) return false
        const step = far(at, k.seen.palm)
        return step <= cfg.headStep * S && !measured.some(m => far(m.palm, k.seen!.palm) < step - .001)
      })
    const hands = measured.filter(s => isHand(s.palm, s.S, s.o >= th.open))
    // a much smaller shape overlapping a hand is a piece of it, or a face behind it
    const all = hands.filter(s => !hands.some(big => big !== s && s.S < cfg.twin * big.S &&
      Math.hypot(s.palm.x - big.palm.x, s.palm.y - big.palm.y) < 1.5 * big.S))
    const glimpses = (frame.seen ?? []).map(g => ({ x: g.x * aspect, y: g.y, S: g.size, fist: g.p[0], open: g.p[2], used: false }))
      // (the net's second look at a hand that counts stays with it)
      .filter(g => all.some(s => far(s.palm, g) < 1.2 * Math.max(s.S, g.S)) || isHand(g, g.S, g.open >= cfg.netOpenBirth && g.open > 2 * g.fist))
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
      same.netOpen = g.open
      if (g.fist >= cfg.netOver && g.fist > g.open && same.o >= th.closed && same.o < th.open) {
        same.o = same.maxFinger = th.closed - .15
        same.curled = 4
        same.ratios = [same.o, same.o, same.o, same.o]
        same.joints = null
      }
    }

    // Two blurs before the face that only the net sees (a dark room, hands on the move): the block asks no more.
    const inZone = glimpses.filter(g => g.S >= cfg.armSize && Math.max(g.fist, g.open) >= cfg.netBlock &&
      Math.abs(g.x / aspect - .5) <= cfg.blockX * 1.2 && g.y >= cfg.blockTop && g.y <= cfg.blockY)
    const two = inZone.some(a => inZone.some(b => Math.hypot(a.x - b.x, a.y - b.y) > .8 * Math.max(a.S, b.S))) ? inZone : []

    // drop tracks that have been gone too long
    for (const side of ['left', 'right'] as const) {
      const track = tracks[side]
      if (track && t - track.t > holdFor(track)) {
        fizzle(track, t)
        if (track.shield) out.push({ type: 'shield', hand: side, on: false, aim: blockAim, t })
        tracks[side] = null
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
      if (track.armedAt < 0 && !two.includes(best) && !(best.fist >= cfg.netFist && best.fist > best.open) &&
        !((track.upFrom >= 0 || track.lockFrom >= 0 || t - track.realAt < cfg.netKeep) && best.open >= cfg.netOpen && best.open > best.fist)) continue
      best.used = true
      // (a gathering hand is closed only when the net is surer of it: in the dark it calls open palms fists)
      const shut = best.fist >= (track.lockFrom >= 0 ? cfg.netShut : cfg.netFist) && best.fist > best.open
      const o = shut ? th.closed - .25 : track.lockFrom >= 0 ? th.open + .3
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
      tracks[side] = born(side)
      matched.set(side, s)
    })

    for (const [side, s] of lost) if (!matched.has(side)) matched.set(side, s)
    // and a fist MediaPipe never found at all (a dim room, knuckles first)
    for (const g of glimpses) {
      // only a raised one: resting hands in a lap read half closed, and must not take a side's name
      // an open hand on something to hit: the game knows what is there, so the net's word is enough
      const palm = g.y < cfg.raisedY && g.open >= cfg.netOpenBirth && g.open > 2 * g.fist && !!under(aspect - g.x, g.y, g.S, aspect, cfg.lockReach)
      if (g.used || !two.includes(g) && !palm && (g.y >= cfg.raisedY || g.fist < cfg.netBirth || g.fist <= 2 * g.open)) continue
      // (hands held up to block are close together)
      if ([...matched.values()].some(m => Math.hypot(m.palm.x - g.x, m.palm.y - g.y) < (two.includes(g) ? .8 : 1.5) * Math.max(m.S, g.S))) continue
      // near a hand that is missing this frame it is that hand, not a second one
      const gone = palm && (['left', 'right'] as const).find(k => !matched.has(k) && tracks[k]?.seen &&
        Math.hypot(tracks[k]!.seen!.palm.x - g.x, tracks[k]!.seen!.palm.y - g.y) < cfg.returnArmed * tracks[k]!.seen!.S)
      if (gone) { matched.set(gone, guess(g.x, g.y, g.S, th.open + .3)); continue }
      const home: Side = 1 - g.x / aspect < .5 ? 'left' : 'right', away: Side = home === 'left' ? 'right' : 'left'
      const side = !tracks[home] ? home : !tracks[away] ? away : null
      if (!side) continue
      tracks[side] = born(side)
      matched.set(side, guess(g.x, g.y, g.S, g.open > g.fist ? th.open + .3 : th.closed - .25))
    }

    if (matched.size || all.length) lastHand = t
    for (const [side, s] of matched) {
      const track = tracks[side]!, a = track.anchor
      if (!track.sure) {
        const gap = track.sightings ? t - track.t : 0
        if (!track.sightings++) track.first = t
        track.sure = track.sightings >= cfg.sureSeen || track.sightings >= 2 && t - track.first + gap >= cfg.sureMs
      }
      // small and motionless for a second (a shape on a chin, a picture on a wall) is not a hand
      if (a.t < 0 || s.S >= cfg.stillSize || Math.hypot(s.palm.x - a.x, s.palm.y - a.y) > cfg.stillMove) {
        track.anchor = { x: s.palm.x, y: s.palm.y, t }
        track.still = false
      } else if (t - a.t > cfg.stillMs) track.still = true
      if (track.still && track.armedAt < 0) {
        track.upFrom = track.lockFrom = track.reachFrom = -1
        track.seen = s
        track.t = t
        continue
      }
      if (track.sure) lastSeen[side] = { t, wrist: s.wrist, S: s.S }
      if (face && plain(s.palm, s.S, s.o >= th.open)) track.came = true
      update(track, s, aspect, t)
    }

    // a second hand that was only a flicker goes without ever having been one
    for (const side of ['left', 'right'] as const) {
      const track = tracks[side]
      if (!track?.second || matched.has(side)) continue
      if (!track.sure ? t - track.t > cfg.sureGap : track.t - track.first < cfg.youngMs && t - track.t > cfg.continuity) {
        if (track.shield) out.push({ type: 'shield', hand: side, on: false, aim: blockAim, t })
        fizzle(track, t)
        tracks[side] = null
      }
    }

    // whatever they were called when they appeared, of two hands the one on the player's left is the left one
    const a = tracks.left, b = tracks.right
    if (a?.seen && b?.seen && a.sure && b.sure && t - a.t <= cfg.lockGap && t - b.t <= cfg.lockGap && (b.seen.palm.x - a.seen.palm.x) / aspect > cfg.crossed) {
      a.side = 'right'
      b.side = 'left'
      tracks = { left: b, right: a }
      lastSeen = {}
    }

    block(t)
    for (const track of [tracks.left, tracks.right]) if (track?.seen) palm(track, t)
    return out
  }

  function state(now: number): LightState {
    const th = thresholds()
    const hand = (side: Side): Hand => {
      const track = tracks[side]
      if (!track?.seen || !track.sure || track.still || now - track.t > holdFor(track)) return idleHand()
      // a shape only the net sees is not drawn as a hand until it has made a fist that counts
      if (track.seen.blind && track.armedAt < 0 && track.t - track.realAt > cfg.holdLost) return idleHand()
      // held through a gap: the hand stays where it last was rather than dropping away
      const at = predict(track, now)
      // an open palm held up holds light (what a carried flame or a torch asks), but never a full fist's worth
      const holding = track.upFrom >= 0 ? clamp((now - track.upFrom) / 1000, .001, .85) : 0
      return {
        present: true, at,
        cam: box && (p => ({ x: 1 - box!.x - (1 - p.x / track.aspect) * box!.w, y: box!.y + p.y * box!.h, size: p.size * box!.h }))(track.spot.at(now - track.t)),
        open: clamp((track.seen.o - th.closed) / (th.full - th.closed), 0, 1),
        // armed: seconds held. Not yet: a faint start of it, from the first closing frame.
        charge: track.armedAt >= 0 ? (now - track.armedAt) / 1000 : holding || (track.closing > cfg.glowFrom && !track.shield ? track.closing * cfg.glowCharge : 0),
        closing: track.closing,
        flare: 0,
        shield: track.shield,
        lock: track.lockFrom >= 0 ? { p: clamp((now - track.lockFrom) / track.wait, 0, 1), aim: track.lockOn! } : undefined,
        joined: false,
        ready: track.raisedAt >= 0 && now - track.raisedAt >= cfg.raisedMs,
        aim: track.shield ? blockAim : screenAim(at.x, at.y),
        // none for a hand only the light net can see: drawers that want points must find none, not an empty list
        landmarks: track.seen.raw.length ? track.seen.raw : undefined,
      }
    }
    const gathering = (): Gathering | null => {
      let most: Gathering | null = null
      for (const track of [tracks.left, tracks.right]) {
        if (!track?.sure || track.lockFrom < 0 || now - track.t > cfg.lockGap) continue
        const k = clamp((now - track.lockFrom) / track.wait, 0, 1)
        if (k > 0 && (!most || k > most.k)) most = { hand: track.side, k, target: track.lockOn! }
      }
      return most
    }
    return { left: hand('left'), right: hand('right'), gathering, lean, lostMs: lastHand < 0 ? (started < 0 ? 0 : now - started) : Math.max(0, now - lastHand) }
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
    head = null
    tracks = { left: null, right: null }
    blocking = false
    blockFrom = blockSeen = -1
    lean = 0
    neutral = null
    lastHand = started = -1
    lastSeen = {}
    handSize = 0
  }

  /** A place has written over this hand's light (a flame carried): it holds what the place gave it, and does not shoot. */
  function hold(side: Side, on: boolean) { const track = tracks[side]; if (track) track.held = on }

  return {
    push, state, reset, fill, hold, config: cfg,
    get profile() { return profile },
    set profile(value: Profile | null) { profile = value; F = 9; O = 0; fistSince = openSince = -1 },
    /** The last reading of each hand, for the bench. */
    seen: (side: Side) => tracks[side]?.seen ?? null,
    /** Raw openness per hand, for the practice readout. */
    openness: () => ({ left: tracks.left?.seen?.o ?? null, right: tracks.right?.seen?.o ?? null }),
    thresholds,
  }
}
