import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { buildCanopy } from '../client/canopy.js'
import { boxes, spawns } from '../shared/ridge.js'

function fixture(quality){
  const group = new T.Group()
  const update=buildCanopy(group,quality)
  group.updateMatrixWorld(true)
  const leaves=group.getObjectByName('Rain District / windblown leaves')
  return {group,leaves,update}
}

test('parapet gardens fit three draw batches and stay overhead on both presets',()=>{
  const costs=[]
  for(const level of ['low','high']){
    const {group,leaves}=fixture(level)
    let draws=0,triangles=0
    group.traverse(mesh=>{
      if(!mesh.isMesh)return
      const geo=mesh.geometry
      draws++
      triangles+=geo.index.count/3
      for(const field of Object.values(geo.attributes)){
        assert.equal(field.count,geo.attributes.position.count)
        assert.ok(field.array.every(Number.isFinite))
      }
      assert.ok(geo.index.array.every(k=>k<geo.attributes.position.count))
      geo.computeBoundingBox()
      assert.ok(geo.boundingBox.min.y>3.65,'preserve the route and shop signs')
    })
    assert.equal(draws,3)
    assert.ok(triangles<(level==='low'?7000:18000),level+': '+triangles)
    assert.equal(leaves.material.side,T.DoubleSide)
    assert.equal(leaves.userData.skipDeckReflection,level==='low')
    costs.push(triangles)
  }
  assert.ok(costs[0]<costs[1]*.58)
})

test('every fixture is fastened to a real roof edge',()=>{
  const {group}=fixture('high')
  const lamp=group.getObjectByName('Rain District / parapet gardens / lamp')
  const {position,normal}=lamp.geometry.attributes
  assert.ok(position.count>=80)
  const p=new T.Vector3(),n=new T.Vector3()
  for(let i=0;i<position.count;i+=4){
    p.fromBufferAttribute(position,i)
    n.fromBufferAttribute(normal,i)
    // Project the front service light back through the lip to its wall.
    p.addScaledVector(n,-.53)
    assert.ok(boxes.some(box=>['lodge','canopy'].includes(box.kind)&&
      Math.abs(box.y+box.h-p.y)<.04 && Math.abs(box.x-p.x)<box.w*.5 &&
      Math.abs(box.z-p.z)<box.d*.5),'unsupported lamp at '+p.toArray())
  }
})

test('from South Quay both storefronts and the exchange frame a clear central opening',()=>{
  const {leaves}=fixture('medium')
  const start=spawns.a[0]
  const camera=new T.PerspectiveCamera(72,16/9,.055,1100)
  camera.position.set(start.x,1.55,start.z)
  camera.updateMatrixWorld()
  const fields=[0,0,0]
  const p=new T.Vector3()
  const positions=leaves.geometry.attributes.position
  for(let i=0;i<positions.count;i++){
    p.fromBufferAttribute(positions,i)
    if(p.z<6||p.z>=start.z)continue
    const index=p.z>17?(p.x<0?0:1):Math.abs(p.x)<8?2:-1
    if(index<0)continue
    p.project(camera)
    if(Math.abs(p.x)<.99&&Math.abs(p.y)<1){
      assert.ok(p.y>.17,'gardens should not cut into the aiming line')
      fields[index]++
    }
  }
  assert.ok(fields.every(n=>n>120),'visible foliage vertices by facade '+fields)
})

test('wind moves the tips with one uniform and no geometry reallocation',()=>{
  const {leaves,update}=fixture('medium')
  const geometry=leaves.geometry
  const shader={vertexShader:'#include <begin_vertex>',uniforms:{}}
  leaves.material.onBeforeCompile(shader)
  assert.match(shader.vertexShader,/transformed\.xz/)
  const {flex}=geometry.attributes
  assert.ok(flex.array.some(v=>v===0))
  assert.ok(flex.array.some(v=>v===1))
  for(const t of [.1,10,105]){
    update(t,null)
    assert.equal(shader.uniforms.canopyClock.value,t)
    assert.equal(leaves.geometry,geometry)
    assert.equal(geometry.attributes.position.version,0)
  }
})
