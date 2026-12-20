import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createScenery } from '../client/scenery.js'
import { buildMetro } from '../client/metro.js'
import { belowRamp,shuttle } from '../shared/tern-ramp.js'
import { buildCarrierArea } from '../client/orbital-passages.js'
import { movePlayer,clearPath } from '../shared/physics.js'
import { activateMap, activateExplore } from '../shared/arena.js'

function run(x,z,forward,strafe,frames,y=0) {
  const player={x,z,y}
  for(let i=0;i<frames;i++)movePlayer(player,{forward,strafe},1/60)
  return player
}

test('Both Seattle seawall spans open for a continuous evening promenade',()=>{
  activateMap('ridge')
  for(const z of [8.35,21.95])assert.ok(run(-34,z,0,-1,90).x>-36)
  activateExplore('ridge')
  assert.ok(run(-34,8.35,0,-1,550).x<-86)
  assert.ok(run(-34,21.95,0,-1,190).x<-51)
  assert.ok(run(-60,8.26,0,1,283).x>-36)
  const climber=run(-70,6,1,0,330)
  assert.equal(climber.y,5.1)
  assert.ok(climber.z<-13)
  const down=run(-70,-13,-1,0,234,5.1)
  assert.ok(down.z>7)
  assert.equal(down.y,0)
  assert.ok(run(-53,20,1,0,120).z>18.75,'the boardwalk encloses the basin')
})

test('Launch deck and Tern stairs preserve the arena walls between sessions',()=>{
  for(const mode of [activateMap,activateExplore,activateMap]){
    mode('cape')
    const launch=run(0,-34,1,0,890)
    const aft=run(1,34,-1,0,130)
    if(mode===activateExplore){
      assert.ok(launch.z<-111&&launch.z>-112)
      assert.ok(aft.z>42&&aft.z<44)
      assert.equal(aft.y,1.1)
      const back=run(1,41,1,0,94,1.1)
      assert.equal(back.y,0)
      assert.ok(back.z<35)
    }else{
      assert.ok(launch.z>-36&&aft.z<36)
      assert.equal(aft.y,0)
    }
  }
})

function assemble(build,id){
  const backup=globalThis.document,scene=new T.Scene()
  const gradient=()=>({addColorStop(){}})
  const ctx=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try {
    activateMap(id)
    const update=build(scene,'medium')
    const camera=new T.PerspectiveCamera()
    function tick(time) {
      update(time,camera)
      scene.updateMatrixWorld(true)
    }
    tick(1)
    return {scene,tick,camera,update}
  }finally{
    if(backup===undefined)delete globalThis.document
    else globalThis.document=backup
  }
}

test('The carousel turns within its pavilion and removable road blocks match session changes',()=>{
  const {scene,tick}=assemble(buildMetro,'ridge')
  const gates=scene.getObjectByName('Seattle / shore gates')
  const carousel=scene.getObjectByName('Seattle / brass carousel')
  const promenade=scene.getObjectByName('Seattle / Pier 57 promenade')
  const limit=new T.Box3(new T.Vector3(-88,-6,-18),new T.Vector3(-35,11,35))
  assert.ok(limit.containsBox(new T.Box3().setFromObject(promenade)))
  const angle=carousel.rotation.y
  assert.ok(gates.visible)
  activateExplore('ridge')
  tick(4)
  assert.ok(!gates.visible)
  assert.notEqual(carousel.rotation.y,angle)
  assert.ok(new T.Box3().setFromObject(carousel).getSize(new T.Vector3()).length()<10)
  activateMap('ridge')
  tick(6)
  assert.ok(gates.visible)
})

test('The aft steps swap with combat seals and the scanner illuminates its physical track',()=>{
  const {scene,tick}=assemble(buildCarrierArea,'cape')
  const seals=scene.getObjectByName('Carrier / pressure gates')
  const steps=scene.getObjectByName('Aphelion / Tern service stairs')
  const scanner=scene.getObjectByName('Aphelion / paired scan')
  const fore=scene.getObjectByName('Aphelion / forward service decks')
  assert.ok(seals.visible&&!steps.visible)
  const start=scanner.position.z
  activateExplore('cape')
  tick(7)
  assert.ok(!seals.visible&&steps.visible)
  assert.notEqual(scanner.position.z,start)
  const shader={...T.ShaderLib.standard,uniforms:{}}
  fore.children.find(m=>m.name.includes('hull')).material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.scannerPlane.value,scanner.position.z)
  assert.match(shader.fragmentShader,/stripLength/)
  const limit=new T.Box3(new T.Vector3(-14,-6,-114),new T.Vector3(14,6,-35))
  assert.ok(limit.containsBox(new T.Box3().setFromObject(fore)))
  let triangles=0
  scene.traverse(m=>{
    if(!m.isMesh)return
    for(const attr of Object.values(m.geometry.attributes))assert.ok(attr.array.every(Number.isFinite),m.name)
    triangles+=m.geometry.index.count/3
  })
  assert.ok(triangles<380000,triangles+' architectural triangles')
  activateMap('cape')
  tick(8)
  assert.ok(seals.visible&&!steps.visible)
})

