import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildOrbitalSky } from '../client/orbital-sky.js'
import { bakeWeather } from '../client/void-sky.js'

function resourceCount(scene) {
  let triangles=0, draws=0
  scene.traverse(node=>{
    if(!node.isMesh&&!node.isPoints)return
    draws++
    const g=node.geometry
    if(node.isMesh)triangles+=g.index.count/3
    for(const attr of Object.values(g.attributes)) {
      assert.equal(attr.count,g.attributes.position.count)
      assert.ok(attr.array.every(Number.isFinite),node.name)
    }
    if(g.index)assert.ok(g.index.array.every(n=>n<g.attributes.position.count))
  })
  return {triangles,draws}
}

test('carrier exterior stays batched, has finite geometry and shares one weather atlas',()=>{
  const s=new THREE.Scene()
  const tick=buildOrbitalSky(s,'high')
  const dome=s.getObjectByName('Aphelion / Lumen and the terminator')
  const paint=s.getObjectByName('Aft orbital dry dock')
  const launch=s.getObjectByName('Aphelion tender 2')
  assert.equal(dome.material.uniforms.uWeather.value,paint.material.uniforms.uWeather.value)
  assert.equal(dome.frustumCulled,false)
  const initial=launch.position.clone()
  tick(5,new THREE.PerspectiveCamera())
  assert.equal(dome.material.uniforms.uTime.value,5)
  assert.ok(initial.distanceTo(launch.position)>12)
  const {triangles,draws}=resourceCount(s)
  assert.ok(triangles>26000&&triangles<120000,triangles+' triangles')
  assert.ok(draws<=30,draws+' draws')
})

test('the carrier leaves the playable volume, centre vista and high flyby lane open',()=>{
  const scene=new THREE.Scene()
  buildOrbitalSky(scene,'medium')
  const p=new THREE.Vector3()
  for(const node of scene.children){
    if(!node.isMesh||node.renderOrder>100)continue
    const pos=node.geometry.attributes.position
    for(let j=0;j<pos.count;j++){
      p.fromBufferAttribute(pos,j)
      assert.ok(Math.abs(p.x)>36||Math.abs(p.z)>36||p.y>16||p.y<-.25,node.name+' intersects arena')
      assert.ok(p.y<48||Math.abs(p.z+75)>23,node.name+' reaches flyby lane')
    }
  }
  const ray=new THREE.Raycaster(new THREE.Vector3(0,1.6,29),new THREE.Vector3(0,.65,-1).normalize())
  assert.equal(ray.intersectObjects(scene.children.filter(o=>o.isMesh&&o.renderOrder===0)).length,0)
})

test('low graphics budget uses fewer vehicles and deterministic compact procedural textures',()=>{
  const a=bakeWeather(64),b=bakeWeather(64)
  assert.deepEqual(a.image.data,b.image.data)
  const bytes=a.image.data
  for(let ch=0;ch<4;ch++){
    const channel=bytes.filter((_,i)=>i%4===ch)
    assert.ok(Math.max(...channel)-Math.min(...channel)>65)
  }
  const scene=new THREE.Scene()
  buildOrbitalSky(scene,'low')
  assert.equal(scene.getObjectByName('Aphelion / Lumen and the terminator').material.uniforms.uWeather.value.image.width,256)
  assert.ok(resourceCount(scene).draws<21)
})
