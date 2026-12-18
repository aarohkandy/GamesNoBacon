import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createAvatar } from '../client/models.js'
import { createGauntlet } from '../client/gloves.js'
import { buildGlove } from '../../src/gloveModel.ts'

test('in tracked mode, a player joining a bot slot carries the selected wrist coil and fires from the right index',()=>{
  const actor=createAvatar('a',1)
  const mount=actor.group.getObjectByName('Tagger mount')
  const hand=actor.group.getObjectByName('Glove.R')
  const point=()=>hand.worldToLocal(actor.muzzle.getWorldPosition(new T.Vector3()))
  const tick=(bot,gun,extra={})=>actor.update({id:bot?1:11,bot,wrist:!bot,gun,alive:true,fireAge:.02,...extra},1/60)
  tick(true,'vector')
  const gun=actor.muzzle.parent
  for(const id of ['vector','prism','gust','pulse']){
    for(const pose of [{aim:true,pitch:.48},{speed:5.4},{reload:.6,reloadTime:1},{crouch:true}]){
      tick(false,id,pose)
      const active=mount.children.filter(c=>c.visible)
      assert.equal(active.length,1)
      assert.equal(active[0].name,'Wrist / '+id)
      const tip=point()
      assert.ok(tip.distanceTo(new T.Vector3(.021,.041,-.14))<.005,'shot missed the index '+tip.toArray())
      assert.ok(!gun.visible)
      let calls=0,triangles=0
      active[0].traverse(m=>{if(m.isMesh&&m.parent.name!=='pulseFlash'){calls++;triangles+=m.geometry.index.count/3}})
      assert.equal(calls,2)
      assert.ok(triangles<800,'wrist budget '+triangles)
    }
  }
  tick(true,'vector')
  assert.equal(actor.muzzle.parent,gun)
  assert.ok(gun.visible)
  actor.dispose()
})

test('the taped finger and stitched knuckles move on their own bones in the original draw',()=>{
  for(const left of [true,false]){
    const hand=createGauntlet(left)
    const {geometry}=hand.frame.getObjectByProperty('isSkinnedMesh',true)
    const original=buildGlove(!left).root.getObjectByProperty('isSkinnedMesh',true).geometry
    const {position,finish,skinIndex,skinWeight}=geometry.attributes
    const bound=new Set()
    for(let i=original.attributes.position.count;i<position.count;i++){
      bound.add(skinIndex.getX(i))
      assert.equal(skinWeight.getX(i),1)
      assert.equal(finish.getX(i),1,'binding should read as cloth')
      assert.ok(finish.getY(i)>.8&&finish.getZ(i)===0)
    }
    assert.deepEqual(bound,new Set(left?[3,4,7,10,13,16]:[4,7,10,13,16]))
    assert.ok((geometry.index.count-original.index.count)/3<1100)
    assert.equal(geometry.groups.length,0)
    hand.dispose()
  }
})
