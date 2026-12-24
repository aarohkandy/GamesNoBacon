// Carry it home: the director. Camera along the stops, waves, restart, lean, tracking pause, save.
// No DOM here: the caller hands in the light source, the crew and the flash.
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, PointLight, Raycaster, Vector3 } from 'three'
import { makeLantern } from './lamps.js'
import { activateMap, mapId } from '../shared/arena.js'
import { botRoute } from '../shared/bots.js'
import { clearPath } from '../shared/physics.js'
import { BEATS, createIntro, PIA, QUAY } from './intro.js'
import { TIERS } from './light-events.js'
import { tonesFor } from './tones.js'
import { actOf, createHelpLamp, createRings, GO_AT, HELP_AT, HELP_DARK, HELP_LIT, words } from './hand-help.js'
import { personSeen } from './camera-light.js'
import { OSEI } from './places.js'
import * as blackoutLight from './blackout-light.js'
import { choiceLines, keepsDeed, playFor } from './plays/index.js'
import { createEnding, createPerson, lightWindows, wakeWindow, PEOPLE } from './lamp-set.js'
import { createPhotos } from './photos.js'
import { around, createFerry, ferryOn, ferryRoad, FLIGHT, LAMP, LOOK, PIA_STAND, STAND, WALK } from './ferry.js'
import { createFerryPia } from './ferry-pia.js'
import { mouseTargets } from './mouse-light.js'
import { endFinale, startFinale } from './places-art/finale.js'

export const SAVE_KEY = 'parallax.blackout.v1'
const DEAD = .05 // the ferry lamp's glass before it has any light
const EYE = 1.55, SPEED = 2.4, TURN = 40 * Math.PI / 180, LEAN = .6, ROLL = 5 * Math.PI / 180
const LOST_MS = 700, REEL = 1.4, HITS = 3, DWELL = 1.2, PATIENCE = 12
// the freeze as the light lands, the held breath before the big one
const HITSTOP = .07, BREATH = .3, DEED_WAIT = 45
// Seconds without progress before the thing itself asks.
const STUCK = 10
// Osei's two lamps: how far to each side of straight ahead, how near your aim must be, when a throw starts to
// count, and when he asks again. He never answers for you.
const SIDE = 20 * Math.PI / 180, AIM = 13, READY = 1.8, REMIND = 20
// A camera hand answers by staying: this many seconds open on one lamp, the ring closing on it all the while.
// (It cannot be taken back.)
const OSEI_STAY = 2
// the walk up to the last one: how close, how long you stay with them, and the most it can ever take.
// Nobody stops nearer than NEAR, and no head ever comes within HEAD of your eye.
const NEAR = 2.6, HOLD = 3.2, PAYOFF_MOST = 9, HEAD = 1.6
const FAR_HIGH = 1.9
// The backstop on any situation; each has its own, shorter one.
const PLAY_MOST = 80
// Another owner's: setLampStop and setLampDark may not be there yet.
const lights = /** @type {any} */ (blackoutLight)
const { setLampMask } = blackoutLight
// Who will be waiting on the pier, and whose lamp deed is whose.
export const KEPT = ['pia', 'aurel', 'sena', 'toma', 'neri', 'marek', 'lio', 'osei']
const FOR = { 'south-quay': 'pia', 'orchid-row': 'aurel', 'needle-lane': 'toma', 'north-quay': 'sena', concourse: 'neri', 'relay-club': 'pia', turbine: 'marek', 'flight-deck': 'lio' }
const ORDER = Object.keys(FOR).concat('port-meridian')
const nobody = () => Object.fromEntries(KEPT.map(name => [name, false]))
// The gesture each of the lesson's asks is teaching.
const ASKS = { call: 'raise', prybars: 'open', lamp: 'palm', pia: 'give' }
// The gesture a deed asks of the hand (view.ghost).
const SHOW = { far: 'open', shield: 'palm', hold: 'open', thrice: 'open', big: 'open', relay: 'fist', wind: 'open', give: 'open', carry: 'fist' }
const iri = text => ({ who: 'Iri', text })
// Each name FOR can give, as a whole line, so every one has a take (scripts/voice/lines.mjs reads literal text only).
const NOT_COMING = {
  pia: iri("Pia won't be coming down to the boat now."), aurel: iri("Aurel won't be coming down to the boat now."),
  toma: iri("Toma won't be coming down to the boat now."), sena: iri("Sena won't be coming down to the boat now."),
  neri: iri("Neri won't be coming down to the boat now."), marek: iri("Marek won't be coming down to the boat now."),
  lio: iri("Lio won't be coming down to the boat now.")
}
const ONE_DARK = iri('One window back there stayed dark.'), SOME_DARK = iri('Some windows back there stayed dark.')
// The act (hand-help.js) each of the lesson's asks is teaching.
const ASK_ACTS = { call: 'hello', prybars: 'atThem', lamp: 'shield', pia: 'givePia' }
// Said when a deed runs out of time: it ends worse, and somebody says so.
const FAILED = {
  'south-quay': iri("That lamp's gone out. The ferry road stays dark."),
  'needle-lane': iri('The pilot light died. The foundry stays cold.'),
  concourse: iri("The windows stayed dark. We couldn't read the names.")
}
const TAKES = { wind: 6, thrice: 3, hold: 3, big: 2, give: 2 }
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
// Distance from point p to the walk or sight line a..b.
const beside = (p, a, b) => {
  const x = b.x - a.x, z = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1)))
  return Math.hypot(p.x - a.x - x * t, p.z - a.z - z * t)
}

/** Where to stand to look at `m`: close, reachable without walking through anyone, nobody in between. */
/** Somewhere for a speaker to stand: ahead of the eye, never nearer than 2.5 m, never in front of the others or behind them in line. */
export function speakerSpot(body, yaw, others, clear = clearPath) {
  for (const strict of [true, false]) {
    for (const far of [3.4, 4, 3, 4.6]) {
      for (const turned of [0, .25, -.25, .5, -.5, .85, -.85, 1.3, -1.3]) {
        const a = yaw + turned, p = { x: body.x - Math.sin(a) * far, z: body.z - Math.cos(a) * far }
        if (!clear(body.x, body.z, p.x, p.z, .3)) continue
        if (strict && others.some(o => dist(o, p) < 1 || dist(o, body) > 1 && (beside(o, body, p) < .6 || beside(p, body, o) < .6))) continue
        return p
      }
    }
  }
  return null
}

export function vantage(from, m, others, near = NEAR) {
  const base = Math.atan2(from.x - m.x, from.z - m.z)
  for (const far of [near, near + .5, near + 1]) {
    for (const turned of [0, .35, -.35, .7, -.7, 1.1, -1.1, 1.6, -1.6]) {
      const p = { x: m.x + Math.sin(base + turned) * far, z: m.z + Math.cos(base + turned) * far }
      if (!clearPath(from.x, from.z, p.x, p.z, .3) || !clearPath(p.x, p.z, m.x, m.z, .05)) continue
      // Someone already at your elbow may be walked away from, never towards.
      // Nobody else ends up nearer than you were to them, or than two and a half metres.
      if (others.some(o => beside(o, from, p) < Math.min(.7, dist(o, from) - .01) || dist(o, p) < Math.max(.8, Math.min(2.5, dist(o, from) - .01)) || beside(o, p, m) < .55 && dist(o, m) > .5)) continue
      return p
    }
  }
  return null
}

const angle = a => Math.atan2(Math.sin(a), Math.cos(a))
const heading = (a, b) => Math.atan2(a.x - b.x, a.z - b.z)
const count = list => Array.isArray(list) ? list.length : Number(list) || 0

export function freshSave() {
  // place 9 = the great lamp is next, 10 = she is home. `learned`: gestures already done once, never shown again.
  return { v: 1, place: 0, windows: Array(9).fill(0), dark: Array(9).fill(0), seenIntro: false, F: null, O: null, osei: null, ending: null, kept: nobody(), learned: [] }
}

export function loadSave(storage) {
  const save = freshSave()
  try {
    const data = JSON.parse(storage.getItem(SAVE_KEY))
    if (data?.v !== 1) return save
    if (Number.isInteger(data.place) && data.place >= 0) save.place = data.place
    if (Array.isArray(data.windows)) save.windows = save.windows.map((_, i) => data.windows[i] & 7)
    if (Array.isArray(data.dark)) save.dark = save.dark.map((_, i) => data.dark[i] & 7)
    save.seenIntro = !!data.seenIntro
    if (Array.isArray(data.learned)) save.learned = data.learned.filter(g => typeof g === 'string')
    if (data.osei === 'give' || data.osei === 'pass') save.osei = data.osei
    if (data.ending === 'wide' || data.ending === 'narrow') save.ending = data.ending
    if (data.kept) for (const name of KEPT) save.kept[name] = !!data.kept[name]
    else {
      // A night saved before anyone was counted: whoever's place is behind you.
      ORDER.slice(0, save.place).forEach(id => { if (FOR[id]) save.kept[FOR[id]] = true })
      save.kept.osei = save.osei === 'give'
    }
    if (Number.isFinite(data.F) && Number.isFinite(data.O)) { save.F = data.F; save.O = data.O }
  } catch (err) {
    console.warn('Could not read the saved night.', err)
  }
  return save
}

export function writeSave(storage, save) {
  try { storage.setItem(SAVE_KEY, JSON.stringify(save)) }
  catch (err) { console.warn('Could not save the night.', err) }
}

// World direction of a camera-relative aim (yaw + = right, pitch + = up).
export function aimDir(pose, aim) {
  const yaw = pose.yaw - aim.yaw, pitch = pose.pitch + aim.pitch, flat = Math.cos(pitch)
  return { x: -Math.sin(yaw) * flat, y: Math.sin(pitch), z: -Math.cos(yaw) * flat }
}

// Which of a place's stops are played, in turn (places.js WAYS).
export const stopsOf = place => place.way?.stops || place.stops.map((_, i) => i)

// Where you stand for a stop: the stop itself, unless WAYS puts you somewhere with a better view.
const standAt = (place, i) => place.way?.stand || place.stops[i].at

// One polyline per played stop, from where you step in. An empty leg means no route.
export function routeLegs(place) {
  activateMap(place.map)
  let from = place.way?.from || place.spawn
  return stopsOf(place).map(i => {
    const leg = botRoute(from, standAt(place, i))
    from = standAt(place, i)
    return leg
  })
}

