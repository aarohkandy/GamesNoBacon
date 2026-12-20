import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { createAvatar } from '../client/models.js'

const open = () => ({reach:{lateral:.25,lift:.39,forward:.61},yaw:.12,pitch:.15,roll:.09,
  curls:[0,0,0,0,0],spread:[1,.18,.04,-.09,-.27]})
function testRig(t,id=1){
  const actor=createAvatar('b',id)
  t.after(actor.dispose)
  const body=actor.group.getObjectByName('Athlete')
  const left=open(), right=open()
  left.reach.lateral=-.25
  const motion={webcam:true,left,right}
  function step(frames=30,extra={}){
    for(let i=0;i<frames;i++)actor.update({id,wrist:true,gun:'pulse',alive:true,time:1.2,motion,...extra},1/60)
    actor.group.updateMatrixWorld(true)
  }
  function sections(side,digit){
    const {geometry}=body
    const part = digit===0?'thumb':digit===1&&side>0?'index':digit-1
    const {start,sides}=geometry.userData.digits.find(d=>d.hand===side && d.id===part)
    const hand=actor.group.getObjectByName(side===1?'Glove.R':'Glove.L')
    return Array.from({length:6},(_,j)=>{
      const centre=new Vector3()
      for(let k=0;k<sides;k++){
        const v=body.getVertexPosition(start+j*sides+k,new Vector3())
        centre.add(hand.worldToLocal(body.localToWorld(v)))
      }
      return centre.divideScalar(sides)
    })
  }
  const tips=()=>[-1,1].flatMap(side=>Array.from({length:5},(_,digit)=>sections(side,digit)[5]))
  function spark(side) {
    const hand=actor.group.getObjectByName(side===1?'Glove.R':'Glove.L')
    return hand.worldToLocal(actor.muzzle.getWorldPosition(new Vector3()))
  }
  return {step,tips,body,sections,left,right,spark}
}

test('every measured finger can curl alone on either side of the local follow avatar',t=>{
  const {step,tips,left,right,body}=testRig(t)
  step()
  const before=tips()
  for(let i=0;i<10;i++){
    const hand=i<5?left:right
    hand.curls[i%5]=1
    step()
    const after=tips()
    for(let j=0;j<10;j++){
      const travel=after[j].distanceTo(before[j])
      if(i===j)assert.ok(travel>(i%5===0?.029:.062),'unresponsive finger '+i+' at '+travel)
      else assert.ok(travel<.0015,'finger '+j+' followed '+i+' by '+travel)
    }
    hand.curls[i%5]=0
    step()
  }
  assert.equal(body.geometry.groups.length,0)
  assert.equal(body.morphTargetInfluences.length,6)
})

test('finger spacing follows the palm plane while each joint keeps its length through a curl',t=>{
  const {step,sections,left,right}=testRig(t,2)
  for(const hand of [left,right]){
    const side=hand===left?-1:1
    hand.spread=[.28,0,0,0,0]
    step()
    const separation=()=>sections(side,1)[5].distanceTo(sections(side,4)[5])
    const closed=separation()
    hand.spread=[1.2,.41,.09,-.22,-.54]
    step()
    assert.ok(separation()-closed>.045)
    const length=()=>sections(side,2).reduce((n,p,i,all)=>i?n+p.distanceTo(all[i-1]):n,0)
    const rest=length()
    for(let i=0;i<42;i++){
      hand.curls[2]=i/41
      step(1)
      assert.ok(Math.abs(length()-rest)<.001,'the middle finger shortened in midair')
    }
  }
})

test('the local fingertip updates leave other players and the shared skin untouched',t=>{
  const a=testRig(t), b=testRig(t)
  for(const actor of [a,b])actor.step(1,{motion:null})
  const shared=a.body.geometry
  assert.equal(b.body.geometry,shared)
  const before=shared.getAttribute('position').array.slice()
  a.left.curls[3]=.84
  a.step()
  assert.notEqual(a.body.geometry,shared)
  assert.equal(b.body.geometry,shared)
  assert.deepEqual(shared.getAttribute('position').array,before)
  a.left.curls=[NaN,Infinity,-17,NaN,15]
  a.left.spread=[NaN,0,-5,Infinity,0]
  a.step(3)
  assert.ok(a.tips().every(v=>Number.isFinite(v.length())))
  a.step(60,{motion:null})
  assert.equal(a.body.geometry,shared)
})

test('the live fingertip light changes hands with the selected wrist coil, including on contact',t=>{
  const {step,left,right,body,sections}=testRig(t)
  for(const leftHanded of [false,true,false]){
    const motion={webcam:true,left,right,leftHanded}
    for(const pinch of [false,true]){
      left.pinch=pinch && leftHanded
      right.pinch=pinch && !leftHanded
      step(32,{motion})
      const {geometry}=body
      const uv=geometry.getAttribute('uv')
      const active=geometry.userData.digits.filter(d=>{
        const i=d.start
        return Math.floor(uv.getX(i)*2)+2*Math.floor(uv.getY(i)*4)===6
      })
      assert.equal(active.length,1)
      const part=active[0]
      assert.equal(part.hand,leftHanded?-1:1)
      const pad=sections(part.hand,1)[5]
      const hand=body.skeleton.bones[geometry.attributes.skinIndex.getX(part.start)]
      const distal=part.start+(part.id==='tape'?1:2)*part.sides
      const tip=new Vector3()
      for(let j=0;j<part.sides;j++) {
        const v=body.getVertexPosition(distal+j,new Vector3())
        tip.add(hand.worldToLocal(body.localToWorld(v)))
      }
      assert.ok(tip.divideScalar(part.sides).distanceTo(pad)<.006)
    }
  }
})

test('the contact flash follows the actual finger on the first frame of a pinch, even from a bent index',t=>{
  for(const side of [-1,1]){
    const {step,left,right,sections,spark}=testRig(t)
    const hand=side<0?left:right
    const motion={webcam:true,left,right,leftHanded:side<0}
    hand.curls[1]=.85
    step(36,{motion})
    motion.firing=true
    hand.pinch=true
    for(let i=0;i<8;i++){
      step(1,{motion,trigger:true,fireAge:i/60})
      const error=spark(side).distanceTo(sections(side,1)[5])
      assert.ok(error<.009,'gap of '+error+' on frame '+i)
    }
  }
})
