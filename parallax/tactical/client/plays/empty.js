// Night Market, stop 2: your hands are empty. What they throw at you is the only light you have: close on a
// lamp as it arrives, throw it back, and the mirror ball over the lane fills with it and fills the place.
import { BufferAttribute, BufferGeometry, Mesh, Vector3 } from 'three'
import { clearPath } from '../../shared/physics.js'
import { LINES } from '../places.js'

export const at = { place: 'relay-club', stop: 1, deed: false, choice: { give: LINES.r3, pass: LINES.r4 } }

const HANDS = /** @type {const} */ (['left', 'right'])
const FOES = /** @type {[string, number, number, number][]} */ ([['thrower', 11, 3.5, 1], ['thrower', 11.8, 1.8, 7], ['visor', 9.3, 1.8, 16], ['thrower', 11, 3.5, 24], ['thrower', 11.8, 1.8, 31]])
// The hands gather by themselves again after this long, or after three blows; the whole thing ends at LAST.
const GATHER = 55, LAST = 75
const BALL = new Vector3(15.4, 3.05, 1.3), DOTS = 230

// The club's ball and its spots, made again here from the same materials (no new shader): the art's own hang
// in the forecourt, which cannot be seen from the lane.
function mirror(ctx) {
  const stage = ctx.stage
  const ballFrom = /** @type {any} */ (stage?.getObjectByName('mirror ball')), spotsFrom = /** @type {any} */ (stage?.getObjectByName('mirror spots'))
  if (!ballFrom || !spotsFrom) return null
  const geometry = ballFrom.geometry.clone()
  const ball = new Mesh(geometry, ballFrom.material)
  ball.position.copy(BALL)
  ball.scale.setScalar(1.15)
  const n = geometry.attributes.position.count, colour = geometry.attributes.color.array
  // Its chain: a thin strip of the same stuff up into the dark.
  const chainGeometry = new BufferGeometry()
  const c = [-.015, .6, 0, .015, .6, 0, .015, 5, 0, -.015, .6, 0, .015, 5, 0, -.015, 5, 0]
  chainGeometry.setAttribute('position', new BufferAttribute(new Float32Array(c), 3))
  chainGeometry.setAttribute('uv', new BufferAttribute(new Float32Array(12), 2))
  chainGeometry.setAttribute('color', new BufferAttribute(new Float32Array(18).fill(.05), 3))
  const chain = new Mesh(chainGeometry, ballFrom.material)
  ball.add(chain)

  const sp = new Float32Array(DOTS * 12), sc = new Float32Array(DOTS * 12), su = new Float32Array(DOTS * 8), index = []
  for (let i = 0; i < DOTS; i++) {
    su.set([0, 0, .5, 0, .5, 1, 0, 1], i * 8)
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  }
  const spotGeometry = new BufferGeometry()
  spotGeometry.setIndex(index)
  spotGeometry.setAttribute('position', new BufferAttribute(sp, 3))
  spotGeometry.setAttribute('uv', new BufferAttribute(su, 2))
  spotGeometry.setAttribute('color', new BufferAttribute(sc, 3))
  const spots = new Mesh(spotGeometry, spotsFrom.material)
  spots.frustumCulled = false
  // How far the walls stand from the ball, all round, from the same boxes that stop your feet.
  const walls = Array.from({ length: 72 }, (_, i) => {
    const a = i / 72 * Math.PI * 2
    let far = .5
    while (far < 13 && clearPath(BALL.x, BALL.z, BALL.x + Math.cos(a) * (far + .35), BALL.z + Math.sin(a) * (far + .35), .02)) far += .35
    return far
  })
  const rays = Array.from({ length: DOTS }, (_, i) => {
    const y = 1 - 2 * (i + .5) / DOTS, down = y > .25 ? y * .5 : y
    return { a: i * 2.399963, y: down, r: Math.sqrt(1 - down * down), heat: (i * .6180339) % 1 }
  })
  let energy = 0, flash = 0, turn = 0, last = 0, floor = 0
  function animate(now) {
    const dt = Math.min(.1, last ? (now - last) / 1000 : .016)
    last = now
    flash *= Math.exp(-dt / .6)
    energy += (floor - energy) * Math.min(1, dt * 2)
    const lit = Math.min(1, energy + flash)
    turn += dt * (.04 + .34 * lit)
    for (let i = 0; i < DOTS; i++) {
      const ray = rays[i], a = (ray.a + turn) % (Math.PI * 2), cos = Math.cos(a), sin = Math.sin(a)
      const wall = walls[Math.floor(a / (Math.PI * 2) * 72) % 72]
      let far = ray.y < 0 ? BALL.y / -ray.y * ray.r : Infinity, ground = far <= wall
      if (!ground) far = wall
      const y = ground ? .025 : BALL.y + ray.y * far / ray.r
      const k = Math.max(lit * (.5 + .5 * Math.sin(ray.heat * 40 + now / 430) ** 2) * (1 + 1.6 * flash), ray.heat < .07 ? .16 : 0)
      if (!k || y < 0 || y > 7) { sc.fill(0, i * 12, i * 12 + 12); continue }
      const x = BALL.x + cos * far, z = BALL.z + sin * far, length = Math.hypot(far, BALL.y - y)
      const size = (.035 + .011 * Math.min(10, length)) * (1 + .35 * flash)
      // u runs round the ball, v along the surface away from it.
      const ux = -sin * size, uz = cos * size
      const vx = ground ? cos * size * 1.5 : 0, vy = ground ? 0 : size, vz = ground ? sin * size * 1.5 : 0
      sp.set([x - ux - vx, y - vy, z - uz - vz, x + ux - vx, y - vy, z + uz - vz, x + ux + vx, y + vy, z + uz + vz, x - ux + vx, y + vy, z - uz + vz], i * 12)
      const gain = k * (1.9 - Math.min(1, length * .08))
      for (let v = 0; v < 4; v++) sc.set([gain * 1.15, gain * (ray.heat > .85 ? .45 : .74), gain * (ray.heat > .93 ? .7 : .3)], i * 12 + v * 3)
    }
    spotGeometry.attributes.position.needsUpdate = spotGeometry.attributes.color.needsUpdate = true
    const cos = Math.cos(turn), sin = Math.sin(turn), p = geometry.attributes.position.array
    for (let f = 0; f * 6 < n; f++) {
      const o = f * 18, l = Math.hypot(p[o], p[o + 1], p[o + 2]) || 1
      const ny = p[o + 1] / l, side = (p[o] * sin + p[o + 2] * cos) / l, front = (p[o] * cos - p[o + 2] * sin) / l
      const wink = Math.max(0, Math.sin(f * 12.9898 + now / 190 + turn * 30)) ** 20
      const shine = wink * (.25 + 3 * lit) + flash * 2.5 * Math.max(0, front) + .5 * Math.max(0, front * .7 + ny * .6) ** 12
      const sky = .03 + .09 * Math.max(0, ny) + .03 * Math.max(0, side) + .1 * lit
      for (let v = 0; v < 6; v++) colour.set([sky + shine, sky * .65 + shine * .82, sky * 1.4 + shine * .55], o + v * 3)
    }
    geometry.attributes.color.needsUpdate = true
  }
  ball.onBeforeRender = () => animate(performance.now())
  animate(performance.now())
  stage.add(ball, spots)
  return {
    // How full it is, 0..1, and the white moment of light arriving.
    fill(amount) { floor = Math.min(1, amount); flash = 1 },
    dispose() {
      stage.remove(ball, spots)
      geometry.dispose()
      chainGeometry.dispose()
      spotGeometry.dispose()
    }
  }
}

