// What a player is shown and does not play: the shot that opens a match, and Monday morning after
// the week. Owner: story. It moves the camera and nothing else: no light is added, removed or hidden.
//   main.js:      story.connect({ hold, cue })
//   render.js:    story.stage(dt)               when no match is on: a made-up moment to draw, or null
//                 story.frame(camera, dt, game) after the eyes are placed; true while the lens is ours
//                 story.after(avatars)          once the people stand: guns put away, hands raised
//   campaign-ui:  story.running (signs wait), story.morning(save, done)
import * as THREE from 'three'
import { mapId } from '../shared/arena.js'
import { MATCHES, loadSave, storeSave, ending, verdict } from '../shared/campaign.js'
import { night, setNight } from './nights.js'
import { storage } from './launcher-mode.js'

const { clamp, lerp } = THREE.MathUtils
const smooth = x => x * x * (3 - 2 * x)

// from → to: the lens drifts while the shot holds, then comes down into the player's eyes, wherever
// the game has stood him and turned him. at: what it looks at, the night's landmark.
export const OPENINGS = {
  Monday: { from: [4.6, 4.6, 33], to: [3.9, 4.4, 31.2], at: [-.6, 11, -36], fov: 44 },
  Tuesday: { from: [5.8, 3, -19.6], to: [5.7, 2.9, -22], at: [-6, 9, -37], fov: 58, back: .8, above: .5 },
  Wednesday: { from: [3.4, 3, 21.4], to: [2.8, 2.9, 19.4], at: [-.5, 14.6, -14], fov: 55, above: 2.2 },
  Thursday: { from: [2, 7.5, -36], to: [1.2, 7, -34.5], at: [-18, 20, 20], fov: 58 },
  Friday: { from: [9, 11, 35], to: [7.8, 10, 33.6], at: [-1, 17, -4], fov: 50 },
  Saturday: { from: [6, 6, -34], to: [4.6, 5.6, -32], at: [-4, 26, 60], fov: 52 },
  Sunday: { from: [5.5, 5, 33], to: [4.7, 4.7, 31], at: [1.6, 12, -34], fov: 39 },
  // A quick match may start at either end: a is the south, b the north.
  quick: {
    storm: {
      a: { from: [3.6, 3.9, 30], to: [2.8, 3.8, 28], at: [-3, 12, -10], fov: 50, above: 2.2 },
      b: { from: [4, 4.4, -30.4], to: [3.2, 4.2, -28.4], at: [-3, 12, -6], fov: 52, back: 1.5, above: 1.6 }
    },
    cape: {
      a: { from: [6, 7, 33], to: [4.8, 6.6, 31], at: [-40, 18, 6], fov: 56 },
      b: { from: [6, 7, -32], to: [4.8, 6.6, -30], at: [-40, 18, 6], fov: 56, back: 1.5 }
    },
    ridge: {
      a: { from: [8, 6, 34], to: [6.6, 5.6, 32], at: [3, 14, 6], fov: 52 },
      b: { from: [8, 6, -34], to: [6.6, 5.6, -32], at: [3, 14, 6], fov: 52, back: 1.5 }
    }
  }
}
export const LENGTH = { night: [4.3, 2.3], quick: [2, .8] }   // the whole shot, and the drift before it comes down
const PLACES = { storm: 'Blackwater', cape: 'Cape Solis', ridge: 'Frostline' }

const v = new THREE.Vector3(), q = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ')
const angles = (from, at) => {
  const x = at[0] - from.x, y = at[1] - from.y, z = at[2] - from.z
  return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) }
}

/** Where the lens is `k` seconds into a shot that ends in `eye` = { position, yaw, pitch, fov }.
 *  Writes into `out` = { position, yaw, pitch, fov }. At the end it is exactly the eye. */
