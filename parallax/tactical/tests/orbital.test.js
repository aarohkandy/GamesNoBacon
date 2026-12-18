import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildOrbital } from '../client/orbital.js'
import { transferBridge } from '../client/orbital-infrastructure.js'
import { deckArrow, hullFinish } from '../client/orbital-materials.js'
import { plateUV } from '../client/orbital-wear.js'
import { shutter } from '../client/orbital-workshop.js'
import { boxes, sites, spawns } from '../shared/cape.js'

function assemble(quality){
  const doc=globalThis.document
  globalThis.document={createElement(){return{getContext:()=>new Proxy({},{get:()=>()=>null})}}}
  try{
    const scene=new THREE.Scene()
    const tick=buildOrbital(scene,quality)
    tick(5.75,new THREE.PerspectiveCamera())
    scene.updateMatrixWorld(true)
    return scene
  }finally{
    if(doc)globalThis.document=doc
    else delete globalThis.document
  }
}

test('Aphelion batches finite geometry and retains a cheaper low profile',()=>{
  const totals=[]
  for(const quality of ['low','high']){
    const scene=assemble(quality)
    let triangles=0,draws=0
    scene.traverse(m=>{
      if(!m.isMesh)return
      const g=m.geometry
      assert.equal(g.attributes.position.count,g.attributes.color.count)
      assert.equal(g.attributes.uv.count,g.attributes.position.count)
      assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
      assert.ok(g.attributes.position.array.every(Number.isFinite))
      assert.ok(g.attributes.uv.array.every(Number.isFinite))
      g.computeBoundingSphere()
      assert.ok(Number.isFinite(g.boundingSphere.radius))
      triangles+=g.index.count/3
      draws++
    })
    assert.ok(draws<110,draws+' architectural draws')
    assert.ok(triangles>40000&&triangles<380000,triangles+' architectural triangles')
    totals.push(triangles)
  }
  assert.ok(totals[0]<totals[1])
})

test('Every collision body has physical cover and transfer lane remains open',()=>{
  const scene=assemble('medium')
  const hull=[]
  scene.traverse(o=>{if(o.name.startsWith('Carrier / hull'))hull.push(o)})
  const ray=new THREE.Raycaster()
  for(const b of boxes){
    ray.set(new THREE.Vector3(b.x,b.y+b.h+.22,b.z),new THREE.Vector3(0,-1,0))
    ray.far=.32
    const hits=ray.intersectObjects(hull,false)
    assert.ok(hits.some(h=>Math.abs(h.point.y-b.y-b.h)<.04),'Missing shell '+JSON.stringify(b))
  }
  for(const p of [...spawns.a,...spawns.b,...sites]){
    ray.set(new THREE.Vector3(p.x,1.65,p.z),new THREE.Vector3(0,-1,0))
    ray.far=1.65
    assert.equal(ray.intersectObjects(hull,false).length,0,JSON.stringify(p))
  }
  ray.set(new THREE.Vector3(0,1.63,29),new THREE.Vector3(0,0,-1))
  ray.far=19.5
  assert.equal(ray.intersectObjects(hull,false).length,0)
})

test('Hull finish is deterministic with tangent relief and varied roughness',()=>{
  const a=hullFinish(128),b=hullFinish(128)
  assert.deepEqual(a.map.image.data,b.map.image.data)
  const channels=(map,n)=>new Set(map.image.data.filter((_,i)=>i%4===n))
  assert.ok(channels(a.normalMap,0).size>20)
  assert.ok(channels(a.roughnessMap,1).size>80)
  assert.equal(a.map.colorSpace,THREE.SRGBColorSpace)
  assert.equal(a.normalMap.colorSpace,THREE.NoColorSpace)
})

test('workshop finishes distinguish bare steel, hand contact, gasket dirt and intact paint',()=>{
  for(const size of [256,512]){
    const {map,roughnessMap}=hullFinish(size,true)
    function patch(tile,l,b,r,t){
      const [x,y,right,,,top]=plateUV(tile,l,b,r,t)
      let bright=0,rough=0,metal=0,n=0
      for(let v=Math.ceil(y*size);v<top*size;v++)for(let u=Math.ceil(x*size);u<right*size;u++){
        const k=4*(v*size+u)
        bright+=map.image.data[k+1]
        rough+=roughnessMap.image.data[k+1]
        metal+=roughnessMap.image.data[k+2]
        n++
      }
      return {bright:bright/n,rough:rough/n,metal:metal/n}
    }
    const paint=patch(2,.24,.26,.8,.68)
    assert.ok(patch(2,.005,.38,.045,.6).bright<paint.bright*.85)
    const rub=patch(1,.695,.315,.73,.365)
    assert.ok(rub.rough<paint.rough*.84)
    assert.ok(rub.metal>paint.metal+25)
    assert.ok(patch(2,.695,.315,.73,.365).metal<rub.metal-25,'the other leaf stays painted')
    const strike=patch(3,.61,.235,.76,.305)
    assert.ok(strike.metal>paint.metal+14)
  }
})

