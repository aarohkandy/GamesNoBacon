import { createGame, step, RULES } from '../../crosswind/shared/game.js'
import { mapId } from '../../crosswind/shared/arena.js'
import { beginAudit, finishAudit } from './audit.mjs'
import { assignSides } from './team-levels.mjs'

const hz = 60
const frameLimit = Math.ceil(hz * (RULES.end + RULES.buy + RULES.live + RULES.signal + 2))
const initial = () => ({ distance: 0, shots: 0, hits: 0, kills: 0, idle: 0 })

export function play(trial, rounds) {
  const game = createGame({ mode: 'solo', map: trial.map, seed: trial.seed, level: trial.level })
  if (game.map !== trial.map || mapId !== trial.map) throw new Error('Wrong active arena')
  if (!game.players.every(p => p.bot) || ['a', 'b'].some(t => game.players.filter(p => p.team === t).length !== 5)) {
    throw new Error('Expected two teams of five bots')
  }
  const visits = trial.subject && assignSides(game, trial)
  const result = []
  const inputs = new Map()
  for (let i = 1; i <= rounds; i++) {
    const audit = beginAudit(game)
    const stats = { a: initial(), b: initial() }
    let liveStart, deployed = false, recovered = false
    const tracking = game.players.map(p => ({ x: p.x, z: p.z, distance: 0 }))
    for (let frame = 0; frame < frameLimit; frame++) {
      const first = game.eventId
      step(game, inputs, 1 / hz)
      if (game.round !== i || game.phase === 'buy') continue
      const delta = game.eventId - first
      if (delta > game.events.length) throw new Error('Event ring buffer overrun')
      for (let j = game.events.length - delta; j < game.events.length; j++) {
        const event = game.events[j]
        if (event.type === 'start') liveStart = game.time
        if (event.type === 'link') deployed = true
        if (event.type === 'unlink') recovered = true
        if (event.type === 'shot') {
          const team = stats[event.team]
          team.shots++
          if (event.hit != null) team.hits++
          if (event.kill) team.kills++
        }
      }
      for (let j = 0; j < game.players.length; j++) {
        const p = game.players[j], prev = tracking[j]
        if (liveStart !== game.time) prev.distance += Math.hypot(p.x - prev.x, p.z - prev.z)
        prev.x = p.x
        prev.z = p.z
      }
      if (game.phase !== 'end' && game.phase !== 'finished') continue
      for (const [j, p] of game.players.entries()) {
        stats[p.team].distance += tracking[j].distance
        if (tracking[j].distance < 1) stats[p.team].idle++
      }
      result.push({ ...trial, audit: finishAudit(game, stats, audit), winner: game.winner, live: game.time - liveStart, stats,
        deployed, recovered, timedOut: game.reason === 'Time expired' })
      break
    }
    if (result.length !== i) throw new Error('No result for round ' + i + ' seed ' + trial.seed)
  }
  if (visits && (!visits.a || !visits.b)) throw new Error('Paired mode requires a bundled simulation')
  return result
}