export function flight(shot, eye, k, [length, drift], out) {
  if (k >= length) {
    out.position.copy(eye.position)
    return Object.assign(out, { yaw: eye.yaw, pitch: eye.pitch, fov: eye.fov })
  }
  const from = v.fromArray(shot.from), dx = shot.to[0] - from.x, dy = shot.to[1] - from.y, dz = shot.to[2] - from.z
  let r = 0
  if (k <= drift) out.position.set(from.x + dx * k / drift, from.y + dy * k / drift, from.z + dz * k / drift)
  else {
    // Down into the head: leaving at the drift's own speed, arriving from just behind, at rest.
    const s = (k - drift) / (length - drift)
    r = s + s * s - s * s * s
    const carry = (length - drift) / drift / 3
    const back = shot.back ?? 2.6, above = shot.above ?? .8   // less where a wall stands behind him
    const p1 = [shot.to[0] + dx * carry, shot.to[1] + dy * carry, shot.to[2] + dz * carry]
    const p2 = [eye.position.x + Math.sin(eye.yaw) * back, eye.position.y + above, eye.position.z + Math.cos(eye.yaw) * back]
    const a = (1 - r) ** 3, b = 3 * (1 - r) ** 2 * r, c = 3 * (1 - r) * r * r, d = r ** 3
    out.position.set(a * shot.to[0] + b * p1[0] + c * p2[0] + d * eye.position.x,
      a * shot.to[1] + b * p1[1] + c * p2[1] + d * eye.position.y,
      a * shot.to[2] + b * p1[2] + c * p2[2] + d * eye.position.z)
  }
  const held = angles(out.position, shot.at), w = smooth(clamp(r * 1.04 - .02, 0, 1))
  out.yaw = held.yaw + Math.atan2(Math.sin(eye.yaw - held.yaw), Math.cos(eye.yaw - held.yaw)) * w
  out.pitch = lerp(held.pitch, eye.pitch, w)
  out.fov = lerp(shot.fov, eye.fov, w)
  return out
}

// ---- Monday morning -------------------------------------------------------------------------------
// Four photographs, cut together. t: when the shot is on; from → to and at → then move slowly.
// sun: where the low sun stands for that picture, so that whoever it is of has it on the face.
const WIDE = { t: 0, from: [2.6, 4.2, -1.5], to: [2.2, 4, -4], at: [-.6, 5.2, -34], fov: 52, sun: [14, 30, 34] }
const PASS = { t: 5, from: [-4.6, 1.5, 4.6], to: [-4.3, 1.55, 3.8], at: [.3, 2.1, -6], then: [.2, 2, -2], fov: 52, sun: [-12, 30, 34] }
const UP = { t: 14.8, from: [3.1, 2.3, 21.7], to: [3.2, 4.4, 21.8], at: [-.8, 2.6, 10], then: [.4, 10, -30], fov: 52, sun: [10, 30, 34] }
export const MORNING = {
  won: [
    WIDE,
    PASS,
    { t: 10, from: [3.1, 1.6, 21.7], to: [2.7, 1.6, 21.6], at: [-.3, 1.75, 16], fov: 52, sun: [10, 30, 34] },
    UP
  ],
  // The same street, and three men who are not taken back: they stand by while the car comes in.
  settled: [
    WIDE,
    PASS,
    { t: 10, from: [-.2, 1.55, 22], to: [0, 1.5, 21.5], at: [1.7, 1.5, 14], fov: 50, sun: [8, 30, 34] },
    UP
  ],
  lost: [
    { ...WIDE, from: [-1.5, 3.4, 13], to: [-1, 3.2, 10.5], at: [2.6, 3.4, -20] },
    { t: 5, from: [1.9, 1.5, 16.6], to: [1.4, 1.35, 17.6], at: [-1.2, .95, 21.8], fov: 48, sun: [8, 30, -20] },
    { t: 10, from: [2.2, 1.6, 6.6], to: [3.2, 1.5, 5.2], at: [9, 1.2, .2], fov: 44, sun: [-10, 34, 18] },
    { t: 14.8, from: [2.6, 2.7, 21.8], to: [2.8, 3.4, 21.9], at: [-.3, .9, 10], then: [0, 2.6, -8], fov: 50, sun: [10, 30, 34] }
  ],
  length: 24.6,
  // When each line of the letter appears, then the name under it. The recorded lines (sound plays
  // one on each 'letter' cue) are at most 3.3, 2.1 and 2.5 s long.
  letter: [14.9, 18.3, 20.6, 23.1],
  skip: 2
}