export function createCampaign({ places, storage, source, crew, flash, camera = false, say = _line => {}, sound = /** @type {any} */ ({}), onReload = _place => {}, onDone = _closed => {},
  scene = /** @type {any} */ (null), still = () => false, photos = createPhotos(typeof document === 'undefined' ? storage : localStorage),
  // Score feedback has its own place on screen, never where people's words stand; `talking` is true while a line is up.
  note = /** @type {(text: string, pane?: boolean) => void} */ (text => say({ who: '', text })), talking = () => false, hush = /** @type {(line: any) => void} */ (_line => {}) }) {
  const save = loadSave(storage)
  // A night already brought home starts again; the windows stay lit.
  const again = save.place > places.length
  if (again) Object.assign(save, { place: 0, osei: null, kept: nobody(), dark: Array(9).fill(0) })
  const map = mapId
  let index, place, legs, stop, path, phase, clock, idle, wave, hits, restarts, fade, stride, lean, shielded, flags, shake
  // Whether your hands have done anything at all in this place: idling earns nothing.
  let acted = false
  const waves = () => place.way?.fight?.[stop] || place.stops[stop].waves || []
  const pose = { x: 0, y: EYE, z: 0, yaw: 0, pitch: 0, roll: 0 }
  const body = { x: 0, z: 0 }
  let card = '', done = false, intro = null, goal = null, offered = false
  // Seconds spent fighting at this stop, across restarts: nobody stays stuck.
  let spent = 0
  let person = null, guide = null, choosing = null, ending = null, windowAt = null, bursts = 0
  let stage = scene, candle = null
  // The situation at this stop (plays/), and what it has put in the street until you leave the place.
  let playing = null, played = [], cast = [], lanterns = [], heard = [], closing, low = 0, lowered = 0
  // The beat of a throw: the freeze on arrival, the breath before the big one, the camera's flinch.
  let freeze = 0, breath = 0, held = null, reel = 0, flinch = 0
  const kick = { pitch: 0, yaw: 0, roll: 0 }, seen = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }, aside = { x: 0, z: 0 }
  // Who was turned away last (the camera walks up to them), and the thing each place asks your light for.
  let fallen = 0, paid = 0, deed = null, beacon = null, gave = false
  let view = null, arrived = 0, told = new Set(), glanced = 0, short = 0
  // What the hands have done once; windows this run has lit; the one going dark; who will not make the boat.
  const learned = new Set(save.learned)
  let darkened = [], saidDark = false, asked = null, lit3 = [], later = [], seek = null, waking = null, dying = null, losses = 0, absent = new Set(), ended = 0, snapped = false, held3 = 0
  const shove = { x: 0, z: 0 }
  // The hands this frame, for the acts that change once a fist is full; the acts already pointed at once.
  let hands = null, marking = '', fresh = false
  const met = new Set()
  // South Quay's ferry road (ferry.js), while it is up.
  let ferry = null
  // Each window is explained the moment it is won or lost, once a place.
  const tell = (key, text) => {
    if (told.has(key)) return false
    told.add(key)
    note(text)
    return true
  }
  const earn = text => {
    flags.caught = true
    if (told.has('caught')) return
    told.add('caught')
    wake(text)
    // The first one of the night is explained, once, where people speak.
    if (!learned.has('window')) {
      learned.add('window')
      say(iri('See that window? Somebody woke up because of you.'))
    }
  }
  const keep = name => { if (name in save.kept && !absent.has(name)) save.kept[name] = true }
  // One dark window comes on in front of you, with a flicker, and somebody comes to it. Finding it takes a few
  // frames (seek); the words come with it, and bring a small window of their own where you have none to read.
  function wake(text = '') {
    // No reward words in the first place: nobody there knows yet why a window matters.
    if (!index) text = ''
    if (!theatre()) return void (text && note(text, true))
    seek = { text, look: wakeWindow(stage, { x: body.x, y: EYE, z: body.z }, pose.yaw, pose.pitch) }
  }
  function found({ done, value }) {
    if (!done) return
    if (value) lit3.push({ ...value, woke: true }), waking = { ...value, t: 0 }
    if (seek.text) note(seek.text, !value || value.small)
    seek = null
  }
  // The rest of the street waits until the one that woke has been seen.
  const street = (n, spread) => { if (theatre()) later.push(() => lit3.push(...warmWindows({ x: body.x, y: EYE, z: body.z }, pose.yaw, n, spread))) }
  // And one goes out, where you can watch it: it stays dark until you leave.
  function darken() {
    if (dying) return
    if (waking) waking.mesh.visible = true, waking = null
    const ahead = w => Math.abs(angle(pose.yaw - heading(pose, w.position))) < .55 && dist(w.position, pose) < 30
    let found = lit3.find(ahead)
    if (found) lit3.splice(lit3.indexOf(found), 1)
    // None lit ahead: light one to put out, looking further round if the street in front has no window.
    else for (const spread of theatre() ? [.55, 1.1, 1.8] : []) if ((found = warmWindows({ x: body.x, y: EYE, z: body.z }, pose.yaw, 1, spread)[0])) break
    if (found) dying = { mesh: found.mesh, t: 0 }, darkened.push(found.mesh.position.clone())
  }
  function windowsFrame(dt) {
    const blink = t => Math.sin(t * 31) + Math.sin(t * 17) > 0
    if (waking) {
      waking.t += dt
      waking.mesh.visible = waking.t > .9 || waking.t > .25 && blink(waking.t)
      waking.play(waking.t)
      if (waking.t > 5) waking = null
    }
    if (seek) found(seek.look.next())
    if (later.length && !seek && !(waking?.t < 3)) later.splice(0).forEach(run => run())
    if (dying) {
      dying.t += dt
      dying.mesh.visible = dying.t < .9 || dying.t < 2.2 && blink(dying.t)
      if (dying.t >= 2.2) {
        dying.mesh.removeFromParent()
        dying.mesh.geometry.dispose()
        dying = null
      }
    }
  }
  // A lost wave is never free: a window at once; the second time here, somebody stays away from the pier.
  function lose() {
    flags.safe = false
    losses++
    if (losses === 1) {
      darken()
      if (dying) dying.watch = true
      say(iri("They knocked you back. Somebody's window just went dark."))
    } else if (losses === 2 && FOR[place.id]) {
      const name = FOR[place.id]
      absent.add(name)
      save.kept[name] = false
      darken()
      say(NOT_COMING[name])
    }
  }
  const learn = (...what) => { for (const g of what) learned.add(g) }
  // Everyone standing or sitting about: crew, whoever is named, whoever walks with you.
  const everyone = () => [...(crew.members?.() || []).filter(m => m.kind !== 'line'), ...cast, ...(person ? [person] : []), ...(guide ? [guide] : [])]
  // A place for somebody to stand and be looked at: in front of you, clear, never in your face.
  const standing = () => speakerSpot(body, pose.yaw, everyone()) || facing(place.stops.at(-1), 3.4)
  // Windows of the street lit warm; one that went dark tonight stays dark.
  function warmWindows(from, yaw, n, spread) {
    const woke = lit3.filter(l => l.woke)
    const found = lightWindows(stage, from, yaw, n + darkened.length + woke.length, spread), kept = []
    for (const w of found) {
      if (kept.length < n && !darkened.some(p => p.distanceTo(w.position) < 1.2) && !woke.some(l => l.position.distanceTo(w.position) < 1.2)) kept.push(w)
      else w.mesh.removeFromParent(), w.mesh.geometry.dispose()
    }
    return kept
  }
  // Look them in the face.
  const face = (dt, who, high = 1.4) => {
    turn(dt, who, TURN * 1.6)
    const up = Math.atan2(high - EYE, Math.max(1, dist(who, body)))
    pose.pitch += (up - pose.pitch) * Math.min(1, dt * 2)
  }
  // A storm lantern of your own to stand somewhere. Its glass is a copy, so it can glow by itself.
  function lantern(x, y, z, scale = 1.6, glow = .2) {
    const lamp = makeLantern()
    let glass = /** @type {any} */ (null)
    lamp.traverse(node => {
      const mesh = /** @type {any} */ (node)
      if (mesh.isMesh && mesh.material.emissive?.getHex()) glass = mesh.material = mesh.material.clone()
    })
    lamp.position.set(x, y, z)
    lamp.scale.setScalar(scale)
    theatre()?.add(lamp)
    if (glass) glass.emissiveIntensity = glow
    return { x, y, z, lamp, glass }
  }
  function unlantern({ lamp, glass }) {
    lamp.removeFromParent()
    glass?.dispose()
    const post = /** @type {any} */ (lamp.getObjectByName('post'))
    post?.geometry.dispose()
    post?.material.dispose()
  }
  // The stop has changed: the lights are told.
  const atStop = i => { stop = i; lights.setLampStop?.(i) }

  // main.js hands over no scene, but the crew's bodies hang on it.
  function theatre() {
    if (stage || !crew.members) return stage
    if (!crew.members().length) crew.spawn('prybar', place?.spawn.x || 0, place?.spawn.z || 0)
    stage = crew.members()[0]?.body?.group.parent?.parent || null
    crew.reset()
    // One warm light for whoever is holding a lamp, added before anything is drawn.
    if (stage) stage.add(candle = new PointLight(0xff9440, 0, 5, 1.8), beacon = new PointLight(0xffb060, 0, 9, 1.6))
    return stage
  }
  const dismiss = () => {
    person?.dispose()
    guide?.dispose()
    if (deed) dropDeed()
    if (choosing?.falling) stage.remove(choosing.falling)
    for (const post of choosing?.posts || []) post.removeFromParent(), post.geometry.dispose()
    person = guide = choosing = null
    for (const p of played) p.dispose?.()
    for (const p of cast) p.dispose()
    lanterns.forEach(unlantern)
    ferry?.lamps?.forEach(unlantern)
    if (ferry) blackoutLight.dusk?.(1), ferryRoad.lit = false
    if (playing) source.join?.(true)
    playing = ferry = null
    played = []; cast = []; lanterns = []; heard = []
    note('')
    lit3 = []; later = []; seek = waking = dying = null; losses = 0; absent = new Set(); ended = held3 = 0; snapped = false
    shove.x = shove.z = 0
    closing = undefined
    low = lowered = 0
  }
  // A point `far` metres from the stop towards what it looks at, pulled in if a wall is in the way.
  function facing(here, far) {
    const d = Math.hypot(here.look.x - here.at.x, here.look.z - here.at.z) || 1
    const ux = (here.look.x - here.at.x) / d, uz = (here.look.z - here.at.z) / d
    while (far > 1.6 && !clearPath(here.at.x, here.at.z, here.at.x + ux * far, here.at.z + uz * far, .3)) far -= .3
    return { x: here.at.x + ux * far, z: here.at.z + uz * far }
  }
  // Somewhere you can see it: nothing built or parked may stand between your eye and the thing.
  function openSpot(here, fars = [2.8, 2.2, 1.7], swing = 0, high = .25) {
    const solid = o => o.isMesh && o.material?.visible !== false && !o.material?.transparent
    const ray = new Raycaster(), eye = new Vector3(body.x, EYE, body.z), to = new Vector3()
    const ahead = Math.atan2(here.look.x - body.x, here.look.z - body.z) + swing
    stage.updateMatrixWorld()
    const built = []
    stage.traverse(o => { if (/** @type {any} */ (o).isMesh && !/** @type {any} */ (o).isSkinnedMesh) built.push(o) })
    for (const far of fars) {
      for (const turned of swing ? [0, .15, -.15, .3, -.3] : [0, .2, -.2, .45, -.45, .9, -.9, 1.5, -1.5]) {
        const x = body.x + Math.sin(ahead + turned) * far, z = body.z + Math.cos(ahead + turned) * far
        if (!clearPath(body.x, body.z, x, z, .3)) continue
        // Nor anyone sitting in the way of it.
        if (high < 1.5 && (crew.members?.() || []).some(m => beside(m, body, { x, z }) < .8 && dist(m, body) > .5)) continue
        to.set(x, high, z).sub(eye)
        const d = to.length()
        ray.set(eye, to.divideScalar(d))
        ray.far = d - .35
        if (!ray.intersectObjects(built, false).some(hit => solid(/** @type {any} */ (hit.object)))) return { x, z }
      }
    }
    return facing({ at: body, look: { x: body.x + Math.sin(ahead) * 3, z: body.z + Math.cos(ahead) * 3 } }, 1.7)
  }
  function meet(name, at, options = {}) {
    if (!PEOPLE[name] || !theatre()) return null
    const p = createPerson(stage, PEOPLE[name], { ...at, face: Math.atan2(body.x - at.x, body.z - at.z), pose: name === 'Pia' ? 'cup' : 'lantern', glow: candle, ...options })
    p.x = at.x
    p.z = at.z
    return p
  }

  function atLamp() {
    index = places.length
    place = null
    dismiss()
    crew.reset()
    hits = restarts = 0
    card = 'The great lamp'
    flash.street?.('')
    ended = 0
    snapped = false
    fade = 1
    phase = 'lamp'
    clock = 0
    tonesFor('great-lamp')
    ending = createEnding(theatre() || new Group(), { save, say })
    return true
  }

  function enter(i) {
    dismiss()
    if (i >= places.length) return atLamp()
    index = i
    place = places[i]
    if (place.map !== map) {
      done = true
      phase = 'reload' // main.js still draws a few frames before the new page, and its readers want a phase
      onReload(place)
      return false
    }
    legs = routeLegs(place)
    endFinale()
    setLampMask(place)
    theatre()
    const from = place.way?.from || place.spawn
    Object.assign(body, { x: from.x, z: from.z })
    Object.assign(pose, { x: body.x, y: EYE, z: body.z, yaw: place.way && legs[0][0] ? heading(body, legs[0][0]) : place.spawn.yaw, pitch: 0, roll: 0 })
    acted = false
    flags = { safe: true, kind: true, caught: false, lost: false }
    stride = lean = shake = reel = flinch = freeze = breath = fallen = paid = 0
    held = view = null
    told = new Set()
    glanced = short = 0
    fade = 1
    shielded = {}
    card = place.card ? place.card + ' · ' + place.name : place.name
    intro = null
    crew.open?.(!i && !save.seenIntro ? 'lesson' : place.id)
    flash.street?.(place.id)
    // The first night starts with the two-minute lesson in place of South Quay's stops.
    if (!i && !save.seenIntro) {
      card = ''
      fade = 0
      wave = hits = restarts = clock = 0
      atStop(0)
      path = []
      goal = null
      phase = 'intro'
      pose.yaw = heading(body, QUAY)
      // Why you are here, before anything else can bury it. (With hands, "lift your hands" comes first.)
      const why = iri('We have to light the great lamp before the ferry comes in.')
      if (!camera) say(why)
      intro = createIntro({ crew, say, warm: !camera })
      if (camera) say(why)
    } else walk(stopsOf(place)[0])
    return true
  }

  function lesson(dt, events, light) {
    const s = intro.update(dt, { events, light, pose, alive: count(crew.alive()), talking: talking() })
    // The man with the lamp: you stop, turn to him, and nothing is asked until he is in front of you.
    const by = s.beat === 'lamp' ? (crew.members?.() || []).find(m => m.kind === 'thrower' && m.state !== 'stopped') : null
    if (s.at !== goal) {
      goal = s.at
      path = botRoute(body, goal)
    }
    if (by) path = []
    const near = s.beat === 'bike' && stoppedOne(fallen)
    // Afterwards walk back to where the lesson wants you.
    if (near) {
      if (view?.id !== near.id) view = lookAt(near)
      approach(dt, view.spot), goal = null
    } else if (path.length) move(dt)
    // The first window in town: find it, look up at it, and stay with it.
    if (s.window && !windowAt && theatre()) {
      windowAt = warmWindows({ x: s.at.x, y: EYE, z: s.at.z }, heading(s.at, PIA), 1, .9)[0]?.position || null
    }
    // The first one who sits down: a window comes on where you are looking, and one line says what it means.
    if (!learned.has('window') && (crew.members?.() || []).some(m => m.state === 'stopped')) {
      learned.add('window')
      wake('A window wakes.')
      say(iri('See that window? Somebody woke up because of you.'))
    }
    const up = windowAt && (s.beat === 'window' || s.beat === 'ours')
    // (walking back, your eyes stay on what you came for: never a turn onto an empty street)
    turn(dt, by || near || (up ? windowAt : s.look), by ? TURN * 2 : TURN)
    if (by && Math.abs(angle(heading(body, by) - pose.yaw)) > .2) s.ask = s.ghost = null
    asked = s.ask
    // What was said about the two you walked up to goes once they are out of your view.
    if (s.beat === 'lamp' || s.beat !== 'bike' && !(crew.members?.() || []).some(m => m.state === 'stopped' && Math.abs(angle(heading(body, m) - pose.yaw)) < .8)) {
      const about = BEATS.find(b => b.id === 'bike')
      hush(about.line)
      hush(about.missed)
    }
    // (she sits low and near: you look down to her)
    const tilt = near ? down(near) : up ? Math.min(.42, Math.atan2(windowAt.y - EYE, Math.hypot(windowAt.x - body.x, windowAt.z - body.z))) * .8 : s.look === PIA ? -.27 : 0
    pose.pitch += (tilt - pose.pitch) * Math.min(1, dt * 1.6)
    step(dt, (camera ? 1.25 : 1) * s.slow)
    if (s.offerMouse && camera && !offered) {
      offered = true
      say({ who: '', text: 'If the camera struggles, the mouse works too.' })
    }
    gave = s.gave
    if (s.done) {
      // The first night ends with South Quay's own lamp, like every night after it.
      atStop(place.stops.length - 1)
      if (place.deed && keepsDeed(place.id)) beginDeed({ look: QUAY })
      else finish()
    }
    return s
  }

  // The sitting one with this id, if they are still in the street.
  const stoppedOne = id => id && (crew.members?.() || []).find(m => m.id === id && m.state === 'stopped') || null
  // Aimed just under their face, so they sit high in the picture, above your own hands.
  const down = m => Math.atan2(.7 - EYE, Math.max(NEAR, dist(m, body)))
  const lookAt = m => {
    const others = (crew.members?.() || []).filter(o => o !== m && o.id !== m.id)
    return { id: m.id, spot: vantage(body, m, others, m.kind === 'line' ? NEAR + .8 : NEAR) }
  }

  // Walk to the spot, easing in. Nowhere safe to stand: look from where you are.
  function approach(dt, spot) {
    crew.focus?.(view.id)
    if (!spot) return true
    const d = dist(body, spot)
    if (d < .05) return true
    const s = Math.min(d, SPEED * Math.min(1.15, .35 + d * .5) * dt)
    body.x += (spot.x - body.x) / d * s
    body.z += (spot.z - body.z) / d * s
    stride += s
    return false
  }

  function walk(i) {
    atStop(i)
    fallen = 0
    if (!deed && beacon) beacon.intensity = 0
    const k = stopsOf(place).indexOf(i), before = place.stops[stopsOf(place)[k - 1]]
    const off = before && Math.hypot(body.x - before.at.x, body.z - before.at.z) > .3
    path = off ? botRoute(body, standAt(place, i)) : [...legs[k]]
    // No route: cut to the stop rather than stand still for ever.
    if (!path.length) path = [{ x: standAt(place, i).x, z: standAt(place, i).z }], Object.assign(body, path[0])
    phase = 'walk'
    clock = idle = hits = restarts = wave = spent = 0
    const spoken = place.stops[k ? i : place.way?.say ?? i]
    const line = place.quiet?.includes(i) ? null : (!camera || time - mouseAt < 10) && spoken.mouse || spoken.line
    if (line) say(line)
    // Pia walks ahead with what you gave her.
    if (line?.who === 'Pia') guide = meet('Pia', ahead(2.6))
    // Nobody to fight before the choice: he is standing there as you walk up.
    if (place.choice && !waves().length) {
      const here = place.stops[i], at = choiceSpot(here.at, here.look, SIDE, 3.9)
      person = meet('Osei', at, { pose: 'stand', face: heading(here.at, at) })
    }
  }

  // The point `far` metres ahead along the walk.
  function ahead(far) {
    let from = body
    for (const to of path) {
      const d = Math.hypot(to.x - from.x, to.z - from.z)
      if (d >= far) return { x: from.x + (to.x - from.x) * far / d, z: from.z + (to.z - from.z) * far / d }
      far -= d
      from = to
    }
    return { x: from.x, z: from.z }
  }

  // The one thing a place asks of your light. It is only claimed done when you did it.
  function beginDeed(here = place.stops[stop]) {
    // In front of where you now stand, not of where the stop was: you walked in to see them.
    const want = place.deed
    // The ferry road first walks you to the end of the washing, Pia ahead of you.
    if (!ferry && want.verb === 'far' && place.id === 'south-quay' && ferryOn()) return toFerry()
    const places = ferry ? [LAMP] : want.verb === 'carry' ? [-.55, .5, 0].map(turned => openSpot(here, [3, 2.4, 1.8], turned))
      // The far one hangs on a post, over everyone's heads.
      : [want.verb === 'far' ? openSpot(here, [10, 8.5, 7, 5.5, 4.5], 0, FAR_HIGH) : openSpot(here, want.verb === 'relay' ? [5, 4, 3, 2.6] : undefined)]
    const lamps = ferry?.lamps || places.map(at => deedLamp(at, want.verb === 'far'))
    const centre = places.at(-1)
    deed = { ...want, x: centre.x, z: centre.z, lamps, done: 0, after: 0, toss: 1.2, short: false, who: null, best: 0, still: 0, lost: 0, ferry }
    // Pia throws you hers.
    if (want.verb === 'relay') deed.who = meet('Pia', centre, { pose: 'cup' })
    beacon?.position.set(centre.x, want.verb === 'far' ? FAR_HIGH : .6, centre.z)
    phase = 'deed'
    clock = 0
    // (the ferry lamp's line was said on the way there: a voice still talking when the palm goes up would be cut off)
    if (want.line && !ferry) say(want.line)
  }
  function deedLamp(at, far) {
    const { lamp, glass } = lantern(at.x, far ? FAR_HIGH + .3 : .34, at.z, far ? 2.2 : 1.6, far ? .9 : .2)
    if (far) {
      const post = new Mesh(new CylinderGeometry(.02, .03, FAR_HIGH + .3, 6).translate(0, -(FAR_HIGH + .3) / 2, 0), new MeshStandardMaterial({ color: 0x23221f, roughness: .6, metalness: .7 }))
      post.name = 'post'
      post.scale.setScalar(1 / 2.2)
      lamp.add(post)
    }
    return { x: at.x, z: at.z, lamp, glass, dwell: 0, lit: false }
  }
  // The beats of the ferry moment ('palm' | 'road' | 'windows', ferry.js): whoever acts them (Pia) hangs here.
  function ferryCue(beat) {
    ferry?.pia?.cue(beat)
  }
  function toFerry() {
    ferry = createFerry({
      launch: ferryThrow, miss: hand => ferryThrow(hand, true), end: () => onward(),
      dusk: k => blackoutLight.dusk?.(k),
      rooms: metres => blackoutLight.roomsOn?.value.set(STAND.x, STAND.z, metres),
      wake() {
        setLampMask()
        photos.take(place.name, 3)
      },
      land() {
        const before = lit3.length
        lit()
        return lit3.slice(before)
      },
      answer: () => say(place.deed.answer),
      cue: ferryCue,
      sound(stage) {
        if (sound.ferry) sound.ferry(stage)
        else if (stage === 'hold' || stage === 'throw') sound.hush?.(2)
      }
    })
    path = botRoute(body, STAND)
    // the route stops at the nearest step of its grid: the last pace is to the spot the view was made from
    if (!path.length || dist(path.at(-1), STAND) > .05) path.push({ ...STAND })
    // it hangs there, dead, all the way down the road
    const dead = deedLamp(LAMP, true)
    if (dead.glass) dead.glass.emissiveIntensity = DEAD
    ferry.lamps = [dead]
    // about seven seconds of walking from wherever the lesson left you, a brisk walk at most
    const far = path.reduce((n, to, i) => n + dist(to, i ? path[i - 1] : body), 0)
    ferry.pace = Math.min(1.4, Math.max(WALK, far / 7 / SPEED))
    phase = 'walk'
    clock = 0
    guide?.dispose()
    guide = null
    let gone = 0
    const route = path.filter((to, i) => (gone += dist(to, i ? path[i - 1] : body)) > 2.6 && dist(to, STAND) > 2.5)
    // After the first lesson she is already in the street with her tin: that girl goes, not a second one.
    const child = (crew.members?.() || []).find(m => m.look === 'child'), on = ahead(2.6)
    const from = child && clearPath(child.x, child.z, on.x, on.z, .2) ? { x: child.x, z: child.z } : on
    if (child) crew.gone?.(child.id), route.unshift(on)
    const pia = meet('Pia', from)
    if (pia) {
      cast.push(Object.assign(pia, { name: 'Pia' }))
      // She goes ahead the way you will, a little quicker, and stops at the side of the road (ferry-pia.js).
      ferry.pia = createFerryPia(pia, { route: [...route, PIA_STAND], speed: Math.max(1.2, SPEED * ferry.pace * 1.15), eye: STAND, glow: candle,
        lamp: { x: LAMP.x, y: FAR_HIGH, z: LAMP.z }, far: { x: -34.1, z: 5.1 } })
    }
    if (place.deed.line) say(place.deed.line)
  }
  // The gathered light leaves that hand for the dead lamp, slowly enough to be watched.
  function ferryThrow(hand, short = false) {
    const rule = TIERS[short ? 'spark' : 'full'], from = origin(hand), to = { x: LAMP.x, y: FAR_HIGH - .12, z: LAMP.z }
    const d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)
    if (!still()) kick.pitch += .014
    flash.burst?.({ origin: from, dir: { x: (to.x - from.x) / d, y: (to.y - from.y) / d, z: (to.z - from.z) / d }, cone: rule.cone, range: rule.range, big: false })
    flash.flight?.(to.x, to.y, to.z, short ? .5 : FLIGHT)
    sound.event?.({ type: 'burst', hand, tier: short ? 'spark' : 'full', charge: short ? rule.min : FLIGHT, aim: { yaw: 0, pitch: 0 } })
  }
  function ferryFrame(dt, light) {
    const f = deed.ferry, lamps = deed.lamps
    clock += dt
    turn(dt, LOOK)
    pose.pitch += (.05 - pose.pitch) * Math.min(1, dt * 1.8)
    f.pia?.update(dt) // Pia: her walk, then what she does about the road
    step(dt, 1)
    f.update(dt, light)
    if (phase !== 'deed' || f.flying) return
    // Dead, it stirs: warmer as your light gathers, a flicker asking between tries.
    const k = f.gathering, asking = Math.max(0, Math.sin(clock * 9) * Math.sin(clock * 2.3))
    for (const l of lamps) if (l.glass) l.glass.emissiveIntensity = DEAD + k * k * 1.6 + (k ? 0 : asking * .4)
    if (beacon) beacon.intensity = k * k * 2
  }
  function dropDeed() {
    deed.lamps.forEach(unlantern)
    deed.who?.dispose()
    if (beacon) beacon.intensity = 0
    deed = null
  }
  function lit() {
    deed.done = 1
    deed.after = clock
    keep(FOR[place.id])
    // On the ferry road the windows come on by themselves afterwards, one by one (ferry.js).
    if (deed.ferry) flags.caught = true
    else earn('Your lamp woke a window in town.')
    for (const l of deed.lamps) if (l.glass) l.glass.emissiveIntensity = 2.2
    if (beacon) beacon.intensity = 6
    for (const l of deed.lamps) l.lamp.rotation.z = 0
    // The payment: the street's lamps come back and the windows round it wake. The ferry road stays dark until its
    // own lamps and windows are on (ferry.js wake).
    if (!deed.ferry) setLampMask()
    // The last thing this place asks of your light: the whole place answers (places-art/finale.js).
    if (stop === stopsOf(place).at(-1)) startFinale(place.id, sound)
    if (!deed.ferry) street(7, 1.1)
    else if (theatre()) lit3.push(...warmWindows({ x: body.x, y: EYE, z: body.z }, pose.yaw, 12, 1.1))
    flash.caught?.({ x: deed.x, y: deed.verb === 'far' ? FAR_HIGH : .7, z: deed.z })
    sound.wake?.()
    if (!deed.ferry) photos.take(place.name, 3)
    if (deed.answer && !deed.ferry) say(deed.answer)
  }
  // Out of time: the lamp dies and stays dead where you can see it, and one line says so.
  function fail() {
    const d = deed
    d.lost = clock
    flags.lost = true
    for (const l of d.lamps) {
      if (l.glass) l.glass.emissiveIntensity = 0
      // Knocked over, or bent on its post.
      l.lamp.rotation.z = d.verb === 'far' ? .55 : 1.4
      if (d.verb !== 'far') l.lamp.position.y = .2
    }
    if (beacon) beacon.intensity = 0
    say(FAILED[place.id] || iri("It's gone out. We'll have to leave it dark."))
    note('A window in town goes dark.')
    sound.miss?.()
  }
  // Lamps lobbed at you, one at a time, until you have caught three.
  function toss(dt) {
    const d = deed
    d.who?.update(dt)
    if (crew.lamps?.flying().length || (d.toss -= dt) > 0 || d.done >= 1) return
    d.toss = .9
    const from = d.who ? { x: d.who.x, z: d.who.z } : d
    crew.lamps?.launch(new Vector3(from.x, 1.3, from.z), new Vector3(body.x - Math.sin(pose.yaw) * .6, EYE - .1, body.z - Math.cos(pose.yaw) * .6), 1.8)
  }
  function deedFrame(dt, events, light) {
    if (deed.ferry) return ferryFrame(dt, light)
    clock += dt
    const d = deed, yours = towards(d, { yaw: 0, pitch: 0 }, 179)
    turn(dt, d)
    const at = Math.atan2((d.verb === 'far' ? FAR_HIGH : .35) - EYE, dist(d, body))
    pose.pitch += ((d.verb === 'relay' ? 0 : at * .8) - pose.pitch) * Math.min(1, dt * 1.8)
    const on = (aim, to = d, within = 18) => yours && towards(to, aim, within)
    // Whatever is still in the air or falling keeps moving. A lamp you miss here costs nothing.
    step(dt, 1)
    if (d.lost) {
      if (clock - d.lost > 3.8) {
        // It stays lying there until you leave the place.
        lanterns.push(...d.lamps)
        d.lamps = []
        onward()
      }
      return
    }
    if (d.done >= 1) {
      pose.pitch += (.12 - pose.pitch) * Math.min(1, dt * 2)
      if (clock - d.after > 4.5) onward()
      return
    }
    if (d.verb === 'relay') toss(dt)
    if (d.verb === 'big' && d.big) d.done = 1
    for (const e of events) {
      if (e.type === 'burst') {
        // Any light sent at it counts, however strong: nothing asks for a long hold.
        if (d.verb === 'far' && on(e.aim, d, 14)) d.done = 1
        else if (TAKES[d.verb] && on(e.aim)) { d.done += 1 / TAKES[d.verb] + 1e-9; sound.ting?.(d.done) }
      }
    }
    for (const hand of [light.left, light.right]) {
      if (!hand) continue
      if (d.verb === 'shield' && hand.shield && on(hand.aim)) { d.done += dt / 3; break }
      if (d.verb === 'carry' && hand.charge > 0) {
        const next = d.lamps.find(l => !l.lit && on(hand.aim, l, 9))
        if (!next) continue
        next.dwell += dt
        if (next.dwell < .6) break
        next.lit = true
        if (next.glass) next.glass.emissiveIntensity = 2.2
        d.done = d.lamps.filter(l => l.lit).length / d.lamps.length
        sound.ting?.(d.done)
        flash.caught?.({ x: next.x, y: .7, z: next.z })
        break
      }
    }
    if (d.done >= .999) return lit()
    if (d.done > d.best + .02) d.best = d.done, d.still = 0
    else d.still += dt
    // it warms as you go; left alone, it stutters and rocks, asking
    const warm = Math.min(1, d.done), asking = d.still > STUCK
    const stutter = asking ? Math.max(0, Math.sin(d.still * 9) * Math.sin(d.still * 2.3)) : 0
    for (const l of d.lamps) {
      if (l.lit) continue
      if (l.glass) l.glass.emissiveIntensity = (d.verb === 'far' ? .9 : .2) + warm * warm * .6 + stutter * 2.4
      l.lamp.rotation.z = asking ? Math.sin(d.still * 7) * .16 * (Math.sin(d.still * 1.7) > 0 ? 1 : 0) : 0
    }
    if (beacon) beacon.intensity = warm * warm * 1.5 + stutter * 4
    if (clock > DEED_WAIT && (d.still > 4 || clock > DEED_WAIT * 1.6)) fail()
  }

  // Where the night goes once this stop, and anything it asked of you, is over.
  function onward() {
    if (place.deed && keepsDeed(place.id) && !deed && stop === (place.deed.after ?? stopsOf(place).at(-1))) return beginDeed()
    if (deed && deed.done < 1) dropDeed()
    else if (deed?.who) deed.who.dispose(), deed.who = null
    const next = stopsOf(place)[stopsOf(place).indexOf(stop) + 1]
    if (next !== undefined && !intro) walk(next)
    else if (place.choice) meetOsei()
    else finish()
  }

  function finish() {
    ended = held3 = 0
    snapped = false
    // Nothing is won by standing and waiting.
    if (!acted && !intro) flags = { safe: false, kind: false, caught: false, lost: true }
    // Every place ends alive, deed or no deed, unless its light was let die. (Already running: nothing happens.)
    if (!flags.lost || flags.caught) startFinale(place.id, sound)
    const bits = (flags.safe ? 1 : 0) | (flags.kind ? 2 : 0) | (flags.caught ? 4 : 0)
    save.windows[index] |= bits
    // What you earned, lit in front of you.
    if (stage && bits) street([1, 2, 4].filter(bit => bits & bit).length, .9)
    // What went dark at this place and was never won back: the Places list and the end say so.
    const lost = (flags.safe ? 0 : 1) | (flags.kind ? 0 : 2) | (flags.lost && !flags.caught ? 4 : 0)
    save.dark[index] = (save.dark[index] | lost) & ~save.windows[index] & 7
    save.seenIntro = true
    save.place = index + 1
    if (Number.isFinite(source.calibration?.F)) { save.F = source.calibration.F; save.O = source.calibration.O }
    writeSave(storage, save)
    phase = 'end'
    clock = 0
    if (deed && deed.done < 1) dropDeed()
    // The one who was given to in the first lesson is still standing there.
    const end = closing === undefined ? place.end : closing
    if (end && !person && !intro && !cast.some(p => p.name === end.who)) person = meet(end.who, standing())
    // Pia only promises to mind what you did give her.
    if (end && !place.choice) say(intro && !gave ? { who: 'Pia', text: "I'll wait here with my tin. You can try again." } : end)
  }

  // Osei takes his helmet off and asks for light. Two lamps stand between you: his, for the children upstairs, and
  // the boat's. A throw (or a slow gift) at one of them answers. Waiting never does, and neither does a resting hand.
  function meetOsei() {
    phase = 'choice'
    clock = 0
    crew.reset()
    theatre()
    const look = place.stops[stop].look, ahead = heading(body, look)
    const spot = (turned, far) => choiceSpot(body, look, turned, far)
    const at = person ? { x: person.x, z: person.z } : spot(SIDE, 3.9), posts = []
    // A storm lantern on an iron stand, at the height of your hands.
    const stand = (turned) => {
      const p = spot(turned, 3), lamp = lantern(p.x, 1.45, p.z, 1.8, .08)
      lanterns.push(lamp)
      lamp.lamp.children[3].visible = false
      const iron = /** @type {any} */ (lamp.lamp.children[2]).material
      const post = new Mesh(new CylinderGeometry(.035, .07, .87, 10), iron)
      post.position.set(p.x, .435, p.z)
      stage?.add(post)
      posts.push(post)
      return lamp
    }
    person ||= meet('Osei', at, { pose: 'stand' })
    choosing = {
      at: person || at, his: stand(SIDE), boat: stand(-SIDE), posts, helmet: null, falling: null,
      front: { x: body.x - Math.sin(ahead) * 6, z: body.z - Math.cos(ahead) * 6 },
      told: false, armed: false, over: null, reminded: false, asked: 0, chosen: null, waited: 0
    }
    choosing.helmet = person?.body.group.getObjectByName('helmet') || null
  }

  // A spot `far` metres off, `turned` from the way to `look`, pulled in if a wall is there.
  function choiceSpot(from, look, turned, far) {
    const a = heading(from, look) + turned
    const to = () => ({ x: from.x - Math.sin(a) * far, z: from.z - Math.cos(a) * far })
    while (far > 2 && !clearPath(from.x, from.z, to().x, to().z, .2)) far -= .3
    return to()
  }

  const towards = (to, aim, within) => Math.abs(angle(pose.yaw - heading(pose, to) - aim.yaw)) < within * Math.PI / 180
  // Which answer this aim is on: his lamp (or him, behind it), the boat's, or neither.
  const answerAt = aim => towards(choosing.boat, aim, AIM) ? 'pass' : towards(choosing.his, aim, AIM) ? 'give' : null
  const rings = camera && typeof document !== 'undefined' ? createRings() : null
  // Which lamp an open hand has stayed on long enough, if any. It begins only with a reach (a give the choice may
  // count: a hand resting from before he asked makes none) and ends a moment after the hand leaves that lamp.
  function dwell(c, light) {
    const d = c.dwell
    if (!d) return null
    const on = [light.right, light.left].some(h => h?.present && h.open > .5 && h.aim && answerAt(h.aim) === d.key)
    if (on) d.seen = clock
    else if (clock - d.seen > .35) return void (c.dwell = null)
    const l = d.key === 'give' ? c.his : c.boat, p = Math.min(1, (clock - d.from) / OSEI_STAY)
    const aim = { yaw: angle(pose.yaw - heading(pose, l)), pitch: Math.atan2(1.1 - pose.y, dist(pose, l)) - pose.pitch }
    rings?.show(/** @type {any} */ ({ left: { lock: { p, aim } }, right: { lock: null } }))
    if (l.glass) l.glass.emissiveIntensity = 1.2 + 1.8 * p
    return on && p >= 1 ? d.key : null
  }
  // A throw in the choice is seen leaving your hand, hit or miss, and touches nobody.
  function seenThrow(event) {
    const rule = TIERS[event.tier]
    flash.burst?.({ origin: origin(event.hand), dir: aimDir(pose, event.aim), cone: rule.cone, range: rule.range, big: event.tier === 'big' })
    if (!still()) kick.pitch += .006
  }

  function choice(dt, events, light) {
    clock += dt
    const c = choosing
    turn(dt, c.front)
    pose.pitch += (-.04 - pose.pitch) * Math.min(1, dt * 2)
    if (c.helmet && clock > 1.4) {
      stage.attach(c.helmet)
      c.falling = c.helmet
      c.helmet = null
    }
    // Down off his head and into his left hand, where it hangs: on the cobbles it read as a ball.
    const hand = c.falling && person?.body.group.getObjectByName('hand_l')
    if (hand) {
      const to = hand.getWorldPosition(c.falling.position.clone())
      to.y -= .1
      c.falling.position.lerp(to, Math.min(1, dt * 4))
    }
    if (clock > .4 && !c.told) {
      c.told = true
      // His question: relay-club's `end` in places.js, said here and nowhere else.
      say(place.end)
    }
    if (!c.chosen) {
      // The lamp under your aim brightens, so you know what a throw would do before you make it.
      c.over = c.told ? [light.right, light.left].map(h => h?.present && h.aim ? answerAt(h.aim) : null).find(Boolean) || null : null
      for (const [key, l] of [['give', c.his], ['pass', c.boat]]) {
        // Both burn low from the start, so that one can be seen to go out.
        if (l.glass) l.glass.emissiveIntensity = c.over === key ? 1.7 : .7 + .15 * Math.sin(clock * 3)
      }
      if (c.told && !talking()) c.waited += dt
      c.armed ||= clock > READY && clock - (c.shot || 0) > .9
      if (c.waited > REMIND && !c.reminded) c.reminded = true, say(OSEI.wait)
      for (const event of events) {
        // Only what was begun after the lamps were shown: a palm still held from before is a run of shots with no
        // rest in it, and answers nothing until it has stopped for a moment.
        if (event.type === 'close') { c.armed ||= clock > READY; continue }
        // A resting hand's shot is not an answer: only a hand that moved says anything.
        if (event.by === 'lock' || event.type !== 'burst' && event.type !== 'give') continue
        if (event.type === 'burst') seenThrow(event)
        if (!c.armed) c.shot = clock
        const pick = c.armed && (event.type === 'burst' || camera || event.open >= .9) && answerAt(event.aim)
        if (!pick) continue
        if (camera && event.type === 'give') {
          if (c.dwell?.key !== pick) c.dwell = { key: pick, from: clock - .2, seen: clock }
          continue
        }
        c.chosen = pick
        break
      }
      c.chosen ||= dwell(c, light)
      // nobody there to answer: the kind one is taken for them
      if (auto?.need === 'night:choice') c.chosen ||= 'give'
      if (!c.chosen) return
      c.asked = clock
      save.osei = c.chosen
      startFinale(place.id, sound)
      const lit = c.chosen === 'give' ? c.his : c.boat, dark = lit === c.his ? c.boat : c.his
      lit.lamp.children[3].visible = true
      // (the other goes out: its glass is its own copy, so it may be blacked)
      if (dark.glass) dark.glass.emissiveIntensity = 0, dark.glass.color?.multiplyScalar(.15)
      c.lit = lit
      flash.caught?.({ x: lit.x, y: 1.1, z: lit.z })
      sound.ting?.(1)
      if (beacon) {
        beacon.position.set(lit.x + (body.x - lit.x) * .15, 1.25, lit.z + (body.z - lit.z) * .15)
      }
      if (c.chosen === 'give') keep('osei')
      hush(place.end)
      hush(OSEI.wait)
      say(OSEI[c.chosen])
      const more = choiceLines(place.id)?.[c.chosen]
      if (more) say(more)
      if (c.chosen === 'give') {
        // Upstairs, the windows come on.
        if (stage) lit3.push(...warmWindows({ x: body.x, y: EYE, z: body.z }, pose.yaw, 4, 1.1))
        if (person) {
          photos.take(place.name, 3)
          const at = { x: c.at.x, z: c.at.z }
          person.dispose()
          person = meet('Osei', at, { pose: 'cup' })
          // Bare-headed now: the helmet stays off, and his hands are full of light.
          const spare = person?.body.group.getObjectByName('helmet')
          if (spare) spare.visible = false
          if (c.falling) c.falling.visible = false
        }
      }
    }
    // The chosen lantern flares and settles.
    const flare = Math.exp((c.asked - clock) * 2)
    if (c.lit.glass) c.lit.glass.emissiveIntensity = 3 + 5 * flare
    if (beacon) beacon.intensity = 6 + 14 * flare
    // The count waits until he has finished speaking.
    if (clock - c.asked > 4.5 && (!talking() || clock - c.asked > 20)) finish()
  }

  // What the screen shows over the choice (ui.js): how to answer, and a name over each lamp, as the eye sees it.
  // Both names stand from the first moment.
  function choiceView() {
    const c = choosing
    if (!c || c.chosen && clock - c.asked > 3.5) return null
    const byHand = camera && !(time - mouseAt < 10)
    const sign = (key, l, title) => ({
      title, on: c.chosen === key || c.over === key, off: !!c.chosen && c.chosen !== key,
      yaw: angle(seen.yaw - heading(seen, l)), pitch: Math.atan2(1.98 - seen.y, dist(seen, l)) - seen.pitch
    })
    return {
      question: c.chosen ? '' : words('choose', byHand),
      signs: [sign('give', c.his, 'The children'), sign('pass', c.boat, 'The ferry')]
    }
  }

  function eye() { return { x: pose.x, y: pose.y, z: pose.z } }

  // Three under a tarp need both fists, and say so while any of them stands.
  const tarp = () => phase === 'fight' && !!crew.members?.().some(m => m.kind === 'line' && m.state !== 'stopped')
  // A second try at the tarp, three failures anywhere, or most of a minute: any burst does the job of the big one.
  const assisted = () => phase === 'fight' && (restarts >= 3 || spent > 45 || restarts >= 1 && waves().some(w => w[0] === 'line'))

  function shot(hand, tier, aim) {
    // The big one takes a breath first: the rain stands still and the sound goes out of the street.
    if (tier === 'big' && !held && !still()) {
      held = { hand, tier, aim }
      breath = BREATH
      sound.cut?.(BREATH)
      return
    }
    throwLight(hand, tier, aim)
  }

  // Where a throw leaves from: in front of that hand.
  function origin(hand) {
    const side = hand === 'left' ? -.22 : hand === 'right' ? .22 : 0
    return {
      x: pose.x + Math.cos(pose.yaw) * side - Math.sin(pose.yaw) * .35, y: pose.y - .18,
      z: pose.z - Math.sin(pose.yaw) * side - Math.cos(pose.yaw) * .35
    }
  }

  function throwLight(hand, tier, aim) {
    if (deed && tier === 'big') deed.big = true
    if (!still()) kick.pitch += tier === 'big' ? .03 : tier === 'spark' ? .006 : .014
    const rule = TIERS[tier]
    const dir = aimDir(pose, aim)
    const from = origin(hand)
    const full = flash.burst?.({ origin: from, dir, cone: rule.cone, range: rule.range, big: tier === 'big' })
    const helped = assisted()
    const count = crew.burst({ origin: from, dir, cone: rule.cone, range: helped ? Math.max(rule.range, 16) : rule.range, tier: helped ? 'big' : tier, full: full !== false }) || 0
    // A quick throw dies at ten metres, and the lamp throwers stand further off: say so when it happens.
    if (!count && tier === 'spark' && (crew.members?.() || []).some(m => m.kind !== 'frightened' && m.state !== 'stopped' &&
      dist(m, pose) > rule.range && Math.abs(angle(pose.yaw - heading(pose, m) - aim.yaw)) < rule.cone * Math.PI / 180)) short = 3
    // With no thrown lamp to catch here, two stopped by one burst lights the third window.
    if (count > 1 && !place.stops.some(st => st.waves.some(w => w[0] === 'thrower'))) earn('Two stopped at once: a window wakes.')
    // Keep this frame if it caught someone: nearer faces and more of them make a better picture.
    const near = count && (crew.members?.() || []).some(m => m.state === 'stopped' && m.t <= 0 && Math.hypot(m.x - pose.x, m.z - pose.z) < 8)
    // Only a stand-in: the picture of a place is the one taken at its end.
    if (full !== false && (count || !bursts)) photos.take(place.name, 1 + (count > 1 ? 1 : 0) + (near ? .5 : 0))
    bursts++
    if (!count && phase !== 'intro') sound.miss?.()
  }

  function act(event) {
    if (event.type !== 'close' && event.type !== 'shield') sound.event?.(event)
    if (event.type === 'close') {
      if (crew.tryCatch?.(aimDir(pose, event.aim), camera ? .4 : .3)) {
        if (phase === 'deed' && deed.verb === 'relay') {
          deed.done += 1 / 3
          if (deed.done >= .999) deed.done = .999
          sound.ting?.(deed.done)
          if (deed.done >= .99) lit()
        } else earn('You caught a lamp: a window wakes.')
        photos.take(place.name, 3)
        source.fill?.(event.hand)
        sound.catch?.(event.aim.yaw)
        const d = aimDir(pose, event.aim)
        flash.caught?.({ x: pose.x + d.x * .8, y: pose.y + d.y * .8, z: pose.z + d.z * .8 })
      }
    } else if (event.type === 'burst') shot(event.hand, event.tier, event.aim)
    else if (event.type === 'give') crew.give?.({ origin: eye(), dir: aimDir(pose, event.aim) }, event.open)
  }

  function shields(light) {
    for (const hand of ['left', 'right']) {
      const on = !!light[hand]?.shield
      if (!on && !shielded[hand]) continue
      if (on !== !!shielded[hand]) sound.event?.({ type: 'shield', hand, on })
      shielded[hand] = on
      crew.shield?.(on, aimDir(pose, light[hand].aim))
      flash.shield?.(on)
    }
  }

  // Struck: the view goes the way the blow pushed it, your hands come up, your light gutters.
  function hurt(event) {
    // A lamp Pia threw you, dropped: she has more. And once a place is counted, nothing more is taken.
    if (phase === 'deed' || phase === 'end' || phase === 'play' && playing.hurt?.(event)) return
    if (event.type === 'lamp-hit') {
      flags.safe = false
      if (tell('safe', 'A lamp hit you, so a window goes dark.')) darken()
    }
    hits++
    flinch = .7
    const from = stoppedOne(event.id) || (crew.members?.() || []).find(m => m.id === event.id)
    const side = from ? Math.sign(angle(heading(pose, from) - pose.yaw)) || 1 : hits % 2 ? 1 : -1
    if (!still()) {
      shake = .35
      kick.yaw -= side * .09
      kick.roll += side * .07
      kick.pitch += .045
    }
    flash.gutter?.(hits >= HITS ? 1 : .6)
    sound.muffle?.(hits >= HITS ? 2 : 1.1)
    // Three blows: you reel, and they give you the ground back. Nothing goes black and nobody vanishes.
    if (hits >= HITS && !reel && phase !== 'intro') {
      reel = REEL
      restarts++
      hits = 0
      lose()
      if (crew.rally) crew.rally()
      else {
        crew.reset()
        clock = wave = 0
      }
    }
  }

  function step(dt, slow) {
    const events = crew.update(dt, { player: eye(), slow }) || []
    sound.crew?.(events)
    for (const event of events) {
      if (event.type === 'hit' || event.type === 'lamp-hit') hurt(event)
      else if (event.type === 'stopped') fallen = event.id
      else if (event.type === 'struck') {
        freeze = still() ? 0 : HITSTOP
        flash.struck?.(event.x, event.z, event.big)
        sound.thump?.(event)
        if (!still()) kick.pitch += .008
      } else if (event.type === 'glint') {
        flash.glint?.(event.x, event.y, event.z)
        sound.glint?.(event)
      } else if (event.type === 'blocked') {
        flash.blocked?.()
        sound.bell?.()
      }
      else if (event.type === 'scared') {
        flags.kind = false
        if (tell('kind', 'You frightened them, so a window goes dark.')) darken()
      } else if (event.type === 'sound' && (event.name === 'ring' || event.name === 'glance' && !event.far)) glanced = 2.5
      else if (event.type === 'lit') photos.take(place.name, 3)
    }
    return events
  }

  // What a situation may touch (plays/README.md).
  function context() {
    return {
      crew, say, flash, sound, camera, pose, body, place, save, source, beacon, still,
      here: place.stops[stop], stage: theatre(),
      spawn: (type, x, z, opts) => crew.spawn(type, x, z, opts),
      meet(name, at, options) {
        const p = meet(name, at, options)
        if (p) cast.push(Object.assign(p, { name }))
        return p
      },
      lamp(x, y, z, scale) {
        const l = lantern(x, y, z, scale)
        lanterns.push(l)
        return l
      },
      openSpot: (here, fars, swing, high) => theatre() ? openSpot(here, fars, swing, high) : facing(here, 2.8),
      towards,
      aimDir: aim => aimDir(pose, aim),
      // The light of a swallowed throw: you see it and hear it, and nobody is touched.
      flare(event) {
        const rule = TIERS[event.tier]
        sound.event?.(event)
        flash.burst?.({ origin: origin(event.hand), dir: aimDir(pose, event.aim), cone: rule.cone, range: rule.range, big: event.tier === 'big' })
        if (!still()) kick.pitch += event.tier === 'big' ? .03 : event.tier === 'spark' ? .006 : .014
      },
      setLampMask,
      setLampDark: point => lights.setLampDark?.(point),
      windows: (n = 1) => street(n, 1.1),
      earn, keep,
      crouch: (metres = 0) => { low = metres },
      join: on => source.join?.(on),
      end: line => { closing = line },
      // the situation finished itself to help (plays/gangway.js): as the director's own help, it counts as done
      carried: () => { acted = true },
      photo: (worth = 3) => photos.take(place.name, worth)
    }
  }
  function startPlay({ kind, at, create }) {
    phase = 'play'
    clock = 0
    wave = waves().length
    heard = []
    playing = Object.assign(create(context(), at), { kind })
    played.push(playing)
  }
  function playFrame(dt, light) {
    clock += dt
    turn(dt, playing.look || place.stops[stop].look)
    const up = playing.look?.y === undefined ? 0 : Math.atan2(playing.look.y - pose.y, dist(playing.look, body))
    pose.pitch += (up - pose.pitch) * Math.min(1, dt * 2)
    const crewEvents = step(dt, (camera ? 1.25 : 1) * (place.pace || 1))
    const events = heard
    heard = []
    if (!playing.update(dt, { events, light, crewEvents }) && clock < PLAY_MOST) return
    // Over: whoever is still up is fought as ever, then the walk-up and onwards.
    source.join?.(true)
    low = 0
    playing = null
    phase = 'fight'
    wave = waves().length
    clock = PATIENCE
  }


  // The first one you meet stands 5 m off, where his face shows against the light: [x, z, extra seconds he stands
  // there, turned to you, metres he must be within before light stops him]. Not in places.js: lamps and walls are built
  // from that. In Needle Lane he comes right up to you: from further off the light only snaps his head back.
  const CLOSE = { 'south-quay:0': [-.52, 17.25, 4.6], 'needle-lane:0': [-5.55, 12.9, 0, 3.05] }

  // Later places come out of the dark nearer to you. Lamp throwers and the sheet keep their ground.
  function closer(from, type, x, z) {
    const k = place.rush || 1
    if (k >= 1 || type === 'thrower' || type === 'line' || type === 'frightened') return [x, z]
    const nx = from.x + (x - from.x) * k, nz = from.z + (z - from.z) * k
    return clearPath(from.x, from.z, nx, nz, .3) && Math.hypot(nx - from.x, nz - from.z) > 4 ? [nx, nz] : [x, z]
  }
  function fight(dt) {
    clock += dt
    spent += dt
    // Time since the last attacker fell or left: the huddled wait counts only this.
    idle = count(crew.alive()) ? 0 : idle + dt
    const here = place.stops[stop]
    const due = waves()
    // Nobody left to wait for: the next one comes now, not on the clock.
    if (wave && wave < due.length && !count(crew.alive())) clock = Math.max(clock, due[wave][3] - .6)
    // The first of them waits for your eyes: asked about when he is in front of you, not at the edge.
    if (!wave && spent < 2.5 && Math.abs(angle(heading(body, here.look) - pose.yaw)) > .3) clock = -.1
    while (wave < due.length && clock >= due[wave][3]) {
      const [type, x, z] = due[wave++]
      const near = wave === 1 && CLOSE[place.id + ':' + stop]
      if (near) crew.spawn(type, near[0], near[1], { stand: near[2], until: near[3] })
      else crew.spawn(type, ...closer(here.at, type, x, z))
    }
    // Each place comes a little quicker than the last; anyone stuck gets time back.
    const slow = (camera ? 1.25 : 1) * (restarts >= 2 ? 1.35 : 1) * (place.pace || 1)
    step(dt, slow)
    // A `calm` stop ends by itself: the crew stops and only watches.
    const calm = here.calm && clock >= here.calm
    if (reel || (!calm && (wave < due.length || count(crew.alive()))) || clock < DWELL) return
    // Someone still huddled in the dark: give the player a while to give them light.
    const huddled = !calm && (crew.members?.() || []).some(m => m.kind === 'frightened' && m.state === 'walk')
    if (idle < PATIENCE && huddled) return
    if (huddled && !told.has('left')) told.add('left'), say(iri("We've left somebody back there in the dark."))
    // The pay-off: walk up to the one who fell last and see them.
    const last = !calm && paid !== stop + 1 && stoppedOne(fallen)
    if (last && dist(last, body) < 16) {
      view = lookAt(last)
      if (view.spot || dist(last, body) < 6) {
        paid = stop + 1
        phase = 'payoff'
        clock = arrived = 0
        return
      }
    }
    quiet(calm)
  }

  // The walk waits. You go up to the last one, look down at them, and they say one thing.
  function payoff(dt) {
    const m = stoppedOne(view.id), line = place.stops[stop].after
    clock += dt
    step(dt, 1)
    if (!m) return quiet(false)
    turn(dt, m, TURN * 2.5)
    let there = false
    // Let them start to fall before you come close.
    if (clock > .5) {
      there = approach(dt, view.spot)
      pose.pitch += (down(m) - pose.pitch) * Math.min(1, dt * 2.6)
    }
    const before = arrived
    // They are on their knees by 1.4 s, with the coal cupped by 2.5.
    if (there && clock > 1.4) arrived += dt
    if (line && before < .5 && arrived >= .5) say(line)
    if (arrived > (line ? HOLD : 2.2) || clock > PAYOFF_MOST) quiet(false)
  }

  function quiet(calm) {
    phase = 'fight'
    // They stop of their own accord, stand, and only watch.
    if (calm) for (const m of crew.members?.() || []) if (m.state !== 'stopped') Object.assign(m, { kind: 'frightened', state: 'lit', t: 0 })
    onward()
  }

  function move(dt) {
    let left = SPEED * dt
    const next = path[0]
    // Slow down while the view swings round, so a turn never reads as sliding.
    if (next) left *= Math.max(.3, Math.cos(angle(heading(body, next) - pose.yaw)))
    stride += left
    while (path.length && left > 0) {
      const to = path[0], d = Math.hypot(to.x - body.x, to.z - body.z)
      if (d <= left) {
        body.x = to.x
        body.z = to.z
        left -= d
        path.shift()
      } else {
        body.x += (to.x - body.x) / d * left
        body.z += (to.z - body.z) / d * left
        left = 0
      }
    }
  }

  function turn(dt, to, rate = TURN) {
    if (!to || Math.hypot(to.x - body.x, to.z - body.z) < .05) return
    const d = angle(heading(body, to) - pose.yaw)
    pose.yaw += Math.sign(d) * Math.min(Math.abs(d), rate * dt)
  }

  // Nobody is trapped (Dec 24): each thing the first night asks has a clock. At HELP_AT s without success one line
  // says how to help and the page lights the player; at GO_AT s the step is done for them, as if it had gone well.
  // The mouse counts beside the hands: while it is being used nothing freezes to wait for them.
  let wall = null, time = 0, stuckOn = '', stuckFor = 0, auto = null, seenAt = 0, mouseAt = -Infinity, moved = false, lamped = false, pressed = false, pressedAt = -Infinity
  const helped = [] // the steps done for the player, for tests
  const screen = createHelpLamp()
  const onMouse = e => {
    if (e.type !== 'keydown' || e.code === 'KeyE' || e.code === 'Space') moved = true
    if (e.type === 'mousedown' && e.button === 0) pressed = true
  }
  const MOUSE = ['mousemove', 'mousedown', 'keydown']
  for (const type of MOUSE) globalThis.addEventListener?.(type, onMouse)
  // how long each step goes on being done for them after it has taken
  const LINGER = { lamp: 5.5, pia: 1.5, ferry: 4.5 }
  const aimAt = (p, high = 1.2) => ({ yaw: angle(pose.yaw - heading(pose, p)), pitch: Math.atan2(high - EYE, dist(pose, p)) - pose.pitch })
  function tend(dt, now, light) {
    // the clock on the wall: a slow picture does not make the wait longer
    const real = wall === null || !(now >= wall) ? dt : Math.min(.5, (now - wall) / 1000)
    wall = now
    time += real
    if (moved) moved = false, mouseAt = time
    if (pressed) pressed = false, pressedAt = time
    if (light.left?.present || light.right?.present) seenAt = time
    // After the first night ('night:'), a step is helped only where there is nobody: no hand in view and no mouse.
    // (a restful situation goes on with hands down by itself)
    const later = phase === 'play' ? !playing.restful : phase === 'fight' || (phase === 'deed' ? !deed.ferry && !deed.lost && deed.done < 1
      : phase === 'choice' ? choosing.told && !choosing.chosen : phase === 'lamp' && (ending.phase === 'join' || ending.phase === 'open'))
    const need = phase === 'intro' ? asked || '' : phase === 'deed' && deed.ferry && !deed.ferry.flying ? 'ferry' : camera && later ? 'night:' + phase : ''
    const night = need.startsWith('night:')
    // one crowbar turned away is success: the clock starts again for the next
    const key = need === 'prybars' ? need + count(crew.alive()) : night ? need + index + ':' + stop : need
    if (key !== stuckOn) stuckOn = key, stuckFor = 0
    else if (key) stuckFor += real
    if (night && (seenAt === time || time - mouseAt < 10)) stuckFor = 0
    if (auto) {
      auto.t += real
      if (need !== auto.need && (need || auto.t > (LINGER[auto.need] || 0)) || phase !== auto.phase) auto = null
    }
    if (!auto && key && stuckFor >= GO_AT) {
      auto = { need, phase, t: 0, next: 0 }
      if (!helped.includes(need)) helped.push(need)
      // it counts as done: the place does not go dark for it
      if (night) acted = true
      if (need === 'night:fight' || need === 'night:play') moveOn()
      else if (need === 'night:deed') lit()
    }
  }
  // Everyone stops and only watches, a situation is over, and the walk goes on.
  function moveOn() {
    if (playing) {
      source.join?.(true)
      low = 0
      playing = null
      if (FOR[place.id] && !keepsDeed(place.id)) keep(FOR[place.id])
    }
    phase = 'fight'
    wave = waves().length
    quiet(true)
  }
  // Help: one plain line where no hand is to be seen (else the line already says what to do), and the lit page.
  function helping(beside) {
    const on = camera && !beside && !auto && !!stuckOn && stuckFor >= HELP_AT
    if (on) lamped = true
    else if (!(phase === 'intro' || phase === 'deed' && deed.ferry && !deed.ferry.flying || stuckOn.startsWith('night:'))) lamped = false
    screen.mouse(beside)
    // (personSeen: how light the player is, where the tracker says; unsaid counts as dark)
    return { on, help: on && time - seenAt > 2 ? (personSeen() ?? 0) < 75 ? HELP_DARK : HELP_LIT : '' }
  }
  // The step done with their own hands' light, so it is seen to happen. Returns the hands as the game then has them.
  function forThem(events, light) {
    const { need, t } = auto, up = more => ({ present: true, ...more })
    if (need === 'call') return { ...light, left: { ...light.left, present: true } }
    if (need === 'prybars' && t >= auto.next) {
      auto.next = t + .9
      const foe = (crew.members?.() || []).find(m => m.kind !== 'frightened' && !['stopped', 'lit', 'hidden'].includes(m.state))
      // the light could not reach them: they leave all the same
      if (t > 5) (crew.calm || crew.reset).call(crew)
      else if (foe) {
        const aim = aimAt(foe)
        sound.event?.({ type: 'burst', hand: 'right', tier: 'full', charge: TIERS.full.min, aim })
        throwLight('right', 'full', aim)
      }
    } else if (need === 'lamp') {
      const by = (crew.members?.() || []).find(m => m.kind === 'thrower' && m.state !== 'stopped')
      const aim = by ? aimAt(by, EYE) : { yaw: 0, pitch: 0 }
      return { ...light, left: { ...light.left, ...up({ shield: true, aim }) }, right: { ...light.right, ...up({ shield: true, aim }) } }
    } else if (need === 'pia') {
      const open = Math.min(1, t / 1.2), aim = aimAt(PIA, .9), give = { type: 'give', hand: 'right', open, aim, t: 0 }
      events.push(give)
      act(give)
      return { ...light, right: { ...light.right, ...up({ open, aim }) } }
    } else if (need === 'ferry' && !deed.ferry.flying) {
      // the whole moment, rain hanging while it gathers: then the light goes
      if (t >= 1.7) deed.ferry.takes({ type: 'burst', hand: 'right', by: 'lock' }, true)
      const k = Math.max(.001, Math.min(1, t / 1.5))
      return { ...light, gathering: () => ({ hand: 'right', k }), right: { ...light.right, ...up({ charge: k, open: 1 }) } }
    } else if (need === 'ferry') return { ...light, right: { ...light.right, ...up({ charge: 1, open: 1 }) } }
    return light
  }
  function update(dt, now) {
    let { events, light } = source.update(dt, now)
    hands = light
    if (done) {
      source.asking = false
      return { pose, light, dim: 1, card, waiting: false, speed: 0 }
    }
    tend(dt, now, light)
    if (phase === 'lamp') return lampFrame(dt, events, light)
    // the mouse alone lights her tin: a click on her is the gentle gift, not a throw
    if (asked === 'pia' && time - pressedAt < 3) events = events.map(e => e.type === 'burst' && intro?.receiver?.(e.aim, pose) ? { type: 'give', hand: e.hand === 'left' ? 'left' : 'right', open: 1, aim: e.aim, t: e.t } : e)
    const beside = camera && time - mouseAt < 10, mine = light
    // (in the lesson only while something is asked, and you have walked up to it: otherwise the minute goes on)
    const waiting = camera && !beside && !auto && !(phase === 'intro' && (!asked || path.length)) && light.lostMs > LOST_MS && (phase === 'play' ? !playing.restful : (phase === 'fight' || phase === 'intro') && count(crew.alive()) > 0)
    // moving the mouse is showing yourself, where a lifted hand is asked for
    if (beside && asked === 'call') light = { ...light, right: { ...light.right, present: true } }
    let speed = 0, taught = null
    if (!waiting) {
      for (const event of events) {
        acted = true
        // A resting hand's shot teaches the resting hand and nothing else: no fist was made.
        if (event.type === 'burst') learn(...(event.by === 'lock' ? ['lock'] : ['fist', 'open', ...(event.tier === 'big' ? ['join'] : [])]))
        else if (event.type === 'give' && event.open >= .9) learn('give')
        else if (event.type === 'shield' && event.on !== false) learn('palm')
        if (phase === 'play') {
          heard.push(event)
          if (playing.filter?.(event)) continue
        }
        // The ferry road's gathered light is ferry.js's to send.
        if (phase === 'deed' && event.type === 'burst' && deed.ferry?.takes(event, towards(LAMP, event.aim, 30))) continue
        // In the choice a throw is an answer (choice()), not a blow.
        if (phase !== 'choice') act(event)
      }
      if (auto) light = forThem(events, light)
      shields(light)
      fade = Math.max(0, fade - dt / 1.2)
      shake = Math.max(0, shake - dt)
      reel = Math.max(0, reel - dt)
      glanced = Math.max(0, glanced - dt)
      short = Math.max(0, short - dt)
      flinch = Math.max(0, flinch - dt)
      if (held && (breath -= dt) <= 0) {
        const s = held
        held = null
        throwLight(s.hand, s.tier, s.aim)
      }
      // Held breath and hit-stop: the street waits, only the light moves.
      if (freeze > 0 || held) freeze -= dt
      else if (phase === 'walk') {
        pose.pitch -= pose.pitch * Math.min(1, dt * 2)
        const road = ferry && !deed
        if (road) ferry.falls(dt)
        move(road ? dt * ferry.pace : dt)
        if (road) ferry.pia?.update(dt)
        speed = road ? SPEED * ferry.pace : SPEED
        turn(dt, path[0] || (road ? LOOK : place.stops[stop].look))
        // Hidden people and dark windows still answer a burst on the way.
        step(dt, 1)
        if (!path.length && road) beginDeed()
        else if (!path.length) {
          const next = playFor(place.id, stop)
          if (next) startPlay(next)
          else {
            phase = 'fight'
            clock = 0
          }
        }
      } else if (phase === 'play') {
        playFrame(dt, light)
      } else if (phase === 'fight') {
        // Knocked back, you look up and see the window go.
        const gone = dying?.watch && dying.mesh.position
        turn(dt, gone || place.stops[stop].look)
        pose.pitch += ((gone ? Math.min(.4, Math.atan2(gone.y - EYE, dist(gone, body))) * .8 : 0) - pose.pitch) * Math.min(1, dt * 2)
        fight(dt)
      } else if (phase === 'payoff') {
        payoff(dt)
      } else if (phase === 'deed') {
        deedFrame(dt, events, light)
      } else if (phase === 'choice') {
        choice(dt, events, light)
      } else if (phase === 'intro') {
        speed = path.length ? SPEED : 0
        taught = lesson(dt, events, light)
      } else {
        // Whoever is speaking is heard out before anything is printed over them, and the count then gets
        // its own quiet seconds before the dark.
        if (talking() && clock < 4.2 && held3 < 16) held3 += dt
        else clock += dt
        ended += dt
        step(dt, 1)
        const last = closing === undefined ? place.end : closing
        // The first night ends on the road you lit.
        const who = !ferry && (person || cast.find(p => p.name === last?.who))
        if (ferry) turn(dt, LOOK)
        else if (who) face(dt, who)
        // The first night ends beside Pia, sitting with what you gave her.
        else if (intro) face(dt, PIA, .9)
        else pose.pitch -= pose.pitch * Math.min(1, dt * 2)
        // The picture of this place: its end, with whoever stands there.
        if (!snapped && ended > 1.6) snapped = true, photos.take(place.name, 10)
        // no title as it goes dark: the next one is the only card the black shows
        if (clock > 4.4) card = '', fade = Math.min(1, (clock - 4.4) / .8)
        if (clock >= 5.2) {
          crew.reset()
          enter(index + 1)
        }
      }
    }
    if (person) person.update(dt)
    for (const p of cast) p.update(dt, p.speed || 0)
    if (guide) {
      let to = phase === 'walk' ? ahead(2.6) : null
      // The walk is ending: she stands aside and ahead, never at your shoulder.
      if (to && dist(to, body) < 2.5) {
        const a = pose.yaw + .28
        to = { x: body.x - Math.sin(a) * 2.7, z: body.z - Math.cos(a) * 2.7 }
        if (!clearPath(body.x, body.z, to.x, to.z, .2)) to = null
      }
      if (to) {
        const moved = Math.hypot(to.x - guide.x, to.z - guide.z)
        guide.move(to.x, to.z, moved > .005 ? Math.atan2(to.x - guide.x, to.z - guide.z) : Math.atan2(body.x - to.x, body.z - to.z))
        Object.assign(guide, to)
        guide.update(dt, Math.min(1.4, moved / Math.max(dt, .001)))
      } else {
        guide.dispose()
        guide = null
      }
    }
    // Lean: .6 m sideways and a 5 degree roll in 180 ms, never through a wall.
    const goal = (light.lean || 0) * LEAN
    lean += Math.sign(goal - lean) * Math.min(Math.abs(goal - lean), LEAN / .18 * dt)
    const x = body.x + Math.cos(pose.yaw) * lean, z = body.z - Math.sin(pose.yaw) * lean
    const open = !lean || clearPath(body.x, body.z, x, z, .2)
    pose.x = open ? x : body.x
    pose.z = open ? z : body.z
    stepRound(dt)
    giveGround(dt)
    windowsFrame(dt)
    lowered += (low - lowered) * Math.min(1, dt * 3)
    pose.y = EYE - lowered + (speed ? Math.sin(stride * 4.4) * .022 : 0) - (shake ? Math.sin(shake * 40) * shake * .08 : 0)
    pose.roll = -lean / LEAN * ROLL
    const dim = Math.max(fade, taught?.dim || 0, Math.min(.4, reel * .5), shake * .5)
    // The flinch is in the picture only: your aim stays where you put it.
    const settle = Math.exp(-dt * 8)
    kick.pitch *= settle
    kick.yaw *= settle
    kick.roll *= settle
    Object.assign(seen, pose)
    seen.pitch += kick.pitch
    seen.yaw += kick.yaw
    seen.roll += kick.roll
    light.flinch = Math.min(1, flinch / .45)
    if (camera && (mine.left?.present || mine.right?.present)) learn('raise')
    if (mine.left?.shield || mine.right?.shield) learn('palm')
    save.learned = [...learned]
    // One small picture of one gesture, and never again once the hands have done it.
    // (the choice shows no gesture: each answer carries its own drawing and words)
    const stuck = phase === 'deed' && !deed.lost && deed.done < 1 && deed.still > STUCK ? SHOW[deed.verb] : null
    const want = tarp() ? 'join' : taught?.ghost || playing?.ghost || stuck || ASKS[taught?.ask] || null
    // Camera only, until the first time a resting hand has sent its light: said while there is something to rest on.
    // While your light gathers for the ferry lamp there is no line, and the mark stays on the lamp.
    const holding = phase === 'deed' && deed.ferry?.gathering > 0
    const teach = camera && !holding && !waiting && !learned.has('lock') && targets().some(aim => !receiver(aim)) ? words('lock', true) : ''
    // One line: what the place says, or the resting hand's lesson where the line would only say where we are or to throw.
    // How to stop somebody is told in the first place only, never again; other jobs keep their own line.
    const asking = objective(), said = index && actOf(asking) === 'atThem' ? '' : asking, spoken = actOf(said)
    const shown = teach && (!spoken || spoken === 'atThem') ? teach : said
    // A new act points at its thing the first time it is asked; a deed's thing is small and far, and always pointed at.
    const asks = holding ? 'ferry' : actOf(shown)
    if (asks !== marking) {
      marking = asks
      fresh = !!asks && !met.has(asks)
      if (asks) met.add(asks)
    }
    const mark = asks && (fresh || phase === 'deed') ? markFor(asks) : null
    const { on: helpOn, help } = helping(beside)
    // The first night's line stands while it waits for lost hands: it is the first thing they are told to do.
    const line = help && (shown || stuckOn.startsWith('night:')) ? help : waiting && phase !== 'intro' ? '' : shown
    screen.line(!!help && line === help)
    // Are hands being asked for this moment? The screen lamp (camera-light.js) comes up in full only then: never for
    // speech alone, a walk, an ending or a task already done. (source.place: its "It's dark" is said once a place.)
    source.place = place?.id
    const wants = !path.length && !['walk', 'payoff', 'end'].includes(phase) && !!(waiting || line || phase === 'choice' && choosing.told && !choosing.chosen)
    source.asking = wants
    screen.show(lamped && wants && time - seenAt >= 3)
    return { teach, pose: seen, light, dim: Math.min(1, dim), card: fade > .2 ? card : '', waiting: waiting && !helpOn, speed, ghost: want && !learned.has(want) && !(teach && want === 'open') ? want : null, ask: taught?.ask || null, still: !!held, goal: line, mark, choice: phase === 'choice' ? choiceView() : null }
  }

  // Nobody's head comes within a metre and a half of your eye: the view gives ground.
  function giveGround(dt) {
    let x = 0, z = 0
    // While anyone is being spoken to or heard, nobody at all stands nearer than two and a half metres.
    const room = phase === 'end' || phase === 'choice' || phase === 'payoff' ? 2.5 : HEAD
    for (const o of everyone()) {
      const dx = pose.x - o.x, dz = pose.z - o.z, d = Math.hypot(dx, dz)
      if (d > .01 && d < room) x += dx / d * (room - d), z += dz / d * (room - d)
    }
    const k = Math.min(1, dt * 8)
    shove.x += (x - shove.x) * k
    shove.z += (z - shove.z) * k
    if ((shove.x || shove.z) && clearPath(body.x, body.z, pose.x + shove.x, pose.z + shove.z, .12)) {
      pose.x += shove.x
      pose.z += shove.z
    }
  }

  // Walking, the view goes round whoever sits in the road.
  function stepRound(dt) {
    let want = 0
    const rx = Math.cos(pose.yaw), rz = -Math.sin(pose.yaw)
    for (const m of crew.members?.() || []) {
      if (m.state !== 'stopped' && m.state !== 'lit' && m.state !== 'hidden') continue
      const dx = m.x - body.x, dz = m.z - body.z, ahead = -dx * Math.sin(pose.yaw) - dz * Math.cos(pose.yaw), over = dx * rx + dz * rz
      if (ahead < -1.2 || ahead > 3 || Math.abs(over) > 1.3 || phase === 'payoff') continue
      want = (over > 0 ? -1 : 1) * (1.3 - Math.abs(over))
    }
    for (const way of [want, -want * 2, 0]) {
      if (!way || clearPath(body.x, body.z, body.x + rx * way, body.z + rz * way, .2)) { want = way; break }
    }
    aside.x += (rx * want - aside.x) * Math.min(1, dt * 4)
    aside.z += (rz * want - aside.z) * Math.min(1, dt * 4)
    if (clearPath(body.x, body.z, pose.x + aside.x, pose.z + aside.z, .15)) {
      pose.x += aside.x
      pose.z += aside.z
    }
  }

  // Both fists together long enough: the big one only needs opening.
  const bigReady = () => !!hands?.left?.joined && Math.max(hands.left.charge || 0, hands.right.charge || 0) >= (camera ? 1.1 : TIERS.big.min)
  function deedAct() {
    const verb = deed.verb
    if (verb === 'far' || verb === 'give') return 'atIt'
    return { shield: 'shield', relay: 'catch', carry: 'lamps' }[verb] || { 'needle-lane': 'pilot', concourse: 'read' }[place.id] || 'thrice'
  }
  // The thing an act applies to, as the eye sees it (the same lens as choiceView), just above it.
  function markFor(act) {
    const flying = crew.lamps?.flying?.()[0]?.group.position, at = (p, up) => p && { x: p.x, y: p.y + up, z: p.z }
    let p
    if (['raise', 'hello', 'search'].includes(act) || phase === 'choice') return null
    if (phase === 'deed') {
      const lamp = deed.lamps.find(l => !l.lit)?.lamp
      p = deed.verb === 'relay' ? at(flying, .3) : lamp && at(lamp.position, .25)
    } else if (act === 'shield') p = at(flying, .3) || at(people()[0], .85)
    else if (act === 'givePia' && intro) p = { x: PIA.x, y: 1.15, z: PIA.z }
    else if (act === 'join' || act === 'both') p = at(crew.members?.().find(m => m.kind === 'line' && m.state !== 'stopped'), 2.1)
    else p = (phase === 'play' && (playing.man ? at({ x: playing.man.x, y: 1.2, z: playing.man.z }, .85) : at(playing.targets?.()[0], .7))) || at(people().sort((a, b) => dist(a, pose) - dist(b, pose))[0], .85)
    return p ? { yaw: angle(seen.yaw - heading(seen, p)), pitch: Math.atan2(p.y - seen.y, dist(seen, p)) - seen.pitch } : null
  }

  // One line or none: what to do and what for (hand-help.js words it). While you only walk or watch there is nothing
  // to do and somebody is talking, so there is no line.
  function objective() {
    if (!place) return ''
    const flying = !!crew.lamps?.flying?.().length
    if (phase === 'intro') {
      const act = flying ? 'shield' : ASK_ACTS[asked]
      // Not from the doorway: asked once you have walked up and he stands 5 m off.
      return act && !(act === 'atThem' && path.length) ? words(act, camera) : ''
    }
    if (phase === 'play') return playing.goal() || ''
    if (phase === 'deed') return deed.ferry ? deed.ferry.line(camera) : deed.done >= 1 || deed.lost ? '' : words(deedAct(), camera)
    // The mouse's key for someone hiding is up before it is needed: from the walk to them until they are warmed.
    const hiding = (crew.members?.() || []).some(m => m.kind === 'frightened' && m.state === 'walk')
    const key = !camera && !!place.stops[stop].mouse
    if (key && phase === 'walk') return words('give', camera)
    // Walking; the choice (its own question, choiceView); and those who only want to watch.
    if (phase !== 'fight' || place.stops[stop].calm) return ''
    if (!count(crew.alive())) return hiding ? words('give', camera) : ''
    if (tarp()) return words(bigReady() ? 'both' : 'join', camera)
    // (asked only while the one who threw it is in front of you)
    const seen = m => m.kind === 'thrower' && m.state !== 'stopped' && Math.abs(angle(heading(pose, m) - pose.yaw)) < .7
    if (flying) return (crew.members?.() || []).some(seen) ? words('shield', camera) : ''
    if (short || glanced) return words('longer', camera)
    return words(key && hiding ? 'give' : 'atThem', camera)
  }

  function lampFrame(dt, events, light) {
    clock += dt
    for (const event of events) if (event.type !== 'close' && event.type !== 'shield') sound.note?.(event)
    // Nobody there: two hands are held up for them until the lamp opens.
    if (auto?.need === 'night:lamp') light = { ...light, left: { ...light.left, present: true, shield: true }, right: { ...light.right, present: true, shield: true } }
    const s = ending.update(dt, { events, light })
    const { help } = helping(camera && time - mouseAt < 10)
    source.place = 'great-lamp'
    const wants = ending.phase === 'join' || ending.phase === 'open'
    source.asking = wants
    screen.show(lamped && wants && time - seenAt >= 3)
    // (and where the ending asks for no hands, nothing about hands is written over it)
    screen.line(!!help || ending.phase !== 'join' && ending.phase !== 'open')
    // Out on the water the night is counted: what stayed dark is said, not hidden.
    const dark = save.dark.reduce((n, bits) => n + (bits & 1) + (bits >> 1 & 1) + (bits >> 2 & 1), 0)
    if (s.phase === 'come' && dark && !saidDark) saidDark = true, say(dark === 1 ? ONE_DARK : SOME_DARK)
    if (s.phase === 'come' && (ended += dt) > 9 && !snapped) snapped = true, photos.take('The great lamp', 10)
    if (s.choice && save.ending !== s.choice) {
      save.ending = s.choice
      writeSave(storage, save)
    }
    if (s.done && !done) {
      done = true
      save.place = places.length + 1
      writeSave(storage, save)
      onDone(photos.show())
    }
    return { pose: s.pose, light: s.light, dim: s.dim, card: clock < 3 ? card : '', waiting: false, speed: 0, ghost: s.ghost || null, goal: help, preparing: ending.preparing }
  }

  // The camera source asks two things. targets(): everything a throw is meant for, because fist.ts judges a throw
  // more strictly with nothing listed near the fist, and a resting hand fires at what is listed. receiver(): may a
  // slow opening give here? Where it says yes a resting hand never fires (fist.ts), which is what keeps the lock
  // off the listed things that only a real throw may do.
  // No one thing to aim at, any throw counts: the harbour at the end.
  const WIDE = [{ yaw: 0, pitch: 0 }, { yaw: -.4, pitch: -.2 }, { yaw: .4, pitch: -.2 }]
  const anywhere = () => phase === 'lamp' && (ending.phase === 'join' || ending.phase === 'open')
  function receiver(aim) {
    if (phase === 'lamp' || anywhere()) return true
    const theirs = phase === 'play' ? playing.receiver?.(aim) : undefined
    if (theirs !== undefined) return theirs
    // In the choice a resting hand never fires, anywhere: nothing is answered by leaving a hand up.
    if (phase === 'choice') return true
    if (phase === 'deed') return false
    return !!(intro?.receiver(aim, pose) || crew.receiver?.(eye(), aimDir(pose, aim)))
  }
  // Chests: those light can touch.
  const people = () => (crew.members?.() || []).filter(m => m.kind !== 'frightened' && !m.untouchable && !['stopped', 'lit', 'hidden'].includes(m.state))
    .map(m => ({ x: m.x, y: 1.2, z: m.z }))
  // Lamps, and whatever else, only while a throw at it is what is asked. A lantern hangs from its origin.
  function marks() {
    if (phase === 'play') return playing.targets?.() || []
    if (phase === 'choice') return choosing.chosen ? [] : [choosing.his, choosing.boat].map(l => ({ x: l.x, y: 1.1, z: l.z }))
    if (phase !== 'deed' || deed.done >= 1 || deed.lost || deed.ferry?.flying || !(deed.verb === 'far' || TAKES[deed.verb])) return []
    return deed.lamps.map(({ lamp }) => ({ x: lamp.position.x, y: lamp.position.y - .19 * lamp.scale.y, z: lamp.position.z }))
  }
  function targets() {
    const aims = [...people(), ...marks()].map(p => {
      const x = p.x - pose.x, z = p.z - pose.z
      return { yaw: angle(pose.yaw - Math.atan2(-x, -z)), pitch: Math.atan2(p.y - pose.y, Math.hypot(x, z)) - pose.pitch }
    })
    // Raised anywhere near the ferry lamp, and the light takes its time to gather.
    if (phase === 'deed' && deed.ferry) return marks().length ? around(aims.at(-1)) : []
    // The opening lesson: a hand raised anywhere near is taken (fist.ts `easy`), so the first try works.
    if (phase === 'intro') for (const aim of aims) Object.assign(aim, { easy: true })
    return anywhere() ? aims.concat(WIDE) : aims
  }

  // The mouse gathers on what is listed, as the camera's palm does.
  mouseTargets(targets)
  crew.reset()
  // A new night starts an empty album; replaying a place keeps it.
  if (again || !save.place && !save.windows.some(Boolean)) photos.clear()
  enter(save.place)
  const api = {
    update, receiver, targets,
    get state() { return { place: index, id: place?.id || 'great-lamp', stop, phase: phase === 'lamp' ? 'lamp-' + ending.phase : phase, wave, hits, restarts, done, pose, choosing: choosing?.at, answers: choosing && { give: choosing.his, pass: choosing.boat }, deed, play: playing?.kind || null, playing, helped, asked: asked } },
    get save() { return save },
    dispose() {
      mouseTargets(() => [])
      for (const type of MOUSE) globalThis.removeEventListener?.(type, onMouse)
      screen.dispose()
      rings?.dispose()
      dismiss()
      ending?.dispose()
      // Both of theatre()'s lamps: one left behind is one too many for the next night's shaders.
      if (candle) stage.remove(candle, beacon)
    }
  }
  // Headless play on this machine reads the run through here.
  if (globalThis.location?.hostname === 'localhost' && /[?&]probe=1/.test(location.search)) Object.assign(globalThis, { __night: api, __crew: crew, __stage: stage })
  return api
}
