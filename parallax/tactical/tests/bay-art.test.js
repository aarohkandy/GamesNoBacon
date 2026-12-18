import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { bayCity } from '../client/bay-city.js'
import { baySky } from '../client/bay-horizon.js'
import { bayGround } from '../client/bay-ground.js'
import { routeFor } from '../client/explore/routes.js'
import { activateMap, activateExplore } from '../shared/arena.js'
import { gates, boatDeck } from '../shared/bay-explore.js'
import { spawns, sites } from '../shared/bay.js'

// Use the actual geometry and shader bindings without reading a filesystem
// texture in a DOM-less test. Browser proof exercises the shaders separately.
function fixture(t,quality){
  const previous=globalThis.document
  const gradient=()=>({addColorStop(){}})
  const ctx=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try {
    const stub=()=>new T.Texture()
    t.mock.method(T.TextureLoader.prototype,'load',stub)
    t.mock.method(HDRLoader.prototype,'load',stub)
    const scene=new T.Scene()
    activateMap('bay')
    const city=bayCity(scene,quality)
    const sky=baySky(scene,quality)
    const ground=bayGround(scene,quality)
    const camera=new T.PerspectiveCamera(72,16/9,.055,1100)
    function update(time){
      city(time,camera)
      sky(time,camera)
      scene.updateMatrixWorld(true)
    }
    update(3)
    return {scene,ground,update,camera}
  } finally {
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
    t.mock.restoreAll()
  }
}

test('The whole bay, both decks and hilltop neighborhood fit the indexed geometry budget',t=>{
  const costs=[]
  for (const quality of ['low','high']){
    const {scene,ground}=fixture(t,quality)
    let triangles=0,draws=0
    scene.traverse(m=>{
      if(!m.isMesh)return
      const g=m.geometry
      g.computeBoundingSphere()
      assert.ok(Number.isFinite(g.boundingSphere.radius)&&g.boundingSphere.radius>0,m.name)
      for(const a of Object.values(g.attributes)){
        assert.equal(a.count,g.attributes.position.count)
        assert.ok(a.array.every(Number.isFinite),m.name)
      }
      assert.ok(g.index.array.every(i=>i<g.attributes.position.count),m.name)
      draws++
      triangles+=g.index.count/3*(m.isInstancedMesh?m.count:1)
    })
    assert.ok(draws<50,'draws '+draws)
    assert.ok(triangles<475000,'triangles '+triangles)
    costs.push(triangles)
    ground.dispose()
    assert.equal(scene.getObjectByName('San Francisco / waterfront'),undefined)
  }
  assert.ok(costs[0]<costs[1])
})

test('Boarding gates follow the mode and all player and recorder starts have physical clearance',t=>{
  const {scene,update}=fixture(t,'medium')
  const access=scene.getObjectByName('Pier 43 / access gates')
  assert.ok(access.visible)
  activateExplore('bay')
  update(10)
  assert.equal(access.visible,false)
  const city=scene.getObjectByName('San Francisco / wharf')
  const ray=new T.Raycaster()
  for(const p of [...spawns.a,...spawns.b,...sites,...routeFor('bay').stops]){
    const at=new T.Vector3(p.x,(p.y??0)+1.55,p.z)
    ray.far=.35
    for(const direction of [[1,0,0],[-1,0,0],[0,0,-1],[0,0,1]]){
      ray.set(at,new T.Vector3(...direction))
      assert.equal(ray.intersectObject(city).length,0,p.name||p.id||JSON.stringify(p))
    }
  }
  for(const [l,r] of gates){
    ray.set(new T.Vector3((l+r)*.5,.7,-51.5),new T.Vector3(0,0,-1))
    ray.far=1.5
    assert.equal(ray.intersectObject(city).length,0)
  }
  ray.set(new T.Vector3(0,.74,51.5),new T.Vector3(0,0,1))
  assert.equal(ray.intersectObject(city).length,0)
  for(const [x,y,z] of [[-12,0,-110],[-8.4,boatDeck,-110],[0,19.2,166],[-33,19.2,167]]){
    ray.far=1
    ray.set(new T.Vector3(x,y+.75,z),new T.Vector3(0,-1,0))
    const hit=ray.intersectObject(city)[0]
    assert.ok(hit && Math.abs(hit.point.y-y)<.05)
  }
  activateMap('bay')
  update(12)
  assert.ok(access.visible)
})

test('A visitor can read the four hill notes and the mural from the ground',t=>{
  const {scene,update}=fixture(t,'medium')
  activateExplore('bay')
  update(5)
  const city=scene.getObjectByName('San Francisco / wharf')
  const ray=new T.Raycaster()
  const poses=[
    [0,1.55,61.93,0,1],[-16.98,20.75,162.6,0,1],
    [-25.46,20.75,174,-1,0],[-40.37,20.75,174,1,0],
    [-33,20.75,184.65,0,-1]
  ]
  ray.far=6
  for(const [x,y,z,dx,dz] of poses){
    ray.set(new T.Vector3(x,y,z),new T.Vector3(dx,0,dz))
    const hit=ray.intersectObject(city)[0]
    const surface=dz===-1?'painted':'history'
    assert.ok(hit?.object.name.endsWith('/ '+surface),[x,y,z,hit?.object.name].join(','))
  }
})

