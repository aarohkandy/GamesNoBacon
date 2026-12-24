// North Quay, stop 3: a light blinks far out in white fog. Say it back with quick and long throws and it comes
// nearer; the third time the bow of the boat stands over you. Nothing is lost by getting it wrong.
import { Mesh, PlaneGeometry } from 'three'
import { LINES, PLACES } from '../places.js'

export const at = { place: 'north-quay', stop: 2, deed: false }

const CALLS = ['QQ', 'QL', 'QQL']
// how long the far light stays lit, the dark between, and the quiet after a call before it is said again
const ON = { Q: .22, L: 1.3 }, GAP = .45, QUIET = 3.6
// each call gives up after this long, and the whole thing by HARD (the director's backstop is 80)
const CALL_MOST = 22, HARD = 69
// metres out, before the first answer and after each: her own line from the stop (places-art/north-quay.js)
const FAR = [44, 34, 26], ALONGSIDE = 13, SHORT = 27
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
  const lights = !glint ? [] : [[5.5, .5], [1.1, 1]].map(([size, strength]) => {
    const mesh = new Mesh(new PlaneGeometry(size, size), glint.material.clone())
    mesh.onBeforeRender = (_r, _s, camera) => { mesh.quaternion.copy(camera.quaternion); mesh.updateMatrixWorld() }
    mesh.userData.skipDeckReflection = true
    mesh.material.opacity = 0
    ctx.stage.add(mesh)
    return { mesh, strength }
  })
  for (const m of echoes) m.visible = false
  come(60)

  let t = 0, call = 0, since = -1.6, clock = 0, thrown = '', last = 0, wrong = 0, answered = 0
  let dist = FAR[0], bright = 0, flicker = 0, dim = 0, wasOn = false, over = -1, woke = false, said = 0
  let taughtQuick = false, taughtLong = false

  const blink = (s, pattern) => {
    let from = 0
    const length = [...pattern].reduce((n, k) => n + ON[k] + GAP, QUIET)
    let at = s % length
    for (const k of pattern) {
      if (at >= from && at < from + ON[k]) return k
      from += ON[k] + GAP
    }
    return ''
  }
  const ring = () => ctx.sound?.bell?.()

  function next(right) {
    if (right) {
      answered++
      ring()
      ctx.sound?.ting?.(answered / 2)
      if (answered < 3) ctx.say(answered === 1 ? LINES.b2 : LINES.b3)
    }
    call++
    thrown = ''
    wrong = 0
    since = right ? -1.8 : -.6
    clock = 0
    if (call >= CALLS.length) finish()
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
    const want = CALLS[call]
    thrown += long ? 'L' : 'Q'
    last = t
    flicker = .18
    // After two goes that did not match, the right number of throws is enough.
    if (wrong < 2 && !want.startsWith(thrown)) {
      wrong++
      thrown = ''
      dim = .9
      since = -1.1
      ctx.sound?.ting?.(0)
    } else if (thrown.length >= want.length) next(true)
  }

  const api = {
    restful: false,
    /** For the headless player: the throw that is wanted now, 'Q', 'L' or null. */
    get next() { return over < 0 && call < CALLS.length ? CALLS[call][thrown.length] : null },
    get answered() { return answered },
    get dist() { return dist },
    get bright() { return bright },
    get ghost() {
      if (over >= 0) return null
      return api.next === 'L' ? taughtLong ? null : 'fist' : taughtQuick ? null : 'fist'
    },
    look: { ...out(FAR[0]), y: 4.2 },
    receiver: () => false,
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
        if (thrown && t - last > 4) thrown = '', since = 0
        // the light says its piece; while you are answering it only waits
        const on = since >= 0 && !thrown ? blink(since, CALLS[call]) : ''
        if (on && !wasOn) ctx.sound?.ting?.(on === 'Q' ? 1 : .1)
        wasOn = !!on
        want = dim ? .04 : on || flicker ? 1 : .09
        dist += (FAR[Math.min(2, answered)] - dist) * Math.min(1, dt * 2)
        if (clock > CALL_MOST) next(false)
        if (over < 0 && t > HARD) finish()
      } else {
        over += dt
        if (!answered) {
          // Nobody answered him: the light goes away along the coast, and that is all.
          dist += dt * 4
          want = Math.max(0, .6 - over * .2)
          if (over > 1 && !woke) woke = true, ctx.say({ who: 'Iri', text: "He's gone past. He couldn't find us." })
          if (over > 4) return true
        } else {
          const near = answered === 3 ? ALONGSIDE : SHORT
          const k = Math.min(1, over / 5.5), d = near + (54 - near) * (1 - k) ** 2
          come(d)
          dist += (d - dist) * Math.min(1, dt * 3)
          // our light goes out as her own lamp comes through
          want = Math.max(0, 1 - over / 1.6)
          Object.assign(api.look, out(d), { y: answered === 3 ? 5 : 4.2 })
          if (over < dt * 1.5) ring()
          if (over > 3.6 && !woke) {
            woke = true
            // She steps out at your side to watch him in: never between you and the boat.
            ctx.meet('Sena', { x: 7.4, z: -32.6 })
            ring()
            ctx.sound?.wake?.()
            ctx.setLampMask()
            ctx.windows(6)
            ctx.earn('Window earned. You answered him.')
            ctx.say(PLACES.find(p => p.id === 'north-quay').deed.answer)
            if (answered === 3) ctx.keep('sena')
            ctx.photo(3.5)
          }
          if (over > 6.6 && said < 2 && answered === 3) said = 2, ctx.say(LINES.b4)
          if (over > 9.5) return true
        }
      }
      if (over < 0) Object.assign(api.look, out(dist), { y: 4.2 })
      bright += (want - bright) * Math.min(1, dt * 18)
      const spot = out(dist)
      for (const { mesh, strength } of lights) {
        mesh.position.set(spot.x, 4.3 + Math.sin(t * 1.1) * .25, spot.z)
        mesh.material.opacity = bright * strength
        mesh.updateMatrixWorld()
      }
      return false
    },
    goal() {
      if (over >= 0) return ''
      if (ctx.camera) return ['Quick throw. Quick throw.', 'Quick, then hold long.', 'Two quick, one long.'][call]
      return ['Click. Click.', 'Click, then hold long.', 'Two clicks, one long.'][call]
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
