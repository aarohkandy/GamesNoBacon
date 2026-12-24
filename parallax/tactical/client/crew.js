// The night crew. Nobody is killed: the right light makes them drop the tool, turn away, sit and fade.
// createCrew(scene, flash) -> {
//   spawn(type, x, z) -> id        'prybar'|'visor'|'thrower'|'stripped'|'frightened'|'snuffer'|'line'|'torch'
//   update(dt, {player:{x,y,z}, slow, lampScale}) -> events[]   y = eye height; slow: true (camera) or a factor
//   burst({origin, dir, cone /*deg*/, range, tier}) -> number stopped or scared
//   tryCatch(dir, window=.3) -> boolean      a fist CLOSING with this world aim (camera: .4)
//   shield(on, dir)                          flat palm up, facing dir
//   receiver(origin, dir) -> boolean         someone to GIVE to within 10 degrees
//   give({origin, dir}, open /*0..1*/) -> boolean
//   spawn(type, x, z, {look, now, stand, face})   look: a crew-body look by name ('child'|'oldman'|'nurse'...) instead of the dealt one
//                                    stand: seconds longer he waits, turned to you · face: a thrower with an aim looks at you between throws
//   tune(id, {aim /*[x,y,z]*/, tag, untouchable})   aim: throws there and keeps their ground; untouchable: light passes them
//   lure(id, x, z, speed)            call every frame they should walk; scared ones get up again after 4 s
//   ember(id)                        lit, kneeling with a coal
// A lamp tagged 'glass' is stopped only by a shield within 14 degrees of its thrower's bearing, else {type:'glass'}.
//   alive()  hostiles still up or queued · reset() · ready (bodies loaded) · members() }
// Events: {type:'hit'|'lamp-hit'|'stopped'|'struck'|'glint'|'scared'|'lit'|'catch'|'blocked'|'sound', id?, kind?, name?, x, z}
// 'stopped' says a burst will stop them; 'struck' (big?) follows when the thrown light reaches them, .3 to .75 s later
// (flightTime). `flash` is told where it has to fly. Whoever comes against you carries a cold blue lamp; it dies
// and falls when your light lands, and nobody who is a friend ever has one.
// Melee people come no closer than STAND metres: the swing is a step in and out again, and they fall where they stood.
// Flashes (and their 3-per-second gate) belong to the caller; nothing here strobes.
import * as THREE from 'three'
import { clearPath, visible } from '../shared/physics.js'
import { chill, coals, coldLamp, coldLights, createBody, holdTool, loadBodies } from './crew-body.js'
import { createLamps, makeLantern } from './lamps.js'
import { flightTime } from './flash.js'

const WINDUP = 1.2, GAP = .8, MAX = 4, SIT = 4, FADE = 1, STAY = 6
export const STAND = 3
// Nobody ever stands nearer to the eye than this.
export const NEAREST = 1.5
const GLINT = .8 // seconds of warning before a blow
const RANK = { spark: 1, lance: 2, full: 3, big: 4 }
// speed m/s, reach = where the attack starts, needs = weakest tier that stops them.
export const CREW = {
  prybar: { speed: 1.1, reach: STAND, needs: 'spark' },
  visor: { speed: .8, reach: STAND, needs: 'lance' },
  thrower: { speed: 1.1, reach: 12.5, needs: 'spark', every: 3.5 },
  stripped: { speed: 1.6, reach: STAND, needs: 'spark' },
  snuffer: { speed: .9, reach: STAND, needs: 'lance' },
  line: { speed: 0, reach: 3.6, needs: 'big' }, // three under one sheet: they shelter where they are
  torch: { speed: 0, reach: 40, needs: 'spark' },
  frightened: { speed: 0, reach: 0, needs: 'spark' }
}
const FRIGHTENED = ['child', 'oldman', 'nurse']
// The first one you meet in each place is somebody else: man and woman by turns, never the same clothes.
export const FIRST_FOE = { lesson: 'crew_3', 'south-quay': 'crew_4', 'orchid-row': 'company_4', 'needle-lane': 'striker_4', concourse: 'teo', 'relay-club': 'oda', turbine: 'company_3', 'port-meridian': 'townsfolk_6' }

