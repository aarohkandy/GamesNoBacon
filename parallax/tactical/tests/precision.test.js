import test from 'node:test'
import assert from 'node:assert/strict'
import { activateMap } from '../shared/arena.js'
import { createPrecisionCue, wristGain } from '../client/precision.js'

activateMap('quad')
const me={id:1,alive:true,team:'a',x:0,y:0,z:38,yaw:0,pitch:0}
const bot={...me,id:2,bot:true,team:'b',z:26}
const hands={webcam:true,sighting:true,triggerReady:true}
const game={mode:'solo',phase:'live',players:[me,bot]}
const steer={yaw:-.004,pitch:.003}
const gain=(patch={},controller=hands,view=me)=>wristGain({...game,...patch},view,controller,steer,1/60)

test('Small wrist corrections on a visible bot keep their angle and preserve a still hand',()=>{
  const center={style:{color:'',setProperty(){}}}
  const adjust=createPrecisionCue(center)
  assert.equal(gain(),.51)
  assert.deepEqual(adjust(game,me,hands,steer,1/60),{yaw:-.004*.51,pitch:.003*.51})
  assert.ok(center.style.color)
  assert.deepEqual(adjust(game,me,hands,{yaw:0,pitch:0},1/60),{yaw:0,pitch:0})
  assert.equal(adjust(game,null,null,steer,1/60),steer)
  assert.equal(center.style.color,'')
})
test('Fast sweeps, leaving target, reloading, unready hands and firing have no friction',()=>{
  for (const hz of [15,30,60,120]) {
    const at=speed=>wristGain(game,me,hands,{yaw:speed/hz,pitch:0},1/hz)
    assert.equal(at(.23),.51)
    assert.ok(at(.69)>.51 && at(.69)<at(.89))
    assert.equal(at(1.35),1)
    assert.equal(at(-2.41),1)
  }
  for (const flags of [{webcam:false},{triggerReady:false},{sighting:false},{firing:true}])
    assert.equal(gain({},{...hands,...flags}),1)
  for (const flags of [{alive:false},{waiting:true},{yaw:.042},{reload:.4}])
    assert.equal(gain({},hands,{...me,...flags}),1)
})
test('Every other mode, masked coordinates, friendly blockers and solid cover bypass the cue',()=>{
  for(const mode of ['lan','room','explore','local'])assert.equal(gain({mode}),1)
  assert.equal(gain({phase:'buy'}),1)
  for(const flags of [{hidden:true},{x:null},{waiting:true},{alive:false},{team:'a'},{bot:false},{z:-26}])
    assert.equal(gain({players:[me,{...bot,...flags}]}),1)
  assert.equal(gain({players:[me,bot,{...me,id:3,z:34}]}),1)
})
