import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { dockTern } from '../client/tern.js'
import { boxes, bounds, spawns } from '../shared/cape.js'

async function loadTern(t) {
  const bytes=readFileSync(new URL('../../public/models/tern.glb',import.meta.url))
  assert.equal(bytes.toString('utf8',0,4),'glTF')
  const json=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
  assert(json.buffers.every(b=>!b.uri))
  assert(json.images.length>0 && json.images.every(i=>!i.uri))
  // Node has no bitmap decoder. Parse the real mesh, textures and materials
  // with the same GLTFLoader, substituting only the final bitmap decode.
  const previousSelf=globalThis.self, previousBitmap=globalThis.createImageBitmap
  let embedded=false
  globalThis.self=globalThis
  globalThis.createImageBitmap=async blob=>{
    embedded=blob.type==='image/png'&&blob.size>0
    return {width:1,height:1}
  }
  let model
  try{
    model=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
  }finally{
    if(previousSelf===undefined)delete globalThis.self
    else globalThis.self=previousSelf
    if(previousBitmap===undefined)delete globalThis.createImageBitmap
    else globalThis.createImageBitmap=previousBitmap
  }
  assert(embedded)
  t.mock.method(GLTFLoader.prototype,'load',(path,onLoad)=>{
    assert.equal(path,'/models/tern.glb')
    onLoad({scene:model.scene.clone(true)})
  })
}

test('Tern is at glTF scale beyond the playable rail and visible from Arrivals',async t=>{
  await loadTern(t)
  const scene=new THREE.Scene()
  dockTern(scene,'medium')
  scene.updateMatrixWorld(true)
  const berth=scene.getObjectByName('Tern / berth 04')
  const craft=berth.children.find(c=>c.isGroup)
  const box=new THREE.Box3().setFromObject(craft,true)
  const gantry=new THREE.Box3().setFromObject(scene,true)
  assert(gantry.min.z>bounds.maxZ+1)
  assert(Math.abs(box.min.y-1.1)<1e-5)
  assert(Math.abs(box.max.y-box.min.y-6.305)<.001)
  assert.deepEqual(craft.getWorldScale(new THREE.Vector3()).toArray(),[1,1,1])
  const aim=box.getCenter(new THREE.Vector3())
  for(const {x,z} of spawns.a){
    const eye=new THREE.Vector3(x,1.62,z)
    const ray=new THREE.Ray(eye,aim.clone().sub(eye).normalize())
    for(const b of boxes){
      const block=new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(b.x,b.y+b.h/2,b.z),
        new THREE.Vector3(b.w,b.h,b.d))
      assert(!ray.intersectsBox(block),'blocked by '+b.kind+' at '+b.x+', '+b.z)
    }
  }
  const camera=new THREE.PerspectiveCamera(72,16/9,.055,1100)
  camera.position.set(0,1.62,29)
  camera.lookAt(aim)
  camera.updateMatrixWorld()
  const ndc=new THREE.Box3()
  craft.traverse(m=>{
    if(!m.isMesh)return
    const points=m.geometry.attributes.position
    for(let i=0;i<points.count;i++){
      ndc.expandByPoint(new THREE.Vector3().fromBufferAttribute(points,i).applyMatrix4(m.matrixWorld).project(camera))
    }
  })
  assert(ndc.min.x>-.98&&ndc.max.x<.98&&ndc.min.y>-.98&&ndc.max.y<.98)
  assert(ndc.max.x-ndc.min.x>.58,'actual ship should fill at least 29% of view width')
})

test('Tern deck shadows coincide with all four real landing skids',async t=>{
  await loadTern(t)
  const scene=new THREE.Scene()
  dockTern(scene,'high')
  const shadow=scene.getObjectByName('Tern / contact')
  const {width, height}=shadow.geometry.parameters
  const {width:w,height:h,data}=shadow.material.map.image
  const feet=new Set()
  scene.getObjectByName('Tern / berth 04').traverse(m=>{
    if(!m.isMesh||m===shadow)return
    const vertices=m.geometry.attributes.position
    for(let i=0;i<vertices.count;i++){
      if(vertices.getY(i)>.005)continue
      const x=vertices.getX(i),z=vertices.getZ(i)
      feet.add(Math.sign(x)+','+Math.sign(z))
      const u=Math.floor((.5+x/width)*w),v=Math.floor((.5-z/height)*h)
      assert(data[4*(v*w+u)+3]>180,'contact shadow must reach each edge of the skid')
    }
  })
  assert.equal(feet.size,4)
})

test('recovery apron batches geometry, dims between beacon flashes and allocates no new scene objects',async t=>{
  await loadTern(t)
  const totals=[]
  for(const quality of ['low','high']){
    const scene=new THREE.Scene()
    const tick=dockTern(scene,quality)
    const draws=[]
    let triangles=0
    scene.traverse(o=>{
      if(!o.isMesh)return
      draws.push(o)
      assert(o.geometry.attributes.position.array.every(Number.isFinite))
      triangles+=o.geometry.index.count/3
    })
    assert(draws.length<=17)
    assert(triangles<18000)
    totals.push(triangles)
    const beacon=scene.getObjectByName('Carrier / beacon')
    tick(.31)
    const flash=beacon.material.color.r
    for(let i=0;i<150;i++)tick(i/30)
    tick(1.4)
    assert(flash>beacon.material.color.r*10)
    let n=0
    scene.traverse(o=>{if(o.isMesh)assert.equal(o,draws[n++])})
    assert.equal(n,draws.length)
  }
  assert(totals[0]<totals[1])
})
