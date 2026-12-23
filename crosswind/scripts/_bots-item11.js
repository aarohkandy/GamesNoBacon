// Temporary: can bots cope with the Cape Solis and Frostline changes? Ten rounds per map with all three
// on from the start, and ten with all three arriving mid-round, under bots that had planned without them.
// Stuck: a bot that keeps asking to move yet stays within 0.6 m for over 3 s.
import { botMoving } from '../shared/bots.js'
import { CHANGES } from '../shared/changes.js'
import { activate, createGame, step } from '../shared/game.js'

const ROUNDS = 10
for (const seed of [2738162, 7, 99, 12345, 31337, 5, 808, 4242]) for (const map of ['cape', 'ridge']) for (const mode of ['standing', 'mid-round']) {
  const list = CHANGES[map], all = (1 << list.length) - 1
  const boxes = list.flatMap(c => c.boxes || [])
  const near = p => boxes.some(b => Math.hypot(Math.max(Math.abs(p.x - b.x) - b.w / 2, 0), Math.max(Math.abs(p.z - b.z) - b.d / 2, 0)) < 1.5)
  const g = createGame({ seed, map, level: 4, wins: ROUNDS, mask: mode === 'standing' ? all : 0 })
  const inputs = new Map(), anchors = new Map(), stalls = []
  let drops = 0, visits = new Set(), live = 0, done = 0, dropAt = 0, worst = 0, worstNear = 0, crushed = 0, seen = 0
  for (let i = 0; i < 60 * 3000 && done < ROUNDS; i++) {
    const before = g.phase
    step(g, inputs, 1 / 60)
    for (const e of g.events) if (e.n > seen) { seen = e.n; if (e.type === 'crush') crushed++ }
    if (mode === 'mid-round') {
      if (before === 'buy' && g.phase === 'live') dropAt = g.time + 3 + done * 2.5
      if (g.phase === 'live' && g.time >= dropAt && dropAt) {
        dropAt = 0
        list.forEach((c, j) => {
          if (g.city.mask & 1 << j) return
          g.city.mask |= 1 << j
          g.city.pending |= 1 << j
          g.city.due.push({ i: j, at: g.time + .5 + j * .4, by: g.players[0].id })
        })
        activate(g)
        drops++
      }
    }
    if (g.phase === 'live') live += 1 / 60
    for (const p of g.players) {
      if (g.phase === 'live' && p.alive && near(p)) visits.add(g.round + ':' + p.id)
      const at = anchors.get(p.id)
      if (g.phase !== 'live' || !p.alive || p.interact > 0 || !botMoving(g, p)) anchors.delete(p.id)
      else if (!at || Math.hypot(p.x - at.x, p.z - at.z) > .6) anchors.set(p.id, { x: p.x, z: p.z, since: g.time })
      else {
        const held = g.time - at.since
        worst = Math.max(worst, held)
        if (near(p)) worstNear = Math.max(worstNear, held)
        if (held > 3 && !at.told) {
          at.told = true
          stalls.push(`round ${g.round} ${p.name} ${p.x.toFixed(1)},${p.z.toFixed(1)}${near(p) ? ' AT A CHANGE' : ''}`)
        }
      }
    }
    if (before === 'live' && g.phase !== 'live') {
      done++
      anchors.clear()
    }
    // Put the city back between rounds, so it can fall again.
    if (mode === 'mid-round' && before !== 'buy' && g.phase === 'buy') {
      Object.assign(g.city, { mask: 0, hp: [], pending: 0, due: [] })
      g.ledger = []
      activate(g)
    }
  }
  console.log('seed', seed, map, mode, 'rounds', done, 'mask', g.city.mask, 'worst stall', worst.toFixed(1), 's; at a change', worstNear.toFixed(1), 's; stalls over 3 s', stalls.length, 'crushed', crushed, 'drops', drops, 'bot-rounds that reached a change', visits.size, 'live seconds per round', Math.round(live / done))
  for (const s of stalls.slice(0, 12)) console.log('  ', s)
}
