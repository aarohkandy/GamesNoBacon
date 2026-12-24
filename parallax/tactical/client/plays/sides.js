// Port Meridian, stop 1: two dangers at once, from two sides, and one of them for each hand. Three lanterns
// stand in the road. Crowbars walk in to break them: throw at the man. Lamps are slung at them: turn your palm
// to the man who threw. Then both together. Then two lamps in the air at once from opposite sides, one close
// behind the other: palm to the first man until his lamp lands, then over to the second, or lose a lantern.
// After the first such pair the two can be sat down, one throw each, and whoever learned that loses no second
// lantern. A broken lantern stays black.

import { words } from '../hand-help.js'
export const at = { place: 'port-meridian', stop: 0 }

// where the three lanterns stand, and where each comes from: the crowbars, and the two who sling
const LANTERNS = [[18.6, .9], [20.8, 1], [22.2, 3]]
const WALKERS = [[22.9, -1], [26.4, 0]], FIRST = [21.25, -.27]
// (the one who starts, MEN[1], is 5.6 m from the eye and in the picture; the second steps out further off)
const MEN = [[21.9, -1.5], [22.81, 1.55]]
// [when, what, which]: bar = a crowbar from WALKERS[which] for the nearest lantern; lamp = MEN[which] slings one;
// both = the two sling in the same instant; second = the other man steps out.
// A palm held until a lamp lands must still leave time for the throw: no crowbar from WALKERS[0] (the short way,
// about 2 s) arrives within a second of a lamp landing.
const PLAN = /** @type {[number, string, number][]} */ ([
  [1, 'bar', 0], [7, 'lamp', 1], [13, 'bar', 1], [14.2, 'lamp', 1], [20, 'lamp', 1], [21.6, 'bar', 0],
  [25, 'second', 0], [29, 'both', 1], [32, 'open', 0], [35, 'bar', 0], [35.4, 'bar', 1], [37, 'lamp', 0], [42, 'both', 1], [44.8, 'bar', 0]])
// LATER: the second lamp of a pair is slower by this, so one palm can be taken from the first man to the second.
const HARD = 70, FLIGHT = 1.4, LATER = 1

