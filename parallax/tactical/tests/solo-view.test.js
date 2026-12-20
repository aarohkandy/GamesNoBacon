import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { activateMap } from '../shared/arena.js'
import { traceShot } from '../shared/physics.js'
import { createFollow } from '../client/explore/follow.js'
import { canSwitch, createSoloView, sightPoint } from '../client/solo-view.js'

const me={id:1,x:0,y:0,z:36,yaw:0,pitch:0,alive:true,team:'a'}
const bot={...me,id:2,z:32,team:'b',bot:true}
const match={mode:'solo',phase:'live',players:[me,bot]}

test('keep buy greetings, multiplayer, disabled controls and spectating independent',()=>{
  assert.equal(canSwitch(match,me,true),true)
  for(const phase of ['buy','end','finished','practice'])assert.ok(!canSwitch({...match,phase},me,true))
  for(const mode of ['lan','explore','private'])assert.ok(!canSwitch({...match,mode},me,true))
  assert.ok(!canSwitch(match,me,false))
  assert.ok(!canSwitch(match,{...me,alive:false},true))
  assert.ok(!canSwitch(match,{...me,waiting:true},true))
  const solo=createSoloView({style:{}},{style:{}})
  assert.equal(solo.state(match,me,1),match)
  solo.toggle()
  assert.ok(solo.state(match,me,1).follow)
  assert.equal(solo.state(match,bot,1),match)
  assert.ok(!match.follow)
  solo.reset()
  assert.ok(!solo.enabled)
})

test('both shoulder views project the same true shot at near, mid and far ranges',()=>{
  activateMap('quad')
  for(const left of [true,false])for(const d of [1.3,3,7,12,20]){
    const camera=new T.PerspectiveCamera(72,16/10,.055,1100)
    camera.position.set(me.x,1.55,me.z)
    const follow=createFollow()
    assert.ok(follow(camera,me,.016,14,left))
    camera.updateMatrixWorld()
    const target={...bot,z:me.z-d}
    const shot=traceShot(me,[target])
    assert.equal(shot.hit,target)
    const project=(x,y,z)=>new T.Vector3(x,y,z).project(camera)
    const p=sightPoint(me,[target],project)
    assert.ok(p)
    const ray=new T.Raycaster()
    ray.setFromCamera({x:p.x/50-1,y:1-p.y/50},camera)
    assert.ok(ray.ray.distanceToPoint(new T.Vector3(shot.x,shot.y,shot.z))<.00001)
    if(d<7)assert.equal(p.x>50,left)
    assert.deepEqual(sightPoint(me,[{...target,hidden:true}],project),sightPoint(me,[],project))
  }
})

test('focusing, losing the camera arm and leaving the match re-center both marks',()=>{
  const reticle={style:{}},hit={style:{}}
  const solo=createSoloView(reticle,hit)
  const renderer={following:true,project:()=>({x:-.2,y:.12,z:.5})}
  solo.toggle()
  const view=solo.state(match,me,1)
  solo.afterDraw(renderer,view,me)
  assert.deepEqual(reticle.style,{left:'40.000%',top:'44.000%'})
  assert.deepEqual(hit.style,reticle.style)
  solo.afterDraw({...renderer,following:false},view,me)
  assert.deepEqual(reticle.style,{left:'',top:''})
  solo.afterDraw(renderer,view,me)
  solo.reset()
  assert.deepEqual(hit.style,{left:'',top:''})
})
