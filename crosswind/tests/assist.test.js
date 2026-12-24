import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, joinGame, leaveGame, resumeGame, step } from '../shared/game.js'

function assistRound(mode = 'lan') {
  const game = createGame({ mode, map:'cape', seed:14 })
  const first = joinGame(game, { team:'a', name:'Pax' })
  const second = joinGame(game, { team:'a', name:'Robin' })
  const target = joinGame(game, { team:'b', name:'Dot' })
  for (const p of game.players) p.bot = false
  game.phase = 'live'
  const fire = player => {
    Object.assign(player, { x:2, z:4, yaw:0, pitch:-.12 })
    step(game, new Map([[player.id, { fire:true, yaw:0, pitch:-.12 }]]))
  }
  Object.assign(target, { x:2, z:0, hp:50 })
  fire(first)
  assert.equal(target.hp, 24)
  Object.assign(first, { x:4.5, z:5 })
  leaveGame(game, first.id)
  return { game, first, target, finish:() => fire(second) }
}

test('a tag just before a Wi-Fi drop still earns the returning player the assist and 100 credits', () => {
  const { game, first, target, finish } = assistRound()
  finish()
  assert.equal(target.alive, false)
  const restored = resumeGame(game, first)
  assert.equal(restored.id, first.id)
  assert.equal(restored.assists, 1)
  assert.equal(restored.money, first.money + 100)
})

test('taking the same seat back before the last tag preserves one assist and its original expiry', () => {
  for (const expired of [false,true]) {
    const { game, first, target, finish } = assistRound()
    // Hit again just now, so the 8 s wait does not let the hurt man get his breath back (game.js).
    if (expired) target.lastHurt = game.time += 8
    const restored = resumeGame(game, first)
    finish()
    assert.equal(target.alive, false)
    assert.equal(restored.assists, expired ? 0 : 1)
    assert.equal(restored.money, first.money + (expired ? 0 : 100))
  }
})

test('a new owner of the same solo slot cannot inherit old tags or assist awards', () => {
  const { game, first, target, finish } = assistRound('solo')
  const temp = joinGame(game, { team:'a', name:'Temp' })
  leaveGame(game, temp.id)
  const next = joinGame(game, { team:'a', name:'Fresh' })
  assert.notEqual(next.id, first.id)
  assert.equal(next.index, first.index)
  const balance = next.money
  finish()
  assert.equal(target.alive, false)
  assert.equal(next.assists, 0)
  assert.equal(next.money, balance)
  assert.deepEqual(next.roundStats, { tags:0, assists:0, damage:0, earned:0 })
})