test('The service path reaches the rescue glove and three lines up the inclined ramp',()=>{
  activateExplore('cape')
  const path=[[1,40.2],[-7.8,40.2],[-7.8,59.7],[9.9,59.7],[10.42,57.09]]
  for(let i=1;i<path.length;i++)assert.ok(clearPath(...path[i-1],...path[i],.36,shuttle.y))
  for(const u of [-.88,0,.9]){
    const p={...belowRamp(u,12.285),y:shuttle.y,grounded:true}
    for(let i=0;i<67;i++)movePlayer(p,{yaw:.94,forward:1},1/60)
    assert.ok(p.y>shuttle.y+shuttle.rise-.14&&p.grounded)
    for(let i=0;i<69;i++)movePlayer(p,{yaw:.94,forward:-1},1/60)
    assert.equal(p.y,shuttle.y)
  }
})

test('Each airlock seal wakes before a trailing camera enters the pressure chamber',()=>{
  const {scene,tick,camera}=assemble(buildCarrierArea,'cape')
  const leaf=scene.getObjectByName('Aphelion / pressure leaf')
  camera.position.set(0,1.55,-74)
  tick(1)
  assert.ok(Math.abs(leaf.position.x)<.5)
  for(const z of [-80.45,-86,-87.5,-90,-94.55]){
    camera.position.set(.87,2.1,z)
    tick(2)
    assert.ok(Math.abs(leaf.position.x)>1.45,'clearance at '+z)
  }
  camera.position.set(0,1.55,-100)
  tick(3)
  assert.ok(Math.abs(leaf.position.x)<.5)
})

test('The steerable telescope reprojects the live orbital layer and restores the renderer on capture failure',()=>{
  let world
  const {scene,camera,tick}=assemble((parent,quality)=>{
    world=createScenery(parent,'cape',quality)
    return world.update
  },'cape')
  const display=scene.getObjectByName('Aphelion / optical console')
  const tube=scene.getObjectByName('Aphelion / survey telescope')
  assert.equal(display.visible,false)
  camera.position.set(.4,1.55,-110.71)
  tick(2)
  tick(2.1)
  const capsule=scene.getObjectByName('Aphelion / recovery capsule')
  assert.ok(display.visible&&capsule.visible)
  const start=tube.quaternion.clone()
  camera.rotation.set(-.08,.27,0,'YXZ')
  tick(2.2)
  assert.ok(tube.quaternion.angleTo(start)>.24)
  const active={name:'film'}
  let current=active,frames=0
  const output=display.material.uniforms.optics.value
  const renderer={
    getRenderTarget:()=>current,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget:t=>{current=t},clear(){},xr:{enabled:true},shadowMap:{autoUpdate:true},
    render(group,lens){
      assert.equal(group.name,'Arena sky')
      assert.equal(current.texture,output)
      assert.ok(lens.fov<camera.fov)
      assert.ok(lens.quaternion.angleTo(tube.quaternion)<1e-7)
      frames++
      if(frames===2)throw Error('simulated loss')
    }
  }
  display.onBeforeRender(renderer,scene,camera)
  assert.equal(current,active)
  display.onBeforeRender(renderer,scene,camera)
  assert.equal(frames,1)
  tick(3)
  assert.throws(()=>display.onBeforeRender(renderer,scene,camera),/simulated loss/)
  assert.equal(current,active)
  assert.ok(renderer.xr.enabled&&renderer.shadowMap.autoUpdate)
  world.dispose()
  assert.equal(scene.children.length,0)
})

test('Three King Street crossings and twin stairways route through both levels of the terrace',()=>{
  for(const mode of [activateMap,activateExplore,activateMap]){
    mode('ridge')
    for(const z of [-27,2.81,26.71]){
      const p=run(34.4,z,0,1,79)
      if(mode===activateMap)assert.ok(p.x<36,'combat parapet at '+z)
      else assert.ok(p.x>40,'open crossing at '+z)
    }
  }
  activateExplore('ridge')
  for(const x of [62.19,74.38]){
    const top=run(x,-7.1,1,0,162)
    assert.equal(top.y,5.04)
    assert.ok(top.z<-21.5)
    const bottom=run(x,-22.55,-1,0,186,5.04)
    assert.equal(bottom.y,0)
    assert.ok(bottom.z>-6)
  }
  const under=run(65.4,-13,1,0,188)
  assert.ok(under.z<-30)
  assert.equal(under.y,0)
})

