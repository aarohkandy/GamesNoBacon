import assert from 'node:assert/strict'
import test from 'node:test'
import { streetscape } from '../client/metro-kit.js'
import { hull, moorings, shellEnamel, pinHeight, thwarts, rigger } from '../client/quad/rowing-shell.js'

function geometry(low,make){
  const kit=streetscape(low),enamel=shellEnamel(low)
  make(kit)
  const scene=kit.finish('shell',{enamel,regatta:enamel})
  assert.equal(scene.children.length,1)
  const g=scene.children[0].geometry
  for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite))
  g.computeBoundingBox()
  return g
}

test('the racing shell meets all eight moving pivots and carries the correct lane number',()=>{
  for(const low of [true,false])for(const team of [0,1]){
    const g=geometry(low,kit=>hull(kit.frame(),0xffe36d,low,0x443052,team))
    assert.ok(g.index.count/3<(low?4000:7000))
    const {position:p,uv}=g.attributes
    const {min,max}=g.boundingBox
    assert.ok(min.z<=-8.38 && max.z>8.38 && max.z<8.45)
    assert.ok(min.y<0 && max.y>pinHeight)
    let number=0
    const pins=new Set()
    for(let i=0;i<p.count;i++){
      if(uv.getX(i)>=120){
        assert.equal(Math.floor(uv.getY(i)*.5),team)
        number++
      }
      if(Math.abs(p.getY(i)-pinHeight)>.049)continue
      for(const t of thwarts)if(Math.hypot(p.getX(i)-rigger*t.side,p.getZ(i)-t.z)<.042)pins.add(t)
    }
    assert.equal(number,8)
    assert.equal(pins.size,8)
  }
})

test('all six tied boats share one draw call and stay below the walkable pier',()=>{
  for(const low of [true,false]){
    const g=geometry(low,kit=>moorings(kit,low))
    assert.ok(g.index.count/3<(low?30000:52000))
    assert.ok(g.boundingBox.max.y<0)
    const {uv}=g.attributes,boats=new Set()
    for(let i=0;i<uv.count;i++){
      if(uv.getX(i)>=100&&uv.getX(i)<=101)boats.add(Math.floor(uv.getY(i)*.5))
    }
    assert.deepEqual([...boats],[2,3,4,5,6,7])
  }
})
