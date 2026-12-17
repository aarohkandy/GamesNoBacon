import test from 'node:test'
import assert from 'node:assert/strict'
import { createMotionBudget } from '../client/frame-budget.js'

const run=(step,count,ms,active=true)=>{
  let last
  for(let i=0;i<count;i++)last=step(ms,active)
  return last
}
test('one shader compilation or a slow menu does not lower a live camera session',()=>{
  const step=createMotionBudget()
  assert.equal(run(step,24,80,false),false)
  assert.equal(run(step,16,16.7),false)
  assert.equal(step(1500,true),false)
  assert.equal(run(step,150,16.7),false)
  assert.equal(run(step,120,1000/30),false)
})
test('missed frames lower the active camera budget until headroom is sustained',()=>{
  const step=createMotionBudget()
  assert.equal(run(step,24,52),true)
  assert.equal(run(step,120,31),true)
  assert.equal(run(step,60,16.7),true)
  assert.equal(run(step,330,16.7),false)
})
test('no oscillation at a borderline rate and no effect on keyboard graphics',()=>{
  const step=createMotionBudget()
  assert.equal(run(step,12,80),true)
  assert.equal(run(step,300,25),true)
  assert.equal(step(1,false),false)
  assert.equal(run(step,30,16.7),false)
})
