// Night Market, stop 2: your own light will not fill this lane. What they throw at you will: put your open hand on a
// lamp as it flies (or block it) and its light goes up into the mirror ball over the lane, which fills the place.
import { words } from '../hand-help.js'
import { BufferAttribute, BufferGeometry, Mesh, Vector3 } from 'three'
import { clearPath } from '../../shared/physics.js'
import { LINES } from '../places.js'

export const at = { place: 'relay-club', stop: 1, deed: false, choice: { give: LINES.r3, pass: LINES.r4 } }

// The first stands 5 m off, where you see their face; the others throw from down the lane.
const FOES = /** @type {[string, number, number, number][]} */ ([['thrower', 15.7, 1.99, 1], ['thrower', 11.8, 1.8, 7], ['visor', 9.3, 1.8, 16], ['thrower', 11, 3.5, 24], ['thrower', 11.8, 1.8, 31]])
// lamps it takes to fill the ball, and when it is over whatever you have
const FILL = 3, LAST = 75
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
  ctx.say(LINES.r1)
  let t = 0, sent = 0, returned = 0, done = 0, lob = 5, mine = 0
  const reach = ctx.beacon?.distance ?? 9
  if (ctx.beacon) ctx.beacon.distance = 18
  let flare = 0

  const flying = () => ctx.crew.lamps?.flying() || []
  // One of their lamps is yours: the ball takes its light and throws it round the lane.
  function take() {
    returned++
    ball?.fill(returned / FILL)
    flare = 1
    ctx.windows(2)
    ctx.sound.ting?.(Math.min(1, returned / FILL))
    ctx.sound.wake?.()
    ctx.photo(4)
    if (returned === FILL) finish()
  }
  function finish() {
    done = .001
    ctx.setLampMask()
    if (returned) {
      ctx.keep('pia')
      ctx.earn('You lit the lane: a window wakes.')
      ctx.windows(7)
      ball?.fill(Math.max(.8, returned / FILL))
      flare = 1
    } else ctx.say({ who: 'Iri', text: "It's gone out. We'll have to leave it dark." })
  }

  const play = {
    ghost: 'open',
    look: { x: ctx.here.look.x, z: ctx.here.look.z, y: 2.1 },
    // What to aim at: their lamps in the air.
    targets: () => done ? [] : flying().map(l => l.group.position),
    get returned() { return returned },
    filter(event) {
      if (done || event.type !== 'burst') return false
      // Somebody close is yours to see off; anyone farther is only ever throwing, and that is what you need.
      const near = (ctx.crew.members?.() || []).find(m => m.kind !== 'thrower' && m.kind !== 'frightened' && m.state !== 'stopped' && m.state !== 'lit' &&
        Math.hypot(m.x - ctx.pose.x, m.z - ctx.pose.z) < 6 && ctx.towards(m, event.aim, 12))
      const lamp = !near && ctx.crew.lamps?.catch({ x: ctx.pose.x, y: ctx.pose.y, z: ctx.pose.z }, ctx.aimDir(event.aim), 99)
      if (near) return false
      ctx.flare(event)
      if (lamp) take()
      return true
    },
    hurt() {
      // Pia's own lamp, missed: it only breaks.
      return t < mine
    },
    update(dt, { crewEvents }) {
      t += dt
      while (sent < FOES.length && t >= FOES[sent][3]) {
        const [type, x, z] = FOES[sent++]
        if (!done) ctx.spawn(type, x, z)
      }
      for (const e of crewEvents) if (!done && (e.type === 'blocked' || e.type === 'catch')) take()
      const foes = (ctx.crew.members?.() || []).filter(m => m.kind !== 'frightened' && m.state !== 'stopped' && m.state !== 'lit')
      // Nobody left throwing: Pia has a few saved.
      if (!done && sent && !flying().length && !foes.some(m => m.kind === 'thrower') && foes.length && (lob -= dt) <= 0 && pia) {
        lob = 4
        mine = t + 1.9
        ctx.crew.lamps?.launch(new Vector3(pia.x, 1.3, pia.z), new Vector3(ctx.pose.x - Math.sin(ctx.pose.yaw) * .6, ctx.pose.y - .1, ctx.pose.z - Math.cos(ctx.pose.yaw) * .6), 1.8)
        ctx.say(LINES.r2)
      }
      flare = Math.max(0, flare - dt / 2.2)
      if (ctx.beacon) {
        ctx.beacon.position.set(BALL.x + .8, BALL.y - .5, BALL.z)
        ctx.beacon.intensity = Math.max(flare * 40, Math.min(1, returned / FILL) * 9)
      }
      play.ghost = done ? null : 'open'
      if (!done) {
        if (sent === FOES.length && !foes.length && !ctx.crew.alive()) finish()
        else if (t >= LAST) finish()
      } else done += dt
      return done > 4
    },
    goal() {
      return done ? '' : words('catchLamps', ctx.camera)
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
