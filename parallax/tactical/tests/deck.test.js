import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildDeck } from '../client/orbital-deck.js'
import { makeMirror } from '../client/deck-reflection.js'
import { deckFields } from '../client/deck-surface.js'
import * as cape from '../shared/cape.js'
import * as ridge from '../shared/ridge.js'

function sourceCamera() {
  const eye = new THREE.PerspectiveCamera(72,16/9,.05,400)
  eye.position.set(2,1.6,15)
  eye.rotation.set(-.19,.12,.025,'YXZ')
  return eye
}

test('reflected projector aligns with the ground, clips below it and preserves the main camera',()=>{
  const mirror=makeMirror(), camera=sourceCamera(), p=camera.projectionMatrix.clone()
  assert.ok(mirror.align(camera))
  assert.equal(mirror.eye.position.y,-1.6)
  assert.deepEqual(camera.projectionMatrix.elements,p.elements)
  for(const x of [-4,0,5]) {
    const point=new THREE.Vector3(x,0,3)
    const real=point.clone().project(camera), virtual=point.clone().applyMatrix4(mirror.project)
    assert.ok(Math.abs(real.x+virtual.x)<1e-6)
    assert.ok(Math.abs(real.y-virtual.y)<1e-6)
    assert.ok(point.setY(.06).clone().project(mirror.eye).z>-1)
    assert.ok(point.setY(-.05).clone().project(mirror.eye).z < -1)
  }
  camera.rotation.x=1.4
  assert.equal(mirror.align(camera),false)
  camera.position.y=-.2
  assert.equal(mirror.align(camera),false)
})

function construct(id,quality='high') {
  const scene=new THREE.Scene(), texts=[],circles=[]
  const original=globalThis.document
  globalThis.document={createElement() {
    const canvas={}
    canvas.getContext=()=>new Proxy({
      canvas,fillText:str=>texts.push(str), arc:(x,z,r)=>circles.push([x,z,r])
    },{get:(obj,key)=>obj[key]??(()=>{})})
    return canvas
  }}
  try {
    const update=buildDeck(scene,quality,id)
    const mesh=scene.children[0]
    const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader}
    mesh.material.onBeforeCompile(shader,{})
    return {scene,update,mesh,shader,texts,circles}
  } finally {
    if(original===undefined) delete globalThis.document
    else globalThis.document=original
  }
}

