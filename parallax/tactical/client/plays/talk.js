// North Quay, stop 3: a light blinks far out in white fog. Say it back and it comes nearer: first quick and long
// throws, then the side his lamp is on picks the hand, then both at once. A wrong answer sends him further out;
// three calls left unanswered, or six wrong ones, and he goes past. The bow of the boat only comes if you bring it.
import { Mesh, PlaneGeometry } from 'three'
import { LINES, PLACES } from '../places.js'
import { startFinale } from '../places-art/finale.js'

export const at = { place: 'north-quay', stop: 2, deed: false }

// a call is its blinks: Q quick, L long; a small l or r in front is which lamp, and so which hand
const CALLS = [['Q', 'Q'], ['Q', 'L'], ['Q', 'Q', 'L'], ['lQ', 'rQ', 'lQ'], ['rL', 'lQ', 'lQ', 'rL']]
// this many answered brings the boat in at all; APART is half the width between his two lamps, in metres at 30 m
const ENOUGH = 3, APART = 3.4
// how long the far light stays lit, the dark between, and the quiet after a call before it is said again
const ON = { Q: .3, L: 1.3 }, GAP = .45, QUIET = 3.6
// each call gives up after this long, and the whole thing by HARD (the director's backstop is 80)
const CALL_MOST = 15, HARD = 66, WRONG_MOST = 6, SILENT_MOST = 3
// metres out, before the first answer and after each: her own line from the stop (places-art/north-quay.js)
const FAR = [44, 34, 26], ALONGSIDE = 12, SHORT = 27
const out = d => ({ x: 4 - .16 * d, z: -28 - .987 * d })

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
  // Two lamps, his left and his right: until a call names a side they burn together as one.
  const lights = !glint ? [] : [[5.5, .5, -1], [1.1, 1, -1], [5.5, .5, 1], [1.1, 1, 1]].map(([size, strength, side]) => {
    const mesh = new Mesh(new PlaneGeometry(size, size), glint.material.clone())
    mesh.onBeforeRender = (_r, _s, camera) => { mesh.quaternion.copy(camera.quaternion); mesh.updateMatrixWorld() }
    mesh.userData.skipDeckReflection = true
    mesh.material.opacity = 0
    ctx.stage.add(mesh)
    return { mesh, strength, side }
  })
  for (const m of echoes) m.visible = false
  come(60)

  let t = 0, call = 0, since = -1.6, clock = 0, thrown = '', last = 0, answered = 0
  let dist = FAR[0], bright = 0, flicker = 0, dim = 0, wasOn = false, over = -1, woke = false, said = 0
  let taughtQuick = false, taughtLong = false, missed = 0, silent = 0, away = 0, lit = '', quiet = 0

  const blink = (s, pattern) => {
    let from = 0
    let at = s % (length(pattern) + QUIET)
    for (const k of pattern) {
      if (at >= from && at < from + ON[k.at(-1)]) return k
      from += ON[k.at(-1)] + GAP
    }
    return ''
  }
  const length = pattern => pattern.reduce((n, k) => n + ON[k.at(-1)] + GAP, 0)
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

  function answer(e) {
    ctx.flare(e)
    if (over >= 0) return
    const long = e.hand === 'both' || (ctx.camera ? e.charge >= .95 : e.tier !== 'spark')
    if (long) taughtLong = true
    else taughtQuick = true
    const want = CALLS[call], step = want[thrown.length]
    const side = step.length > 1 ? step[0] : ''
    // The camera sometimes puts a throw to the wrong hand or misjudges a hold: after two misses it forgives that.
    const fair = !side || e.hand === (side === 'l' ? 'left' : 'right') || ctx.camera && quiet >= 2
    const right = fair && (step.at(-1) === (long ? 'L' : 'Q') || ctx.camera && quiet >= 3)
    last = t
    flicker = .18
    clock = 0
    silent = 0
    if (!right) {
      // Seen: the lamp gutters and falls back out into the white.
      missed++
      quiet++
      away += 6
      thrown = ''
      dim = 1.2
      since = -1.3
      ctx.sound?.ting?.(0)
      ctx.sound?.fizzle?.()
      if (missed >= WRONG_MOST) finish()
    } else {
      thrown += 'x'
      if (thrown.length >= want.length) quiet = 0, next(true)
    }
  }

  const api = {
    restful: false,
    /** For the headless player: the throw wanted now ('Q', 'lL'...) or null, and whether he has shown the call. */
    get next() { return over < 0 && call < CALLS.length ? CALLS[call][thrown.length] : null },
    get shown() { return over < 0 && since >= length(CALLS[call] || []) },
    get missed() { return missed },
    get answered() { return answered },
    get dist() { return dist },
    get bright() { return bright },
    // the faint hand: the first time each length is asked, and again whenever ten seconds go by with nothing
    get ghost() {
      if (over >= 0) return null
      if (clock > 10) return 'fist'
      return api.next?.endsWith('L') ? taughtLong ? null : 'fist' : taughtQuick ? null : 'fist'
    },
    look: { ...out(FAR[0]), y: 4.2 },
    // A resting hand is a quick one: it fires only once he has said his piece and a quick one is wanted.
    receiver: () => !(api.shown && api.next?.endsWith('Q')),
    // His lamp: every answer is a throw at it, the long ones too.
    targets() {
      const want = api.next
      if (!want) return []
      const spot = out(dist), gap = (want.length > 1 ? want[0] === 'l' ? -1 : 1 : 0) * APART * dist / 30
      return [{ x: spot.x + gap * .987, y: 4.3, z: spot.z - gap * .16 }]
    },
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
        if (on && !wasOn) ctx.sound?.ting?.(on.endsWith('Q') ? 1 : .1)
        wasOn = !!on
        lit = on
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
            // She steps out at your side to watch him in: never between you and the boat.
            ctx.meet('Sena', { x: 7.4, z: -32.6 })
            ring()
            ctx.sound?.wake?.()
            ctx.setLampMask()
            startFinale('north-quay', ctx.sound)
            ctx.windows(6)
            ctx.earn('Window earned. You answered him.')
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
      const sided = over < 0 && call < CALLS.length && CALLS[call][0].length > 1
      const gap = sided ? APART * dist / 30 : 0
      for (const { mesh, strength, side } of lights) {
        // his lamps stand across the line you look along
        mesh.position.set(spot.x + side * gap * .987, 4.3 + Math.sin(t * 1.1 + side) * .25 * (sided ? 1 : 0), spot.z - side * gap * .16)
        const on = !sided || !lit || lit[0] === (side < 0 ? 'l' : 'r')
        mesh.material.opacity = (on ? bright : .09) * strength * (sided || side < 0 ? 1 : .4)
        mesh.updateMatrixWorld()
      }
      return false
    },
    goal() {
      if (over >= 0) return ''
      if (ctx.camera) return ['Quick throw. Quick throw.', 'Quick, then hold long.', 'Two quick, one long.', 'Same hand as his lamp.', 'Same side, same length.'][call]
      return ['Click. Click.', 'Click, then hold long.', 'Two clicks, one long.', 'Left: Space. Right: click.', 'Same side, same length.'][call]
    },
    dispose() {
      for (const { mesh } of lights) {
        mesh.removeFromParent()
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      for (const m of echoes) m.visible = true
      come(null)
    }
  }
  return api
}