// Poses, body space: +x left, +z forward; the right arm is on -x.
// A foe's cold lamp, held out at the chest where it is seen from across the street.
const HELD = [[.42, -.78, .46], [0, .3, .95]]
const WAYS = ['right', 'left', 'sat', 'right', 'sat', 'left']
const POSES = {
  // Wind-ups put the weight on the back foot with the tool high behind: the shape says it before the glint does.
  prybar: { carry: { armR: [[-.24, -1, .05], [-.05, -.75, .66]], armL: HELD, tool: [-.1, -.6, .8] },
    windup: { armR: [[-.3, .85, -.3], [.2, .45, -.9]], armL: [[.3, .85, -.05], [-.55, .7, -.45]], tool: [.1, .8, -.6], spine: [0, .91, -.42], head: [0, .97, .2], drop: .1,
      legs: [[.14, -.82, .55], [.03, -1, -.05], [.1, -.93, -.36], [.04, -.9, -.43]] },
    strike: { armR: [[-.2, -.15, 1], [.15, -.55, .85]], armL: [[.2, -.15, 1], [-.35, -.55, .75]], tool: [0, -.45, .9], spine: [0, .8, .6], drop: .14,
      legs: [[.14, -.6, .8], [.03, -.95, -.3], [.1, -.85, -.5], [.04, -.8, -.6]] } },
  // The sledge across the body in both hands, head up by the shoulder.
  visor: { carry: { armR: [[-.38, -.9, .2], [.15, -.55, .82]], armL: [[.35, -.86, .36], [-.6, -.4, .7]], tool: [.86, .28, .22] },
    windup: { armR: [[-1, .35, -.3], [-.15, 1, -.35]], armL: [[.3, .2, .9], [-.8, .5, .2]], tool: [-.5, .7, -.55], spine: [.18, .93, -.32], head: [0, 1, .15], drop: .12,
      legs: [[.22, -.82, .52], [.04, -1, -.05], [.18, -.92, -.35], [.08, -.9, -.43]] },
    strike: { armR: [[-.2, 0, 1], [.4, -.35, .85]], armL: [[.3, -.2, .9], [-.6, -.3, .75]], tool: [.45, -.3, .85], spine: [-.1, .85, .5], drop: .14,
      legs: [[.2, -.6, .8], [.03, -.95, -.3], [.12, -.85, -.5], [.05, -.8, -.6]] } },
  // A pole taller than he is, held upright in two hands with the cup over his head.
  snuffer: { carry: { armR: [[-.56, -.78, .28], [-.14, -.1, .98]], armL: HELD, tool: [-.1, 1, .02] },
    windup: { armR: [[-.45, .55, -.5], [.1, 1, -.1]], armL: [[.25, .75, .4], [-.55, .8, -.1]], tool: [-.1, .75, -.65], spine: [0, .93, -.36], head: [0, .97, .2], drop: .1,
      legs: [[.14, -.82, .55], [.03, -1, -.05], [.1, -.93, -.36], [.04, -.9, -.43]] },
    strike: { armR: [[-.2, -.1, 1], [.2, -.3, .9]], armL: [[.25, -.1, 1], [-.45, -.3, .8]], tool: [0, .2, 1], spine: [0, .82, .57], drop: .14,
      legs: [[.14, -.6, .8], [.03, -.95, -.3], [.1, -.85, -.5], [.04, -.8, -.6]] } },
  thrower: { carry: { armR: [[-.42, -.78, .46], [0, .3, .95]], tool: [0, 1, 0] },
    windup: { armR: [[-.45, .85, -.3], [.05, 1, .05]], armL: [[.2, .05, 1], [.05, .2, 1]], tool: [.25, .95, .2], spine: [-.1, 1, -.2], legs: null },
    strike: { armR: [[-.2, .1, 1], [0, -.3, 1]], armL: [[.6, -.8, 0], [.3, -.9, .2]], tool: [0, .6, .8], spine: [0, .85, .5] } },
  stripped: { carry: { armR: [[-.55, -.75, .3], [-.15, -.25, 1]], armL: [[.55, -.75, .3], [.15, -.2, 1]], tool: [-.55, .35, .75], hurried: [-.3, -.2, .93], spine: [0, .55, .84], head: [0, .9, .44], drop: .28, legs: [[.22, -.78, .58], [.05, -.82, -.57]] },
    windup: { armR: [[-.9, .15, -.45], [-.45, .85, .25]], armL: [[.9, -.1, .4], [.2, .2, 1]], tool: [-.3, .9, -.3], spine: [0, .78, .62], head: [0, .9, .4], drop: .34, legs: [[.16, -.68, .72], [.02, -.86, -.5]] },
    strike: { armR: [[-.1, -.1, 1], [.3, -.2, .95]], tool: [.4, 0, .9], spine: [0, .6, .8], drop: .2, legs: [[.22, -.78, .58], [.05, -.82, -.57]] } },
  // Stopping, in order: thrown back off their heels with the arms flung, the face turned away behind one forearm, knees going, down on the ground, and then
  // bent over the ember in their own hands.
  recoil: { armR: [[-.85, .15, -.45], [-.6, .65, .25]], armL: [[.75, .5, .15], [-.35, .9, .2]], spine: [.06, .8, -.6], head: [-.3, .75, -.6], drop: .12 },
  cover: { armL: [[.28, -.35, .9], [-.75, .64, .12]], armR: [[-.75, -.55, -.35], [-.55, -.7, .35]], spine: [0, .92, -.38], head: [-.72, .69, -.05], drop: .12 },
  buckle: { armL: [[.3, -.9, .3], [-.1, -.85, .5]], armR: [[-.3, -.9, .3], [.1, -.85, .5]], spine: [0, .84, .54], head: [-.2, .75, .63], drop: .42, legs: [[.1, -.6, .8], [-.02, -.93, -.36]] },
  sit: { armR: [[-.26, -.78, .57], [.3, -.12, .95]], armL: [[.26, -.78, .57], [-.3, -.12, .95]], spine: [0, .91, .42], head: [0, .82, .57], drop: .84, legs: [[.17, .52, .84], [-.03, -.66, .75]] },
  spent: { hands: [.62, .2, .76], armR: [[-.1, -.84, .53], [.76, .36, .54]], armL: [[.1, -.84, .53], [-.76, .36, .54]], spine: [0, .95, .3], head: [0, .97, .25], drop: .84, legs: [[.17, .52, .84], [-.03, -.66, .75]] },
  huddle: { armR: [[-.2, -.9, .35], [.85, .25, .5]], armL: [[.2, -.9, .35], [-.85, .1, .55]], spine: [0, .93, .35], head: [0, .8, .6] },
  hide: { armR: [[-.35, .25, .9], [.55, .83, -.1]], armL: [[.35, .25, .9], [-.55, .83, -.1]], spine: [0, .6, .8], head: [0, .55, .85], drop: .58, legs: [[.12, -.15, 1], [0, -.95, -.3]] },
  lured: { armR: [[-.2, -.9, .35], [.85, .25, .5]], spine: [0, .97, .22], head: [0, .96, .28] },
  lit: { armR: [[-.2, -.85, .5], [.5, .05, .85]], armL: [[.2, -.85, .5], [-.5, .05, .85]], spine: [0, 1, 0], head: [0, 1, -.12] },
  // Down with it for a while, nobody stays one statue: the coal out in one hand with the other arm along a knee, or
  // both hands held out over it.
  one: { armR: [[-.26, -.84, .47], [.22, .05, .97]], armL: [[.3, -.82, .48], [-.12, -.55, .83]], spine: [0, .97, .22], head: [0, .94, .34], drop: .84, legs: [[.17, .52, .84], [-.03, -.66, .75]] },
  warm: { armR: [[-.22, -.7, .68], [.3, -.2, .93]], armL: [[.22, -.7, .68], [-.3, -.2, .93]], spine: [0, .88, .47], head: [0, .9, .42], drop: .84, legs: [[.17, .52, .84], [-.03, -.66, .75]] },
  // Up again and out of the road, the coal held in front.
  going: { armR: [[-.2, -.9, .38], [.2, -.05, .98]], spine: [0, .98, .18], head: [0, .97, .25] },
  standing: { armR: [[-.2, -.9, .42], [.55, .1, .83]], armL: [[.2, -.9, .42], [-.55, .1, .83]], spine: [0, 1, .06], head: [0, .98, .18] }
}
// Before they see you, friends are busy with something of their own, half turned away. Foes are already out with
// their lamps up, looking for yours.
const SITTING = { drop: .84, legs: [[.16, -.04, 1], [-.02, -1, .06]], way: 'crate' }
const IDLE = {
  // Blowing into cold hands.
  hands: { armR: [[-.22, -.93, .3], [.5, .44, .75]], armL: [[.22, -.93, .3], [-.5, .44, .75]], spine: [0, .97, .24], head: [0, .9, .42] },
  slip: { armR: [[-.24, -.95, .18], [.52, .1, .85]], armL: [[.24, -.95, .18], [-.52, .1, .85]], spine: [0, .99, .1], head: [0, .83, .55], prop: 'paper' },
  crate: { armR: [[-.2, -.75, .62], [.3, -.25, .92]], armL: [[.2, -.75, .62], [-.3, -.25, .92]], spine: [0, .9, .44], head: [0, .96, .28], ...SITTING },
  // A line in the lap, hands going.
  mend: { armR: [[-.18, -.9, .4], [.42, -.08, .9]], armL: [[.18, -.9, .4], [-.42, -.08, .9]], spine: [0, .92, .4], head: [0, .82, .57], prop: 'mend', ...SITTING },
  smoke: { armR: [[-.2, -.94, .28], [.42, .8, .42]], armL: [[.3, -.95, .06], [-.45, -.72, .52]], spine: [0, 1, -.07], head: [.06, .99, .1],
    legs: [[.12, -.99, .05], [.01, -1, 0], [-.03, -.97, .24], [0, -.98, -.2]], prop: 'smoke' },
  sack: { armR: [[-.2, -.86, .47], [.12, -.82, .56]], armL: [[.2, -.86, .47], [-.12, -.82, .56]], spine: [0, .66, .75], head: [0, .75, .66],
    drop: .3, legs: [[.2, -.8, .56], [.02, -.92, -.4]], prop: 'sack' }
}
// (not dealt: the lesson's child, who sits on the stones with her tin in both hands until she is given light)
IDLE.tin = { armR: [[-.22, -.88, .42], [.4, .42, .81]], armL: [[.22, -.88, .42], [-.4, .42, .81]], spine: [0, .97, .24], head: [0, .99, .1], drop: .84, legs: POSES.sit.legs, way: 'sat' }
const BUSY = ['hands', 'crate', 'mend', 'slip']
// The same, moving.
function busy(name, t, h) {
  const base = IDLE[name], swing = (v, x, y, z) => v.map((n, i) => n + [x, y, z][i])
  const wave = Math.sin(t * (name === 'mend' ? 3.4 : 9) + h * 9), now = Math.sin(t * .9 + h * 20)
  if (name === 'hands') return { ...base, armR: [base.armR[0], swing(base.armR[1], wave * .07, 0, 0)], armL: [base.armL[0], swing(base.armL[1], -wave * .07, 0, 0)] }
  if (name === 'mend') return { ...base, armR: [base.armR[0], swing(base.armR[1], wave * .16, Math.max(0, wave) * .22, 0)], armL: [base.armL[0], swing(base.armL[1], wave * .06, 0, 0)] }
  // A drag, then the hand goes down.
  if (name === 'smoke' && now < .35) return { ...base, armR: [[-.2, -.98, .04], [.02, -.6, .8]] }
  if (name === 'sack') return { ...base, spine: [0, base.spine[1] + now * .08, base.spine[2]] }
  if (name === 'slip' && now > .85) return { ...base, head: [.25, .98, .15] }
  return base
}

