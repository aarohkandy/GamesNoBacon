import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { buildCitySky } from '../client/citysky.js'

const name=part=>'Rain District / '+part
function world(detail='medium'){
  const scene=new T.Scene()
  const tick=buildCitySky(scene,detail)
  const camera=new T.PerspectiveCamera(72,16/9,.05,1100)
  camera.position.set(-3,1.57,29)
  tick(0,camera)
  scene.updateMatrixWorld(true)
  return {scene,tick,camera,find:part=>scene.getObjectByName(name(part))}
}

test('all four exterior sectors clear the playable map and cover the spawn skyline',()=>{
  const {scene,find,camera}=world()
  const ray=new T.Raycaster()
  let triangles=0, draws=0
  const towerMeshes=[]
  for(let sector=0;sector<4;sector++){
    const object=find('skyline sector '+sector)
    towerMeshes.push(object)
    const p=object.geometry.attributes.position
    for(let j=0;j<p.count;j++){
      const edge=Math.max(Math.abs(p.getX(j)),Math.abs(p.getZ(j)))
      assert.ok(edge>37.5)
    }
  }
  for(const [x,z] of [[-3,29],[4,-29]]) {
    camera.position.set(x,1.55,z)
    camera.lookAt(0,0,0)
    camera.updateMatrixWorld()
    let hits=0
    for(let i=-4;i<=4;i++){
      ray.setFromCamera(new T.Vector2(i*.22,.33),camera)
      if(ray.intersectObjects(towerMeshes).length)hits++
    }
    assert.ok(hits>=6,'aerial backdrop must be present from both approaches')
  }
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    const geometry=mesh.geometry
    geometry.computeBoundingSphere()
    assert.ok(Number.isFinite(geometry.boundingSphere.radius),mesh.name)
    assert.ok(geometry.boundingSphere.radius>0)
    triangles+=(geometry.index?.count??geometry.attributes.position.count)/3*(mesh.count??1)
    draws++
  })
  assert.ok(draws<35,`unexpected draw cost: ${draws}`)
  assert.ok(triangles<140000,`unexpected geometry cost: ${triangles}`)
})

test('storm field, airborne traffic, turbine and distant lightning evolve in real time',()=>{
  const {tick,camera,find}=world()
  const sky=find('cold front'), storm=sky.material.uniforms
  const taxi=find('taxi hulls'),bus=find('airbus hulls')
  const a=taxi.instanceMatrix.array.slice(),b=bus.instanceMatrix.array.slice()
  assert.equal(find('sheet lightning').visible,false)
  assert.equal(storm.flash.value,0)
  tick(9.43,camera)
  assert.equal(storm.flash.value,1)
  assert.equal(find('sheet lightning').visible,true)
  assert.notDeepEqual(taxi.instanceMatrix.array,a)
  assert.notDeepEqual(bus.instanceMatrix.array,b)
  assert.equal(find('crown turbine').rotation.z,-9.43*.38)
  tick(12,camera)
  assert.equal(find('sheet lightning').visible,false)
  assert.equal(storm.time.value,12)
  assert.equal(find('windblown rain').material.uniforms.time,storm.time)
  assert.equal(find('low stratus').material.uniforms.field,storm.field)
})

test('rain is cheaper on low graphics and clears the physical transit gallery',()=>{
  const low=world('low'),high=world('high')
  const drops=low.find('windblown rain')
  assert.ok(drops.geometry.index.count<high.find('windblown rain').geometry.index.count*.4)
  const texture=drops.material.uniforms.shelter.value
  const roof=(x,z)=>texture.image.data[Math.floor((z+40)*3.2)*256+Math.floor((x+40)*3.2)]/10
  assert.ok(roof(0,0)>=6.8)
  assert.ok(roof(22,-10)>=5.5)
  assert.equal(roof(-3,29),0)
})

test('facade shader patches match this Three.js version and hold a shared flash uniform',()=>{
  const {find}=world('low')
  const reference=T.ShaderLib.standard
  const shader={vertexShader:reference.vertexShader,fragmentShader:reference.fragmentShader,uniforms:{}}
  find('skyline sector 0').material.onBeforeCompile(shader)
  assert.ok(shader.vertexShader.includes('vCity=vec4(uv,cladding)'))
  assert.ok(shader.fragmentShader.includes('totalEmissiveRadiance+=indoor'))
  assert.ok(shader.fragmentShader.includes('vapor*(1.+.34*cityFlash)'))
  assert.equal(shader.uniforms.cityFlash,find('cold front').material.uniforms.flash)
})

test('rounded towers carry finite, varied curtain wall normals and real projecting balustrades',()=>{
  const {find}=world('high')
  const angles=new Set()
  let tapered=0,glazed=0,lights=0
  for(let i=0;i<4;i++){
    const {normal,cladding}=find('skyline sector '+i).geometry.attributes
    for(let j=0;j<normal.count;j++){
      const x=normal.getX(j),y=normal.getY(j),z=normal.getZ(j)
      assert.ok(Math.abs(Math.hypot(x,y,z)-1)<.002)
      const code=cladding.getX(j)
      if(code===7)lights++
      if(code<1||code>3)continue
      if(Math.abs(y)>.01&&Math.abs(y)<.95)tapered++
      angles.add(Math.round(Math.atan2(z,x)*180/Math.PI))
      glazed++
    }
  }
  assert.ok(tapered>glazed*.45)
  assert.ok(angles.size>170)
  assert.ok(lights>500)
  assert.ok(find('coronas').geometry.attributes.position.count>300)
})

test('a moving camera can shed and restore rain and flyovers in the same buffers',()=>{
  const {tick,find,camera}=world('high')
  const rain=find('windblown rain'),geometry=rain.geometry
  const indices=geometry.index
  assert.equal(rain.userData.skipDeckReflection,true)
  const routes=['taxi','airbus'].map(type=>['hulls','lamps','wakes'].map(part=>find(type+' '+part)))
  tick(3.21,camera,false)
  const counts=routes.map(([hulls])=>hulls.count)
  const poses=routes.map(([hulls])=>hulls.instanceMatrix.array.slice())
  assert.equal(geometry.drawRange.count,indices.count)
  tick(3.21,camera,true)
  assert.equal(geometry.drawRange.count%6,0)
  assert.ok(geometry.drawRange.count>0&&geometry.drawRange.count<indices.count*.32)
  for(const [i,[hulls,lamps,wakes]] of routes.entries()){
    assert.ok(hulls.count>0&&hulls.count<=counts[i]*.6)
    assert.equal(hulls.count,lamps.count)
    assert.equal(wakes.visible,false)
    assert.deepEqual(hulls.instanceMatrix.array.slice(0,hulls.count*16),poses[i].slice(0,hulls.count*16))
    const lanes=new Set()
    for(let j=0;j<hulls.count;j++){
      const m=hulls.instanceMatrix.array,x=m[j*16],z=m[j*16+2]
      lanes.add(Math.abs(x)>Math.abs(z)?'x'+Math.sign(x):'z'+Math.sign(z))
    }
    assert.equal(lanes.size,4)
  }
  tick(6.1,camera,true)
  assert.equal(geometry.index,indices)
  assert.notDeepEqual(routes[0][0].instanceMatrix.array,poses[0])
  tick(3.21,camera)
  assert.equal(geometry.drawRange.count,indices.count)
  for(const [i,[hulls,lamps,wakes]] of routes.entries()){
    for(const part of [hulls,lamps,wakes]){
      assert.equal(part.visible,true)
      assert.equal(part.count,counts[i])
      assert.deepEqual(part.instanceMatrix.array,poses[i])
    }
  }
})
