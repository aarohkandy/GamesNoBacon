import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createAvatar } from '../client/models.js'

function track(t, id=1) {
  const actor=createAvatar('a',id)
  t.after(actor.dispose)
  const bone=name=>actor.group.getObjectByName(name)
  const at=name=>bone(name).getWorldPosition(new T.Vector3())
  const body=bone('Athlete')
  function frame(left,right,extra={},steps=32) {
    const motion={left,right,webcam:true}
    for (let i=0;i<steps;i++) actor.update({id,wrist:true,gun:'pulse',time:1.8,alive:true,motion,...extra},1/60)
    actor.group.updateMatrixWorld(true)
    return {left:at('Glove.L'),right:at('Glove.R'),tip:bone('Glove.R').worldToLocal(actor.muzzle.getWorldPosition(new T.Vector3()))}
  }
  return {body, frame, at, bone}
}
const palm=(lateral,lift,rest={})=>({
  reach:{lateral,lift,forward:.51}, elbow:{lateral:.42,lift:-.04},
  curls:[.2,.04,.09,.05,.03], roll:.24,yaw:.18,pitch:.15,pinch:false, ...rest,
})

test('local camera arms follow the correct shoulder and elbow, with the wrist coil anchored to the trigger glove',t=>{
  const {body,frame,at}=track(t)
  const start=frame(palm(-.22,-.75),palm(.22,-.75))
  const high=frame(palm(-.22,.58),palm(.22,-.75))
  assert.ok(high.left.y>start.left.y+.40)
  assert.ok(high.right.distanceTo(start.right)<.002)
  const spread=frame(palm(-.7,.58),palm(.56,.46))
  assert.ok(spread.left.x<high.left.x-.10)
  assert.ok(spread.right.y>high.right.y+.39)
  assert.ok(spread.tip.distanceTo(new T.Vector3(.021,.041,-.14))<.002)
  const elbow=at('Forearm.R')
  frame(palm(-.7,.58),palm(.56,.46,{elbow:{lateral:.96,lift:.61}}))
  assert.ok(elbow.distanceTo(at('Forearm.R'))>.025)
  assert.ok(body.morphTargetInfluences[0]>.83 && body.morphTargetInfluences[1]>.83)
  frame(palm(-.7,.58),palm(.56,.46,{pinch:true,curls:[.6,.7,.9,.95,.92]}))
  assert.ok(body.morphTargetInfluences[0]>.83 && body.morphTargetInfluences[1]<.3)
})

test('full reach, crossed wrists and low frames keep both arms within reach, even through yaw and sprint',t=>{
  const {body,frame}=track(t,2)
  for(let i=0;i<220;i++){
    const a=i*.21
    const h=s=>palm(s*Math.cos(a)*1.25,Math.sin(a)*1.27,{roll:1.55*Math.cos(a),pitch:Math.sin(a)})
    frame(h(-1),h(1),{speed:5.3,strafe:.6,forward:.8,pitch:.84*Math.sin(a),crouch:i>96},1)
    for(const segment of body.skeleton.bones.filter(b=>/^(Sleeve|Forearm)\./.test(b.name))){
      assert.ok(segment.scale.y>.97&&segment.scale.y<1.055,segment.name+' '+segment.scale.y)
      assert.ok(segment.matrixWorld.elements.every(Number.isFinite))
    }
  }
})

test('missing, malformed or disabled motion and combat actions always yield to the ordinary rig', t=>{
  const {frame,body}=track(t)
  const standard=frame(null,null,{motion:null})
  for(const missing of [null,palm(NaN,.46),palm(.53,Infinity)]){
    frame(palm(-.66,.51),palm(.61,.53))
    const released=frame(missing,missing,{},52)
    assert.ok(released.left.distanceTo(standard.left)<.001)
    assert.ok(released.right.distanceTo(standard.right)<.001)
    assert.ok(body.morphTargetInfluences.every(v=>v<.001))
  }
  for(const extra of [{aim:true},{trigger:true,fireAge:.03},{reload:.8,reloadTime:1},{interact:.52},{wrist:false}]){
    const baseline=frame(null,null,extra)
    const action=frame(palm(-.4,.62),palm(.51,.71),extra)
    assert.ok(action.right.distanceTo(baseline.right)<.001)
  }
})

test('the signed solo Explore slot retains the mirrored pose across frames and keeps the module on the selected arm',t=>{
  const {body,bone,frame}=track(t,-113)
  const left=palm(-.49,.76), right=palm(.11,-.88)
  const motion={left,right,webcam:true,leftHanded:true}
  const p=frame(left,right,{motion})
  assert.ok(body.morphTargetInfluences[0]>.84)
  const q=frame(left,right,{motion,fireAge:.04},1)
  assert.ok(q.left.distanceTo(p.left)<.01,'the wrist jumped on discharge')
  assert.ok(q.right.distanceTo(p.right)<.01,'the idle hand jumped on discharge')
  const deck=bone('Wrist / pulse')
  const offset=bone('Glove.L').worldToLocal(deck.getWorldPosition(new T.Vector3()))
  assert.ok(offset.length()<.001)
  frame(left,right,{motion:null})
  assert.ok(bone('Glove.R').worldToLocal(deck.getWorldPosition(new T.Vector3())).length()<.001)
})