// Each one's own number, 0..1, so no two move on the same beat.
const own = m => m.id * .6180339 % 1

const heading = (x, z) => Math.atan2(x, z)
const turnTo = (a, b, step) => a + Math.max(-step, Math.min(step, Math.atan2(Math.sin(b - a), Math.cos(b - a))))

// A small flame and its glow, to sit between two cupped hands.
function coalFlame() {
  const drop = (wide, tall, colour, gain) => new THREE.Mesh(
    new THREE.LatheGeometry([[0, 0], [.7, .1], [1, .28], [.72, .52], [.34, .74], [0, 1]].map(([x, y]) => new THREE.Vector2(x * wide, y * tall - tall * .3)), 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(gain) }))
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const near = Math.max(0, 1 - Math.hypot(x - size / 2 + .5, y - size / 2 + .5) / (size / 2))
    data.set([255, 255, 255, Math.round(255 * near ** 2.4)], (y * size + x) * 4)
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xff8a32, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }))
  glow.scale.setScalar(.3)
  const outer = drop(.024, .095, 0xff7a1e, 1.6), core = drop(.012, .055, 0xffc084, 2.6)
  core.position.z = .012
  const group = new THREE.Group()
  group.add(outer, core, glow)
  return group
}

// The same flame for whoever else holds one (Pia's tin, lamp-set.js): clones share its shaders and its glow picture.
let proto = null
export const flame = () => (proto ??= coalFlame()).clone()

