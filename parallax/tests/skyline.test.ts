import * as THREE from 'three'
import { expect, it } from 'vitest'
import { buildPort } from '../src/port'
import { buildSkyline } from '../src/skyline'
import { World } from '../src/world'
import { airTraffic } from '../src/skyFerry'

it('batches the three shores into a shared, animated and finite skyline',()=>{
  const w=new World()
  buildSkyline(w)
  const shores=w.scene.children as THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial>[]
  expect(shores).toHaveLength(3)
  const material=shores[0].material
  let triangles=0
  for(const shore of shores){
    expect(shore.material).toBe(material)
    const g=shore.geometry
    const {position,normal}=g.attributes
    for(const name of ['position','tint','facing','uv','normal']){
      const attr=g.attributes[name]
      expect(attr.count).toBe(position.count)
      expect(attr.array.every(Number.isFinite)).toBe(true)
    }
    expect(g.index!.array.every(i=>i>=0&&i<position.count)).toBe(true)
    triangles+=g.index!.count/3
    let minLength=1
    for(let i=0;i<normal.count;i++)minLength=Math.min(minLength,Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i)))
    expect(minLength).toBeGreaterThan(.99)
  }
  expect(triangles).toBeLessThan(22500)
  w.tick(21,.016)
  expect(material.uniforms.clockTime.value).toBe(21)
  expect(w.floors).toEqual([])
  expect(w.solids).toEqual([])
})

it('keeps the planetary disk clear of the new towers from both arrival viewpoints',()=>{
  const world=new World()
  buildPort(world)
  const shores=world.scene.children.filter(m=>m.name.startsWith('Meridian •'))
  expect(shores).toHaveLength(3)
  expect(world.floors).toEqual([{x:0,z:-26,width:88,depth:148,y:0}])
  expect(world.solids).toEqual([])
  const orb=new THREE.Vector3(-.166,.365,-.916).normalize()
  const east=new THREE.Vector3().crossVectors(orb,new THREE.Vector3(0,1,0)).normalize()
  const north=new THREE.Vector3().crossVectors(east,orb).normalize()
  for(const z of [27,8]){
    const eye=new THREE.Vector3(0,1.7,z)
    for(let i=0;i<36;i++){
      const a=i*Math.PI/18
      const ray=orb.clone().addScaledVector(east,Math.cos(a)*.216).addScaledVector(north,Math.sin(a)*.216)
      const hits=new THREE.Raycaster(eye,ray.normalize(),0,450).intersectObjects(shores,false)
      expect(hits.length).toBe(0)
    }
  }
})

it('keeps the moving air taxis clear of the stepped rooflines',()=>{
  const world=new World()
  buildSkyline(world)
  const fleetScene=new THREE.Scene()
  const update=airTraffic(fleetScene)
  const fleet=fleetScene.children[0] as THREE.InstancedMesh
  const matrix=new THREE.Matrix4()
  const previous=Array.from({length:fleet.count},()=>[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()])
  // Over 264 s even the slowest air taxi makes one complete circuit.
  for(let t=0;t<=266;t+=2){
    update(t)
    for(let i=0;i<fleet.count;i++){
      fleet.getMatrixAt(i,matrix)
      // Trace both wing tips as well as the centre of the cabin.
      for(let side=-1;side<=1;side++){
        const from=previous[i][side+1]
        const current=new THREE.Vector3(0,side===0?0:-1.4,side*2.7).applyMatrix4(matrix)
        if(t){
          const delta=current.clone().sub(from)
          const ray=new THREE.Raycaster(from,delta.clone().normalize(),0,delta.length())
          const hit=ray.intersectObjects(world.scene.children,false)[0]
          expect(hit?.point.toArray(),'Taxi '+i+' at '+t+' seconds').toBeUndefined()
        }
        from.copy(current)
      }
    }
  }
})
