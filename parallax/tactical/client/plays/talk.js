// North Quay, stop 3: a man's two lamps blink far out in white fog. Say it back with your open hand, on the lamp that
// blinked and in the same order, and he comes nearer. A wrong lamp sends him further out; three calls left
// unanswered, or six wrong ones, and he goes past. The bow of the boat only comes if you bring it.
import { words } from '../hand-help.js'
import { DataTexture, LinearFilter, Mesh, NormalBlending, PlaneGeometry } from 'three'
import { LINES, PLACES } from '../places.js'

export const at = { place: 'north-quay', stop: 2, deed: false }

// a call is its blinks, each one lamp: the left or the right
const CALLS = [['l'], ['r'], ['l', 'r'], ['r', 'l', 'l'], ['r', 'l', 'r', 'l']]
// One held palm is a run of shots: GAP between two that count, and a hand still on the last lamp is forgiven for MOVE.
const GAP = .5, MOVE = 1.6
// this many answered brings the boat in at all; APART is half the width between his two lamps, in metres at 30 m
const ENOUGH = 3, APART = 3.4
// how long the far light stays lit, the dark between, and the quiet after a call before it is said again
const ON = .6, DARK = .45, QUIET = 2.4
// each call gives up after this long, and the whole thing by HARD (the director's backstop is 80)
const CALL_MOST = 15, HARD = 66, WRONG_MOST = 6, SILENT_MOST = 3
// metres out, before the first answer and after each: her own line from the stop (places-art/north-quay.js)
const FAR = [44, 34, 26], ALONGSIDE = 12, SHORT = 27
const out = d => ({ x: 4 - .16 * d, z: -28 - .987 * d })

// A round spot: whole out to `core` of the way to its rim, soft from there. (The same shader as the soft one.)
function disc(core) {
  const n = 64, data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const d = Math.hypot((i % n + .5) / n - .5, (Math.floor(i / n) + .5) / n - .5) * 2
    const k = Math.max(0, Math.min(1, (1 - d) / (1 - core)))
    data.set([255, 255, 255, 255 * k * k * (3 - 2 * k)], i * 4)
  }
  const map = new DataTexture(data, n, n)
  map.magFilter = LinearFilter
  map.needsUpdate = true
  return map
}

