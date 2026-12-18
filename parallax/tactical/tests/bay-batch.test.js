import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { cityBatch } from '../client/bay-batch.js'

test('The static city batch keeps outside faces and culls only buried neighbours',()=>{
  const kit=cityBatch(false)
  const north=kit.frame(3,-3)
  north.box(0,2,0,2,2,2,0xffffff,'concrete')
  north.box(0,2,0,.5,.5,.5,0xffffff,'trim')
  north.box(0,2,1.375,1,1,.75,0xffffff,'trim')
  north.face(0,2,1,1.7,1.7,0xffffff,'trim')
  const rim=kit.frame(3,-3,1,0)
  rim.box(0,2,1.5,1,1,1,0xffffff,'steel')
  const glass=kit.frame(33,0)
  glass.box(0,2,0,3,3,2,0xffffff,'glass')
  glass.box(0,2,0,.5,.5,.5,0xffffff,'steel')
  const material=new T.MeshBasicMaterial()
  const group=kit.finish('Trial',{concrete:material,trim:material,steel:material,glass:material})
  const count=name=>group.getObjectByName('Trial / '+name).geometry.index.count/3
  assert.equal(count('concrete'),12)
  assert.equal(count('trim'),12)
  assert.equal(count('steel'),22)
  assert.equal(count('glass'),12)
  for(const m of group.children){
    const g=m.geometry
    assert.equal(g.attributes.position.count,g.attributes.uv.count)
    assert.equal(new Set(g.index.array).size,g.attributes.position.count)
  }
})
