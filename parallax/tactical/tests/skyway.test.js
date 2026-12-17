import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { buildSkyway } from '../client/skyway.js'
import { boxes,spawns } from '../shared/ridge.js'

function world(quality='high'){
  const previous=globalThis.document
  const gradient=()=>({addColorStop(){}})
  const labels=[]
  const ctx=new Proxy({createLinearGradient:gradient,fillText:label=>labels.push(label)},
    {get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const scene=new T.Scene()
  try{
    const tick=buildSkyway(scene,quality)
    scene.updateMatrixWorld(true)
    const models=scene.getObjectByName('Rain District / Skyway').children
    const fleets=models.filter(mesh=>mesh.isInstancedMesh&&mesh.name.endsWith('/ paint'))
    return {tick,scene,models,fleets,labels}
  }finally{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  }
}

function traffic(fleets){
  const cars=[]
  for(const mesh of fleets){
    for(let i=0;i<mesh.count;i++){
      const pose=new T.Matrix4()
      mesh.getMatrixAt(i,pose)
      const position=new T.Vector3().setFromMatrixPosition(pose)
      const forward=new T.Vector3().setFromMatrixColumn(pose,2)
      cars.push({pose,position,forward})
    }
  }
  return cars
}

test('two fleets and directional signs fit a bounded draw and triangle budget',()=>{
  const triangles=[]
  for(const detail of ['low','high']){
    const {models,fleets,labels}=world(detail)
    assert.equal(fleets.length,2)
    assert.ok(models.length<=12)
    assert.ok(labels.includes('SKYPORT')&&labels.includes('EAST QUAY'))
    let total=0
    for(const mesh of models){
      const g=mesh.geometry
      assert.ok(g.boundingSphere.radius>0&&Number.isFinite(g.boundingSphere.radius),mesh.name)
      for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite),mesh.name)
      assert.ok(g.index.array.every(i=>i<g.attributes.position.count),mesh.name)
      total+=g.index.count/3*mesh.count
    }
    assert.ok(total<(detail==='low'?25000:45000),String(total))
    triangles.push(total)
  }
  assert.ok(triangles[0]<triangles[1])
})

test('sodium pools modulate the installed Three metal shader and scale texture work by quality',()=>{
  for(const quality of ['low','high']){
    const {models}=world(quality)
    for(const name of ['steel','trim']){
      const mesh=models.find(m=>m.name.endsWith('/ '+name))
      const baked=mesh.geometry.getAttribute('sodium')
      assert.equal(baked.count,mesh.geometry.attributes.position.count)
      assert.ok(baked.array.some(v=>v>.42)&&baked.array.some(v=>v===0))
      const shader={...T.ShaderLib.standard}
      mesh.material.onBeforeCompile(shader)
      assert.ok(shader.vertexShader.includes('vSodium=sodium'))
      assert.ok(shader.fragmentShader.includes('totalEmissiveRadiance+=vec3('))
      assert.equal(Boolean(mesh.material.roughnessMap),quality==='high')
    }
  }
})

test('bridge clears rail vehicles and every in-bounds support is on a physical roof',()=>{
  const {models}=world()
  const buildings=boxes.filter(b=>b.kind==='lodge')
  const route=new T.CatmullRomCurve3([
    [-52,8.7,-4],[-29,8.35,-5],[-12,8.24,-1],[7,8.24,1],
    [22,8.51,4],[42,9.3,2],[54,10,-3],
  ].map(p=>new T.Vector3(...p)))
  const rail=route.getSpacedPoints(170)
  let contacts=0
  for(const mesh of models){
    if(mesh.isInstancedMesh)continue
    const attr=mesh.geometry.attributes.position
    for(let i=0;i<attr.count;i++){
      const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i)
      if(Math.abs(x)>36||Math.abs(z)>36||y>=12.4)continue
      if(y<5.6){
        assert.ok(buildings.some(b=>Math.abs(x-b.x)<b.w*.5&&Math.abs(z-b.z)<b.d*.5&&y>b.h-.19),
          'in-bounds contact outside collision roof '+[x,y,z])
        contacts++
      }
      const intrudes=rail.some(p=>Math.abs(p.x-x)<.44&&Math.abs(p.z-z)<2.55&&y<p.y+3.12)
      assert.ok(!intrudes,'rail clearance '+[x,y,z])
    }
  }
  assert.ok(contacts>0)
})

