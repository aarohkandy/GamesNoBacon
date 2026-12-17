import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { buildOrbital } from '../client/orbital.js'
import { launchSkiff, skiffPose } from '../client/skiff.js'

function patrol(hull, command) {
  const group=hull.parent, sweep=new T.Box3(), samples=[]
  for(let frame=-357;frame<=357;frame++){
    const time=frame/60, p=skiffPose(time,command)
    group.scale.setScalar(p.scale)
    group.position.set(p.x,p.y,p.z)
    group.rotation.set(p.roll,p.yaw,p.pitch,'YZX')
    group.updateMatrixWorld(true)
    // Keep 10 cm around the moving shell, including its banked outer fins.
    const bounds=new T.Box3().setFromObject(hull,true).expandByScalar(.1)
    sweep.union(bounds)
    samples.push({time,bounds})
  }
  return {name:command?'Command':'Arrivals',sweep,samples,checked:0}
}

test('both Swift patrols clear the rendered station, including rooftop antennas', t=>{
  const station=new T.Scene()
  const original=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:()=>()=>null})})}
  try {
    buildOrbital(station,'medium')
  } finally {
    if(original===undefined)delete globalThis.document
    else globalThis.document=original
  }
  station.updateMatrixWorld(true)
  const fleet=new T.Scene()
  launchSkiff(fleet)
  const hull=fleet.getObjectByName('Swift 07 / inspection skiff')
  const routes=[patrol(hull,false),patrol(hull,true)]
  const point=new T.Vector3(), face=new T.Box3()
  station.traverse(mesh=>{
    if(!mesh.isMesh || mesh.material.transparent)return
    const indices=mesh.geometry.index.array, position=mesh.geometry.attributes.position
    // The station is batched by district. Check individual triangle bounds
    // so that distant walls in the same batch leave the flight corridor open.
    for(let i=0;i<indices.length;i+=3){
      face.makeEmpty()
      for(let j=0;j<3;j++){
        point.fromBufferAttribute(position,indices[i+j]).applyMatrix4(mesh.matrixWorld)
        face.expandByPoint(point)
      }
      for(const route of routes){
        if(!route.sweep.intersectsBox(face))continue
        route.checked++
        for(const {time,bounds} of route.samples){
          if(bounds.intersectsBox(face)){
            assert.fail(route.name+' at '+time+' s reaches '+mesh.name+' near '+face.min.toArray())
          }
        }
      }
    }
  })
  for(const route of routes){
    assert.ok(route.checked>0)
    t.diagnostic(route.name+' screened '+route.checked+' nearby triangles against '+route.samples.length+' poses')
  }
})