export function create(ctx) {
  const ball = mirror(ctx)
  const where = ctx.openSpot(ctx.here, [4.5, 3.8, 3.2], .55)
  const pia = ctx.meet('Pia', where, { pose: 'cup' })
  // Dark but for the one far lamp: what you hold is what you see by.
  ctx.setLampDark(ctx.here.look)
  ctx.join(false)
  ctx.say(LINES.r1)
  const loaded = { left: false, right: false }, closing = { left: 0, right: 0 }
  let t = 0, sent = 0, full = 0, returned = 0, blows = 0, free = false, done = 0, empty = 0, blocked = 0, lob = 5, mine = 0, holding = false
  const reach = ctx.beacon?.distance ?? 9
  if (ctx.beacon) ctx.beacon.distance = 18
  const at = new Vector3()
  let flare = 0

  const flying = () => ctx.crew.lamps?.flying().length || 0
  const take = hand => { if (!loaded[hand]) { loaded[hand] = true; closing[hand] = 0 } }
  const sends = (event, h) => !ctx.camera || event.hand === h || event.hand === 'both'
  // Your light given back: a great wash from your hand, and the ball takes it and throws it round the lane.
  function send(event) {
    // With the mouse any throw sends all you hold: a right-button catch puts the lamp in a hand no button is on.
    for (const h of HANDS) if (sends(event, h)) loaded[h] = false
    ctx.flare({ ...event, tier: 'big' })
    const hit = ctx.crew.burst?.({ origin: { x: ctx.pose.x, y: ctx.pose.y, z: ctx.pose.z }, dir: ctx.aimDir(event.aim), cone: ctx.camera ? 9 : 6, range: 30, tier: 'full' })
    returned++
    full += hit ? .34 : .14
    ball?.fill(full)
    flare = 1
    ctx.windows(2)
    ctx.sound.wake?.()
    ctx.photo(4)
  }
  function finish() {
    done = .001
    ctx.join(true)
    ctx.setLampMask()
    if (returned) {
      ctx.keep('pia')
      full = Math.max(full, .8)
      ctx.earn('Window earned. You gave it back.')
      ctx.windows(7)
      ball?.fill(full)
      flare = 1
    } else ctx.say({ who: 'Iri', text: "It's gone out. We'll have to leave it dark." })
  }

  const play = {
    ghost: 'fist',
    look: { x: ctx.here.look.x, z: ctx.here.look.z, y: 2.1 },
    loaded,
    // The ball: where a caught lamp is thrown back to.
    targets: () => !done && (free || loaded.left || loaded.right) ? [BALL] : [],
    get free() { return free },
    get returned() { return returned },
    filter(event) {
      if (done || free) return false
      if (event.type === 'close') {
        for (const h of HANDS) if (event.hand === h || event.hand === 'both') closing[h] = flying()
        return false
      }
      if (event.type === 'give') return true
      if (event.type !== 'burst') return false
      const hands = event.hand === 'both' ? HANDS : [event.hand]
      // A click shorter than a frame: the lamp is gone from the air, so this hand has it.
      for (const h of hands) if (closing[h] > flying()) take(h)
      if (HANDS.some(h => loaded[h] && sends(event, h))) send(event)
      else {
        empty = 2.2
        ctx.sound.fizzle?.()
      }
      return true
    },
    hurt() {
      // Pia's own lamp, missed: it only breaks.
      if (t < mine) return true
      blows++
      return false
    },
    update(dt, { events, light, crewEvents }) {
      t += dt
      while (sent < FOES.length && t >= FOES[sent][3]) {
        const [type, x, z] = FOES[sent++]
        if (!done) ctx.spawn(type, x, z)
      }
      empty = Math.max(0, empty - dt)
      blocked = Math.max(0, blocked - dt)
      for (const e of crewEvents) {
        if (e.type === 'blocked') blocked = 3
        if (e.type !== 'catch') continue
        const close = events.find(c => c.type === 'close')
        take(close?.hand === 'left' ? 'left' : 'right')
        ctx.sound.ting?.(.6)
      }
      if (!free && !done && (t >= GATHER || blows >= 3)) free = true, loaded.left = loaded.right = false
      let held = null
      holding = light.right?.charge > 0
      for (const h of HANDS) {
        const hand = light[h]
        if (!hand) continue
        if (loaded[h]) {
          held = hand
          hand.charge = Math.max(hand.charge, 1.6)
          if (hand.open > .5) hand.open = 0
        } else if (!free && !done) hand.charge = 0
      }
      const foes = (ctx.crew.members?.() || []).filter(m => m.kind !== 'frightened' && m.state !== 'stopped' && m.state !== 'lit')
      // Nobody left throwing: Pia has a few saved.
      if (!done && !free && sent && !held && !flying() && !foes.some(m => m.kind === 'thrower') && foes.length && (lob -= dt) <= 0 && pia) {
        lob = 4
        mine = t + 1.9
        ctx.crew.lamps?.launch(new Vector3(pia.x, 1.3, pia.z), new Vector3(ctx.pose.x - Math.sin(ctx.pose.yaw) * .6, ctx.pose.y - .1, ctx.pose.z - Math.cos(ctx.pose.yaw) * .6), 1.8)
        ctx.say(LINES.r2)
      }
      flare = Math.max(0, flare - dt / 2.2)
      if (ctx.beacon) {
        // In the fist it lights the lane round you; thrown, it goes up into the ball and comes down everywhere.
        if (held && !flare) {
          const d = ctx.aimDir(held.aim)
          at.set(ctx.pose.x + d.x * 1.2, ctx.pose.y - .3, ctx.pose.z + d.z * 1.2)
        } else at.set(BALL.x + .8, BALL.y - .5, BALL.z)
        ctx.beacon.position.copy(at)
        ctx.beacon.intensity = Math.max(held ? 6 : 0, flare * 40, Math.min(1, full) * 9)
      }
      play.ghost = done || held ? null : 'fist'
      if (!done) {
        if (sent === FOES.length && !foes.length && !ctx.crew.alive()) finish()
        else if (t >= LAST) finish()
      } else done += dt
      return done > 4
    },
    goal() {
      if (done) return ''
      if (HANDS.some(h => loaded[h])) return ctx.camera ? 'Throw it back.' : loaded.right && holding ? 'Aim at them. Let go.' : 'Click on one of them.'
      if (free) return ctx.camera ? 'Make a fist. Throw.' : 'Hold, then let go.'
      if (empty) return 'Empty. Catch theirs.'
      if (blocked) return 'Don\'t block it. Catch.'
      if (!sent || !flying()) return 'Catch theirs. Throw it back.'
      return ctx.camera ? 'Close on it. Catch.' : 'Click as it arrives, hold.'
    },
    dispose() {
      ball?.dispose()
      if (ctx.beacon) {
        ctx.beacon.distance = reach
        ctx.beacon.intensity = 0
      }
    }
  }
  return play
}
