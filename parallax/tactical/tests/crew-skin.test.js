import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { sweep } from '../client/quad/sweep.js'
import { bladePose,crew,strokeOffset } from '../client/quad/oars.js'
import { thwarts } from '../client/quad/rowing-shell.js'

const palette={top:0x42245f,trim:0xffc654,blade:0x502174}
const vec=()=>new T.Vector3()
const near=(a,b,tolerance=1e-6)=>assert.ok(a.distanceTo(b)<tolerance)
const distance=(p,a,b)=>new T.Line3(a,b).closestPointToPoint(p,true,vec()).distanceTo(p)

test('the crew opens both arms at the catch and clears the knees all the way through recovery',()=>{
  for(const side of [-1,1]){
    let last=sweep(0,0,side)
    for(let j=0;j<=500;j++){
      const phase=j/500
      const p=sweep(phase,0,side)
      const outer=p.limbs[side===1?0:1]
      for(const [i,{knee,hand,elbow,shoulder}] of p.limbs.entries()){
        if(phase<.18)assert.ok(shoulder.distanceTo(hand)>.67)
        if(phase>=.345&&phase<=.5)assert.ok(knee.y<.30)
        assert.ok(distance(knee,p.pin,outer.hand)>.102)
        assert.ok(distance(knee,elbow,hand)>.112)
        for(const leg of p.limbs)assert.ok(distance(hand,leg.kneeBase,leg.knee)>.115)
        near(elbow,last.limbs[i].elbow,.016)
      }
      near(p.head,last.head,.014)
      last=p
    }
  }
})

test('all eight athletes share one weighted draw and remain inside their culling bounds',()=>{
  for(const low of [true,false]){
    const group=new T.Group(),row=crew(group,palette,low)
    const body=group.getObjectByName('UW / racing crew')
    assert.equal(group.children.length,3)
    assert.ok(body.isSkinnedMesh&&body.castShadow)
    assert.equal(body.skeleton.bones.length,160)
    const {attributes:a,index}=body.geometry
    assert.ok(index.array.every(k=>k<a.position.count))
    assert.ok(a.skinIndex.array.every(k=>k<body.skeleton.bones.length))
    assert.ok(a.normal.array.every(Number.isFinite))
    let blended=0
    for(let i=0;i<a.position.count;i++){
      const w=a.skinWeight.getY(i)
      assert.ok(Math.abs(a.skinWeight.getX(i)+w-1)<1e-6)
      if(w>0&&w<1)blended++
    }
    assert.ok(blended>600)
    const p=vec()
    for(const phase of [0,.17,.26,.399,.58,.73,.91]){
      row(phase)
      group.updateMatrixWorld(true)
      for(let i=0;i<a.position.count;i+=5){
        body.getVertexPosition(i,p)
        assert.ok(body.boundingSphere.containsPoint(p)&&body.boundingBox.containsPoint(p))
      }
    }
  }
})

test('a replayed stroke aligns the actual grip bones and cambered spoons with the water sampler',()=>{
  const boat=new T.Group(),advance=crew(boat,palette,false)
  const body=boat.getObjectByName('UW / racing crew')
  const oars=boat.getObjectByName('UW / sweep oars')
  const matrix=new T.Matrix4(),centre=vec(),axis=vec(),across=vec()
  const capture=phase=>{
    advance(phase)
    boat.updateMatrixWorld(true)
    body.skeleton.update()
    return Array.from(body.skeleton.boneMatrices)
  }
  const start=capture(.143)
  for(const phase of [0,.21,.399,.46,.7,.92]){
    capture(phase)
    for(const [i,{side,z}] of thwarts.entries()){
      const p=sweep((phase+strokeOffset(i)+1)%1,z,side)
      const drive=bladePose(phase,i,centre,axis,across)
      assert.equal(drive,p.drive)
      oars.getMatrixAt(i,matrix)
      near(centre,vec().set(0,0,2.38).applyMatrix4(matrix))
      near(axis,vec().setFromMatrixColumn(matrix,2))
      near(across.multiplyScalar(side),vec().setFromMatrixColumn(matrix,1))
      near(p.pin,vec().setFromMatrixPosition(matrix))
      const at=name=>body.skeleton.getBoneByName('Seat '+(i+1)+' / '+name).position
      near(at('Head'),p.head)
      for(const [j,limb] of p.limbs.entries()){
        const s=j?'.R':'.L'
        near(at('Grip'+s),limb.hand)
        near(at('Elbow'+s),limb.elbow)
        near(at('Knee'+s),limb.knee)
        near(at('Shoe'+s),limb.foot)
        near(at('Shoulder'+s),limb.shoulder)
        const offset=(j===0?-1:1)===side?-.877:-1.113
        near(at('Grip'+s),vec().set(0,0,offset).applyMatrix4(matrix))
      }
    }
  }
  assert.deepEqual(capture(.143),start)
})