// Where tram 17's middle is along Clock Avenue: in from the north end, to stop short of the barricade.
export const tramAt = t => lerp(-17.5, 12.6, smooth(clamp((t - 2) / 17, 0, 1)))

// The people of the morning, as the match draws people: side, spot, facing, and what they do.
// walk: [to x, to z, from second, seconds]. wave: the second a hand goes up. home: eyes on the road.
const RIDERS = [
  // On the platforms, carried along (z is measured from the tram's middle).
  { side: 'a', at: [-1.25, 5], yaw: -1.57, ride: true, lift: .42, wave: 7 },
  { side: 'a', at: [1.25, 4.4], yaw: 1.57, ride: true, lift: .42, wave: 12 }
]
export const CAST = {
  won: [
    // Along the rails as the car passes.
    { side: 'a', at: [-3.1, -1.4], yaw: -1.9, wave: 6.4 },
    { side: 'a', at: [-3, 2.5], yaw: -1.3, wave: 7.8 },
    { side: 'a', at: [3, -2.6], yaw: 1.9, wave: 7.2 },
    // At the stop, turned to whoever is looking.
    { side: 'a', at: [1.9, 19], yaw: 2.5, wave: 11 },
    { side: 'a', at: [-1.9, 19.4], yaw: -2.6, wave: 11.8 },
    { side: 'a', at: [.3, 19.9], yaw: 3.1, wave: 12.5 },
    { side: 'a', at: [2.5, 16.4], yaw: 1.9, wave: 13 },
    { side: 'a', at: [-2.1, 16], yaw: -1.8, wave: 10.6 },
    ...RIDERS
  ],
  settled: [
    { side: 'a', at: [-3.1, -1.4], yaw: -1.9, wave: 6.4 },
    { side: 'a', at: [3, -2.6], yaw: 1.9 },
    { side: 'a', at: [-2.1, 17.2], yaw: -1.8, wave: 12 },
    // Not taken back.
    { side: 'a', at: [1.55, 18.4], yaw: 3, home: true },
    { side: 'a', at: [2.55, 17.6], yaw: 2.75, home: true },
    { side: 'a', at: [1.9, 16.2], yaw: -3, home: true },
    RIDERS[0]
  ],
  lost: [
    { side: 'a', at: [-1.2, 21.6], yaw: .15, crouch: true },
    { side: 'a', at: [.3, 21.5], yaw: -.35, crouch: true },
    { side: 'a', at: [-2.3, 21.7], yaw: .5, home: true },
    { side: 'a', at: [-.4, 20], yaw: 0, walk: [-.4, 9, 6.5, 9], home: true },
    { side: 'a', at: [-5.6, 9.4], yaw: 3.14, walk: [-5.4, 16.4, 2, 16], home: true },
    { side: 'b', at: [7.95, -.15], yaw: -1.57, work: true },
    { side: 'b', at: [6.6, 2.3], yaw: .6 },
    // Then the men going in at the old rate, for the last picture (appear: not there before it).
    { side: 'a', at: [1.2, 17.6], yaw: 0, walk: [1.2, 4, 14.8, 12], home: true, appear: 14.8 },
    { side: 'a', at: [-.3, 16], yaw: 0, walk: [-.3, 3, 14.8, 12], home: true, appear: 14.8 },
    { side: 'a', at: [-1.7, 18.4], yaw: 0, walk: [-1.7, 6, 14.8, 12], home: true, appear: 14.8 }
  ]
}

const run = {
  opening: null, morning: null, seen: null, camera: null, eyeFov: 70, staged: false,
  /** @type {(value: boolean) => void} */ hold: () => {},
  /** @type {(name: string, data: object) => void} */ cue: () => {}
}
const out = { position: new THREE.Vector3(), yaw: 0, pitch: 0, fov: 60 }
const eye = { position: new THREE.Vector3(), yaw: 0, pitch: 0, fov: 60 }
const dom = typeof document !== 'undefined'
const still = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const menuOpen = () => dom && ['pause', 'buy'].some(id => document.getElementById(id)?.hidden === false)

