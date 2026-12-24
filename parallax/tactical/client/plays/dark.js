// Needle Lane, stop 2: the lamps go out. Your open hand is the torch: cloth, people and colour exist only where
// it points, and one of the shapes in it is a child. Men come on fast unseen and creep while you hold them in
// the light; light sent at them stops them. First one at a time, then two from two sides, then the child: three
// shots of light warm her, while more of them come. Five blows and they have what they came for: she runs, and
// the street stays dark.
import { words } from '../hand-help.js'
import { LINES } from '../places.js'
import { setLampMask } from '../blackout-light.js'
import { SHEETS } from '../places-art/needle-lane.js'

// (the wet sheets, plays/sheets.js, stand here while they are on)
export const at = SHEETS ? [] : { place: 'needle-lane', stop: 1 }

const A = [-10, -14], B = [-12.7, -11.5], C = [-11.8, -13.8], CHILD = [-11, -12.4]
// each wave comes a moment after the one before is down
const ROUNDS = /** @type {number[][][][]} */ ([[[A], [B], [C]], [[A, B], [C, B], [A, B]]])
// shots of light it takes to warm her, and the least time between two that count
const WARM = 3, BLOWS = 5, GAP = 1
// metres a second a man comes on unseen: one at a time, then two from two sides. In your light he creeps.
const UNSEEN = [1.3, 1.2], SEEN = .25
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

  let t = 0, round = 1, since = 0, men = [], child = null, found = false
  let torch = null, torched = 0, seenFirst = false, told2 = false, leaving = 0, warmed = 0, sob = 0, last = -9
  let wave = 0, clear = 0, warmth = 0, blows = 0, gone = false, send = 0
  const bring = (/** @type {number[]} */ [x, z]) => men.push(ctx.spawn('stripped', x, z))

  const api = {
    ghost: /** @type {string | undefined} */ ('open'),
    // What the headless player needs: who is up, and whether the child is waiting.
    get men() { return men.map(find).filter(up) },
    get child() { const c = child && find(child); return up(c) && !leaving ? c : null },
    get warmth() { return warmth },
    get blows() { return blows },
    // The camera's palm shoots what is listed, and gives instead wherever receiver() allows it.
    receiver: () => false,
    targets: () => api.child ? [{ x: api.child.x, y: .7, z: api.child.z }] : [],
    // Light sent at her warms her by a third; it never reaches the crew, to whom light thrown at her is a fright.
    filter(e) {
      if (e.type !== 'burst') return false
      const c = api.child
      if (!c || off(c, e.aim) > 13 || api.men.some(m => off(m, e.aim) < off(c, e.aim))) return false
      ctx.flare(e)
      if (!found) {
        found = true
        ctx.say(LINES.n3)
        cry('cry', c)
      } else if (warmth < WARM && t - last >= GAP) {
        last = t
        warmth++
        ctx.sound?.ting?.(warmth / WARM)
        if (warmth === 1) send = since + 1.2
        if (warmth === WARM) {
          const dx = c.x - pose.x, dy = 1 - pose.y, dz = c.z - pose.z, d = Math.hypot(dx, dy, dz) || 1
          crew.give?.({ origin: { x: pose.x, y: pose.y, z: pose.z }, dir: { x: dx / d, y: dy / d, z: dz / d } }, 1)
        }
      }
      return true
    },
    // His blow is the campaign's to answer; five of them and the night has gone against you here.
    hurt() {
      blows++
      return false
    },
    update(dt, { light, crewEvents }) {
      t += dt
      since += dt
      if (t > .4 && t - dt <= .4) ctx.say(LINES.n1)
      // The next of them, when the last are down.
      if (round < 3 && !gone) {
        clear = api.men.length ? 0 : clear + dt
        if (wave < ROUNDS[round - 1].length && (wave === 0 ? since >= .6 : clear >= 1.2)) {
          ROUNDS[round - 1][wave++].forEach(bring)
          clear = 0
        }
      } else if (send && since >= send && !gone && !leaving) {
        send = 0
        bring(warmth === 1 ? B : A)
      }

      // The torch: wherever your open hand points.
      const held = ['right', 'left'].map(h => light[h]).find(h => h?.present)
      const c = api.child
      let onChild
      if (held) {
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
        // Warmed, the light is hers.
        const k = warmed && find(child)
        if (k) {
          beacon.position.set(k.x + .4, 1.3, k.z + .7)
          power = 9 * flicker
        } else if (held) {
          beacon.color.set(0xffb468)
          power = Math.min(1, torched * 5) * (34 + warmth * 3) * flicker
          beacon.position.set(torch.x, torch.y, torch.z)
        } else if (t > 6) {
          // Your hand is out of sight: one breath of light where somebody stands.
          const m = api.men[0] || c
          if (m) { beacon.position.set(m.x + .3, 2, m.z + .8); power = 4 * Math.abs(Math.sin(t * 4.5)) }
        }
        beacon.intensity = power
      }

      // They come on fast in the dark, and creep while your light is on them.
      for (const m of api.men) {
        const lit = held && off(m, held.aim) < 13
        if (lit) { seenFirst = true; m.jolt = Math.max(m.jolt, .05) }
        if (Math.hypot(m.x - pose.x, m.z - pose.z) > 3.6) crew.lure(m.id, pose.x, pose.z, (lit ? SEEN : UNSEEN[round === 1 ? 0 : 1]) / (camera ? 1.25 : 1))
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
      if (round < 3) {
        if (wave === ROUNDS[round - 1].length && !api.men.length || since > 26) {
          round++
          since = wave = clear = 0
          if (round === 3) {
            child = ctx.spawn('frightened', ...CHILD, { look: 'child', untouchable: true })
            send = 7
          }
        }
      } else if (!warmed && !leaving && since > 30) { leaving = since; ctx.say(LINES.n5) }
      // Beaten: the men go off with the lamps and she runs after the dark.
      if (!gone && !warmed && (blows >= BLOWS || t > 68)) {
        gone = true
        ctx.say(leaving || round === 3 ? LINES.n5 : { who: 'Iri', text: "It's gone out. We'll have to leave it dark." })
        if (!leaving) leaving = since || .001
        for (const id of men) crew.ember?.(id)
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

      api.ghost = warmed || leaving ? undefined : 'open'
      const over = warmed && since - warmed > 6 || leaving && since - leaving > 4.5 || t > 76
      if (over) api.dispose()
      return !!over
    },
    goal() {
      if (warmed || leaving) return ''
      if (api.men.length) return words('atThem', camera)
      return words(api.child && found ? 'warm' : 'search', camera)
    },
    dispose() {
      if (beacon) { beacon.intensity = 0; beacon.color.copy(tone) }
      setLampMask(ctx.place)
    }
  }
  return api
}
