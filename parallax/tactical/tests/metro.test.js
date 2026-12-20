import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {buildMetro} from '../client/metro.js'
import {boxes,spawns,sites} from '../shared/ridge.js'

function fixture(quality){
  const original=globalThis.document
  const gradient=()=>({addColorStop(){}})
  const ctx=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const scene=new T.Scene()
  try{
    const update=buildMetro(scene,quality)
    scene.updateMatrixWorld(true)
    return {scene,update}
  }finally{
    if(original===undefined)delete globalThis.document
    else globalThis.document=original
  }
}

test('Rain District has finite, indexed architecture and a mobile-scale draw budget',()=>{
  const detail=[]
  for(const quality of ['low','high']){
    const {scene}=fixture(quality)
    let triangles=0,draws=0
    scene.traverse(node=>{
      if(!node.isMesh)return
      const g=node.geometry
      assert.ok(g.boundingSphere.radius>0&&Number.isFinite(g.boundingSphere.radius),node.name)
      for(const k of ['uv','position','normal','color']){
        assert.equal(g.attributes[k].count,g.attributes.position.count)
        assert.ok(g.attributes[k].array.every(Number.isFinite))
      }
      assert.ok(g.index.array.every(n=>n<g.attributes.position.count))
      draws++
      triangles+=g.index.count/3
    })
    assert.ok(draws<100,'draws: '+draws)
    assert.ok(triangles<400000,'triangles: '+triangles)
    detail.push(triangles)
  }
  assert.ok(detail[0]<detail[1])
})

test('Every collision footprint has a rendered face and playable positions remain free of body-height obstruction',()=>{
  const {scene}=fixture('medium')
  const world=scene.getObjectByName('Rain District')
  const bodies=world.children.filter(m=>/steel|concrete|shell/.test(m.name))
  // Include the top of each box, not the roofline or any decorations above.
  const ray=new T.Raycaster()
  for(const b of boxes){
    const top=b.y+b.h
    ray.set(new T.Vector3(b.x,top+.15,b.z),new T.Vector3(0,-1,0))
    ray.far=.21
    const hits=ray.intersectObjects(bodies)
    assert.ok(hits.some(h=>Math.abs(h.point.y-top)<.06),JSON.stringify(b))
  }
  for(const s of [...spawns.a,...spawns.b,...sites]){
    for(const [x,z] of [[0,1],[1,0],[0,-1],[-1,0]]) {
      ray.set(new T.Vector3(s.x,1.55,s.z),new T.Vector3(x,0,z))
      ray.far=.46
      assert.equal(ray.intersectObject(world).length,0,JSON.stringify(s))
    }
  }
  ray.set(new T.Vector3(22,.1,-10),new T.Vector3(0,1,0))
  ray.far=6
  assert.ok(ray.intersectObject(world)[0].point.y>4.6)
  // The courier's dashboard must stay below the sloping front window.
  ray.set(new T.Vector3(1.9,1.52,17.8),new T.Vector3(1,0,0))
  ray.far=.6
  const windscreen=ray.intersectObject(world)[0]
  assert.equal(windscreen.object.name,'Rain District / glass')
  assert.ok(windscreen.uv.x<0)
})

test('Rail carriages advance above world geometry and facade shaders bind the animated atlas',()=>{
  const {scene,update}=fixture('medium')
  const car=scene.getObjectByName('Rainline / carriage 0')
  const camera=new T.PerspectiveCamera()
  update(1,camera)
  const before=car.position.clone()
  update(2,camera)
  assert.ok(car.position.y>8)
  assert.ok(before.distanceTo(car.position)>5)
  for(const kind of ['glass','screen']){
    const shader={...T.ShaderLib.basic,uniforms:{}}
    const mesh=scene.getObjectByName('Rain District / '+kind)
    mesh.material.onBeforeCompile(shader)
    assert.ok(!shader.fragmentShader.includes('undefined'))
    if(kind==='glass'){
      assert.match(shader.fragmentShader,/shifted/)
      assert.match(shader.vertexShader,/wallN = normalize/)
    }else assert.equal(shader.uniforms.metroTime.value,2)
  }
})


test('Wet steel and concrete share distinct, mipmapped finish and relief maps',()=>{
  const {scene}=fixture('high')
  const steel=scene.getObjectByName('Rain District / steel').material
  const concrete=scene.getObjectByName('Rain District / concrete').material
  assert.equal(steel.map,concrete.map)
  assert.equal(steel.roughnessMap,concrete.roughnessMap)
  assert.notEqual(steel.map.uuid,steel.roughnessMap.uuid)
  assert.equal(steel.bumpMap,steel.roughnessMap)
  assert.ok(steel.roughnessMap.generateMipmaps)
  const data=steel.roughnessMap.image.data
  let wet=0,dry=0
  for(let i=1;i<data.length;i+=4){
    if(data[i]<145)wet++
    if(data[i]>215)dry++
  }
  assert.ok(wet>data.length*.01&&dry>data.length*.01)
})