// ---- words on the glass ---------------------------------------------------------------------------
const STYLE = `
body.story #hud, body.story .night-sign, body.story .night-lesson, body.story .memory-plate { opacity: 0 !important }
body.story-morning #menu, body.story-morning #hud { visibility: hidden }
.story-line { white-space: pre; position: fixed; z-index: 40; left: clamp(24px, 5vw, 96px); bottom: clamp(24px, 8vh, 96px); pointer-events: none;
  font: 800 clamp(1.6rem, 3.6vh, 2.6rem)/1.1 var(--display); text-transform: uppercase; letter-spacing: .09em;
  color: #f1e6c8; text-shadow: 0 2px 14px #000c, 0 1px 2px #000; animation: story-in .5s .25s both }
.story-line.out { opacity: 0; transition: opacity .5s }
.story-letter { position: fixed; z-index: 40; left: 50%; bottom: clamp(32px, 9vh, 110px); translate: -50% 0; width: min(90vw, 1100px);
  pointer-events: none; text-align: center; font: 400 clamp(1rem, 2.5vh, 1.6rem)/1.5 Plex, monospace; text-transform: uppercase;
  letter-spacing: .1em; color: #f4ead0; text-shadow: 0 1px 3px #000, 0 0 22px #000d }
.story-letter p { margin: .3em 0 }
.story-letter p:last-of-type, .story-letter small:last-child { animation: story-in .9s both }
.story-letter small { display: block; margin-top: .9em; color: #e3c27a; font-size: .72em; letter-spacing: .18em }
.story-dip { position: fixed; inset: 0; z-index: 39; background: #000; pointer-events: none; opacity: 0 }
@keyframes story-in { from { opacity: 0 } }`

let plate, dip
// rows: [tag, text] pairs, set as text and never as markup.
function words(rows, kind = '') {
  if (!dom) return
  if (!plate) {
    const style = document.createElement('style')
    style.textContent = STYLE
    document.head.append(style)
    plate = document.createElement('div')
    dip = document.createElement('div')
    dip.className = 'story-dip'
    document.body.append(dip, plate)
  }
  plate.className = kind
  plate.replaceChildren(...rows.map(([tag, text]) => Object.assign(document.createElement(tag), { textContent: text })))
}
function clearWords() {
  if (!plate) return
  words([])
  dip.style.opacity = '0'
}
function dress() {
  if (!dom) return
  document.body.classList.toggle('story', !!(run.opening || run.morning))
  document.body.classList.toggle('story-morning', !!run.morning)
}

function place(camera, pose) {
  camera.position.copy(pose.position)
  camera.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ')
  if (camera.fov !== pose.fov) {
    camera.fov = pose.fov
    camera.updateProjectionMatrix()
  }
  camera.updateMatrixWorld()
}

// ---- the opening ----------------------------------------------------------------------------------
let visited = false
// south: which end the player stands at.
function open(game, south) {
  const match = MATCHES.find(m => m.day === night.key)
  // Over a network nothing can be held: only a room still waiting for its second player has the time.
  if (game.mode === 'lan' && !game.awaitPartner) return
  if (!match) {
    const session = storage('sessionStorage')
    if (visited || session.getItem('crosswind.shot')) return
    visited = true
    session.setItem('crosswind.shot', '1')
  }
  const shot = match ? OPENINGS[match.day] : OPENINGS.quick[game.map]?.[south ? 'a' : 'b']
  if (!shot) return
  // Less motion asked for: one still picture, then a plain cut.
  const calm = still()
  const length = calm ? [2.2, 2.2] : match ? LENGTH.night : LENGTH.quick
  run.opening = { k: 0, shot: calm ? { ...shot, to: shot.from } : shot, length, held: game.mode === 'solo' }
  if (run.opening.held) run.hold(true)
  dress()
  words([['span', match ? match.day + '  \u00b7  ' + match.title : PLACES[game.map]]], 'story-line')
  run.cue('opening', { night: match?.day ?? 'quick', seconds: length[0] })
}

