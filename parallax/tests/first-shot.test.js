import { describe, expect, it } from 'vitest'
import { firstShot, nearestRing } from '../tactical/client/first-shot.js'
const player={x:0,y:0,z:0,yaw:0,pitch:0}
const right={x:1,y:2,z:-3,radius:.3}
const left={x:-1,y:2,z:-3,radius:.3}
const pods=[left,right]
describe('first two practice tags',()=>{
  it('projects left and right and favors the previous ring only for a near tie',()=>{
    expect(nearestRing(player,2,pods,1)?.angle).toBeCloseTo(0)
    expect(Math.abs(nearestRing(player,2,pods,0)?.angle??0)).toBeCloseTo(Math.PI)
    expect(nearestRing({...player,yaw:.4},2,pods,1)?.index).toBe(0)
    expect(nearestRing({...player,yaw:-.4},2,pods,0)?.index).toBe(1)
  })
  it('accounts for height and ignores recharging rings',()=>{
    expect(nearestRing(player,1,[right])?.angle).toBeCloseTo(-Math.PI/4)
    expect(nearestRing(player,3,[right])?.angle).toBeCloseTo(Math.PI/4)
    expect(nearestRing(player,1,[{...left,radius:0},right],0)?.index).toBe(1)
    expect(nearestRing(player,1,[])).toBeUndefined()
  })
  it('never asks for a pinch before the hand and the ring are ready',()=>{
    const hand={sighting:true,triggerReady:true,firing:false}
    expect(firstShot('left',null,false)).toMatch(/left wrist/)
    expect(firstShot('left',hand,false)).toMatch(/wrist/)
    expect(firstShot('left',{...hand,triggerReady:false},true)).toMatch(/open left palm/)
    expect(firstShot('left',hand,true)).toMatch(/left thumb and index/)
    expect(firstShot('left',{...hand,firing:true},false)).toMatch(/Open your left/)
  })
})
