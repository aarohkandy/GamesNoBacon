import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import { streetscape } from '../client/metro-kit.js'
import { bankEdge,banks } from '../client/quad/banks.js'
import { boardwalk } from '../client/quad/boathouse.js'
import { docks, lake } from '../shared/quad-explore.js'

test('every landing sign bolts to an existing barrier and the walking surface stays at foot height',()=>{
  for (const low of [true,false]){
    const kit=streetscape(low)
    boardwalk(kit,docks,low)
    const material=new T.MeshBasicMaterial()
    const group=kit.finish('pier',{wood:material,metal:material,landing:material,enamel:material})
    const signs=group.getObjectByName('pier / landing').geometry.attributes.position
    assert.equal(signs.count,5*4)
    for(let i=0;i<signs.count;i++){
      const x=signs.getX(i),z=signs.getZ(i)
      const onEdge=lake.some(b=>b.kind==='edge' && Math.abs(b.x-x)<b.w/2+.04 && Math.abs(b.z-z)<b.d/2+.04)
      assert.ok(onEdge,'sign projects into open walking space at '+x+', '+z)
    }
    const boards=group.getObjectByName('pier / wood').geometry
    boards.computeBoundingBox()
    assert.ok(boards.boundingBox.max.y<.006 && boards.boundingBox.max.y>0)
    assert.ok(boards.attributes.position.array.every(Number.isFinite))
  }
})

test('both banks clear the racing course, including under the turn of an eight',()=>{
  for(const s of [-1,1]){
    for(let i=0;i<=256;i+=.5)assert.ok(bankEdge(i,s)>-130)
  }
  for(const low of [true,false]){
    const kit=streetscape(low)
    banks(kit,low)
    const mat=new T.MeshBasicMaterial()
    const group=kit.finish('shore',{concrete:mat,bank:mat,wood:mat,pine:mat})
    const bounds=new T.Box3().setFromObject(group)
    assert.ok(bounds.min.z> -132)
    assert.ok(bounds.min.y<-.5)
    assert.ok(bounds.max.y>8)
  }
})