function close() {
  const o = run.opening
  if (!o) return
  run.opening = null
  // A menu that is up keeps the street held; it lets go when it closes.
  if (o.held && !menuOpen()) run.hold(false)
  if (run.camera) {
    run.camera.fov = run.eyeFov
    run.camera.updateProjectionMatrix()
  }
  clearWords()
  dress()
}

// ---- the morning ----------------------------------------------------------------------------------
const mix = (a, b, x) => a.map((n, i) => lerp(n, b[i], x))
function morningPose(m) {
  const shots = MORNING[m.verdict]
  let i = shots.length - 1
  while (i && shots[i].t > m.t) i--
  const shot = shots[i], end = shots[i + 1]?.t ?? MORNING.length
  const x = still() ? 0 : clamp((m.t - shot.t) / (end - shot.t), 0, 1)
  out.position.fromArray(mix(shot.from, shot.to, x))
  const to = angles(out.position, shot.then ? mix(shot.at, shot.then, smooth(x)) : shot.at)
  return Object.assign(out, { yaw: to.yaw, pitch: to.pitch, fov: shot.fov, shot: i, sun: shot.sun })
}

function people(m) {
  return CAST[m.verdict].map((c, i) => {
    // Every fourth number: the others have habits of the minute before a round (crouching, blowing on hands).
    const p = m.players[i] ??= { id: 101 + 4 * i, name: '', team: c.side, gun: 'pulse', hp: 100, armor: 0, alive: true, grounded: true, reload: 0, lastShot: -9, pitch: 0 }
    let [x, z] = c.at, vx = 0, vz = 0, yaw = c.yaw
    if (c.walk) {
      const [tx, tz, from, seconds] = c.walk, k = clamp((m.t - from) / seconds, 0, 1)
      if (k > 0 && k < 1) {
        vx = (tx - x) / seconds
        vz = (tz - z) / seconds
        yaw = Math.atan2(-vx, -vz)
      }
      x = lerp(x, tx, k)
      z = lerp(z, tz, k)
    }
    if (c.ride) z += tramAt(m.t)
    return Object.assign(p, {
      x, y: c.appear > m.t ? -30 : c.lift ?? 0, z, vx, vz, yaw, walk: true, crouch: !!c.crouch, interact: c.work ? .5 : 0,
      // 'Going home' is head down, looking at the road: only for those with nothing to cheer. Guns are put
      // away altogether (after).
      action: c.home ? 'Going home' : ''
    })
  })
}

// Arms go up and guns go away after the people have been posed, every frame.
const arms = new WeakMap(), hidden = new Set()
const a = new THREE.Vector3(), b = new THREE.Vector3(), want = new THREE.Vector3()
const turn = new THREE.Quaternion(), part = new THREE.Quaternion()
// Swings a bone until its child lies along `want`: the same answer however often it is asked.
function point(bone, child, share) {
  bone.getWorldPosition(a)
  child.getWorldPosition(b).sub(a).normalize()
  turn.setFromUnitVectors(b, want.normalize())
  part.identity().slerp(turn, share)
  bone.parent.getWorldQuaternion(turn)
  bone.quaternion.premultiply(q.copy(turn).invert().multiply(part).multiply(turn))
  bone.updateWorldMatrix(false, true)
}
function raise(group, amount, wag) {
  let arm = arms.get(group)
  if (!arm) {
    arm = { UpperArm: [], Forearm: [], Hand: [] }
    group.traverse(o => {
      const name = o.isBone && /R[ _]?(UpperArm|Forearm|Hand)(_\d+)?$/.exec(o.name)?.[1]
      if (name) arm[name].push(o)
    })
    arms.set(group, arm)
  }
  const fx = -Math.sin(group.rotation.y), fz = -Math.cos(group.rotation.y), rx = -fz, rz = fx
  for (const [i, upper] of arm.UpperArm.entries()) {
    const fore = arm.Forearm[i], hand = arm.Hand[i]
    if (!fore || !hand) continue
    want.set(rx * .75 + fx * .25, .35, rz * .75 + fz * .25)
    point(upper, fore, amount)
    want.set(rx * (wag - .05) + fx * .1, 1, rz * (wag - .05) + fz * .1)
    point(fore, hand, amount)
  }
}

