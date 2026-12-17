import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Box3, Vector3 } from 'three'
import { PANELS, TRAM_DISTANCE, tramControl, tramState } from '../shared/tram.js'
import { boxes } from '../shared/storm.js'
import { buildRailControls } from '../client/rail-controls.js'

function setup(quality='medium') {
  const scene=new Scene(), camera=new PerspectiveCamera(72,16/9,.05,400)
  camera.position.set(0,1.55,29)
  const update=buildRailControls(scene,quality)
  const group=scene.getObjectByName('Blackwater / signal controls')
  assert.ok(group)
  return {scene,group,camera,update}
}

test('Blackwater track switches face their playable curb and stay within the collision margin',()=>{
  const {group,camera,update}=setup()
  update(0,camera,null)
  group.updateMatrixWorld(true)
  for (const panel of PANELS) {
    const {x,z,side}=panel
    const barrier=boxes.find(b=>b.kind==='barrier' && Math.abs(b.x-x)<b.w/2 && Math.abs(b.z-z)<b.d/2+.1)
    assert.ok(barrier)
    const control=group.getObjectByName('Signal '+side)
    const facing=new Vector3(0,0,1).applyQuaternion(control.quaternion)
    assert.ok(facing.z*side>.99)
    assert.equal(tramControl({x,z:z+side}),panel)
    assert.equal(tramControl({x,z:z-side}),undefined)
    const handle=control.getObjectByName('Brass handle')
    const box=new Box3().setFromObject(handle)
    assert.ok(box.min.y>barrier.h-.35 && box.max.y<barrier.h+.18)
    const nearest=side>0?box.max.z:box.min.z
    assert.ok((nearest-z)*side<.2)
  }
})

test('Both levers, warning rotors and signs respond to the authoritative tram and reset between rounds',()=>{
  const {group,camera,update}=setup()
  const sign=group.getObjectByName('Route displays')
  const handles=PANELS.map(p=>group.getObjectByName('Signal '+p.side).getObjectByName('Brass handle'))
  const lights=PANELS.map(p=>group.getObjectByName('Signal '+p.side).getObjectByName('Revolving beacon'))
  update(0,camera,null)
  assert.equal(sign.userData.status,'SWITCH')
  const initial=handles.map(mesh=>mesh.rotation.z)
  const ready=sign.material.map.offset.y
  const start=lights.map(mesh=>mesh.rotation.y)
  update(1,camera,{...tramState(),moving:true,transition:.35,shift:4.2,activatedBy:2})
  assert.equal(sign.userData.status,'MOVING')
  assert.notEqual(sign.material.map.offset.y,ready)
  for (let i=0;i<lights.length;i++) {
    assert.ok(lights[i].material.color.r>lights[i].material.color.g)
    assert.notEqual(lights[i].rotation.y,start[i])
    assert.ok(Math.abs(handles[i].rotation.z-initial[i])>.5)
  }
  update(7,camera,{shift:TRAM_DISTANCE,moving:false,transition:1,activatedBy:2})
  assert.equal(sign.userData.status,'CLEAR')
  for (const light of lights) assert.ok(light.material.color.g>light.material.color.r)
  update(8,camera,tramState())
  assert.equal(sign.userData.status,'SWITCH')
  assert.deepEqual(handles.map(m=>m.rotation.z),initial)
  assert.equal(sign.material.map.offset.y,ready)
})

test('Rail controls keep one local sign atlas and a bounded number of draws and triangles',()=>{
  for (const quality of ['low','medium','high']) {
    const {group}=setup(quality)
    let draws=0, triangles=0
    group.traverse(obj=>{
      if (obj.isMesh || obj.isSprite) {
        draws++
        const geometry=obj.geometry
        triangles+=(geometry.index?.count || geometry.getAttribute('position').count)/3
        assert.ok(geometry.getAttribute('position').array.every(Number.isFinite))
      }
      assert.ok(!obj.isLight)
    })
    assert.ok(draws<=12,'Unexpected draw count '+draws)
    assert.ok(triangles<12000,'Unexpected triangle count '+triangles)
    const atlas=group.getObjectByName('Route displays').material.map.image
    assert.ok(atlas.data.length===atlas.width*atlas.height*4)
    assert.ok(atlas.data.some((v,i)=>i%4!==3 && v>200))
  }
})