test('The tender stays aligned to its wake and piano keys only respond from inside the saloon',t=>{
  const {scene,update,camera}=fixture(t,'medium')
  const tug=scene.getObjectByName('Bay Lines / tender')
  const water=scene.getObjectByName('Pacific / ebb tide')
  const light=scene.getObjectByName('Fort Point / beam')
  const keys=scene.getObjectByName('S.S. Luna / keys')
  const matrix=new T.Matrix4()
  const height=()=>{keys.getMatrixAt(0,matrix);return matrix.elements[13]}
  const idle=height()
  const start=light.rotation.y
  camera.position.set(-12,1.55,-110)
  update(3.81+.17)
  assert.notEqual(light.rotation.y,start)
  assert.ok(height()<idle-.01)
  camera.position.y+=3.04
  update(3.81+.21)
  assert.equal(height(),idle)
  for(let t=0;t<200;t+=.64){
    update(t)
    const pose=water.material.uniforms.tender.value
    assert.ok(Math.abs(tug.position.x-pose.x)<1e-6)
    assert.ok(Math.abs(tug.position.z-pose.y)<1e-6)
    assert.ok(tug.position.z<-148&&tug.position.z>-163)
    assert.ok(Math.hypot(pose.z,pose.w)>.999)
  }
})

test('Bay reflections reproject the waterline, skip inland views and release on low quality',t=>{
  const {scene,ground,camera}=fixture(t,'medium')
  const water=scene.getObjectByName('Pacific / ebb tide')
  const {deckBlend,deckMirror}=water.material.uniforms
  let frames=0
  const renderer={
    state:{buffers:{depth:{setMask(){}}}},
    xr:{enabled:false},shadowMap:{},autoClear:true,
    getDrawingBufferSize:size=>size.set(1366,768),
    getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget(){},extensions:{has:()=>false},
    render:(scene,eye)=>{
      frames++
      assert.equal(water.visible,false)
      const altitude=water.position.y*2-camera.position.y
      assert.ok(Math.abs(eye.position.y-altitude)<.001)
    }
  }
  camera.position.set(0,1.55,30)
  ground(1,camera,renderer)
  assert.equal(frames,0)
  camera.position.z=-104
  ground(2,camera,renderer)
  ground(2.02,camera,renderer)
  assert.equal(frames,1)
  assert.equal(water.visible,true)
  assert.equal(deckBlend.value,1)
  assert.ok(deckMirror.value)
  ground(2.2,camera,renderer)
  assert.equal(frames,2)
  ground(3,camera,renderer,'low')
  assert.equal(deckBlend.value,0)
  assert.equal(deckMirror.value,null)
  ground.dispose()
})

test('Each tide door rises before reaching the threshold and the can lines run in opposite directions',t=>{
  const {scene,update,camera}=fixture(t,'low')
  const doors=scene.getObjectByName('West Wharf / tide gates')
  const tins=scene.getObjectByName('West Wharf / packing line')
  const matrix=new T.Matrix4()
  function position(mesh,id) {
    mesh.getMatrixAt(id,matrix)
    return new T.Vector3().setFromMatrixPosition(matrix)
  }
  for(const [id,z] of [[0,-70],[1,-94]]){
    const other=1-id
    for(const direction of [-1,1]){
      const height=distance=>{
        camera.position.set(-107.5,1.58,z+direction*distance)
        update(0)
        assert.equal(position(doors,other).y,0)
        return position(doors,id).y
      }
      assert.equal(height(12),0)
      assert.ok(height(8)>1&&height(8)<2)
      assert.ok(height(4)>3)
      assert.ok(height(0)>3)
    }
  }
  const positions=()=>[2,tins.count/2+2].map(i=>position(tins,i).z)
  const before=positions()
  update(.5)
  const after=positions()
  assert.ok(after[0]<before[0]&&after[1]>before[1])
})

test('One draw animates the floats and sea lions, with an independent response to a visitor',t=>{
  const {scene,update,camera}=fixture(t,'high')
  const mesh=scene.getObjectByName('West Wharf / sea lions')
  assert.ok(mesh?.isMesh)
  assert.ok(mesh.material.map)
  const position=mesh.geometry.getAttribute('position')
  const frame=(time,x,z)=>{
    camera.position.set(x,1.55,z)
    update(time)
    return position.array.slice()
  }
  const distant=frame(17,-91,-4)
  const watched=frame(17,-123.22,-3.27)
  const changed=frame(19,-123.22,-3.27)
  let heads=0,waves=0
  for(let i=0;i<watched.length;i+=3){
    const x=watched[i],y=watched[i+1],z=watched[i+2]
    assert.ok(x>=-136&&x<=-116&&z>=-24&&z<=24)
    assert.ok(y>=-2.09&&y<.83)
    assert.ok(x<-124||z<-4||z>3)
    if(Math.abs(y-changed[i+1])>.015)waves++
    if(Math.abs(x-distant[i])>.02||Math.abs(z-distant[i+2])>.02)heads++
  }
  assert.ok(heads>120&&heads<position.count/3,'head response '+heads)
  assert.ok(waves>position.count*.3,'wave response '+waves)
  assert.deepEqual(frame(17,-123.22,-3.27),watched)
})
