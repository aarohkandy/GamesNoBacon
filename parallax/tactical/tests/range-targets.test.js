import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createRangeTargets } from '../client/range-targets.js'
import { activateMap, spawns } from '../shared/arena.js'
import { visible } from '../shared/physics.js'

const epsilon=1e-6
test('preparing practice graphics neither exposes a target nor rebuilds it on entry',()=>{
  const scene=new T.Scene(), range=createRangeTargets(scene)
  const root=range.prepare()
  assert.equal(root.visible,false)
  const pod=root.getObjectByName('Training pod 1')
  assert.ok(pod)
  assert.deepEqual(range.targets(),[])
  assert.equal(range.hit(0),false)
  range.show({x:1,z:5})
  assert.equal(root.visible,true)
  assert.equal(root.getObjectByName('Training pod 1'),pod)
  assert.equal(range.targets().length,2)
})
for(const map of ['cape','ridge']){
  test(map+' pods stay clear of spawn architecture and match their actual motion',()=>{
    activateMap(map)
    const origin={...spawns.a[0],y:0}
    const scene=new T.Scene()
    const range=createRangeTargets(scene)
    assert.deepEqual(range.targets(),[])
    assert.equal(range.hit(0),false)
    assert.equal(scene.getObjectByName('Camera practice').children.length,0)
    range.show(spawns.a[0])
    const points=range.targets()
    const nodes=points.map((_,i)=>scene.getObjectByName('Training pod '+(i+1)))
    const center=new T.Vector3()
    assert.equal(points.length,2)
    for(let f=0;f<200;f++){
      range.update(f*.1,.1)
      scene.updateMatrixWorld()
      for(const [i,point] of points.entries()){
        const {x,y,z,radius}=point
        assert.equal(point,range.targets()[i])
        assert.equal(radius,.44)
        assert(Math.abs(x-origin.x-(i?1:-1)*.78)<=.041)
        assert(Math.abs(y-(1.52+i*.31))<=.056)
        assert(Math.abs(z-origin.z+3.8)<=.029)
        nodes[i].getWorldPosition(center)
        assert(Math.hypot(center.x-x,center.y-y,center.z-z)<epsilon)
        for(const dx of [-radius,0,radius]){
          for(const dy of [-radius,radius])assert(visible(origin.x,origin.z,x+dx,z,origin.y+1.55,y+dy))
        }
      }
    }
    range.hide()
    assert.deepEqual(range.targets(),[])
    assert.equal(range.hit(1),false)
    assert.equal(scene.getObjectByName('Camera practice').visible,false)
    range.show({x:2,y:3,z:7})
    assert.equal(range.targets(),points)
    assert(Math.abs(points[0].y-4.52)<epsilon)
    assert.equal(scene.getObjectByName('Training pod 1'),nodes[0])
  })
}
test('a pulse rapidly retracts one target, can never score twice, and re-arms after .55s',()=>{
  const scene=new T.Scene(), range=createRangeTargets(scene)
  range.show({x:0,y:0,z:29})
  const points=range.targets()
  const initial=points[0].z
  for(const index of [-1,2,.5,NaN])assert.equal(range.hit(index),false)
  for(let pass=0;pass<8;pass++){
    const i=pass%2,j=1-i
    const shield=scene.getObjectByName('Training pod '+(i+1)).children[1]
    assert.equal(range.hit(i),true)
    assert.equal(shield.material.uniforms.impact.value,0)
    assert.equal(points[i].radius,0)
    assert.equal(points[j].radius,.44)
    assert.equal(range.hit(i),false)
    range.update(pass+.15,.15)
    assert(points[i].z<initial-.2)
    range.update(pass+.54,.39)
    assert.equal(range.hit(i),false)
    range.update(pass+.56,.02)
    assert.equal(points[i].radius,.44)
    assert.equal(shield.material.uniforms.impact.value,1)
  }
  range.hit(0)
  range.hide()
  range.show({x:1,y:0,z:29})
  assert.equal(range.hit(0),true)
})
test('the two pods share hardware and fit a six-draw, 6k triangle budget',()=>{
  const scene=new T.Scene(), range=createRangeTargets(scene)
  range.show({x:0,y:0,z:29})
  let draws=0,tris=0
  const shapes=new Set()
  scene.traverse(m=>{
    if(!m.isMesh)return
    draws++
    const g=m.geometry
    tris+=g.index.count/3
    if(!shapes.has(g))for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite))
    shapes.add(g)
  })
  assert.equal(shapes.size,3)
  assert.equal(draws,6)
  assert(tris<6000)
  const [left,right]=['Training pod 1','Training pod 2'].map(k=>scene.getObjectByName(k).children[0])
  assert.equal(left.geometry,right.geometry)
  assert.equal(left.material,right.material)
})

test('Full pursuit stays in a comfortable single-screen field from all four starts',()=>{
  for(const map of ['quad','ridge','bay','cape']){
    activateMap(map)
    const origin=spawns.a[0], scene=new T.Scene()
    const range=createRangeTargets(scene)
    range.show(origin)
    let width=0,height=0
    for(let tick=0;tick<900;tick++){
      range.update(tick/60,1/60,1)
      const [a,b]=range.targets()
      width=Math.max(width,b.x-a.x)
      height=Math.max(height,Math.abs(b.y-a.y))
      assert.ok(b.x-a.x>.87)
      for(const {x,y,z,radius} of [a,b]){
        assert.ok(Math.abs(x-origin.x)+radius<2.25)
        assert.ok(y>.98&&y<2.38)
        for(const edge of [-radius,radius])assert.ok(visible(origin.x,origin.z,x+edge,z,1.55,y+edge))
      }
    }
    assert.ok(width>2.51 && height>.8)
    range.show(origin)
    assert.ok(Math.abs(range.targets()[0].x-origin.x+.78)<.005)
  }
})
