import assert from 'node:assert/strict'
import test from 'node:test'
import { bearingToObjective } from '../client/wrist-navigation.js'

const me={alive:true,x:3,z:1,yaw:0}
const west={x:-6,z:1,r:2}, east={x:8,z:1,r:2}
const point=(game,view=me)=>bearingToObjective(game,view,[west,east])

test('The watch points to the nearest site or a linked relay across the field',()=>{
  assert.equal(point({phase:'buy'}),Math.PI/2)
  assert.equal(point({phase:'live',device:west}),-Math.PI/2)
  assert.equal(point({phase:'live'},{...me,x:6}),undefined)
  assert.equal(point({phase:'live',device:west},{...me,x:6}),-Math.PI/2)
  assert.ok(Math.abs(point({phase:'live'},{...me,yaw:Math.PI*5})+Math.PI/2)<1e-6)
})
test('Exploration directs you around buildings, then towards the recorder',()=>{
  const game={mode:'explore',trail:[me,west],destination:east}
  assert.equal(point(game),-Math.PI/2)
  assert.equal(point({...game,trail:null}),Math.PI/2)
  assert.equal(point({...game,trail:null,destination:null}),undefined)
  assert.equal(point({...game,riding:true}),undefined)
  assert.equal(Math.abs(point({...game,trail:[{x:3,z:2}]})),Math.PI)
})
test('No cues from players or outside active play',()=>{
  for(const phase of ['end','finished','practice','menu'])assert.equal(point({phase,device:west}),undefined)
  for(const view of [{...me,alive:false},{...me,waiting:true}])assert.equal(point({phase:'live'},view),undefined)
  assert.equal(bearingToObjective({phase:'live',players:[east]},me,[]),undefined)
})