test('two hands projected onto the same chest point maintain space for both gloves', t=>{
  const {frame}=track(t)
  for(const lean of [-.14,0,.14]){
    const p=frame(palm(.49+lean,.13),palm(-.49+lean,.13))
    assert.ok(p.left.distanceTo(p.right)>.099,'crossed gloves overlapped at '+p.left.distanceTo(p.right))
  }
})

test('a camera pinch joins the selected thumb and index without dropping the arm or closing the other fingers',t=>{
  const {body,frame,bone} = track(t,-113)
  for(const leftHanded of [true,false]) {
    const motion = { webcam:true,leftHanded,left:palm(-.37,.22),right:palm(.47,.38) }
    const side = leftHanded ? 'left' : 'right'
    const index = leftHanded ? 0 : 1
    const hand = bone(leftHanded ? 'Glove.L':'Glove.R')
    const before = frame(null,null,{motion})
    motion[side].pinch = true
    motion.firing = true
    const pressed = frame(null,null,{motion,trigger:true,fireAge:.04})
    assert.ok(pressed[side].distanceTo(before[side])<.02,'arm moved off the tracked wrist')
    const tip = hand.worldToLocal(bone('pulseFlash').getWorldPosition(new T.Vector3()))
    assert.ok(Math.abs(tip.x)>.034 && tip.z>-.08 && tip.z<-.04)
    assert.ok(body.morphTargetInfluences[index]>.8)
    assert.ok(body.morphTargetInfluences[index+4]>.96)
    assert.equal(body.morphTargetInfluences[5-index],0)
    const shape = body.geometry.morphAttributes.position[index+4]
    const { skinIndex,position } = body.geometry.attributes
    let atContact = 0
    for(let i=0;i<shape.count;i++) {
      const delta = new T.Vector3().fromBufferAttribute(shape,i)
      if(delta.length()<.0001) continue
      assert.equal(body.skeleton.bones[skinIndex.getX(i)],hand)
      const contact = delta.add(new T.Vector3().fromBufferAttribute(position,i))
      if(contact.distanceTo(tip)<.015) atContact++
    }
    assert.ok(atContact>=8,'pads missed the launch point')
    frame(null,null,{motion:null,wrist:false})
    assert.equal(body.morphTargetInfluences.length,2)
    assert.ok(body.morphTargetInfluences.every(v=>v===0))
  }
})

test('each shoulder lifts with an overhead reach and rolls forward across the body, independently', t=>{
  const {frame,bone} = track(t)
  for(const side of [-1,1]) {
    const left = side===-1
    const other = palm(-.25*side,-.94)
    const location = arm => bone(arm).position.clone()
    const shoulder = left?'Shoulder.L':'Shoulder.R'
    const resting = left?'Shoulder.R':'Shoulder.L'
    const move = (x,y) => {
      const reaching = palm(x*side,y)
      frame(left?reaching:other,left?other:reaching)
      return location(shoulder)
    }
    const low = move(.21,-.91), idle = location(resting)
    const high = move(.19,1.12)
    assert.ok(high.y-low.y>.039 && high.y-low.y<.068)
    assert.ok(location(resting).distanceTo(idle)<.002)
    const forward = move(-.79,.22)
    assert.ok(forward.z<low.z-.024)
    assert.ok(Math.abs(forward.x)<Math.abs(low.x)-.01)
    frame(null,null,{motion:null},55)
    assert.ok(Math.abs(location(shoulder).y-.475)<.001)
  }
})

test('a missed observation leaves the visible hand in place while releasing the pinch and then lowering smoothly', t=>{
  const {frame,body}=track(t)
  const hand=palm(.41,.61,{pinch:true})
  const held=frame(null,hand)
  const missed=frame(null,null,{},3)
  assert.ok(missed.right.distanceTo(held.right)<.018)
  assert.ok(body.morphTargetInfluences[5]<.31)
  const found=frame(null,palm(.41,.61),{},2)
  assert.ok(found.right.distanceTo(held.right)<.018)
  const recovered=frame(null,null,{},52)
  const baseline=frame(null,null,{motion:null})
  assert.ok(recovered.right.distanceTo(baseline.right)<.001)
})

test('while walking, unobserved hands swing opposite the feet, leaving each measured wrist independent',t=>{
  const {frame,bone}=track(t)
  frame(null,null)
  let counter=0, frames=0, reach=0
  const xz = name => bone(name).getWorldPosition(new T.Vector3())
  for(let i=0;i<125;i++) {
    const hands=frame(null,null,{speed:3.2,forward:1},1)
    if(i<15)continue
    const legs=xz('Shoe.R').z-xz('Shoe.L').z
    if(Math.abs(legs)>.225) {
      if((hands.right.z-hands.left.z)*legs<0)counter++
      frames++
    }
    for(const side of ['L','R'])for(const boneName of ['Sleeve','Forearm'])reach=Math.max(reach,bone(boneName+'.'+side).scale.y)
  }
  assert.ok(frames>40 && counter/frames>.84,'opposing swing '+counter+'/'+frames)
  assert.ok(reach<1.035)
  for(const left of [false,true]) {
    const raised=palm(left?-.4:.4,.73)
    const hands=frame(left?raised:null,left?null:raised,{speed:5.8,forward:1})
    assert.ok((hands.right.y-hands.left.y)*(left?-1:1)>.36)
  }
})
