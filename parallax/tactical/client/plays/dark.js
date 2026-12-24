// Needle Lane, stop 2: the lamps go out. A closed fist is a torch: cloth, people and colour exist only where
// it shines, and one of the shapes in it is a child. Men come on fast unseen and creep while you hold them in
// the light; opening the fist throws. The child is warmed by opening slowly; light thrown at her passes by.
import { LINES } from '../places.js'
import { setLampMask } from '../blackout-light.js'

export const at = { place: 'needle-lane', stop: 1 }

const MEN = [[-10, -14, .6], [-12.7, -11.5, 5]], CHILD = [-11, -12.4], SECOND = [-12.7, -11.5]
const angle = a => Math.atan2(Math.sin(a), Math.cos(a))

export function create(ctx) {
  const { crew, pose, beacon, sound, camera } = ctx
  // How far a hand's aim is from a person, left to right, in degrees.
  const off = (m, aim) => Math.abs(angle(pose.yaw - Math.atan2(pose.x - m.x, pose.z - m.z) - aim.yaw)) * 180 / Math.PI
  const find = id => crew.members().find(m => m.id === id)
  const up = m => m && m.state !== 'stopped' && m.state !== 'lit'
  const cry = (name, m) => sound.crew?.([{ type: 'sound', name, kind: m.look, id: m.id, x: m.x, z: m.z }])
  const tone = beacon?.color.clone()
  ctx.setLampDark(ctx.here.look)

  let t = 0, round = 1, since = 0, men = [], child = null, secondAt = 0, found = false, warned = -9
  let torch = null, torched = 0, everTorched = false, seenFirst = false, told2 = false, manDown = 0, leaving = 0, warmed = 0, sob = 0
  const queue = [...MEN]
  const bring = (x, z) => men.push(ctx.spawn('stripped', x, z))

  const api = {
    ghost: /** @type {string | undefined} */ ('fist'),
    // What the headless player needs: who is up, and whether the child is waiting.
    get men() { return men.map(find).filter(up) },
    get child() { const c = child && find(child); return up(c) && !leaving ? c : null },
    receiver(aim) {
      const c = api.child
      if (!c || off(c, aim) > 13 || api.men.some(m => off(m, aim) < off(c, aim))) return undefined
      return true
    },
    update(dt, { events, light, crewEvents }) {
      t += dt
      since += dt
      if (t > .4 && t - dt <= .4) ctx.say(LINES.n1)
      if (round === 1) while (queue.length && t >= queue[0][2]) bring(...queue.shift().slice(0, 2))
      else if (secondAt && since >= secondAt) { bring(...SECOND); secondAt = 0 }

      // The torch: a closed fist, either hand.
      const held = ['right', 'left'].map(h => light[h]).find(h => h?.charge > 0)
      const c = api.child
      let onChild
      if (held) {
        everTorched = true
        torched += dt
        const aim = held.aim, everyone = [...api.men, c].filter(Boolean)
        const near = everyone.filter(m => off(m, aim) < 15).sort((a, b) => off(a, aim) - off(b, aim))[0]
        const dir = ctx.aimDir(aim)
        const far = near ? Math.max(1.5, Math.hypot(near.x - pose.x, near.z - pose.z) - 1.1) : 4.5
        const want = { x: pose.x + dir.x * far, y: Math.max(.5, pose.y + dir.y * far + (near ? .3 : 0)), z: pose.z + dir.z * far }
        torch = torch || want
        const k = Math.min(1, dt * 14)
        for (const axis of ['x', 'y', 'z']) torch[axis] += (want[axis] - torch[axis]) * k
        onChild = !!c && near === c
      } else {
        torched = 0
        onChild = false
      }
      if (onChild && !found) { found = true; ctx.say(LINES.n3); cry('cry', c) }

      if (beacon) {
        const flicker = 1 + .06 * Math.sin(t * 23) * Math.sin(t * 7)
        let power = 0
        if (held) {
          beacon.color.set(0xffb468)
          power = Math.min(1, torched * 5) * 34 * flicker
          beacon.position.set(torch.x, torch.y, torch.z)
        } else if (warmed) {
          const k = find(child)
          if (k) beacon.position.set(k.x + .4, 1.3, k.z + .7)
          power = 9 * flicker
        } else if (!everTorched && t > 6 || since > 14 && torched === 0 && t % 4 < .7) {
          // Nobody has made a fist: one breath of light where somebody stands, so there is something to look for.
          const m = api.men[0] || c
          if (m) { beacon.position.set(m.x + .3, 2, m.z + .8); power = 4 * Math.abs(Math.sin(t * 4.5)) }
        }
        beacon.intensity = power
      }

      // They come on fast in the dark, and creep while your light is on them.
      for (const m of api.men) {
        const lit = held && off(m, held.aim) < 13
        if (lit) { seenFirst = true; m.jolt = Math.max(m.jolt, .05) }
        if (Math.hypot(m.x - pose.x, m.z - pose.z) > 3.6) crew.lure(m.id, pose.x, pose.z, lit ? .25 : round === 1 ? 1 : .7)
      }
      // She cannot be seen: you can hear her.
      if (c && !found && (sob -= dt) <= 0) { sob = 3.2; cry('cry', c) }

      for (const e of crewEvents) {
        if (e.type === 'stopped' && seenFirst && !told2) { told2 = true; ctx.say(LINES.n2) }
        if (e.type === 'lit' && e.id === child && !warmed) {
          warmed = since
          ctx.say(LINES.n4)
          ctx.keep('toma')
          sound.ting?.(.6)
          sound.wake?.()
        }
      }
      // Thrown light near her goes past her; she cries, and Iri says why.
      for (const e of events) {
        if (e.type === 'burst' && c && off(c, e.aim) < 12 && t - warned > 6) {
          warned = t
          if (!found) { found = true; ctx.say(LINES.n3) }
          cry('cry', c)
        }
      }

      if (round === 1) {
        if (!queue.length && (!api.men.length || since > 28)) {
          round = 2
          since = 0
          child = ctx.spawn('frightened', ...CHILD, { look: 'child', untouchable: true })
          secondAt = 3
        }
      } else if (!warmed && !leaving) {
        if (!secondAt && !api.men.length) manDown += dt
        // Twenty seconds with the man down and no warmth: she runs home.
        if (manDown > 20 || since > 42) { leaving = since; ctx.say(LINES.n5) }
      }
      if (leaving) {
        const k = find(child)
        if (k) {
          crew.lure(k.id, -16, -12.4, 1.3)
          if (since - leaving > 3.5) k.body.group.visible = false
        }
      }
      // The street comes back.
      if (warmed && since - warmed > 2.5 && since - warmed - dt <= 2.5) { setLampMask(ctx.place); ctx.windows(3) }

      const show = !everTorched ? 'fist' : api.child && found && !warmed ? 'give' : since > 12 && torched === 0 && !warmed ? 'fist' : undefined
      api.ghost = show
      const over = warmed && since - warmed > 6 || leaving && since - leaving > 4.5 || t > 75
      if (over) api.dispose()
      return !!over
    },
    goal() {
      if (warmed || leaving) return ''
      if (api.child && found) return camera ? 'Open slowly. Warm her.' : 'Press E. Warm her.'
      return camera ? 'Make a fist. Look.' : 'Hold the button. Look.'
    },
    dispose() {
      if (beacon) { beacon.intensity = 0; beacon.color.copy(tone) }
      setLampMask(ctx.place)
    }
  }
  return api
}
