import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { buildBlackout } from '../client/blackout.js'
import { buildRelayShutter } from '../client/relay-shutter.js'
import { activateMap, isShutterOpen, relayShutter } from '../shared/arena.js'
import { freshPower, powerSites } from '../shared/power.js'
import { visible } from '../shared/physics.js'

const {x,z,w,d,h}=relayShutter
function fixture(quality,city=true){
  const original=globalThis.document,labels=[]
  const gradient=()=>({addColorStop(){}})
  const context=new Proxy({
    createRadialGradient:gradient,createLinearGradient:gradient,fillText:name=>labels.push(name)
  },{get:(obj,key)=>obj[key]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const scene=new T.Scene()
  try{
    if(city)buildBlackout(scene,quality)
    const update=buildRelayShutter(scene,quality)
    scene.updateMatrixWorld(true)
    const doors=scene.getObjectByName('Relay / shutters')
    const trace=scene.getObjectByName('Relay / gallery / trace')
    const visibleMeshes=()=>{
      const hits=[]
      // A place's own dressing (the Night Market's stalls stand before this shutter) is the story's, which never
    // opens it; what is checked here is the shutter against the walls.
    scene.traverseVisible(o=>{if(o.isMesh&&!o.material.transparent&&!o.userData.place)hits.push(o)})
      return hits
    }
    return {scene,update,doors,trace,visibleMeshes,labels}
  }finally{
    if(original===undefined)delete globalThis.document
    else globalThis.document=original
  }
}

test('both shutter faces match the host opening through the full animated round',()=>{
  for(const quality of ['low','high']){
    const {update,doors,visibleMeshes}=fixture(quality)
    const ray=new T.Raycaster()
    for(const [time,power] of [[0,freshPower()],[2,{active:true,used:true}],[25,{active:false,used:true}],[100,freshPower()]]){
      activateMap('ridge',power)
      update(time,power)
      const active=isShutterOpen('ridge',power)
      assert.equal(doors.visible,!active)
      const solids=visibleMeshes()
      const east=x+w/2+1.26,west=x-w/2-1.26
      assert.equal(visible(west,z,east,z,1.55,1.55),active)
      // Sample the threshold, crouching height, eye level, both edges and lintel.
      for(const side of [-1,1])for(const y of [.11,1,1.55,h-.026])for(const offset of [-d/2+.032,0,d/2-.032]){
        ray.set(new T.Vector3(side>0?east:west,y,z+offset),new T.Vector3(-side,0,0))
        ray.far=east-west
        const [first]=ray.intersectObjects(solids,false)
        if(active)assert.equal(first?.object.name,undefined,'unexpected obstruction at '+[side,y,z+offset])
        else{
          assert.ok(first?.object.name.startsWith('Relay / shutters'),first?.object.name)
          assert.ok(Math.abs(first.point.x-(x+side*w/2))<.1)
        }
      }
      if(active){
        for(const [side,top] of [[d/2+.05,1.55],[-d/2-.05,1.55],[0,h+.055]]){
          ray.set(new T.Vector3(west,top,z+side),new T.Vector3(1,0,0))
          assert.ok(ray.intersectObjects(solids,false).length>0)
        }
      }
    }
  }
  activateMap('cape')
})

test('the capacitor cable meets the switch, both entrances and the inside of the gallery',()=>{
  const {trace,doors,labels,visibleMeshes}=fixture('medium',false)
  const positions=trace.geometry.attributes.position
  const panel=powerSites.ridge.console
  const touches=(u,v)=>Array.from({length:positions.count},(_,i)=>i).some(i=>
    Math.hypot(positions.getX(i)-u,positions.getZ(i)-v)<.11&&positions.getY(i)<.04)
  assert.ok(touches(panel.x,panel.z))
  assert.ok(touches(x+w/2,z))
  for(const side of [-1,1])assert.ok(touches(x+side*w/2,z-d/2+.18))
  assert.ok(labels.includes('RELAY ALLEY')&&labels.includes('ARCADE')&&labels.includes('POWER LOCK'))
  assert.ok(doors.children.every(m=>!m.castShadow))
  assert.equal(visibleMeshes().length,3)
  const box=new T.Box3().setFromObject(doors)
  assert.ok(Math.abs(box.min.y)<.01&&Math.abs(box.max.y-h)<.01)
})

test('the circuit animates by uniforms and never rebuilds doors or uploads the atlas',()=>{
  const {scene,doors,trace,update}=fixture('high',false)
  const photos=scene.getObjectByName('Relay / gallery / graphics')
  const atlas=photos.material.map,version=atlas.version
  const {clock,unlocked,burst}=trace.material.uniforms
  const state={used:true,active:true}
  update(10,state)
  assert.equal(burst.value,1)
  assert.equal(unlocked.value,1)
  update(11,state)
  assert.equal(burst.value,0)
  assert.equal(clock.value,11)
  update(37,{used:true,active:false})
  assert.equal(doors.visible,false)
  update(40,null)
  assert.equal(doors.visible,true)
  assert.equal(unlocked.value,0)
  assert.equal(photos.material.map,atlas)
  assert.equal(atlas.version,version)
  let triangles=0,calls=0
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    triangles+=mesh.geometry.index.count/3
    for(const attr of Object.values(mesh.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
    calls++
  })
  assert.equal(calls,4)
  assert.ok(triangles<1800,'relay geometry triangles '+triangles)
})
