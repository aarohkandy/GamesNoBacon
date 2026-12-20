import assert from 'node:assert/strict'
import test from 'node:test'
import { rangeLesson } from '../client/range-lesson.js'

function setup(left=false, torso=false) {
  const run={hits:0,player:{yaw:0}}
  const motion={aimSide:left?'left':'right',supportSide:left?'right':'left',enabled:true,torso}
  const hands={sighting:true,triggerReady:true,firing:false}
  const teach=rangeLesson()
  const tick=(forward=0,ready=true,focused=true,progress=0)=>teach(.05,run,motion,hands,true,{forward},progress,ready,focused,'Explore')
  return {run,motion,hands,tick}
}

test('first tag leads to walk, release and turn for both aiming hands',()=>{
  for(const left of [true,false]){
    const {run,motion,tick,hands}=setup(left)
    assert.equal(tick()[3],true)
    assert.match(tick()[1],new RegExp(motion.aimSide+' thumb'))
    run.hits=1
    hands.firing=true
    assert.equal(tick()[0],'Release')
    hands.firing=false
    assert.match(tick()[1],new RegExp(motion.supportSide+' hand'))
    for(let k=0;k<4;k++)tick(1)
    assert.equal(tick(1)[0],'Stop')
    for(let k=0;k<5;k++)tick()
    assert.match(tick()[1],new RegExp(motion.aimSide+' hand'))
    run.player.yaw=.02
    assert.equal(tick()[0],'Turn')
    run.player.yaw=-.21
    assert.equal(tick()[0],'Free practice')
    assert.match(tick()[1],/Explore/)
    assert.equal(tick(0,true,true,.6)[0],'Explore')
  }
})

test('a tracking or focus gap cannot complete a step or push the player into a match',()=>{
  const {run,tick,motion}=setup(false,true)
  run.hits=1
  for(let i=0;i<8;i++){
    assert.equal(tick(1,false)[0],'Get ready')
    assert.equal(tick(1,true,false,.8)[0],'Paused')
  }
  assert.match(tick()[1],/Lean forward/)
  motion.enabled=false
  assert.match(tick()[1],/Arrow keys/)
})
