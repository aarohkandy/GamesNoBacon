import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { activateMap,activateExplore } from '../shared/arena.js'
import { cameraTravel } from '../shared/physics.js'
import { GEAR } from '../shared/gear.js'
import { createFieldView } from '../client/field-view.js'

function setup(t){
  activateMap('quad')
  const lens=new T.PerspectiveCamera(68,16/9,.01,5)
  const sceneCamera=new T.PerspectiveCamera(72,16/9,.055,1100)
  const rig=createFieldView(lens)
  t.after(rig.dispose)
  const carry=rig.group.getObjectByName('Field carry')
  const tick=(state,n=1)=>{
    for(let i=0;i<n;i++)rig.update({worldCamera:sceneCamera,time:1,...state},1/60)
    lens.updateMatrixWorld(true)
  }
  const muzzle=()=>{
    const item=carry.children.find(child=>child.visible&&child.getObjectByName('pulseFlash'))
    const flash=item.getObjectByName('pulseFlash')
    return flash.getWorldPosition(new T.Vector3())
  }
  const sight=()=>{
    const ray=new T.Raycaster()
    ray.setFromCamera(new T.Vector2(),lens)
    const list=[]
    carry.traverseVisible(node=>{ if(node.isMesh)list.push(node) })
    return ray.intersectObjects(list,false).map(hit=>hit.object.name)
  }
  const check=(firing=false)=>{
    if(!firing)assert.ok(sight().every(name=>name==='Sight glass'))
    const point=muzzle(),screen=point.clone().project(lens)
    assert.ok(Math.hypot(2*rig.tip.x-1-screen.x,1-2*rig.tip.y-screen.y)<1e-6)
    const localOffset=point.applyQuaternion(sceneCamera.quaternion)
    assert.equal(cameraTravel(sceneCamera.position,localOffset,.015),1)
  }
  sceneCamera.position.set(-10,1.55,49.64)
  sceneCamera.rotation.y=Math.PI
  return {sceneCamera,carry,tick,check,sight,rig}
}

test('a flush wall pulls in the field carry immediately and lifts the barrel off the sight line',t=>{
  const {sceneCamera,carry,tick,check}=setup(t)
  for(const gun of Object.keys(GEAR)){
    sceneCamera.position.z=47
    tick({gun},60)
    const rest=carry.rotation.x
    assert.equal(carry.scale.x,1)
    sceneCamera.position.z=49.64
    tick({gun})
    check()
    assert.ok(carry.scale.x<.6)
    tick({gun},40)
    assert.ok(carry.rotation.x>rest+.29)
    check()
    assert.equal(sceneCamera.position.z,49.64)
    sceneCamera.rotation.y=0
    tick({gun},60)
    assert.ok(Math.abs(carry.rotation.x-rest)<.001)
    assert.equal(carry.scale.x,1)
    sceneCamera.rotation.y=Math.PI
  }
})

test('aim, flash and the firing ray stay registered against walls and while crouched',t=>{
  const {sceneCamera,rig,tick,check,sight}=setup(t)
  for(const gun of Object.keys(GEAR)){
    for(const pitch of [0,.65,-.89]){
      sceneCamera.rotation.set(pitch,Math.PI-.28,.02,'YXZ')
      sceneCamera.position.y=pitch<0?.84:1.55
      tick({gun},60)
      check()
      tick({gun,aim:true},60)
      const center=rig.tip.clone()
      check()
      tick({gun,aim:true,worldCamera:null})
      assert.ok(rig.tip.distanceTo(center)<1e-6)
      tick({gun,aim:true,fireAge:.03})
      const fired=rig.tip.clone(),recoil=sight()
      check(true)
      tick({gun,aim:true,fireAge:.03,worldCamera:null})
      assert.ok(rig.tip.distanceTo(fired)<1e-6)
      assert.deepEqual(sight(),recoil)
    }
  }
})

test('explore extensions participate and tracked hands keep their independent pose',t=>{
  const {sceneCamera,carry,rig,tick,check}=setup(t)
  activateExplore('quad')
  sceneCamera.position.set(-45,1.57,-67.1)
  sceneCamera.rotation.set(0,0,0)
  tick({gun:'vector'},45)
  check()
  assert.ok(carry.scale.x<.6)
  tick({gun:'vector',motion:{webcam:true}},2)
  assert.equal(carry.visible,false)
  assert.ok(rig.group.scale.equals(new T.Vector3(1,1,1)))
  tick({gun:'vector',worldCamera:null},1)
  assert.equal(carry.visible,true)
  assert.equal(carry.scale.x,1)
})

test('the support cuff stays outside a wall even when looking diagonally above it',t=>{
  const {sceneCamera,carry,tick}=setup(t)
  const p=new T.Vector3()
  for(const gun of Object.keys(GEAR)){
    for(const aim of [false,true]){
      sceneCamera.rotation.set(.85,Math.PI-(aim?.8:.6)*Math.PI*.46,0,'YXZ')
      tick({gun,aim},45)
      let min=Infinity,count=0
      carry.traverseVisible(node=>{
        if(node.name!=='support/remote')return
        const attr=node.geometry.attributes.position
        for(let i=0;i<attr.count;i++){
          p.fromBufferAttribute(attr,i).applyMatrix4(node.matrixWorld)
          if(p.z>-.01)continue
          p.applyQuaternion(sceneCamera.quaternion).add(sceneCamera.position)
          min=Math.min(min,50-p.z)
          count++
        }
      })
      assert.ok(count>0&&min>.005,gun+' clearance '+min)
    }
  }
})

test('crouching behind waist-high cover and standing again do not move the world camera',t=>{
  const {sceneCamera,carry,tick,check}=setup(t)
  sceneCamera.rotation.set(0,0,0)
  sceneCamera.position.set(3.4,1.55,33.46)
  const gun='vector'
  tick({gun},30)
  const clear=carry.rotation.x
  assert.equal(carry.scale.x,1)
  sceneCamera.position.y=1.02
  tick({gun},30)
  check()
  assert.ok(carry.rotation.x>clear+.24)
  assert.ok(carry.scale.x<.68)
  assert.deepEqual(sceneCamera.position.toArray(),[3.4,1.02,33.46])
  sceneCamera.position.y=1.55
  tick({gun},50)
  assert.ok(Math.abs(carry.rotation.x-clear)<.001)
})