for(const [id,arena] of [['cape',cape],['ridge',ridge]]) {
  test(id+' uses one continuous ground plane, marked at the corresponding live sites',()=>{
    const {mesh,update,texts,circles,shader,scene}=construct(id)
    assert.equal(scene.children.length,1)
    assert.equal(mesh.geometry.index.count,6)
    assert.equal(mesh.receiveShadow,true)
    const bounds=new THREE.Box3().setFromObject(mesh)
    assert.equal(bounds.min.x,-37)
    assert.ok(Math.abs(bounds.max.z-37)<1e-6)
    for(const p of arena.sites) {
      assert.ok(texts.includes(p.id))
      assert.ok(circles.some(([x,z,r])=>x===p.x&&z===p.z&&Math.abs(p.r-r-.08)<.001))
    }
    assert.equal(texts.includes('TRANSFER'),id==='cape')
    assert.equal(shader.uniforms.deckStencil.value.image.width,1024)
    assert.equal(shader.uniforms.deckCarrier.value,id==='cape'?1:0)
    const start=arena.spawns.a[0], center=shader.uniforms.deckOrigin.value
    assert.ok(Math.abs(start.x-center.x)<1)
    assert.ok(start.z-center.y<5 && start.z-center.y>2)
    assert.match(shader.fragmentShader,/float bevel=/)
    assert.equal(mesh.material.map.image.width,2048)
    assert.match(shader.vertexShader,/deckClip=deckProject/)
    assert.match(shader.fragmentShader,/textureLod\(deckMirror/)
    assert.match(shader.fragmentShader,/roughnessFactor = mix/)
    assert.match(shader.fragmentShader,/#include <fog_fragment>/)
    update.dispose()
    assert.equal(scene.children.length,0)
  })
  test(id+' packed microstructure and wetness are varied with contact shadows under the footprint',()=>{
    const {micro,survey}=deckFields(arena,id==='ridge')
    const {data,width}=survey.image
    const sample=(x,z,channel)=>data[(Math.floor((37-z)/74*width)*width+Math.floor((x+37)/74*width))*4+channel]
    const wall=arena.boxes.find(b=>b.h>4&&b.y===0)
    assert.ok(sample(wall.x,wall.z,0)<100)
    const spawn=arena.spawns.a[0]
    assert.ok(sample(spawn.x,spawn.z,0)>200)
    let pools=0,dry=0
    for(let i=1;i<data.length;i+=4) {
      if(data[i]>=175)pools++
      if(data[i]<132)dry++
    }
    assert.ok(pools>10000 && dry>9000)
    assert.ok(new Set(micro.image.data.slice(0,1024)).size>110)
  })
}

function fakeRenderer() {
  return {
    calls:0,active:null,xr:{enabled:true},autoClear:false,shadowMap:{autoUpdate:true,needsUpdate:true},
    state:{buffers:{depth:{setMask:()=>{}}}},extensions:{has:()=>true},
    getDrawingBufferSize:out=>out.set(2560,1440),getRenderTarget(){return this.active},
    getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,setRenderTarget(t){this.active=t},
    clear(){},render(){this.calls++}
  }
}
test('quality limits buffer size and pass rate, excludes expensive effects, recovers even on render failure',()=>{
  const {scene,update,mesh,shader}=construct('cape')
  const sky=new THREE.Group(), camera=sourceCamera(), renderer=fakeRenderer()
  sky.userData.skipDeckReflection=true
  scene.add(sky)
  const rendered=[]
  renderer.render=(_,virtual)=>{
    assert.equal(mesh.visible,false)
    assert.equal(sky.visible,false)
    assert.equal(renderer.xr.enabled,false)
    assert.equal(renderer.shadowMap.autoUpdate,false)
    assert.equal(renderer.shadowMap.needsUpdate,false)
    assert.notEqual(camera,virtual)
    rendered.push([renderer.active.width,renderer.active.height])
  }
  update(1,camera,renderer,'low')
  assert.equal(shader.uniforms.deckMirror.value,null)
  update(1.1,camera,renderer,'high')
  update(1.102,camera,renderer,'high')
  update(1.2,camera,renderer,'medium')
  assert.deepEqual(rendered,[[960,540],[608,342]])
  assert.equal(shader.uniforms.deckBlend.value,1)
  renderer.render=()=>{throw Error('Simulated drawing failure')}
  assert.throws(()=>update(2,camera,renderer,'medium'),/Simulated drawing failure/)
  assert.equal(renderer.active,null)
  assert.equal(renderer.xr.enabled,true)
  assert.equal(renderer.shadowMap.needsUpdate,true)
  assert.equal(renderer.shadowMap.autoUpdate,true)
  assert.equal(mesh.visible,true)
  assert.equal(sky.visible,true)
  update(3,camera,renderer,'low')
  assert.equal(shader.uniforms.deckMirror.value,null)
  assert.equal(shader.uniforms.deckBlend.value,0)
  update.dispose()
})

test('lake mirror clips at the waterline below the actual pier, including eye roll',()=>{
  const mirror=makeMirror(-.49), camera=sourceCamera()
  assert.ok(mirror.align(camera))
  assert.equal(mirror.eye.position.y,-2.58)
  const point = new THREE.Vector3(1,-.49,-7)
  const real=point.clone().project(camera), virtual=point.clone().applyMatrix4(mirror.project)
  assert.ok(Math.abs(real.x+virtual.x)<1e-6)
  assert.ok(Math.abs(real.y-virtual.y)<1e-6)
  assert.ok(point.setY(-.46).clone().project(mirror.eye).z>-1)
  assert.ok(point.setY(-.52).clone().project(mirror.eye).z < -1)
})
