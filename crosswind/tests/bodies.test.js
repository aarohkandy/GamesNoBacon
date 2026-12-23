import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, step } from '../shared/game.js'

test('bodies ease apart, team mates more gently', () => {
  const gap = mates => {
    const g = createGame({ map: 'storm', seed: 1 })
    const a = g.players[0], b = g.players.find(p => p !== a && (p.team === a.team) === mates)
    for (const p of g.players) if (p !== a && p !== b) p.alive = false
    a.bot = b.bot = false
    Object.assign(b, { x: a.x + .1, y: a.y, z: a.z })
    for (let i = 0; i < 6; i++) step(g, new Map(), 1 / 30)
    return Math.hypot(a.x - b.x, a.z - b.z)
  }
  assert.ok(gap(false) > .6, 'enemies separate')
  assert.ok(gap(true) > .1 && gap(true) < gap(false), 'team mates separate gently')
})
