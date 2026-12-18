import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { buildOrbitalSky } from '../client/orbital-sky.js'
import { bakeCarrier } from '../client/void-light.js'

test('carrier shadow atlas records both light-space depth and cover height',()=>{
  const g=new T.BoxGeometry(28,4,18)
  g.translate(0,10,0)
  const {uCarrierLight,uLightSpace,uHeightSpace}=bakeCarrier([{geometry:g}],'low')
  const {width:n,data}=uCarrierLight.value.image
  function sample(matrix,offset,x,y,z) {
    const p=new T.Vector3(x,y,z).applyMatrix3(matrix)
    const i=Math.floor((p.x+.5)*n)+Math.floor((p.y+.5)*n)*n
    const depth=(256*data[4*i+offset]+data[4*i+offset+1]-32768)/(offset?256:128)
    return depth-p.z
  }
  assert.ok(Math.abs(sample(uHeightSpace.value,2,0,0,0)-12)<.01)
  assert.ok(sample(uHeightSpace.value,2,29,0,0)<0)
  assert.ok(sample(uLightSpace.value,0,0,10,0)>3)
  assert.ok(sample(uLightSpace.value,0,0,24,0)<0)
  assert.ok(sample(uLightSpace.value,0,14,0,17)>8)
})

test('the keel supports the transfer deck, Tern and forward catapults',()=>{
  const group=new T.Group()
  buildOrbitalSky(group,'low')
  const ship=group.getObjectByName('Aphelion / catapults, keel and recovery bay')
  const down=new T.Vector3(0,-1,0)
  for(const [x,z] of [[0,0],[35,35],[-35,-35],[1,49],[-16,-103],[16,-103],[40,21]]){
    const ray=new T.Raycaster(new T.Vector3(x,1,z),down)
    const hit=ray.intersectObject(ship,false)[0]
    assert.ok(hit&&hit.distance<4,'missing support at '+[x,z])
    if(Math.max(Math.abs(x),Math.abs(z))<36)assert.ok(hit.point.y<0)
  }
})