test('freeway frames the upper right at launch without eclipsing the turbine or combat lanes',()=>{
  const {models}=world()
  const bridge=models.filter(m=>!m.isInstancedMesh&&!m.material.transparent)
  const ray=new T.Raycaster()
  const eye=new T.Vector3(-3,1.57,29)
  for(const [x,y] of [[-17,38],[-11,38],[-23,38],[-17,44],[-17,32]]){
    ray.set(eye,new T.Vector3(x,y,-63.76).sub(eye).normalize())
    assert.equal(ray.intersectObjects(bridge).length,0)
  }
  for(const spawn of [spawns.a[0],spawns.b[0]]){
    const camera=new T.PerspectiveCamera(72,16/9,.05,1100)
    camera.position.set(spawn.x,1.57,spawn.z)
    camera.rotation.y=spawn.yaw
    camera.updateMatrixWorld()
    let crossings=0
    for(let j=-6;j<=6;j++){
      ray.setFromCamera(new T.Vector2(j*.13,0),camera)
      assert.equal(ray.intersectObjects(bridge).length,0,'clear eye-height view')
      for(const y of [.36,.52,.68,.84]){
        ray.setFromCamera(new T.Vector2(j*.13,y),camera)
        if(ray.intersectObjects(bridge).length)crossings++
      }
    }
    assert.ok(crossings>=3&&crossings<19,'upper field coverage '+crossings)
  }
})

test('traffic maintains clearance, orientation and deterministic positions across tunnel wraps',()=>{
  const {tick,fleets}=world()
  const start=traffic(fleets)
  assert.equal(start.length,18)
  const dt=.04
  let wraps=0,previous=start,peakCornering=0
  for(let frame=1;frame<=510;frame++){
    tick(dt*frame)
    const cars=traffic(fleets)
    for(const [i,{pose,position,forward}] of cars.entries()){
      assert.ok(Math.abs(pose.determinant()-1)<1e-5)
      assert.ok(position.y>14.6&&position.y<18)
      const movement=position.clone().sub(previous[i].position)
      if(movement.length()>5){
        assert.ok((position.z<-60||position.x>62)&&(previous[i].position.z<-60||previous[i].position.x>62))
        wraps++
      }else{
        const turn=forward.angleTo(previous[i].forward)
        peakCornering=Math.max(peakCornering,turn*movement.length()/(dt*dt))
        assert.ok(movement.length()>.18&&movement.length()<.74)
        assert.ok(forward.dot(movement.normalize())>.99)
      }
      for(let j=0;j<i;j++){
        const parallel=forward.dot(cars[j].forward)>0
        const min=parallel?6.1:3.57
        assert.ok(position.distanceTo(cars[j].position)>min,'additional vehicle clearance')
      }
    }
    previous=cars
  }
  assert.ok(peakCornering<5.5,'lateral acceleration in m/s²: '+peakCornering)
  assert.ok(wraps>=start.length)
  tick(0)
  assert.deepEqual(traffic(fleets),start)
})

test('pressure mode keeps both freeway lanes moving without changing the surviving trajectories',()=>{
  for(const preset of ['low','high']){
    const {tick,fleets,models}=world(preset)
    const storage=fleets.map(f=>f.instanceMatrix)
    tick(5.6,null,false)
    const full=traffic(fleets)
    tick(5.6,null,true)
    const sparse=traffic(fleets)
    assert.ok(sparse.length>0&&sparse.length<=full.length*.6)
    for(const [i,fleet] of fleets.entries()){
      assert.equal(fleet.instanceMatrix,storage[i])
      assert.ok(fleet.count>=2)
      const lamps=models.find(m=>m.name===fleet.name.replace('paint','lights'))
      assert.equal(lamps.count,fleet.count)
    }
    for(const car of sparse)assert.ok(full.some(original=>original.pose.equals(car.pose)))
    tick(5.7,null,true)
    assert.notDeepEqual(traffic(fleets),sparse)
    tick(5.6)
    assert.deepEqual(traffic(fleets),full)
  }
})
