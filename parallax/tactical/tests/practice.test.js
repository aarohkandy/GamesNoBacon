import assert from 'node:assert/strict'
import test from 'node:test'
import {aimAt, createRangeSession} from '../client/practice.js'
import {activateMap,spawns} from '../shared/arena.js'

const still={yaw:0,pitch:0}
const step=(s,input={},ready=true)=>s.step(.05,input,still,ready)
test('the range works without a roster, match deadline, spending or damage',()=>{
  for(const id of ['cape','ridge']){
    activateMap(id)
    const s=createRangeSession(spawns.a[0])
    for(let i=0;i<480;i++)step(s,{forward:1,strafe:i%60<30?1:-1})
    assert.equal(s.game.players.length,1)
    assert.equal(s.game.phase,'practice')
    assert(s.player.alive)
    assert(s.player.z>=spawns.a[0].z-1.26)
    assert(s.moved)
    assert.equal(s.hits,0)
  }
})
test('a release and new pinch are required for another shot, including on recovery',()=>{
  const s=createRangeSession(spawns.a[0])
  const pressed={fire:true}
  assert(step(s,pressed).fire)
  for(let i=0;i<30;i++)assert(!step(s,pressed).fire)
  step(s,{},false)
  assert(!step(s,pressed).fire)
  step(s)
  assert(step(s,pressed).fire)
})
test('shoulder deploy requires a fresh neutral interval and cancels on tracking loss',()=>{
  const s=createRangeSession(spawns.a[0])
  const hold={interact:true}
  for(let i=0;i<40;i++)assert(!step(s,hold).deploy)
  for(let i=0;i<8;i++)step(s)
  for(let i=0;i<18;i++)assert(!step(s,hold).deploy)
  assert.equal(step(s,hold,false).progress,0)
  for(let i=0;i<40;i++)assert(!step(s,hold).deploy)
  for(let i=0;i<8;i++)step(s)
  for(let i=0;i<24;i++)assert(!step(s,hold).deploy)
  assert(step(s,hold).deploy)
})
test('the closest active sphere in front wins, with crouch height accounted for',()=>{
  const {player}=createRangeSession({x:0,z:0})
  const ring=(z,radius=.24)=>({x:0,y:1.55,z,radius})
  const targets=[ring(-5),ring(1),ring(-3,0),ring(-4)]
  assert.equal(aimAt(player,targets).index,3)
  player.crouch=true
  assert.equal(aimAt(player,targets).index,-1)
  player.y=.53
  assert.equal(aimAt(player,targets).index,3)
})

test('Pursuit accelerates with success, eases off on misses and pauses during recovery',()=>{
  const s=createRangeSession({x:0,z:0})
  s.hit()
  assert.equal(s.level,0)
  s.hit()
  assert.equal(s.level,.25)
  for(let i=0;i<6;i++)s.hit()
  assert.equal(s.level,1)
  assert.equal(s.streak,8)
  step(s)
  for(let i=0;i<60;i++)assert(!step(s,{interact:true},false).deploy)
  assert.equal(s.game.time,.05)
  assert.equal(s.streak,8)
  s.miss()
  assert.equal(s.level,.75)
  assert.equal(s.streak,0)
  assert.equal(s.best,8)
  for(let i=0;i<6;i++)s.miss()
  assert.equal(s.level,0)
})
