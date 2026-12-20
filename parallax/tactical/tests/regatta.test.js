import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { shore } from '../client/quad/mercer.js'
import { sweep } from '../client/quad/sweep.js'
import { regatta } from '../client/quad/regatta.js'

test('pins anchor each stroke through catch, drive, finish and feather',()=>{
  for(const side of [-1,1]){
    const start=sweep(0,4.3,side)
    const finish=sweep(.399,4.3,side)
    assert.ok(start.tip.z-finish.tip.z>3)
    assert.ok(finish.hips.z-start.hips.z>.5)
    assert.ok(start.chest.z<start.hips.z && finish.chest.z>finish.hips.z)
    for(let i=0;i<600;i++){
      const t=i/600
      const {limbs,pin,tip,drive,feather}=sweep(t,4.3,side)
      assert.ok(pin.equals(start.pin))
      assert.ok(Math.abs(pin.distanceTo(tip)-2.62)<.00001)
      if(drive)assert.ok(tip.y<0 && feather===0)
      if(t>.52&&t<.85)assert.ok(tip.y>.2 && feather>1.35)
      for(const {kneeBase,knee,foot,shoulder,elbow,hand} of limbs){
        assert.ok(Math.abs(knee.distanceTo(kneeBase)-.448)<.00001)
        assert.ok(Math.abs(knee.distanceTo(foot)-.433)<.00001)
        assert.ok(Math.abs(shoulder.distanceTo(elbow)-.335)<.00001)
        assert.ok(Math.abs(elbow.distanceTo(hand)-.356)<.00001)
      }
    }
  }
})

test('regatta is bounded, crew matrices are finite and boat passes clear the walkway',()=>{
  for(const low of [true,false]){
    const group=new T.Group(),camera=new T.PerspectiveCamera()
    const step=regatta(group,low)
    camera.position.set(0,1.54,-139)
    let closest=Infinity
    for(let i=0;i<240;i++){
      step(i*.1,camera,false)
      const boats=group.children
      assert.equal(boats.length,2)
      assert.ok(boats[0].position.distanceTo(boats[1].position)>7.4)
      closest=Math.min(closest,boats[0].position.distanceTo(camera.position))
      for(const boat of boats){
        assert.ok(boat.position.z<-146)
        assert.ok(boat.children.length<=6)
        for(const part of boat.children){
          if(!part.isInstancedMesh)continue
          assert.ok(part.count>0 && part.count<=part.instanceMatrix.count)
          assert.ok(part.instanceMatrix.array.every(Number.isFinite))
        }
      }
    }
    assert.ok(closest<10)
    camera.position.z=0
    step(25,camera,false)
    assert.ok(group.children.every(b=>!b.visible))
  }
})

test('the ice surface stays behind the entire walkable lake and clears its foothills',async()=>{
  const file=await readFile(new URL('../../public/quad/rainier.glb',import.meta.url))
  const model=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')
  const {geometry:g}=model.scene.children[0]
  assert.ok(g.attributes.position.count<=65535)
  assert.equal(g.attributes.color.count,g.attributes.position.count)
  assert.ok(g.index.array.every(x=>x<g.attributes.position.count))
  g.computeBoundingBox()
  assert.ok(g.boundingBox.max.z<-240)
  assert.ok(g.boundingBox.max.y>82 && g.boundingBox.max.y<95)
  assert.ok(g.boundingBox.min.z>-740)
})

test('the far shore clears both turning circles including blades and bow',()=>{
  for(let k=0;k<360;k++){
    const angle=k*Math.PI/180
    const x=136*Math.sin(angle)
    const z=-146.9-8.72-26*(1-Math.cos(angle))
    for(const offset of [-10,0,10]){
      let previous=Infinity
      for(let i=0;i<=7;i++){
        const point=shore(x+offset,i/7)
        assert.ok(point.every(Number.isFinite))
        assert.ok(point[2]<z-10)
        assert.ok(point[2]<previous)
        previous=point[2]
      }
    }
  }
})