export function createCrew(scene, flash) {
  const lamps = createLamps(scene)
  const root = new THREE.Group()
  root.name = 'night crew'
  scene.add(root)
  let members = [], queue = [], events = [], falling = []
  let nextId = 1, clock = 0, lastWindup = -GAP, frightened = 0, guard = null, favourite = 0
  let opened = '', met = false
  const flame = new THREE.Vector3()
  // The ember is what the light leaves behind: it stays in their cupped hands and lights them from below
  // (crew-body's `coals`). One faint real light under the nearest, for the wet stones at their knees; it is
  // in the scene from the start so nothing recompiles.
  const spill = new THREE.PointLight(0xff8a34, 0, 2.2, 2)
  const ember = coalFlame()
  ember.visible = false // kept in the scene so its shaders are warm; each person holds a clone
  root.add(spill, ember)
  // The cold lamps' own light on the stones, for the two nearest who carry one. In the scene from the start.
  const chilly = [0, 1].map(() => new THREE.PointLight(0x86b8ff, 0, 4.2, 1.8))
  root.add(...chilly)
  const eye = new THREE.Vector3(), target = new THREE.Vector3(), chest = new THREE.Vector3(), aim = new THREE.Vector3(), hand = new THREE.Vector3()
  const gazeAt = new THREE.Vector3(), beside = new THREE.Vector3()

  // Cue names match sound.crew(): windup, step, throw, break (plus ring, glance, drop, cry).
  const sound = (name, m, more) => events.push({ type: 'sound', name, kind: m.look, id: m.id, x: m.x, z: m.z, ...more })
  const hostile = m => m.kind !== 'frightened' && m.state !== 'stopped' && m.state !== 'lit'
  const set = (m, state) => { m.state = state; m.t = 0; wake(m) }
  // They have seen you: what they were busy with stays where it is.
  function wake(m) {
    if (!m.act) return
    m.act = null
    m.seen = clock
    m.pose.way = 'right'
    for (const prop of m.body.leave?.() || []) { root.attach(prop); (m.left ??= []).push(prop) }
  }
  const chestOf = m => chest.set(m.x, (m.look === 'child' ? .7 : m.state === 'hidden' ? .6 : 1.2), m.z)

  // The three under the sheet never walk, so they have to stand where all of them can be seen: in from the
  // spawn point along the same bearing until both holders are in sight with nothing between them.
  function stand(x, z) {
    const dx = x - eye.x, dz = z - eye.z, far = Math.hypot(dx, dz) || 1, ux = dx / far, uz = dz / far
    for (let r = far; r >= 4.5; r -= .5) {
      const cx = eye.x + ux * r, cz = eye.z + uz * r
      const spots = [[cx - uz * 1.2, cz + ux * 1.2], [cx, cz], [cx + uz * 1.2, cz - ux * 1.2]]
      if (clearPath(spots[0][0], spots[0][1], spots[2][0], spots[2][1], .25) &&
        spots.every(([px, pz]) => visible(eye.x, eye.z, px, pz, eye.y, 1.2))) return { x: cx, z: cz }
    }
    return { x, z }
  }
  function enter({ id, type, x, z, opts = /** @type {any} */ ({}) }) {
    if (type === 'line') ({ x, z } = stand(x, z))
    const look = opts.look || (type === 'frightened' ? FRIGHTENED[frightened++ % 3] : type)
    const first = !met && type !== 'line' && type !== 'frightened' && type !== 'torch' ? FIRST_FOE[opened] : ''
    if (first) met = true
    const body = createBody(look === 'line' ? 'tarpline' : look, undefined, true, first)
    const m = { id, kind: type, look, x, z, state: 'walk', t: 0, cool: 0, jolt: 0, speed: 0, step: 0, yaw: heading(eye.x - x, eye.z - z), turned: 0, body, pose: {} }
    Object.assign(m, tuned(opts))
    // Not the three under the sheet, and nobody a situation has placed to throw.
    if (type !== 'line' && type !== 'torch' && !m.aim && !m.tag) {
      const h = own(m)
      m.act = opts.act || (type === 'frightened' ? BUSY[m.id % BUSY.length] : 'watch')
      // They notice one after another, never together.
      m.notice = clock + Math.min(4.6, (type === 'stripped' ? .5 : 1.3) + members.filter(o => o.act).length + h * .7)
      m.yaw += (m.id % 2 ? 1 : -1) * (.9 + h * .7)
      if (m.act === 'tin') m.yaw = heading(eye.x - x, eye.z - z) + .3, m.kneels = true
      // `stand`: the first one you meet stands close, turned to you, that much longer before he comes.
      if (opts.stand !== undefined) { m.notice += opts.stand; m.yaw = heading(eye.x - x, eye.z - z) + .25 }
    }
    if (type !== 'frightened' && type !== 'torch') {
      // A thrower's own lantern is the cold one, and the three under the sheet keep theirs; the rest are given one.
      m.cold = type === 'thrower' ? body.tool : type === 'line' ? body.lamp : null
      if (type !== 'thrower' && type !== 'line') { m.cold = coldLamp(); m.mine = true; root.add(m.cold) }
      if (m.cold) chill(m.cold, 'cold')
    }
    body.group.position.set(x, 0, z)
    body.group.rotation.y = m.yaw
    root.add(body.group)
    members.push(m)
    animate(m, 0)
  }
  // Only what a play may set; anything else in opts is left out.
  function tuned(/** @type {any} */ { aim, tag, untouchable, face, until }) {
    const set = /** @type {any} */ ({})
    if (until) set.until = until
    if (aim) set.aim = Array.isArray(aim) ? new THREE.Vector3(...aim) : new THREE.Vector3().copy(aim)
    if (tag) set.tag = tag
    if (face) set.face = true
    if (untouchable !== undefined) set.untouchable = untouchable
    return set
  }
  function remove(m) {
    root.remove(m.body.group)
    if (m.mine) root.remove(m.cold)
    for (const prop of m.left || []) root.remove(prop)
    if (m.coal) root.remove(m.coal)
    m.body.dispose()
  }

  // Their cold lamp goes out, and if it is its own thing in their hand it drops.
  function quench(m) {
    if (!m.cold || m.dead) return
    m.dead = true
    chill(m.cold, 'dead')
    if (m.mine) falling.push({ tool: m.cold, owner: m.id, vy: .4, spin: 1.4, vx: Math.sin(m.yaw) * .25, vz: Math.cos(m.yaw) * .25, hops: 0, dead: true })
  }

  // The tool leaves the hand and falls.
  function dropTool(m, away = null) {
    quench(m)
    const tool = m.body.tool
    if (!tool) return
    root.attach(tool)
    const side = m.id % 2 ? 1 : -1
    falling.push({ tool, owner: m.id, vy: away ? 2.2 : .9, spin: (3 + m.id % 3) * side * (away ? 2 : 1),
      vx: Math.cos(m.yaw) * .7 * side + (away ? away.x * 1.6 : 0), vz: -Math.sin(m.yaw) * .7 * side + (away ? away.z * 1.6 : 0), hops: 0, dead: tool === m.cold })
    m.body.tool = null
    sound('drop', m)
  }
  // Off your palm and back into the street, still burning.
  function deflect(at, back) {
    const tool = makeLantern()
    tool.position.copy(at)
    root.add(tool)
    const side = back.x * back.x > .5 ? 0 : (at.x > eye.x ? 1 : -1)
    falling.push({ tool, owner: -1, vy: 1.6, spin: 9, vx: back.x / back.length() * 2.4 + side, vz: back.z / back.length() * 2.4, hops: 0 })
    for (const old of falling.filter(f => f.owner === -1).slice(0, -2)) { root.remove(old.tool); falling.splice(falling.indexOf(old), 1) }
  }
  // Tell the light where to fly; the answer is how long it takes to get there.
  function throwAt(m) {
    flash?.flight?.(m.x, chestOf(m).y, m.z)
    return flightTime(Math.hypot(m.x - eye.x, m.z - eye.z))
  }
  // Stopped from the moment of the throw (nothing they were doing can land), struck when the light gets there.
  function stop(m, big) {
    set(m, 'stopped')
    m.t = -throwAt(m)
    m.struck = false
    m.big = big
    m.turned = 0
    events.push({ type: 'stopped', id: m.id, kind: m.kind, x: m.x, z: m.z })
  }
  function strike(m) {
    m.struck = true
    const far = Math.hypot(m.x - eye.x, m.z - eye.z) || 1
    dropTool(m, { x: (m.x - eye.x) / far, z: (m.z - eye.z) / far })
    events.push({ type: 'struck', id: m.id, kind: m.kind, big: m.big, x: m.x, z: m.z })
  }

  // Somewhere to put their eyes while they sit: the coal, you, whoever is beside them, the dark. Each in their own time.
  function glance(m) {
    const h = own(m), beat = Math.floor((clock + h * 17) / (2.6 + h * 2.2))
    const to = (beat * 7 + m.id * 3) % 5
    if (to === 0 || to === 3) return m.coal ? m.coal.position : null
    if (to === 1) return gazeAt.set(eye.x, eye.y, eye.z)
    if (to === 2) {
      let near = null, best = 5
      for (const o of members) { const d = o === m ? 9 : Math.hypot(o.x - m.x, o.z - m.z); if (d < best) { best = d; near = o } }
      if (near) return near.body.head(m.gaze ??= new THREE.Vector3())
    }
    const turn = m.body.group.rotation.y + (beat % 2 ? 1 : -1) * (.8 + h * .5)
    return (m.gaze ??= new THREE.Vector3()).set(m.x + Math.sin(turn) * 3, 1.1 + h * .5, m.z + Math.cos(turn) * 3)
  }

  // What the face is doing. Eyes find the player by themselves inside 8 m (crew-body).
  function express(m) {
    const e = m.body.expression, t = m.t
    e.look = undefined
    e.blink = 0
    e.brow = 0
    e.mouth = 0
    if (m.act === 'tin') e.look = gazeAt.set(eye.x, eye.y, eye.z)
    else if (m.act) {
      // Eyes on their own work.
      const turn = m.body.group.rotation.y
      e.look = (m.gaze ??= new THREE.Vector3()).set(m.x + Math.sin(turn) * .8, m.pose.drop > .6 ? .5 : 1, m.z + Math.cos(turn) * .8)
      return
    }
    if (m.seen !== undefined && clock - m.seen < 1.2 && m.state === 'walk') { e.look = gazeAt.set(eye.x, eye.y, eye.z); e.brow = -.3; return }
    if (m.state === 'stopped') {
      e.blink = t < 2.5 ? 1 : Math.max(t > 2.75 && t < 2.9 ? 1 : 0, 0)
      e.brow = t < 2.5 ? -.8 : .45
      e.mouth = t < .5 ? .5 * (1 - t * 2) : .06
      // Down into what they are holding first; later up at you, and then wherever their own mind goes.
      if (t > 2.5 && m.coal) e.look = t < 4.5 ? m.coal.position : t < 6.5 ? gazeAt.set(eye.x, eye.y, eye.z) : glance(m)
      if (t > 6.5) { const h = own(m); e.blink = (clock + h * 9) % (2.7 + h * 2) < .14 ? 1 : 0; e.brow = .2 }
    } else if (m.state === 'lit') {
      // Their eyes go to the light in your hand first, then to you. One blink between.
      const toPlayer = Math.atan2(eye.x - m.x, eye.z - m.z)
      if (t < 1.1) e.look = hand.set(eye.x - Math.cos(toPlayer) * .25, eye.y - .6, eye.z + Math.sin(toPlayer) * .25)
      const h = own(m)
      e.blink = t > 1.15 && t < 1.32 || t > 5 && (clock + h * 9) % (2.7 + h * 2) < .14 ? 1 : 0
      if (t > 5) e.look = glance(m)
      e.brow = t < 1.3 ? .7 : .2
      e.mouth = t < 1.3 ? .1 : 0
    } else if (m.state === 'lured') { e.brow = .4; e.look = gazeAt.set(eye.x, eye.y, eye.z) }
    else if (m.kind === 'frightened') { e.brow = .8; e.mouth = .08; if (m.state === 'hidden') e.blink = 1 }
    else if (m.state === 'windup' || m.state === 'recover') { e.brow = -.7; e.mouth = m.state === 'recover' ? .35 : .08 }
  }

  // A coal in the hands of everyone who is down, each lighting its own holder.
  function glow(dt) {
    let lit = 0, nearest = null, best = 9
    for (const m of members) {
      if (!(m.state === 'lit' || m.state === 'stopped' && m.t > 2.1)) continue
      if (!m.coal) { m.coal = ember.clone(); m.coal.visible = true; m.glow = 0; root.add(m.coal) }
      // In the two hands; walking or held out, in the right one; hands spread, just under between them.
      ;(m.hold === 'one' || m.going ? m.body.hand : m.body.cup || m.body.hand)(m.coal.position)
      m.coal.position.y += m.hold === 'warm' ? -.05 : .035
      // A child's flame stands up out of her tin, not inside it, and lights her chin and fingers from just in front.
      const tin = m.look === 'child' && m.body.group.getObjectByName('held')
      if (tin) tin.getWorldPosition(m.coal.position).y += .072
      const small = m.look === 'child' ? 1.2 : 1
      // It catches: nothing, then a flare over the steady flame, then breathing.
      m.glow = Math.min(1, m.glow + dt * 1.6)
      const flicker = 1 + .12 * Math.sin(clock * 11 + m.id) * Math.sin(clock * 7 + m.id * 3)
      const flare = 1 + .6 * Math.sin(Math.PI * Math.min(1, m.glow))
      const size = m.glow * (tin ? .85 : .9)
      m.coal.scale.set(size, size * flicker * flare, size)
      const far = Math.hypot(m.x - eye.x, m.z - eye.z), power = .12 * small * m.glow * flicker * flare * (m.id === favourite ? 1.25 : 1)
      // In front and above the hands, so it is the face that catches it, and off to one side, so the flame models it:
      // one cheek warm, the other left to the night.
      const yaw = m.body.group.rotation.y, side = tin ? (m.id % 2 ? .07 : -.07) : m.id % 2 ? .15 : -.15, ahead = tin ? .15 : .2
      if (lit < coals.length) coals[lit++].set(m.coal.position.x + Math.sin(yaw) * ahead + Math.cos(yaw) * side, m.coal.position.y + (tin ? .09 : .2), m.coal.position.z + Math.cos(yaw) * ahead - Math.sin(yaw) * side, power)
      if (far < best) { best = far; nearest = m }
    }
    while (lit < coals.length) coals[lit++].w = 0
    if (nearest) spill.position.copy(nearest.coal.position).y -= .22
    spill.intensity += ((nearest ? .05 * nearest.glow * (nearest.look === 'child' ? .8 : 1) : 0) - spill.intensity) * Math.min(1, dt * 5)
  }

  // Where each cold lamp is: hanging from the left hand, or stood beside them while they are busy. The light on its
  // carrier is crew-body's `coldLights`; the two nearest also get a real one for the stones at their feet.
  function chillLight() {
    const near = []
    for (const m of members) {
      if (!m.cold || m.dead) continue
      if (m.kind === 'thrower') chill(m.cold, m.state === 'windup' ? null : 'cold')
      const body = m.body.group, yaw = body.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw)
      if (m.mine) {
        const size = body.scale.x * 1.3
        m.body.off(m.cold.position)
        // a little out and forward of the hand, so it is seen from the front
        m.cold.position.x += cos * .06 + sin * .08
        m.cold.position.z += -sin * .06 + cos * .08
        m.cold.position.y = Math.max(.33 * size, m.cold.position.y)
        m.cold.scale.setScalar(size)
        m.cold.rotation.set(0, yaw, Math.sin(clock * 2.3 + m.id) * .07)
      }
      if (!(m.kind === 'thrower' && m.state === 'windup')) near.push(m)
    }
    const away = m => (m.x - eye.x) ** 2 + (m.z - eye.z) ** 2
    near.sort((a, b) => away(a) - away(b))
    for (let i = 0; i < Math.max(coldLights.length, chilly.length); i++) {
      const m = near[i]
      if (m) {
        m.cold.getWorldPosition(flame).y -= .2 * m.body.group.scale.x
        const yaw = m.body.group.rotation.y
        // in front of the body, so it is the chest and the underside of the face that take it
        if (i < coldLights.length) coldLights[i].set(flame.x + Math.sin(yaw) * .18, flame.y + .15, flame.z + Math.cos(yaw) * .18, .55)
        if (i < chilly.length) { chilly[i].position.set(flame.x + Math.sin(yaw) * .15, flame.y, flame.z + Math.cos(yaw) * .15); chilly[i].intensity = 2.4 }
      } else {
        if (i < coldLights.length) coldLights[i].w = 0
        if (i < chilly.length) chilly[i].intensity = 0
      }
    }
  }

  // Ease every joint toward the pose this state asks for.
  function animate(m, dt) {
    const pose = m.pose
    const poses = POSES[m.kind] || (m.kind === 'torch' ? POSES.thrower : POSES.prybar)
    let want, rate = 7, bounce = 0
    const h = own(m)
    m.hold = null
    if (m.state === 'stopped' && m.t < 0) return m.body.apply(m.pose, 0)
    if (m.going) { want = m.speed > .1 ? POSES.going : POSES.standing; rate = 3.5 }
    else if (m.act === 'watch') {
      // The lamp up, the head going from side to side, whatever else they carry held as ever.
      const carry = poses.carry, scan = Math.sin(clock * (.6 + h * .4) + h * 20)
      want = { ...carry, armL: m.kind === 'thrower' ? [[.2, -.98, .06], [.1, -.85, .45]] : carry.armL, spine: [scan * .08, 1, .03], head: [scan * .45, .93, .22] }
      rate = 6
    }
    else if (m.act) { want = busy(m.act, clock, h); rate = 6; if (want.way) pose.way = want.way }
    else if (m.state === 'stopped') {
      // Nobody's knees give on the same beat.
      const t = m.t < .24 ? m.t : .24 + (m.t - .24) / (.85 + .4 * h)
      if (t < .24) { want = POSES.recoil; rate = 24 }
      else if (t < .95) { want = POSES.cover; rate = 12 }
      else if (t < 1.4) { want = POSES.buckle; rate = 9 }
      else if (t < 2.5) {
        want = POSES.sit; rate = 11; settle(m)
        // They land, they don't settle: one small jolt through the hips.
        const after = t - 1.62
        if (after > 0) bounce = Math.sin(after * 24) * Math.exp(-after * 9) * .06
      } else { want = m.risen === 'stand' ? POSES.standing : sitting(m, m.t > 5); rate = 3; if (m.risen !== 'stand') settle(m) }
    }
    else if (m.state === 'hidden') want = POSES.hide
    else if (m.state === 'lit') { want = m.kneels ? sitting(m, m.t > 4) : POSES.lit; rate = 3; if (m.kneels) settle(m) }
    else if (m.state === 'lured') want = POSES.lured
    else if (m.kind === 'frightened') want = POSES.huddle
    else if (m.state === 'windup') { want = poses.windup; rate = 9 }
    else if (m.state === 'recover' && m.t < .45) { want = poses.strike; rate = 18 }
    else want = poses.carry
    // Light that is not enough still lands: the head snaps back off it.
    if (m.jolt > 0 && m.state !== 'stopped') { want = { ...want, spine: [0, .96, -.28], head: [-.35, .9, -.3] }; rate = 20 }
    // At rest they breathe, shift, and look about: each with their own lean and their own slow clock.
    if (m.going || m.state === 'lit' || m.state === 'stopped' && m.t > 4) {
      const slow = clock * (.23 + h * .17) + h * 40, breath = Math.sin(clock * (1.5 + h * .7) + h * 9)
      want = { ...want,
        spine: [want.spine[0] + (h - .5) * .22 + Math.sin(slow * .7) * .05, want.spine[1], want.spine[2] + breath * .03 + (h * 3 % 1 - .5) * .16],
        head: [want.head[0] + Math.sin(slow) * .3, want.head[1], want.head[2] + Math.sin(slow * 1.7) * .08] }
    }
    pose.jolt = m.jolt > 0
    pose.recoil = m.state === 'stopped' && m.t < .24 && m.kind !== 'line'
    // The visor is knocked up by the light and stays up.
    // (And it is up while they are busy with something else.)
    const up = m.act || m.state === 'stopped' || m.state === 'lit' ? 1 : 0
    pose.up = m.act && !dt ? 1 : (pose.up || 0) + (up - (pose.up || 0)) * (dt ? 1 - Math.exp(-14 * dt) : 0)
    const k = dt ? 1 - Math.exp(-rate * dt) : 1
    const ease = (from, to) => from ? from.map((v, i) => v + (to[i] - v) * k) : [...to]
    for (const [arm, w] of [['armR', 'wR'], ['armL', 'wL']]) {
      if (want[arm]) pose[arm] = pose[arm] ? pose[arm].map((v, i) => ease(v, want[arm][i])) : want[arm].map(v => [...v])
      pose[w] = (pose[w] || 0) + ((want[arm] ? 1 : 0) - (pose[w] || 0)) * k
    }
    const lower = want.spine || want.legs
    for (const part of ['spine', 'head']) if (want[part]) pose[part] = ease(pose[part], want[part])
    if (want.legs) {
      const legs = want.legs.length > 2 ? want.legs : [...want.legs, ...want.legs]
      pose.legs = pose.legs ? legs.map((v, i) => ease(pose.legs[i], v)) : legs.map(v => [...v])
    } else if (m.act || want === poses.carry || want === POSES.lured || want === POSES.huddle || want === POSES.recoil || want === POSES.cover) pose.legs = null
    pose.body = (pose.body || 0) + ((lower ? 1 : 0) - (pose.body || 0)) * k
    pose.drop = (pose.drop || 0) + ((want.drop || 0) - (pose.drop || 0)) * k
    // Coming at you, they come like people in a hurry (crew-body's arms and lean).
    pose.hurry = m.state === 'walk' && m.speed > .15 && !(m.jolt > 0)
    // A stick held ready to strike is carried lower on the way, or its swing crosses the faces.
    pose.toolDir = ease(pose.toolDir, pose.hurry && want.hurried || want.tool || [0, 1, 0])
    pose.hands = want.hands
    pose.prop = m.act ? want.prop || null : null
    if (m.going) pose.legs = null
    pose.speed = m.speed
    pose.drop += bounce
    express(m)
    m.body.apply(pose, dt)
    pose.drop -= bounce
    const tool = m.body.tool
    holdTool(m.body, pose.toolDir, dt ? k : 1)
    // While busy the tool stands or lies beside them; on noticing it comes up into the hand.
    const laid = m.act === 'watch' ? 0 : m.act ? 1 : Math.max(0, 1 - (clock - (m.seen ?? -9)) / .5)
    if (tool && laid > 0) {
      const lamp = tool.name === 'Lantern'
      tool.position.lerp(beside.set(-.55, lamp ? .33 : .035, lamp ? .2 : -.2), laid)
      if (m.act) tool.rotation.set(lamp ? 0 : Math.PI / 2, 0, 0)
    }
  }

  // No two come down alike: on the left knee, on the right, or sat back with their knees up.
  function settle(m) {
    m.pose.way = m.risen === 'sit' ? 'sat' : WAYS[m.id % WAYS.length]
  }
  // What they are doing with the coal just now. A child keeps hers in the cup.
  function sitting(m, long) {
    const h = own(m), turn = long && m.look !== 'child' ? Math.floor((clock + h * 31) / (5 + h * 4) + m.id) % 3 : 0
    m.hold = ['cup', 'one', 'warm'][turn]
    return turn === 1 ? POSES.one : turn === 2 ? POSES.warm : POSES.spent
  }

  // Somewhere to the side of your way, clear of the others. Null: there is nowhere, they stay.
  function aside(m) {
    const dx = m.x - eye.x, dz = m.z - eye.z, far = Math.hypot(dx, dz) || 1, ux = dx / far, uz = dz / far
    const first = m.id % 2 ? 1 : -1
    for (const step of [2.2, 1.5, .9]) for (const side of [first, -first]) {
      const x = m.x - uz * side * step + ux * .5, z = m.z + ux * side * step + uz * .5
      if (Math.hypot(x - eye.x, z - eye.z) < 3 || !clearPath(m.x, m.z, x, z, .35)) continue
      if (members.some(o => o !== m && (Math.hypot(x - o.x, z - o.z) < 1 || o.going && Math.hypot(x - o.going.x, z - o.going.z) < 1))) continue
      return { x, z }
    }
    return null
  }

  // After a while they get up and take themselves out of your road, then sit again or stand with their hands round
  // the coal. Whoever a situation has placed (a lure, an aim, a tag) stays where it put them.
  function rise(m, dt, k) {
    if (m.kind === 'line' || m.stays || m.aim || m.tag || m.id === favourite) return
    const h = own(m)
    if (!m.going && !m.risen && m.t > 9 + h * 9) {
      const spot = aside(m)
      if (spot) m.going = { ...spot, t: 0 }
      else m.risen = 'sit'
    }
    if (!m.going) return
    m.turned += (0 - m.turned) * Math.min(1, dt * 3)
    m.going.t += dt
    // A breath to get the feet under them.
    if (m.going.t < 1.1 + h * .6) return
    const x = m.going.x - m.x, z = m.going.z - m.z, gap = Math.hypot(x, z)
    if (gap > .08 && m.going.t < 7) {
      m.yaw = turnTo(m.yaw, heading(x, z), dt * 3)
      return walk(m, x, z, gap, dt, k, .62 + h * .25)
    }
    // Arrived: round to face the others, more or less.
    const face = heading(eye.x - m.x, eye.z - m.z) + (h - .5) * 1.6
    m.yaw = turnTo(m.yaw, face, dt * 2)
    if (Math.abs(Math.atan2(Math.sin(face - m.yaw), Math.cos(face - m.yaw))) < .1) { m.risen = m.id % 3 ? 'sit' : 'stand'; m.going = null }
  }

  // You walked up to them, or were led there: they give ground, straight back or along a wall.
  function keepOff(m) {
    const dx = m.x - eye.x, dz = m.z - eye.z, far = Math.hypot(dx, dz)
    if (far >= NEAREST || m.kind === 'line') return
    const ux = far > 1e-3 ? dx / far : 0, uz = far > 1e-3 ? dz / far : -1
    for (const turn of [0, 1.2, -1.2]) {
      const c = Math.cos(turn), s = Math.sin(turn)
      const x = eye.x + (ux * c - uz * s) * NEAREST, z = eye.z + (ux * s + uz * c) * NEAREST
      if (clearPath(m.x, m.z, x, z, .2)) { m.x = x; m.z = z; return }
    }
  }

  // Straight for the player, sliding along walls.
  function walk(m, dx, dz, far, dt, k, speed = CREW[m.kind].speed / k) {
    const s = Math.min(speed * dt, far) / Math.hypot(dx, dz)
    let nx = m.x + dx * s, nz = m.z + dz * s
    for (const o of members) {
      const gap = Math.hypot(nx - o.x, nz - o.z)
      if (o !== m && gap < .8 && gap > 1e-3) { nx += (nx - o.x) / gap * (.8 - gap) * .5; nz += (nz - o.z) / gap * (.8 - gap) * .5 }
    }
    const ok = (x, z) => clearPath(m.x, m.z, x, z, .3), was = [m.x, m.z]
    if (ok(nx, nz)) { m.x = nx; m.z = nz }
    else if (ok(nx, m.z)) m.x = nx
    else if (ok(m.x, nz)) m.z = nz
    // Held by a wall or a stall they stand: no marching on the spot.
    m.speed = m.x === was[0] && m.z === was[1] ? 0 : speed
    m.step -= dt
    if (m.kind === 'stripped' && m.step <= 0) { m.step = .42 * k; sound('step', m) }
  }

  function think(m, dt, k) {
    const def = CREW[m.kind]
    const dx = eye.x - m.x, dz = eye.z - m.z, far = Math.hypot(dx, dz)
    m.t += dt
    m.cool -= dt
    m.jolt -= dt
    m.speed = 0
    // Light that was not enough, arriving.
    if (m.ding !== undefined && (m.ding -= dt) <= 0) {
      m.ding = undefined
      m.jolt = .3
      // (`far`: he is only still too far off, so nothing says to hold longer)
      sound(m.kind === 'visor' ? 'ring' : 'glance', m, m.until && { far: true })
    }
    const lure = m.lure
    m.lure = null
    if (m.act) {
      if (m.act === 'tin' && m.state === 'walk') return
      if (!(clock >= m.notice || far < 3.4 || m.jolt > 0 || lure || m.aim || m.tag || m.state !== 'walk')) return
      wake(m)
    }
    // Head first, then the rest of them.
    if (!lure && m.state === 'walk' && clock - (m.seen ?? -9) < .4) return
    // Somebody a play is working with is not lost to one fright: they get up again.
    if (m.state === 'hidden' && m.stays && m.t > 4) { set(m, 'walk'); m.turned = 0 }
    if (lure && (m.state === 'walk' || m.state === 'lured')) {
      const lx = lure.x - m.x, lz = lure.z - m.z, gap = Math.hypot(lx, lz)
      if (gap > .05 && lure.speed > 0) {
        if (m.state !== 'lured') set(m, 'lured')
        m.yaw = turnTo(m.yaw, heading(lx, lz), dt * 3)
        return walk(m, lx, lz, gap, dt, k, lure.speed)
      }
    }
    if (m.state === 'lured') set(m, 'walk')
    if (m.state === 'stopped' && m.t < 0) return
    if (m.state === 'stopped' && !m.struck) strike(m)
    if (m.state === 'stopped' || m.state === 'hidden') {
      // Twist away from the light; a stopped one turns back to you once the sting passes.
      const away = m.state === 'stopped' && m.t > 2.5 ? .1 : 1
      m.turned += (away - m.turned) * Math.min(1, dt * (away ? 7 : 1.6))
      if (m.state === 'stopped') rise(m, dt, k)
      // Thrown back off their heels, fastest at once, so the burst lands on a body with weight.
      // Not the three: a shove or a turn would drag their planted feet across the cobbles.
      if (m.kind !== 'line' && m.state === 'stopped' && m.t < .8) {
        const push = (m.big ? 4.2 : 3.2) * (m.kind === 'visor' ? .7 : 1) * Math.exp(-m.t / .2) * dt / Math.max(far, .1)
        const nx = m.x - dx * push, nz = m.z - dz * push
        // Never into somebody else.
        const free = members.every(o => o === m || Math.hypot(nx - o.x, nz - o.z) > Math.min(.7, Math.hypot(m.x - o.x, m.z - o.z)))
        if (free && clearPath(m.x, m.z, nx, nz, .3)) { m.x = nx; m.z = nz }
      }
      return
    }
    // Driven back after your light gutters: they walk off, they are never taken away.
    if (m.state === 'back') {
      if (m.t < 1.6 && far < 9 && m.kind !== 'line') {
        const nx = m.x - dx / far * dt * 2.2, nz = m.z - dz / far * dt * 2.2
        if (clearPath(m.x, m.z, nx, nz, .3)) { m.x = nx; m.z = nz; m.speed = 1.2 }
      }
      if (m.t < 2.2) return
      m.state = 'walk'
    }
    if (m.kind === 'line') return
    if (m.state !== 'windup' || m.t < WINDUP * k * .8) m.yaw = turnTo(m.yaw, m.aim && !(m.face && m.state === 'walk') ? heading(m.aim.x - m.x, m.aim.z - m.z) : heading(dx, dz), dt * 3)
    if (m.kind === 'frightened' || m.state === 'lit') return
    if (m.state === 'windup') {
      // The glint off the steel, a set time ahead of the blow or the throw.
      if (!m.glinted && m.t >= WINDUP * k - GLINT) {
        m.glinted = true
        m.body.hand(hand)
        events.push({ type: 'glint', id: m.id, x: hand.x, y: hand.y + .15, z: hand.z })
      }
      if (m.t < WINDUP * k) return
      set(m, 'recover')
      if (def.every) {
        m.cool = (def.every - WINDUP) * k
        m.body.hand(hand)
        if (m.aim) target.copy(m.aim)
        else target.set(eye.x - dx / far * .6, eye.y - .1, eye.z - dz / far * .6) // .6 m in front of the face
        if (lamps.launch(hand, target, undefined, m.tag)) sound('throw', m)
      } else {
        m.cool = .9 * k
        if (far <= def.reach + .5) events.push({ type: 'hit', id: m.id, kind: m.kind, x: m.x, z: m.z })
      }
      return
    }
    if (m.state === 'recover') {
      if (m.cool > (def.every ? def.every - WINDUP - .6 : .3) * k) return
      m.state = 'walk'
    }
    if (!m.aim && far > def.reach) return walk(m, dx, dz, far - def.reach + .01, dt, k)
    if (m.cool > 0 || clock - lastWindup < GAP * k || members.filter(o => o.state === 'windup').length >= 2) return
    set(m, 'windup')
    m.glinted = false
    lastWindup = clock
    sound('windup', m, { duration: WINDUP * k })
  }

  // Is this member inside the cone, in range and not behind a wall?
  function lit(m, origin, dir, cone, range) {
    const to = chestOf(m).clone().sub(origin)
    const far = to.length()
    const half = m.kind === 'line' ? 1.2 : .4
    return far <= range + .5 && to.angleTo(aim.copy(dir)) <= cone * Math.PI / 180 + Math.atan(half / Math.max(far, .5)) &&
      visible(origin.x, origin.z, m.x, m.z, origin.y, chest.y)
  }
  const receivers = (origin, dir) => members.filter(m => m.kind === 'frightened' && m.state !== 'lit' && lit(m, origin, dir, 10, 14))

  return {
    ready: loadBodies(),
    /** The place you are in now: who its first foe is. */
    open(place) { opened = place; met = false },
    // `now` puts them in past the four-hostile cap: the warm-up has to draw every kind before the night.
    spawn(type, x, z, opts = {}) {
      const now = opts === true || !!opts.now
      const entry = { id: nextId++, type: CREW[type] ? type : 'prybar', x, z, opts: opts === true ? {} : opts }
      if (!now && entry.type !== 'frightened' && members.filter(hostile).length >= MAX) queue.push(entry)
      else enter(entry)
      return entry.id
    },
    update(dt, { player, slow = false, lampScale = 1 }) {
      const k = typeof slow === 'number' ? slow : slow ? 1.25 : 1
      eye.set(player.x, player.y > 1 ? player.y : 1.55, player.z)
      clock += dt
      while (queue.length && members.filter(hostile).length < MAX) enter(queue.shift())
      for (const m of members) {
        think(m, dt, k)
        keepOff(m)
        const away = m.kind === 'line' ? 0 : m.turned * (m.kind === 'frightened' ? 2.4 : .35)
        // The blow: a long step in and back out, so a swing from three metres still reaches for you.
        const lunge = m.state === 'recover' && !CREW[m.kind].every && m.t < .5 ? Math.sin(Math.PI * m.t / .5) * 1.1 : 0
        const far = Math.hypot(eye.x - m.x, eye.z - m.z) || 1, step = Math.max(0, Math.min(lunge, far - NEAREST - .2))
        m.body.group.position.set(m.x + (eye.x - m.x) / far * step, 0, m.z + (eye.z - m.z) / far * step)
        m.body.group.rotation.y = m.yaw + away
        animate(m, dt)
      }
      chillLight()
      // Carried lamps light their carriers, and flare as the arm goes up: the tell you can see.
      for (const m of members) {
        const lamp = m.body.tool?.name === 'Lantern' ? m.body.tool : m.body.lamp
        // (a cold one gives none of the warm: a thrower's catches only as the arm goes up)
        if (!lamp || m.state === 'stopped' || lamp === m.cold && m.state !== 'windup') continue
        // Its world position: the lamp hangs in its carrier's own space.
        lamp.getWorldPosition(flame).y -= .2
        // (20 cm from their own legs: much brighter and the carrier is what it lights)
        lamps.hold(flame, m.state === 'windup' ? 2.6 + m.t * 2 : m.state === 'lit' ? .35 : .8)
      }
      glow(dt)
      for (const lamp of lamps.update(dt * lampScale / k)) {
        const source = lamp.from.sub(eye)
        // Glass wants the palm toward that very lamp: bearings only, the height of the hand does not matter.
        if (lamp.tag === 'glass') {
          const off = guard ? Math.atan2(guard.x, guard.z) - Math.atan2(source.x, source.z) : Math.PI
          if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > 14 * Math.PI / 180) {
            events.push({ type: 'glass', x: lamp.at.x, z: lamp.at.z }, { type: 'sound', name: 'break', x: lamp.at.x, z: lamp.at.z })
            continue
          }
          events.push({ type: 'blocked', tag: 'glass', x: lamp.at.x, z: lamp.at.z })
          deflect(lamp.at, source)
        } else if (guard && source.angleTo(guard) < 40 * Math.PI / 180) {
          events.push({ type: 'blocked', x: eye.x, z: eye.z })
          deflect(lamp.at, source)
        } else events.push({ type: 'lamp-hit', x: eye.x, z: eye.z })
        events.push({ type: 'sound', name: 'break', x: eye.x, z: eye.z })
      }
      for (const f of falling) {
        const p = f.tool.position
        // A storm lantern lands on its foot; everything else ends up flat.
        const floor = f.tool.name === 'Lantern' ? .33 : .035
        if (f.hops > 1) { if (f.tool.name === 'Lantern' && !f.dead) lamps.hold(flame.set(p.x, p.y - .2, p.z), 1.6); continue }
        f.vy -= 9.8 * dt
        p.x += f.vx * dt
        p.z += f.vz * dt
        p.y += f.vy * dt
        f.tool.rotation.x += f.spin * dt
        if (p.y > floor) continue
        p.y = floor
        if (++f.hops > 1) {
          f.tool.rotation.set(f.tool.name === 'Lantern' ? 0 : Math.PI / 2, 0, f.spin)
        } else { f.vy *= -.28; f.vx *= .4; f.vz *= .4; f.spin *= .3 }
      }
      // People stay, sitting with their coal. Only the oldest beyond six, and the hidden, leave. Nobody
      // fades: turning a material transparent builds a new shader and stalls the game.
      const sitting = members.filter(m => m.state === 'stopped' && m.t > SIT)
      const gone = members.filter(m => m.state === 'hidden' && !m.stays && m.t > SIT + FADE)
      for (const m of [...gone, ...sitting.sort((a, b) => b.t - a.t).slice(0, Math.max(0, sitting.length - STAY))]) {
        remove(m)
        for (const f of falling.filter(f => f.owner === m.id)) root.remove(f.tool)
        falling = falling.filter(f => f.owner !== m.id)
        members.splice(members.indexOf(m), 1)
      }
      const out = events
      events = []
      return out
    },
    burst({ origin, dir, cone, range, tier = 'spark' }) {
      let count = 0
      for (const m of members) {
        if (m.untouchable || m.state === 'stopped' || m.state === 'hidden' || m.state === 'lit' || !lit(m, origin, dir, cone, range)) continue
        if (m.kind === 'frightened') {
          throwAt(m); set(m, 'hidden'); dropTool(m); count++
          events.push({ type: 'scared', id: m.id, kind: m.look, x: m.x, z: m.z })
          sound('cry', m)
          // `until`: somebody who is to come right up to you flinches at light from further off, and keeps coming.
        } else if (RANK[tier] >= RANK[CREW[m.kind].needs] && !(m.state === 'walk' && m.t < 8 && Math.hypot(m.x - eye.x, m.z - eye.z) > m.until)) { stop(m, tier === 'big'); count++ }
        // The sheet also gives way to the third good shot: the big one is a shortcut, never a requirement.
        else if (m.kind === 'line' && RANK[tier] >= RANK.lance && (m.holed = (m.holed || 0) + 1) >= 3) { stop(m, false); count++ }
        else m.ding = throwAt(m)
      }
      return count
    },
    tryCatch(dir, window = .3) {
      const lamp = lamps.catch(eye, dir, Number.isFinite(window) ? window : .3)
      if (!lamp) return false
      events.push({ type: 'catch', tag: lamp.tag, x: eye.x, z: eye.z })
      return true
    },
    shield(on, dir) { guard = on && dir ? new THREE.Vector3().copy(dir) : null },
    receiver: (origin, dir) => receivers(origin, dir).length > 0,
    give({ origin, dir }, open) {
      const m = receivers(origin, dir)[0]
      if (!m) return false
      if (open >= .95) {
        dropTool(m)
        set(m, 'lit')
        m.turned = 0
        events.push({ type: 'lit', id: m.id, kind: m.look, x: m.x, z: m.z })
      }
      return true
    },
    alive: () => members.filter(hostile).length + queue.length,
    tune(id, opts) {
      const m = members.find(m => m.id === id)
      if (m) return Object.assign(m, tuned(opts)), true
      const waiting = queue.find(q => q.id === id)
      if (waiting) waiting.opts = { ...waiting.opts, ...opts }
      return !!waiting
    },
    lure(id, x, z, speed = .8) {
      const m = members.find(m => m.id === id)
      if (!m || m.state === 'stopped' || m.state === 'lit') return false
      m.lure = { x, z, speed }
      m.stays = true
      return true
    },
    ember(id) {
      const m = members.find(m => m.id === id)
      if (!m || m.state === 'lit') return false
      dropTool(m)
      set(m, 'lit')
      m.kneels = true
      m.turned = 0
      m.lure = null
      events.push({ type: 'lit', id: m.id, kind: m.look, x: m.x, z: m.z })
      return true
    },
    // Somebody a story person takes over from: they are gone, so that nobody is in the street twice.
    gone(id) {
      const m = members.find(m => m.id === id)
      if (m) remove(m), members = members.filter(o => o !== m)
    },
    // The one the camera has walked up to: the ember's light is theirs.
    focus(id) { favourite = id },
    // Your light guttered: whoever is still coming gives ground and starts again.
    rally() { for (const m of members.filter(hostile)) set(m, 'back') },
    members: () => members,
    lamps,
    // Take away whoever is still a threat and leave the seated where they are.
    calm() {
      for (const m of members.filter(hostile)) remove(m)
      members = members.filter(m => !hostile(m)); queue = []
    },
    reset() {
      members.forEach(remove)
      for (const f of falling) root.remove(f.tool)
      members = []; queue = []; events = []; falling = []
      guard = null; favourite = 0; frightened = 0; lastWindup = -GAP; clock = 0; met = false
      spill.intensity = 0
      for (const light of chilly) light.intensity = 0
      for (const coal of coals) coal.w = 0
      for (const light of coldLights) light.w = 0
      lamps.reset()
    }
  }
}
