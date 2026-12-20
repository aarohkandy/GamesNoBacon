import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { activateMap } from '../shared/arena.js'
import { cameraTravel } from '../shared/physics.js'
import { createFollow } from '../client/explore/follow.js'
import { createExpedition } from '../client/explore/expedition.js'

function scout(){
  activateMap('quad')
  return createExpedition(null)
}

test('view switches on a deliberate wave, with no change to movement or tags',()=>{
  const {game,update,player}=scout()
  const input={yaw:0,pitch:0,focus:true,wave:true}
  assert.equal(update(.02,input,false).switched,false)
  assert.ok(!game.follow)
  assert.ok(update(.02,input,true).switched)
  assert.ok(game.follow)
  const {x,z}=player
  update(.02,{...input,wave:false},true)
  assert.ok(game.follow)
  assert.deepEqual([x,z],[player.x,player.z])
  update(.02,input,true)
  assert.ok(!game.follow)
})

test('shoulder camera projects the same ray and returns for focus or a ride',()=>{
  const {player}=scout(),camera=new T.PerspectiveCamera(72,16/9,.055,1100)
  const follow=createFollow()
  for(const left of [false,true]){
    camera.position.set(player.x,1.55,player.z)
    camera.rotation.set(0,0,0,'YXZ')
    const aim=camera.position.clone().add(new T.Vector3(0,0,-14))
    assert.ok(follow(camera,player,.016,14,left))
    camera.updateMatrixWorld()
    assert.equal(camera.position.x<player.x,left)
    const point=aim.project(camera)
    assert.ok(Math.hypot(point.x,point.y)<.000001)
    assert.ok(!follow(camera,{...player,aim:true},.016,14,left))
    assert.ok(!follow(camera,null,.016,14,left))
  }
})

test('wall, floor and ceiling occlusion contract the arm before crossing a surface',()=>{
  scout()
  assert.ok(cameraTravel({x:0,y:1.6,z:36},{x:0,y:-4,z:0})<.4)
  const towardTower=cameraTravel({x:-45,y:1.6,z:-66},{x:0,y:0,z:-4})
  assert.ok(towardTower>.25 && towardTower<.375)
  const towardRoof=cameraTravel({x:0,y:12,z:-15},{x:0,y:3,z:0})
  assert.ok(Math.abs(towardRoof-.88)<.001)
})
