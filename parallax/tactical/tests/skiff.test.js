import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { boxes, spawns } from '../shared/cape.js'
import { flightPose, launchKestrel } from '../client/kestrel.js'
import { launchSkiff, skiffPose } from '../client/skiff.js'

function fixture() {
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(72,16/9,.055,1100)
  const update=launchSkiff(scene)
  const group=scene.getObjectByName('Swift 07 / transfer patrol')
  const hull=scene.getObjectByName('Swift 07 / inspection skiff')
  camera.position.set(0,1.55,29)
  camera.updateMatrixWorld()
  return {scene,camera,update,group,hull}
}
const buy=(remaining=9)=>({phase:'buy',remaining,round:1})

test('brushed shell has consistent surface normals and the moving optics stay batched',t=>{
  const {group,hull}=fixture()
  const {geometry,material}=hull
  const {position,normal,uv}=geometry.attributes
  assert.equal(material.map.colorSpace,T.SRGBColorSpace)
  assert.equal(material.normalMap.colorSpace,T.NoColorSpace)
  assert.equal(material.roughnessMap,material.metalnessMap)
  assert.equal(material.flatShading,false)
  for(const attr of [normal,uv]){
    assert.equal(attr.count,position.count)
    assert.ok(attr.array.every(Number.isFinite))
  }
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3()
  const indices=geometry.index.array
  let curved=0
  for(let i=0;i<indices.length;i+=3){
    a.fromBufferAttribute(position,indices[i])
    b.fromBufferAttribute(position,indices[i+1])
    c.fromBufferAttribute(position,indices[i+2])
    const face=b.sub(a).cross(c.sub(a)).normalize()
    for(let j=0;j<3;j++){
      n.fromBufferAttribute(normal,indices[i+j])
      assert.ok(Math.abs(n.length()-1)<.0001)
      assert.ok(n.dot(face)>.9,'normal follows outward winding')
      if(n.dot(face)<.999)curved++
    }
  }
  assert.ok(curved>300,'nacelles have curved shading')
  const optics=group.children[1]
  const triangles=(indices.length+optics.geometry.index.count)/3
  t.diagnostic(triangles+' triangles across '+group.children.length+' skiff meshes')
  assert.ok(triangles<3000)
  assert.equal(optics.material.depthWrite,false)
  assert.equal(optics.material.forceSinglePass,true)
  assert.deepEqual([...new Set(optics.geometry.attributes.mode.array)],[0,1,2,3])
  assert.equal(group.children.length,2)
})

for(const team of ['a','b']){
  const side=team==='a'?'Arrivals':'Command'
  test(side+' patrol crosses each spawn view between the score and reticle',()=>{
    const {scene,camera,update,group,hull}=fixture()
    const leader=spawns[team][0]
    camera.position.z=leader.z
    camera.rotation.y=leader.yaw
    camera.updateMatrixWorld()
    assert.ok(update(5,buy(10),camera).pan<-.45)
    const pass=update(6,buy(),camera)
    assert.ok(pass.distance<4.5 && Math.abs(pass.pan)<.001)
    scene.updateMatrixWorld(true)
    assert.ok(group.visible)
    const projected=new T.Box3(),point=new T.Vector3()
    const position=hull.geometry.attributes.position
    for(const {x,z} of spawns[team]) {
      camera.position.set(x,1.55,z)
      camera.updateMatrixWorld()
      projected.makeEmpty()
      for(let i=0;i<position.count;i++){
        point.fromBufferAttribute(position,i).applyMatrix4(hull.matrixWorld).project(camera)
        projected.expandByPoint(point.set(720*(point.x+1),405*(1-point.y),point.z))
      }
      assert.ok(projected.min.y>79 && projected.max.y<369,'protect HUD and eye-level line of sight')
      assert.ok(projected.min.x>0 && projected.max.x<1440,'visible from every '+side+' slot')
      if(x===0){
        assert.ok(projected.max.x-projected.min.x>480)
        assert.ok(projected.max.y-projected.min.y>175)
      }
    }
    camera.position.set(leader.x,1.55,leader.z)
    camera.updateMatrixWorld()
    assert.ok(update(7,buy(8),camera).pan>.45)
    assert.equal(group.children.length,2)
    assert.ok(hull.geometry.index.count/3<3000)
    assert.equal(group.children[1].userData.skipDeckReflection,true)
    const shader={...T.ShaderLib.standard}
    hull.material.onBeforeCompile(shader,{})
    assert.match(shader.vertexShader,/vBurn = emission/)
    assert.match(shader.fragmentShader,/totalEmissiveRadiance \+= diffuseColor.rgb \* vBurn/)
  })

  test(side+' complete sweep of the real hull clears people and station collision plus installation margins',()=>{
    const {group,hull}=fixture()
    const obstacles=boxes.map(b=>new T.Box3().setFromCenterAndSize(
      new T.Vector3(b.x,b.y+b.h/2,b.z),new T.Vector3(b.w+.6,b.h+1,b.d+.6)))
    const bounds=new T.Box3()
    const direction=team==='a'?1:-1
    let lastX=-Infinity
    for(let i=-357;i<=357;i++){
      const p=skiffPose(i/60,team==='b')
      assert.ok(p.x*direction>lastX && p.speed>2.7 && p.speed<17)
      group.scale.setScalar(p.scale)
      group.position.set(p.x,p.y,p.z)
      group.rotation.set(p.roll,p.yaw,p.pitch,'YZX')
      group.updateMatrixWorld(true)
      bounds.setFromObject(hull,true)
      assert.ok(bounds.min.y>2.22)
      assert.ok(obstacles.every(box=>!bounds.intersectsBox(box)), 'no overlap at tick '+i)
      for(const {x,z} of spawns[team]){
        assert.ok(bounds.distanceToPoint(new T.Vector3(x,1.55,z))>2.4)
      }
      lastX=p.x*direction
    }
  })
}

test('the skiff is absent outside buy, leaves the existing relief flight intact and pans with the listener',t=>{
  t.mock.method(GLTFLoader.prototype,'load',(url,ready)=>{
    assert.equal(url,'/models/kestrel.glb')
    ready({scene:new T.Group()})
  })
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(72,16/9,.055,1100)
  camera.position.set(0,1.55,29)
  camera.updateMatrixWorld()
  const update=launchKestrel(scene)
  const flight=scene.getObjectByName('Kestrel / relief flight')
  const patrol=scene.getObjectByName('Swift 07 / transfer patrol')
  assert.equal(update(5,null,camera),null)
  assert.ok(flight.visible&&!patrol.visible)
  const pose=flightPose(5)
  assert.deepEqual(flight.position.toArray(),[pose.x,pose.y,pose.z])
  assert.ok(update(5,buy(10),camera).pan<-.45)
  const {distance,pan,speed}=update(6,buy(),camera)
  assert.ok(distance>3.5&&distance<4.5 && Math.abs(pan)<.001 && speed<3)
  assert.ok(update(7,buy(8),camera).pan>.45)
  camera.rotation.y=Math.PI
  camera.updateMatrixWorld()
  assert.ok(update(7,buy(8),camera).pan<-.45)
  assert.equal(patrol.visible,false)
  assert.equal(update(8,{phase:'live',remaining:9},camera),null)
  assert.equal(patrol.visible,false)
  camera.rotation.y=0
  camera.updateMatrixWorld()
  update(9,buy(),camera)
  assert.equal(patrol.visible,true)
  assert.equal(update(9.1,null,camera),null)
  assert.equal(patrol.visible,false)
})