test('Lanterns, shop drums and window drops share a clock while the eastern shutters follow the ruleset',()=>{
  const {scene,tick}=assemble(buildMetro,'ridge')
  const gate=scene.getObjectByName('Seattle / King Street shutters')
  const lanes=scene.getObjectByName('Seattle / King Street')
  assert.ok(gate.visible)
  activateExplore('ridge')
  tick(7)
  assert.ok(!gate.visible)
  for(const [surface,uniform] of [['lantern','leeWind'],['silk','washCycle'],['pane','shopTime']]){
    const shader={...T.ShaderLib.basic,uniforms:{}}
    const mesh=lanes.getObjectByName(lanes.name+' / '+surface)
    mesh.material.onBeforeCompile(shader)
    assert.equal(shader.uniforms[uniform].value,7)
    assert.ok(!shader.fragmentShader.includes('undefined'))
  }
  const ray=new T.Raycaster(new T.Vector3(71.8,5.1,-30.05),new T.Vector3(0,-1,0))
  assert.ok(Math.abs(ray.intersectObject(lanes)[0].point.y-5.04)<.016)
  activateMap('ridge')
  tick(8)
  assert.ok(gate.visible)
})

test('The rescue trail stays off the competitive routes and returns Vale’s signal',()=>{
  const {scene,tick}=assemble(buildCarrierArea,'cape')
  const trail=scene.getObjectByName('Aphelion / second heartbeat')
  assert.ok(!trail.parent.visible)
  const pattern=t=>{
    tick(t)
    return [1,2,3].map(i=>trail.getObjectByName('Datalink lamp '+i).visible)
  }
  activateExplore('cape')
  assert.deepEqual(pattern(.08),[true,false,false])
  assert.ok(trail.parent.visible)
  assert.deepEqual(pattern(.53),[false,true,false])
  assert.deepEqual(pattern(1.4),[false,false,false])
  assert.deepEqual(pattern(2.21),[false,false,true])
  activateMap('cape')
  tick(3)
  assert.ok(!trail.parent.visible)
})

test('Port stair, pressurized bridge and crew deck support a continuous return trip',()=>{
  activateMap('cape')
  assert.ok(run(-34,28,0,-1,200).x>-36)
  activateExplore('cape')
  const enter=run(-34,28,0,-1,96)
  assert.ok(enter.x< -42&&enter.x> -44)
  const climb=run(enter.x,enter.z,1,0,162)
  assert.ok(climb.z>12&&climb.z<14)
  assert.equal(climb.y,6.46)
  const crew=run(climb.x,climb.z,0,-1,413,climb.y)
  assert.ok(crew.x< -82&&crew.x> -85)
  const window=run(crew.x,crew.z,1,0,389,crew.y)
  assert.ok(window.z< -17&&window.z> -19)
  assert.equal(window.y,6.46)
  const returnTrip=run(window.x,window.z,-1,0,321,window.y)
  const top=run(returnTrip.x,returnTrip.z,0,1,415,returnTrip.y)
  const road=run(top.x,top.z,-1,0,152,top.y)
  assert.equal(road.y,0)
  assert.ok(run(road.x,road.z,0,1,133).x> -35)
})

test('The port shield reveals the planet while its mirror and instruments share one state',()=>{
  const {scene,camera,tick}=assemble(buildCarrierArea,'cape')
  const habitat=scene.getObjectByName('Aphelion / port habitat')
  const shutter=scene.getObjectByName('Aphelion / cupola sun shield')
  const model=scene.getObjectByName('Aphelion / Lumen orrery')
  const rotor=scene.getObjectByName('Aphelion / port air plant')
  const floor=scene.getObjectByName('Aphelion / polished gallery')
  const uniforms=habitat.userData.reflection
  assert.ok(!habitat.visible)
  activateExplore('cape')
  camera.position.set(-83.5,8.01,8.42)
  tick(2)
  assert.ok(habitat.visible&&shutter.visible)
  const initial=shutter.position.y,phase=model.rotation.y
  camera.position.z=-5.48
  for(let i=0;i<50;i++)tick(2+i/20)
  assert.ok(!shutter.visible&&shutter.position.y<initial-8)
  assert.equal(uniforms.domeOpen.value,1)
  assert.notEqual(model.rotation.y,phase)
  assert.notEqual(rotor.rotation.z,0)
  const shader={...T.ShaderLib.standard,uniforms:{}}
  floor.material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.deckMirror,uniforms.deckMirror)
  assert.match(shader.fragmentShader,/reflectedFloor/)
  camera.position.z=13.8
  for(let i=0;i<50;i++)tick(5+i/20)
  assert.ok(shutter.visible)
  assert.equal(uniforms.domeOpen.value,0)
  activateMap('cape')
  tick(8)
  assert.ok(!habitat.visible)
})

test('The arrival arm keeps two rigid links and sweeps the pressure seal above standing height',()=>{
  const {scene,tick}=assemble(buildCarrierArea,'cape')
  const get=id=>scene.getObjectByName('Arrival / '+id).position
  const shoulder=get('shoulder drive'),elbow=get('elbow drive'),head=get('pressure head')
  const xy=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
  for(let t=0;t<21;t+=.17){
    tick(t)
    assert.ok(Math.abs(xy(shoulder,elbow)-1.626)<1e-7)
    assert.ok(Math.abs(xy(elbow,head)-1.774)<1e-7)
    assert.ok(head.y>2.6)
    assert.ok(Math.abs(xy(head,{x:5.708,y:3.026})-.335)<.0011)
  }
})
