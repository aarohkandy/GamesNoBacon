import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { westernGulls } from '../client/bay-gulls.js'
import { bayExplore } from '../shared/bay-explore.js'

test('Gulls bank along continuous circuits and clear every playable Bay structure',()=>{
  const scene=new T.Scene()
  const update=westernGulls(scene,false)
  const gulls=scene.getObjectByName('San Francisco / western gulls')
  assert.ok(gulls.isInstancedMesh)
  assert.equal(gulls.count,12)
  assert.ok(gulls.geometry.index.count/3*gulls.count<4200)
  const matrix=new T.Matrix4(),heading=new T.Vector3(),travel=new T.Vector3()
  const before=Array.from({length:gulls.count},()=>new T.Vector3())
  const dt=.16
  for(let j=0;j<720;j++){
    update(dt*j)
    for(let i=0;i<gulls.count;i++){
      gulls.getMatrixAt(i,matrix)
      const point=new T.Vector3().setFromMatrixPosition(matrix)
      const {x,y,z}=point
      assert.ok(Math.abs(matrix.determinant()-1)<.00001)
      if(j>0){
        heading.setFromMatrixColumn(matrix,2)
        travel.subVectors(point,before[i])
        const speed=travel.length()/dt
        assert.ok(speed>2.5&&speed<16)
        assert.ok(heading.dot(travel.normalize())>.97)
      }
      before[i].copy(point)
      for(const box of bayExplore.boxes){
        if(Math.abs(box.z-z)>box.d*.5+1||Math.abs(box.x-x)>box.w*.5+1)continue
        assert.ok(y>box.y+box.h+1||y<box.y-1,box.kind+' at '+[x,z])
      }
    }
  }
})

test('Reduced quality keeps the flock and both joints of the wing in a single draw',()=>{
  const scene=new T.Scene()
  const update=westernGulls(scene,true)
  const gulls=scene.getObjectByName('San Francisco / western gulls')
  assert.equal(gulls.count,6)
  assert.equal(scene.children.length,1)
  const groups=new Set()
  const uv=gulls.geometry.attributes.uv
  for(let i=0;i<uv.count;i++)groups.add(uv.getX(i))
  assert.deepEqual([...groups].sort((a,b)=>a-b),[-2,-1,0,1,2])
  const shader={uniforms:{},vertexShader:'#include <beginnormal_vertex>\n#include <begin_vertex>'}
  gulls.material.onBeforeCompile(shader)
  const angles=shader.uniforms.hingeAngles.value
  const original=angles.map(pair=>pair.clone())
  update(.391)
  assert.ok(angles.some((pair,index)=>pair.distanceTo(original[index])>.17))
})