// Head down: the neck swung forward. Aimed, not added, so it is the same however often it is asked.
const necks = new WeakMap()
function bow(group) {
  let bones = necks.get(group)
  if (!bones) {
    bones = []
    group.traverse(o => {
      if (o.isBone && /Neck(_\d+)?$/.test(o.name)) {
        const head = o.children.find(c => c.isBone)
        if (head) bones.push([o, head])
      }
    })
    necks.set(group, bones)
  }
  for (const [neck, head] of bones) {
    want.set(-Math.sin(group.rotation.y) * .75, .66, -Math.cos(group.rotation.y) * .75)
    point(neck, head, 1)
  }
}

function finish() {
  const m = run.morning
  if (!m) return
  run.morning = null
  for (const gun of hidden) gun.visible = true
  hidden.clear()
  clearWords()
  dress()
  setNight(MATCHES[MATCHES.length - 1].day)
  run.cue('morningEnd', {})
  m.done()
}

function typed(m) {
  const times = MORNING.letter
  const count = Math.min(m.lines.length, times.filter(t => m.t >= t).length)
  const signed = m.t >= times[m.lines.length]
  const state = count + (signed ? 1 : 0)
  if (state === m.typed) return
  m.typed = state
  words([...m.lines.slice(0, count).map(line => ['p', line]), ...signed ? [['small', 'Ferris, Strike Hall']] : []], 'story-letter')
  if (count && !signed) run.cue('letter', { line: count, won: m.won, settled: m.settled })
}