export function create(ctx) {
  // The art's boat, and its glint: this light is a copy of it, so no new shader is made.
  /** @type {any} */
  let boat = null
  /** @type {any} */
  let glint = null
  const echoes = []
  ctx.stage?.traverse?.(o => { if (o.userData?.boat) boat = o })
  for (const o of boat?.children || []) {
    const m = /** @type {any} */ (o)
    const wide = m.isMesh && m.material?.fog === false && m.geometry.parameters?.width
    if (wide === .5) glint = m
    // the art's own answering light would blink across ours
    if (wide === .5 || wide === 3.4) echoes.push(m)
  }
  const come = d => boat?.userData.boat(d)
  // Two lamps, his left and his right: until a call names a side they burn together as one. Each is an amber bloom
  // and a hard bright heart, drawn over the fog and the pier's thin steel: nothing may hide the lamp that asks.
  const flat = (size, side, map, order) => {
    const mesh = new Mesh(new PlaneGeometry(...size), glint.material.clone())
    mesh.onBeforeRender = (_r, _s, camera) => { mesh.quaternion.copy(camera.quaternion); mesh.updateMatrixWorld() }
    mesh.userData.skipDeckReflection = true
    mesh.renderOrder = order
    mesh.material.map = map
    mesh.material.opacity = 0
    ctx.stage.add(mesh)
    return { mesh, side }
  }
  const lights = !glint ? [] : [-1, 1].flatMap(side => [
    Object.assign(flat([7, 7], side, disc(0), 6), { strength: .85, unlit: .012, tint: [2.6, .9, .12] }),
    Object.assign(flat([1.7, 1.7], side, disc(.6), 7), { strength: 1, unlit: .018, tint: [12, 6.5, 1.7] })])
  for (const { mesh, tint } of lights) {
    mesh.material.color.setRGB(...tint)
    mesh.material.depthTest = false
  }
  lights.forEach((l, i) => { if (i % 2) l.mesh.material.blending = NormalBlending })
  // While he calls, the white past the parapet goes down to dusk, so his lamp is the brightest thing in it.
  const veil = !glint ? null : flat([80, 46], 0, disc(.45), 5).mesh
  if (veil) {
    veil.material.blending = NormalBlending
    veil.material.color.setRGB(.012, .03, .04)
    veil.position.set(out(17).x, 3, out(17).z)
    veil.updateMatrixWorld()
  }
  for (const m of echoes) m.visible = false
  come(60)

  let t = 0, call = 0, since = -1.6, clock = 0, thrown = '', last = 0, answered = 0
  let dist = FAR[0], bright = 0, flicker = 0, dim = 0, wasOn = false, over = -1, woke = false, said = 0
  let missed = 0, silent = 0, away = 0, lit = '', asking = 'l', counted = -9, was = ''

  const blink = (s, pattern) => {
    let from = 0
    let at = s % (length(pattern) + QUIET)
    for (const k of pattern) {
      if (at >= from && at < from + ON) return k
      from += ON + DARK
    }
    return ''
  }
  const length = pattern => pattern.length * (ON + DARK)
  const ring = () => ctx.sound?.bell?.()

  function next(right) {
    if (right) {
      answered++
      silent = 0
      away = 0
      ring()
      ctx.sound?.ting?.(answered / CALLS.length)
      if (answered === 1) ctx.say(LINES.b2)
      if (answered === ENOUGH) ctx.say(LINES.b3)
      call++
    } else {
      // Nothing from you: he is further off, and the same call comes again.
      silent++
      away += 7
      dim = 1.2
    }
    thrown = ''
    since = right ? -1.4 : -.6
    clock = 0
    if (call >= CALLS.length || silent >= SILENT_MOST) finish()
  }
  function finish() {
    over = 0
    thrown = ''
  }

  // Where his left or right lamp stands (they are one light wide apart, across the line you look along).
  const lampAt = side => {
    const spot = out(dist), gap = (side === 'l' ? -1 : 1) * APART * dist / 30
    return { x: spot.x + gap * .987, y: 4.3, z: spot.z - gap * .16 }
  }
  // The lamp the shot is nearer to, or '' when it is nowhere near either.
  const pick = aim => {
    for (let within = 3; within <= 15; within += 3) for (const side of ['l', 'r']) if (ctx.towards(lampAt(side), aim, within)) return side
    return ''
  }

  function answer(e) {
    ctx.flare(e)
    // (nothing counts while the last answer is still being taken in)
    const side = pick(e.aim)
    if (over >= 0 || since < 0 || !side || t - counted < GAP) return
    const want = CALLS[call][thrown.length]
    if (side !== want && side === was && t - counted < MOVE) return
    counted = last = t
    was = side
    flicker = .18
    clock = 0
    silent = 0
    if (side !== want) {
      // Seen: the lamp gutters and falls back out into the white.
      missed++
      away += 6
      thrown = ''
      dim = 1.2
      since = -1.3
      ctx.sound?.ting?.(0)
      ctx.sound?.fizzle?.()
      if (missed >= WRONG_MOST) finish()
    } else {
      thrown += 'x'
      if (thrown.length >= CALLS[call].length) next(true)
    }
  }

  const api = {
    restful: false,
    /** For the headless player: the lamp wanted now ('l' or 'r') or null, where it is, and whether he has shown the call. */
    get next() { return over < 0 && call < CALLS.length ? CALLS[call][thrown.length] : null },
    get spot() { return api.next ? lampAt(api.next) : null },
    get shown() { return over < 0 && since >= length(CALLS[call] || []) },
    get missed() { return missed },
    get answered() { return answered },
    get dist() { return dist },
    get bright() { return bright },
    // the faint hand: until the first answer, and again whenever ten seconds go by with nothing
    get ghost() { return over < 0 && (!answered || clock > 10) ? 'open' : null },
    look: { ...out(FAR[0]), y: 4.2 },
    // A resting hand fires only once he has said his piece.
    receiver: () => !api.shown,
    // His lamp: every answer is light sent at it. The arrow rides on the first: the one that blinked last.
    targets: () => api.next ? [asking, asking === 'l' ? 'r' : 'l'].map(side => { const p = lampAt(side); p.y += 1.1; return p }) : [],
    filter(e) {
      if (e.type === 'burst') answer(e)
      return e.type === 'burst'
    },
    update(dt) {
      t += dt
      if (!said && t > .7) said = 1, ctx.say(LINES.b1)
      flicker = Math.max(0, flicker - dt)
      dim = Math.max(0, dim - dt)
      let want
      if (over < 0) {
        since += dt
        clock += dt
        if (thrown && t - last > 5) thrown = '', since = 0
        // the light says its piece; while you are answering it only waits
        const on = since >= 0 && !thrown ? blink(since, CALLS[call]) : ''
        if (on && !wasOn) ctx.sound?.ting?.(on === 'r' ? 1 : .1)
        wasOn = !!on
        lit = on
        if (on) asking = on
        want = dim ? .04 : on || flicker ? 1 : .09
        dist += (FAR[Math.min(2, answered)] + away - dist) * Math.min(1, dt * 2)
        if (clock > CALL_MOST) next(false)
        if (over < 0 && t > HARD) finish()
      } else {
        over += dt
        lit = ''
        if (answered < ENOUGH) {
          // Nobody answered him: the light goes away along the coast, and that is all.
          dist += dt * 4
          want = Math.max(0, .6 - over * .2)
          if (over > 1 && !woke) woke = true, ctx.say({ who: 'Iri', text: "He's gone past. He couldn't find us." })
          if (over > 4) return true
        } else {
          const near = answered === CALLS.length ? ALONGSIDE : SHORT
          const k = Math.min(1, over / 5.5), d = near + (54 - near) * (1 - k) ** 2
          come(d)
          dist += (d - dist) * Math.min(1, dt * 3)
          // our light goes out as her own lamp comes through
          want = Math.max(0, 1 - over / 1.6)
          Object.assign(api.look, out(d), { y: answered === CALLS.length ? 5 : 4.2 })
          if (over < dt * 1.5) ring()
          if (over > 3.6 && !woke) {
            woke = true
            // (Sena says she will come down: campaign.js has her there when the place ends, after the tarp.)
            ring()
            ctx.sound?.wake?.()
            ctx.setLampMask()
            ctx.windows(6)
            ctx.earn('You answered him: a window wakes.')
            ctx.say(PLACES.find(p => p.id === 'north-quay').deed.answer)
            if (answered === CALLS.length) ctx.keep('sena')
            ctx.photo(3.5)
          }
          if (over > 6.6 && said < 2 && answered === CALLS.length) said = 2, ctx.say(LINES.b4)
          if (over > 9.5) return true
        }
      }
      if (over < 0) Object.assign(api.look, out(dist), { y: 4.2 })
      bright += (want - bright) * Math.min(1, dt * 18)
      const spot = out(dist)
      const sided = over < 0 && call < CALLS.length
      const gap = sided ? APART * dist / 30 : 0
      if (veil) veil.material.opacity = .6 * Math.min(1, t / 1.5) * (over < 0 ? 1 : Math.max(0, 1 - over / 2))
      for (const { mesh, strength, unlit, side } of lights) {
        // his lamps stand across the line you look along
        mesh.position.set(spot.x + side * gap * .987, 4.3 + Math.sin(t * 1.1 + side) * .25 * (sided ? 1 : 0), spot.z - side * gap * .16)
        const on = !sided || !lit || lit === (side < 0 ? 'l' : 'r')
        // bright runs .09..1: below that the lamp is out but for a dull ember that says where it is
        const k = on ? Math.max(0, (bright - .09) / .91) : 0, there = Math.min(1, bright / .09)
        mesh.material.opacity = (k + unlit * there * (1 - k)) * strength * (sided || side < 0 ? 1 : 0)
        mesh.updateMatrixWorld()
      }
      return false
    },
    goal() {
      if (over >= 0) return ''
      return words('answer', ctx.camera)
    },
    dispose() {
      for (const mesh of [...lights.map(l => l.mesh), ...veil ? [veil] : []]) {
        mesh.removeFromParent()
        mesh.geometry.dispose()
        mesh.material.map.dispose()
        mesh.material.dispose()
      }
      for (const m of echoes) m.visible = true
      come(null)
    }
  }
  return api
}