export function create(ctx) {
  const { crew, beacon, sound, flash, camera } = ctx
  const lanterns = LANTERNS.map(([x, z]) => ({ x, z, out: false, ...{ glass: ctx.lamp(x, .34, z, 1.9).glass } }))
  for (const l of lanterns) if (l.glass) l.glass.emissiveIntensity = 2.2
  const lit = () => lanterns.filter(l => !l.out)
  const find = id => crew.members().find(m => m.id === id)
  const up = m => m && m.state !== 'stopped' && m.state !== 'lit'
  /** @type {(number | null)[]} */
  const men = [null, null]
  const bring = side => {
    const [x, z] = MEN[side], l = LANTERNS[side ? 2 : 0]
    men[side] = ctx.spawn('thrower', x, z, { aim: [l[0], .45, l[1]], tag: 'glass', untouchable: true, now: true })
    const m = find(men[side])
    if (m) m.cool = 9
  }
  bring(1)

  let t = 0, next = 0, done = 0, lost = 0, idle = 0, swing = null, warm = null, met = { bar: false, lamp: false }
  let walkers = [], flying = [], open = false
  const speak = (key, text) => { if (!met[key]) { met[key] = true; ctx.say({ who: 'Iri', text }) } }

  function smash(x, z) {
    const l = lit().sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]
    if (!l) return
    l.out = true
    if (l.glass) l.glass.emissiveIntensity = 0
    lost++
    flash.gutter?.(.6)
    sound.muffle?.(.7)
    sound.crew?.([{ type: 'sound', name: 'break', x: l.x, z: l.z }])
    speak('out', "It's gone out. We'll have to leave it dark.")
  }
  // The lamp one of them slings: at his own side's lantern, or whichever still burns.
  const target = side => (lanterns[side ? 2 : 0].out ? lit()[0] : lanterns[side ? 2 : 0])
  function sling(side, both) {
    // one of them already sat down: the other slings alone
    if (!up(find(men[side]))) side = 1 - side
    const l = target(side), m = find(men[side])
    if (!l || !up(m)) return
    crew.tune(m.id, { aim: [l.x, .45, l.z] })
    m.cool = 0
    swing = { side, wound: false, both }
    if (!camera) speak('lamp', 'Lamp coming. Hold the right button. Keep it held.')
  }

  const api = {
    ghost: /** @type {string | undefined} */ (undefined),
    lanterns,
    // the throwers that light can reach, once the first pair has flown
    get men() { return open ? men.map(id => id !== null && find(id)).filter(up) : [] },
    get lost() { return lost },
    get walkers() { return walkers.map(w => find(w.id)).filter(up) },
    // lamps in the air, soonest first: who threw it, and how many seconds are left
    get threats() { return flying.map(f => ({ x: MEN[f.side][0], z: MEN[f.side][1], left: f.left })) },
    hurt() { return false },
    update(dt, { events, crewEvents }) {
      t += dt
      idle = events.length ? 0 : idle + dt
      while (!done && next < PLAN.length && t >= PLAN[next][0]) {
        // a man still winding up is let finish first
        if (swing && (PLAN[next][1] === 'lamp' || PLAN[next][1] === 'both')) break
        const [, what, which] = PLAN[next++]
        if (what === 'second') bring(which)
        else if (what === 'open') {
          open = true
          for (const id of men) if (id !== null) crew.tune(id, { untouchable: false })
        }
        else if (what === 'bar') {
          // The first one goes for the far-left lantern: that way brings him to 5 m, facing you. He starts as far
          // from it as the others do from theirs, so he is no quicker and no slower.
          const [x, z] = met.bar ? WALKERS[which] : FIRST
          walkers.push({ id: ctx.spawn('prybar', x, z, { now: true }), from: which, to: met.bar ? null : lanterns[0] })
          speak('bar', "Crowbars. Don't hurt them. Just make them look away.")
        } else sling(which, what === 'both')
      }
      // Neither slings out of turn.
      for (const [side, id] of men.entries()) {
        const m = id === null ? null : find(id)
        if (m && swing?.side !== side && m.state !== 'recover' && m.state !== 'windup') m.cool = 9
      }
      // The thrown lamp leaves his hand: for a pair, the other leaves in the same instant.
      if (swing) {
        const m = find(men[swing.side])
        if (!m) swing = null
        else if (m.state === 'windup') { swing.wound = true; warm = m }
        else if (swing.wound) {
          m.cool = 9
          // the crew's lamps fly quicker in later places; ours is told to match
          const slow = (ctx.place.pace || 1) * (camera ? 1.25 : 1)
          flying.push({ side: swing.side, left: FLIGHT * slow })
          if (swing.both) {
            const other = 1 - swing.side, l = target(other)
            if (l && men[other] !== null && up(find(men[other]))) {
              const [x, z] = MEN[other]
              crew.lamps?.launch({ x, y: 1.6, z }, { x: l.x, y: .45, z: l.z }, FLIGHT + LATER, 'glass')
              flying.push({ side: other, left: (FLIGHT + LATER) * slow })
            }
          }
          swing = null
        } else m.cool = 0
      }
      for (const f of flying) f.left -= dt
      for (const e of crewEvents) {
        const hit = e.type === 'glass', kept = (e.type === 'blocked' || e.type === 'catch') && e.tag === 'glass'
        if (!hit && !kept) continue
        flying.sort((a, b) => a.left - b.left).shift()
        if (hit) smash(e.x, e.z)
        else sound.ting?.(.7)
      }
      flying = flying.filter(f => f.left > -.4)

      // The crowbars walk to a lantern, never to you.
      for (const w of walkers) {
        const m = find(w.id)
        if (!up(m)) continue
        const l = w.to && !w.to.out ? w.to : lit().sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0]
        if (!l || done) { crew.ember?.(w.id); continue }
        if (Math.hypot(l.x - m.x, l.z - m.z) > 1) crew.lure(w.id, l.x, l.z, .8)
        else {
          smash(l.x, l.z)
          // he has his flame and kneels with it
          crew.ember?.(w.id)
        }
      }
      // The one left burning longest without you shakes: that is what there is to guard.
      for (const l of lit()) if (l.glass) l.glass.emissiveIntensity = idle > 10 ? 1 + 1.4 * Math.abs(Math.sin(t * 8)) : 2.2
      if (beacon) {
        const m = swing && warm
        if (m) beacon.position.set(m.x - .4, 2.2, m.z + .6)
        beacon.intensity = m ? 9 : 0
      }

      if (!done && (!lit().length || next === PLAN.length && !swing && !flying.length && !api.walkers.length || t > HARD)) {
        done = t
        for (const id of men) if (id !== null) crew.ember?.(id)
        const left = lit().length
        if (left) {
          ctx.windows(left * 2)
          sound.wake?.()
        }
        if (left === 3) ctx.earn('All three lamps stay lit: a window wakes.')
      }
      const near = api.walkers.length
      api.ghost = done ? undefined : flying.length && !met.stopped ? 'palm' : near && t < 12 || open && !near && !flying.length || idle > 10 ? 'open' : undefined
      if (events.some(e => e.type === 'shield')) met.stopped = true
      return !!done && t - done > 3
    },
    goal() {
      if (done) return ''
      if (flying.length || swing) return words('shield', camera)
      if (api.walkers.length || api.men.length) return words('guard', camera)
      return 'Keep the three lamps lit.'
    },
    dispose() {
      if (beacon) beacon.intensity = 0
    }
  }
  return api
}
