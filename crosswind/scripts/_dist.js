import { createGame, step } from '../shared/game.js'
const g = createGame({ map: 'storm', seed: 6, level: 4, money: 6000 }); g.players[0].bot = true
let last = 0
for (let i = 0; i < 4300; i++) {
  step(g, new Map(), 1 / 30)
  for (const e of g.events) { if (e.n <= last) continue; last = e.n
    if (e.type === 'shot' && e.kill && e.hit === g.players[0].id) console.log(i, JSON.stringify(e), JSON.stringify({ x: g.players[0].x, z: g.players[0].z })) }
}
