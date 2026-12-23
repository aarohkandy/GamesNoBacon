import { createGame, step } from '../shared/game.js'
import { MATCHES, newSave, matchOptions } from '../shared/campaign.js'
// Player 0 is a bot of level 4 in the human's seat; up to two tries, the second with the easing.
const tries = +(process.env.TRIES || 2), runs = +(process.env.RUNS || 10)
for (const [night, level, mine] of JSON.parse(process.env.CASES)) {
  MATCHES[night].level = level
  const scores = {}
  const won = Array(tries).fill(0)
  let within = 0
  for (let run = 0; run < runs; run++) {
    for (let t = 0; t < tries; t++) {
      const o = matchOptions({ ...newSave(), match: night, lost: t ? { match: night, times: t } : undefined })
      const g = createGame({ ...o, seed: run * 17 + t * 1009 + 3 })
      const me = g.players.find(p => p.team === o.team)
      me.level = mine || 4
      for (let i = 0; i < 30 * 1500 && g.phase !== 'finished'; i++) step(g, new Map(), 1 / 30)
      if (g.winner === o.team) { won[t]++; within++; const k = g.score[o.team] + ':' + g.score[o.team === 'a' ? 'b' : 'a']; scores[k] = (scores[k] || 0) + 1; break }
    }
  }
  console.log(MATCHES[night].title, 'night', night + 1, 'won on try', JSON.stringify(won), 'within', tries, 'tries', within, '/', runs, 'level', level, 'driver', mine || 4, 'scores', JSON.stringify(scores))
}