test('Both approaches point toward the correct objective in world space',()=>{
  const {scene}=fixture('low')
  const {position,normal,uv}=scene.getObjectByName('Rain District / sign').geometry.attributes
  const panels=[]
  for(let i=0;i<uv.count;i+=4){
    // The two half-width direction panels occupy the last cell on row 4.
    if(uv.getY(i)!==1538/2048||uv.getX(i)<1538/2048)continue
    const id=uv.getX(i)<.875?'A':'B'
    const cx=(position.getX(i)+position.getX(i+1))/2
    const cz=position.getZ(i)
    assert.ok(Math.sign(cz)===normal.getZ(i),'panel faces its spawn')
    const center=cz>0?1.05:1.1
    assert.equal(Math.sign(cx-center),Math.sign(sites.find(s=>s.id===id).x-center))
    panels.push((cz>0?'south':'north')+id)
  }
  assert.deepEqual(panels.sort(),['northA','northB','southA','southB'])
})

test('the brushed case sheets cover the steel body, with polish concentrated by the pulls',()=>{
  const {scene}=fixture('medium')
  const world=scene.getObjectByName('Rain District')
  const sheet=scene.getObjectByName('Rain District / grille')
  const {map,roughnessMap,bumpMap}=sheet.material
  assert.equal(roughnessMap,bumpMap)
  assert.ok(map.generateMipmaps&&roughnessMap.generateMipmaps)
  const {data,width:n}=roughnessMap.image
  function meanRoughness(y0,y1) {
    let sum=0,count=0
    for(let y=Math.ceil(y0*n);y<y1*n;y++)for(let x=Math.ceil(.43*n);x<.57*n;x++){
      sum+=data[(x+y*n)*4+1]
      count++
    }
    return sum/count
  }
  assert.ok(meanRoughness(.06,.11)+30<meanRoughness(.46,.54))
  // Both sides of the middle seal should be above the old, flat case body.
  for(const z of [.28,1.74]){
    const ray=new T.Raycaster(new T.Vector3(-2.72,1.55,z),new T.Vector3(0,-1,0))
    const hit=ray.intersectObject(world)[0]
    assert.equal(hit.object.name,sheet.name)
    assert.ok(Math.abs(hit.point.y-1.28)<.005)
    assert.ok(hit.face.normal.y>.99)
  }
})

test('the Concourse lamp is flush with the centre canopy rail over site B',()=>{
  const {scene}=fixture('low')
  const {x,z}=sites[1]
  const beam=new T.Raycaster(new T.Vector3(x,1.55,z+1.7),new T.Vector3(0,1,0))
  const lamp=beam.intersectObject(scene.getObjectByName('Rain District / led'))[0]
  const rail=beam.intersectObject(scene.getObjectByName('Rain District / trim'))[0]
  const gap=rail.point.y-lamp.point.y-.023
  assert.ok(Math.abs(gap)<.004,'gap above diffuser in metres: '+gap.toFixed(4))
})

test('Taxi rain stays local to Seattle and other windows require no carriage clock',async()=>{
  const {setGlassShader}=await import('../client/metro-rooms.js')
  const {scene,update}=fixture('medium')
  const cab=scene.getObjectByName('Rain District / glass').material
  const shader={...T.ShaderLib.basic,uniforms:{}}
  cab.onBeforeCompile(shader)
  assert.ok(shader.uniforms.cabCard.value.isCanvasTexture)
  update(8.163,new T.PerspectiveCamera())
  assert.equal(shader.uniforms.glassTime.value,8.163)
  assert.match(shader.fragmentShader,/beadRandom/)
  const other=new T.MeshBasicMaterial()
  const doc=globalThis.document
  const gradient={addColorStop(){}}
  const ctx=new Proxy({createLinearGradient:()=>gradient},{get:(o,k)=>o[k]||(()=>{})})
  try{
    globalThis.document={createElement:()=>({getContext:()=>ctx})}
    setGlassShader(other,()=>.5)
  } finally {
    if(doc)globalThis.document=doc
    else delete globalThis.document
  }
  const bay={...T.ShaderLib.basic,uniforms:{}}
  other.onBeforeCompile(bay)
  assert.notEqual(cab.customProgramCacheKey(),other.customProgramCacheKey())
  assert.doesNotMatch(bay.fragmentShader,/cabCard|glassTime|beadRandom/)
  assert.equal(bay.uniforms.glassTime,undefined)
  assert.ok(bay.uniforms.streetStrip.value.isCanvasTexture)
})