export const story = {
  /** hold(true) stops the clock of a solo match; cue(name, data) is for the sound. */
  connect({ hold, cue }) {
    if (hold) run.hold = hold
    if (cue) run.cue = cue
  },
  get running() { return !!(run.opening || run.morning || story.pose) },
  /** For the sound and the pictures: { t, won, shot, tram } while the morning is on. */
  get state() { return run.morning && { t: run.morning.t, won: run.morning.won, shot: run.morning.shot, tram: tramAt(run.morning.t) } },
  skip() {
    if (run.opening) close()
    else if (run.morning && run.morning.t >= MORNING.skip) finish()
  },
  /** After Sunday, before the last page. Calls done() at once when there is no morning to show. */
  morning(save, done) {
    // Without a renderer that asks for it there is nobody to show it, and the page must still come.
    if (mapId !== 'storm' || save.morning || run.morning || !run.staged) return done()
    const week = storage()
    storeSave(week, { ...loadSave(week), morning: true })
    const judged = verdict(save), won = judged !== 'lost'
    run.morning = { t: 0, verdict: judged, won, settled: judged === 'settled', done, mask: (save.maskByMap?.storm || 0) & ~9,   // by morning the Corporation has shut its standpipe (1) and put back its fuses (8)
      lines: ending(save), players: [], typed: 0, shot: 0 }
    setNight('Morning')
    dress()
    words([], 'story-letter')
    run.cue('morning', { won, settled: run.morning.settled, seconds: MORNING.length })
  },
  /** A made-up moment of a match for the renderer to draw, while the title would otherwise be up. */
  stage(dt) {
    run.seen = null
    run.staged = true
    close()
    const m = run.morning
    if (!m) return null
    m.t = story.at ?? m.t + dt
    if (m.t >= MORNING.length) {
      finish()
      return null
    }
    const game = {
      map: 'storm', phase: 'buy', mode: 'solo', round: 1, time: m.t, remaining: 10, players: people(m), events: [], feed: [], ledger: [],
      device: null, reason: '', winner: null, score: { a: 0, b: 0 }, city: { mask: m.mask, pending: 0 },
      tram: { shift: 0, moving: false, activatedBy: null }, morning: null
    }
    const pose = morningPose(m)
    game.morning = { t: m.t, won: m.won, tram: m.won ? tramAt(m.t) : null, sun: pose.sun }
    m.shot = pose.shot
    typed(m)
    // A short rise from black into the first picture, and into each cut after it.
    const shots = MORNING[m.verdict]
    if (dip) dip.style.opacity = String(clamp(1 - (m.t - shots[pose.shot].t) / (pose.shot ? .35 : 1.4), 0, 1))
    const view = {
      id: -1, team: 'a', alive: false, fall: null, x: pose.position.x, y: 0, z: pose.position.z, yaw: pose.yaw, pitch: pose.pitch,
      vx: 0, vz: 0, gun: 'pulse', aim: false, crouch: false, grounded: true
    }
    return { game, view }
  },
  /** After the eyes are placed. Moves the lens while a shot is on; true if it did. */
  frame(camera, dt, game) {
    run.camera = camera
    if (story.pose) {   // a camera held for pictures: { from, at, fov }
      out.position.fromArray(story.pose.from)
      const to = angles(out.position, story.pose.at)
      place(camera, Object.assign(out, { yaw: to.yaw, pitch: to.pitch, fov: story.pose.fov }))
      return true
    }
    if (run.morning) {
      place(camera, morningPose(run.morning))
      return true
    }
    const fresh = game.phase === 'buy' && game.round === 1 && (run.seen === null || run.seen === 'finished')
    run.seen = game.phase
    if (fresh) {
      run.eyeFov = camera.fov
      open(game, camera.position.z > 0)
    }
    const o = run.opening
    if (!o) return false
    if (menuOpen() || game.phase !== 'buy') {
      close()
      return false
    }
    eye.position.copy(camera.position)
    euler.setFromQuaternion(camera.quaternion, 'YXZ')
    Object.assign(eye, { yaw: euler.y, pitch: euler.x, fov: run.eyeFov })
    o.k = story.at ?? o.k + dt
    if (o.k >= o.length[0]) {
      close()
      return false
    }
    if (plate && o.k > o.length[1]) plate.classList.add('out')
    place(camera, flight(o.shot, eye, o.k, o.length, out))
    return true
  },
  after(avatars) {
    const m = run.morning
    if (!m) return
    for (const [i, c] of CAST[m.verdict].entries()) {
      const group = avatars[i]?.group
      if (!group?.visible) continue
      const gun = group.getObjectByName('period/' + m.players[i].gun)
      if (gun?.visible) {
        gun.visible = false
        hidden.add(gun)
      }
      if (c.home && !c.walk) bow(group)
      const k = c.wave == null || m.t < c.wave ? -1 : (m.t - c.wave) % 6.5
      if (k > 0 && k < 3.4) raise(group, smooth(clamp(Math.min(k / .5, (3.4 - k) / .7), 0, 1)), .28 * Math.sin(k * 6))
    }
  },
  /** For pictures: holds the clock of whatever is on. */
  at: null,
  /** For pictures: { from, at, fov } holds the camera. */
  pose: null
}

if (typeof window !== 'undefined') {
  // Ahead of the game's own keys and mouse: any of them ends a shot.
  window.addEventListener('keydown', e => {
    if (!story.running) return
    if (run.morning) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) story.skip()
      return
    }
    // Enter would open the round early; every other key does its own work once the shot is gone.
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    if (!e.repeat) close()
  }, true)
  window.addEventListener('mousedown', e => {
    if (!story.running) return
    // With the mouse taken, the click that skips must not also fire. Without it, the click takes it.
    if (run.morning || document.pointerLockElement) e.stopImmediatePropagation()
    if (run.morning) e.preventDefault()
    story.skip()
  }, true)
  window.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) close() }, true)
  window.addEventListener('blur', close)
  document.addEventListener('visibilitychange', () => { if (document.hidden) close() }, true)
}
