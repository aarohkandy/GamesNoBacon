import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, joinGame, step, callSite } from '../shared/game.js'
import { sites } from '../shared/arena.js'

test('live team calls respect the roster, cooldown, objective and next round', () => {
  const g = createGame({map:'storm', mode:'lan'})
  const p = joinGame(g,{team:'a',name:'Robin'})
  assert.equal(callSite(g,g.players[2],'A'),false)
  assert.equal(callSite(g,{...p},'A'),false)
  assert.equal(callSite(g,p,'B'),true)
  assert.equal(callSite(g,p,'A'),false)
  assert.equal(g.calls.a.site,'B')
  g.time += 3
  g.phase = 'live'
  g.remaining = 50
  assert.equal(callSite(g,p,'A'),true)
  assert.equal(callSite(g,joinGame(g,{team:'b'}),'B'),false)
  Object.assign(p,{ x:sites[0].x,z:sites[0].z,interact:.9999 })
  step(g,new Map([[p.id,{interact:true}]]))
  assert.equal(g.device.site,'A')
  assert.deepEqual(g.calls,{})
  assert.equal(callSite(g,p,'B'),false)
  g.phase='end'
  g.remaining=.005
  step(g)
  assert.equal(g.phase,'buy')
  assert.equal(callSite(g,p,'B'),true)
  p.alive=false
  g.time+=3
  assert.equal(callSite(g,p,'A'),false)
})
