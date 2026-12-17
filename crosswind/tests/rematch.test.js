import assert from 'node:assert/strict'
import test from 'node:test'
import { createGame, joinGame, RULES } from '../shared/game.js'
import { stepRoom, requestRematch } from '../server/host.js'

test('rematch uses the usual round transition, keeps seats and settings, and resets the score immediately', () => {
  for (const mode of ['solo','lan']) {
    const game = createGame({mode,map:'storm',level:7})
    const first = joinGame(game,{ team:'a',name:'Robin' })
    const id = first.id
    const room = { game, clients:new Set(), inputs:new Map([[id,{forward:1}]]) }
    for (const phase of ['buy','live','end']) {
      game.phase = phase
      assert.equal(requestRematch(room),false)
    }
    Object.assign(game,{phase:'finished',round:8,score:{a:5,b:3},remaining:9,winner:'a'})
    first.alive=false
    first.money=9000
    assert.equal(requestRematch({...room,closing:true}),false)
    assert.equal(requestRematch(room),true)
    assert.equal(requestRematch(room),false)
    stepRoom(room,100)
    assert.deepEqual(game.score,{a:0,b:0})
    assert.equal(game.round,1)
    assert.equal(game.phase,'buy')
    assert.equal(game.remaining,RULES.buy)
    assert.equal(game.map,'storm')
    assert.equal(game.level,7)
    assert.equal(room.inputs.size,0)
    assert.equal(first.id,id)
    assert.equal(first.alive,true)
    assert.equal(first.money,RULES.startMoney)
  }
})