test('a cart strike crosses multiple shutter folds while the two guide tracks stay straight',()=>{
  const folds=[]
  const frame=new Proxy({
    surface(points,_tint,kind,_shade,uv){
      if(kind==='hull')folds.push({points,uv})
    }
  },{get:(o,k)=>o[k]||(()=>{})})
  shutter(frame,0,3,122,false)
  const bent=new Set()
  for(const {points,uv} of folds){
    for(let j=0;j<2;j++){
      const [x,y,z]=points[j]
      const normalizedY=(uv[1]-.5)*2
      if(Math.abs(x)>1.29)assert.equal(z,.188)
      if(z<.17){
        bent.add(normalizedY)
        assert.ok(y<1.27,'impact should be below the pull')
        assert.ok(Math.abs(normalizedY-.27)<.11,'damage matches the steel texture')
      }
    }
  }
  assert.ok(bent.size>=2)
})

test('The forward pressure window leaves the orbital flyby in sight',()=>{
  const scene=assemble('low')
  const solids=[],glazing=[]
  scene.traverse(mesh=>{
    if(mesh.isMesh && !mesh.material.transparent)solids.push(mesh)
    if(mesh.name==='Carrier / crystal')glazing.push(mesh)
  })
  const ray=new THREE.Raycaster(new THREE.Vector3(0,1.63,29),new THREE.Vector3(0,Math.tan(28*Math.PI/180),-1).normalize(),.02,95)
  assert.equal(ray.intersectObjects(solids,false).length,0)
  assert.ok(ray.intersectObjects(glazing,false).length>0)
  const beacons=scene.getObjectByName('Carrier / running lights')
  assert.equal(beacons.material.uniforms.clock.value,5.75)
  assert.ok(scene.getObjectByName('Turbine / winding').rotation.z<0)
  assert.ok(scene.getObjectByName('Array / tracking petals').rotation.x<0)
})

test('Armor fittings leave the eye capsule clear when leaning against a bulkhead',()=>{
  const scene=assemble('medium')
  // 0.36 m collision radius minus 0.055 m near clip and a tolerance for float error.
  const margin=.305
  const ground=boxes.filter(b=>b.y===0)
  scene.traverse(o=>{
    if(!o.isMesh||o.material.transparent)return
    const p=o.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      const {x,y,z}=new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld)
      if(y<.95||y>2.4)continue
      const inside=ground.some(b=>{
        if(b.h+.002<y)return false
        const dx=Math.max(0,Math.abs(x-b.x)-b.w*.5),dz=Math.max(0,Math.abs(z-b.z)-b.d*.5)
        return dx*dx+dz*dz<=margin*margin
      })
      if(!inside)assert.fail('Eye-level projection at '+[x,y,z].join('/'))
    }
  })
})

test('Both objective landmarks remain visible from their uplinks',()=>{
  const scene=assemble('medium')
  const solids=[]
  scene.traverse(o=>{if(o.isMesh&&!o.material.transparent)solids.push(o)})
  for(const {id,x,z} of sites){
    const landmark=scene.getObjectByName(id==='A'?'Turbine / winding':'Array / tracking petals')
    const view=new THREE.Vector3(x,1.63,z)
    const dir=landmark.position.clone().sub(view).normalize()
    const [hit]=new THREE.Raycaster(view,dir).intersectObjects(solids,false)
    assert.ok(hit&&hit.object.parent===landmark,'Blocked view from '+id+' by '+hit?.object.name)
  }
})

test('West hull fittings leave three metres above the catwalk clear',()=>{
  const scene=assemble('medium')
  const air=new THREE.Box3(new THREE.Vector3(-35.9,3,-6),new THREE.Vector3(-33.9,6,17.2))
  const triangle=new THREE.Triangle()
  scene.traverse(o=>{
    if(!o.isMesh||o.material.transparent)return
    const pos=o.geometry.attributes.position,indices=o.geometry.index.array
    for(let i=0;i<indices.length;i+=3){
      triangle.a.fromBufferAttribute(pos,indices[i]).applyMatrix4(o.matrixWorld)
      triangle.b.fromBufferAttribute(pos,indices[i+1]).applyMatrix4(o.matrixWorld)
      triangle.c.fromBufferAttribute(pos,indices[i+2]).applyMatrix4(o.matrixWorld)
      if(air.intersectsTriangle(triangle))assert.fail(o.name+' obstructs the western gantry')
    }
  })
})

test('Transfer bridge signs keep A on the port side and B on starboard',()=>{
  const signs=[]
  const bridge=boxes.find(b=>b.kind==='arch'&&b.z===19.5)
  const dock={
    frame(_x,z,_nx,nz=1){
      const decal=(name,u)=>signs.push([Math.sign(z-bridge.z),Math.sign(u*nz),name])
      return new Proxy({decal},{get:(target,key)=>target[key]||(()=>{})})
    }
  }
  transferBridge(dock,bridge)
  for(const [facing,side,name] of signs){
    if(side===0)assert.equal(name,facing>0?'transfer':'counter')
    else assert.equal(name[0],side<0?'A':'B')
  }
  assert.equal(signs.length,6)
})

test('deck chevrons are symmetrical vector paths independent of the sign font',()=>{
  function points(direction){
    const path=[]
    const add=(x,y)=>path.push([x,y])
    const pen={beginPath(){},closePath(){},fill(){},moveTo:add,lineTo:add}
    deckArrow(pen,0,0,direction,'#fff')
    return path
  }
  const left=points(-1), right=points(1)
  assert.equal(right.length,6)
  assert.deepEqual(right[2],[20,0])
  assert.deepEqual(left,right.map(([x,y])=>[-x,y]))
})
