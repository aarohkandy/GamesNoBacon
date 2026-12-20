import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, joinGame, step } from '../shared/game.js'
import { snapshot, queueInput } from '../server/host.js'

test('a greeting reaches a teammate, expires and never displaces an action',()=>{
  const g=createGame({map:'quad',mode:'lan'})
  const me=joinGame(g,{team:'a'}), ally=joinGame(g,{team:'a'})
  const inputs=new Map()
  const send=fields=>queueInput(inputs,me,{focus:true,seq:g.ticks+1,...fields},10)
  send({wave:true})
  step(g,inputs)
  const actor=snapshot(g,0,ally).players.find(p=>p.id===me.id)
  assert.equal(actor.wave,1.6)
  assert.equal(actor.waveReady,undefined)
  for(let i=0;i<200;i++)step(g,inputs)
  assert.equal(me.wave,0,'a held gesture repeated')
  send({wave:false})
  step(g,inputs)
  send({wave:true,aim:true})
  step(g,inputs)
  assert.equal(me.wave,0)
  g.remaining=.001
  step(g,inputs)
  assert.equal(me.wave,0)
})
test('a nearby squadmate returns a solo greeting with a short delay',()=>{
  const g=createGame({mode:'solo'})
  const me=joinGame(g,{team:'a'})
  step(g,new Map([[me.id,{wave:true}]]))
  assert.ok(!g.players.some(p=>p.bot&&p.wave))
  for(let i=0;i<34;i++)step(g)
  assert.equal(g.players.filter(p=>p.team===me.team&&p.bot&&p.wave>0).length,1)
})
test('revoked, stale and malformed greetings are ignored',()=>{
  const g=createGame({mode:'lan'})
  const me=joinGame(g,{team:'a'})
  const inputs=new Map()
  for(const extra of [{focus:false},{validForMs:0},{wave:[2,1]}]){
    queueInput(inputs,me,{focus:true,wave:true,...extra},11)
    step(g,inputs)
    assert.equal(me.wave,0)
  }
})
