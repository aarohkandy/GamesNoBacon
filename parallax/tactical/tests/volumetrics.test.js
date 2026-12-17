import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { buildAtmospherics } from '../client/volumetrics.js'

function assemble(id){
  const scene=new T.Scene()
  const update=buildAtmospherics(scene,'medium',id)
  const root=scene.children[0], batches=root.children
  return {scene,root,batches,update}
}

test('scattering volumes have bounded cost and no scene-wide illumination penalty',()=>{
  for(const id of ['cape','ridge']){
    const {batches,update}=assemble(id)
    const camera=new T.PerspectiveCamera()
    assert.equal(batches.length,6)
    const costs=[]
    for(const level of ['low','medium','high']){
      update(52.4,camera,level)
      let count=0
      for(const batch of batches){
        assert.equal(batch.isLight,undefined)
        assert.equal(batch.material.depthWrite,false)
        assert.equal(batch.material.depthTest,true)
        const g=batch.geometry
        for(const attr of Object.values(g.attributes)){
          assert.ok(attr.array.every(Number.isFinite))
          if(attr.isInstancedBufferAttribute)assert.ok(g.instanceCount<=attr.count)
          else assert.equal(attr.count,g.attributes.position.count)
        }
        if(g.index)assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
        if(batch.visible)count+=(g.index?.count||g.drawRange.count)*(g.instanceCount??1)/3
      }
      costs.push(count)
    }
    assert.ok(costs[0]<costs[1]&&costs[1]<costs[2])
    assert.ok(costs[2]<24000,JSON.stringify(costs))
  }
})

test('the two filled light cones have a real cross-section from the arrival lanes',()=>{
  for(const [mapId,x] of [['cape',0],['ridge',-3]]){
    const {scene,batches}=assemble(mapId)
    const cone=batches.find(batch=>batch.name.endsWith('suspended light'))
    scene.updateMatrixWorld(true)
    const eye=new T.Vector3(x,1.6,29)
    const axis=new T.Vector3()
    const g=cone.geometry
    for(const i of [0,40]){
      const a=new T.Vector3().fromBufferAttribute(g.attributes.source,i)
      const b=new T.Vector3().fromBufferAttribute(g.attributes.target,i)
      assert.ok(a.y>b.y&&b.y>.005)
      assert.ok(g.attributes.target.getW(i)>g.attributes.source.getW(i))
      axis.lerpVectors(a,b,.5)
      const ray=new T.Raycaster(eye,axis.clone().sub(eye).normalize())
      const front=ray.intersectObject(cone)[0]
      assert.ok(front&&front.distance<eye.distanceTo(axis),'near wall must be outward-facing')
      cone.material.side=T.BackSide
      const back=ray.intersectObject(cone)[0]
      assert.ok(back&&back.distance>eye.distanceTo(axis),'opposite wall must enclose volume')
      cone.material.side=T.FrontSide
    }
    const sight=new T.Raycaster(eye,new T.Vector3(0,0,-1),0,7)
    assert.equal(sight.intersectObject(cone).length,0)
  }
})

test('quality changes and long animations reuse the same texture and particle buffers',()=>{
  const {batches,update}=assemble('cape')
  const camera=new T.PerspectiveCamera()
  const first=batches.map(o=>o.geometry)
  const atlas=batches[0].material.uniforms.field.value
  const samples=new Set(atlas.image.data)
  assert.ok(samples.size>200)
  for(let i=0;i<75;i++){
    const t=i*23.55
    const level=i%2?'low':'high'
    update(t,camera,level)
    for(const [index,batch] of batches.entries()){
      assert.equal(batch.geometry,first[index])
      assert.equal(batch.material.uniforms.field.value,atlas)
      assert.equal(batch.material.uniforms.clockS.value,t)
    }
    assert.equal(batches[2].visible,level==='high')
    assert.equal(batches[4].userData.skipDeckReflection,false)
  }
})
