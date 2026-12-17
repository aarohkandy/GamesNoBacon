import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createRelay } from '../client/relay.js'
import { routeStory } from '../client/route-story.js'

test('the short map and result lines keep Ember and Tide outcomes distinct',()=>{
  const orbit = routeStory('cape'), rain = routeStory('ridge')
  assert.match(orbit.setup,/stolen voice/)
  assert.match(orbit.a,/Vale’s cup.*circles again/)
  assert.match(orbit.b,/taps repeat.*can land/)
  assert.match(rain.setup,/port gates/)
  assert.match(rain.a,/whale ticket.*Three rides/)
  assert.match(rain.b,/opens.*Two rides.*whale ticket/)
  for(const {setup,a,b} of [orbit,rain]) {
    const lines = setup.split('\n')
    assert.equal(lines.length,2)
    assert.ok(lines.every(line=>line.length>0 && line.length<=24))
    assert.ok(Math.max(a.length,b.length)<=54)
  }
})

for(const map of ['cape','ridge']) test(map+' clue is visible at eye level and leaves the dial clear',()=>{
  const scene = new T.Scene()
  const previous = globalThis.window
  globalThis.window = {localStorage:{getItem:()=>null}}
  let update
  try {
    update=createRelay(scene,map,()=>{})
  } finally {
    if(previous===undefined) delete globalThis.window
    else globalThis.window = previous
  }
  scene.updateMatrixWorld()
  const [first,second] = scene.children
  const [chassis,meter] = first.children
  assert.equal(first.children.length,3,'chassis, meter, marker only')
  assert.equal(chassis.geometry.groups.length,0)
  const extraTriangles = (chassis.geometry.index.count-second.children[0].geometry.index.count)/3
  assert.ok(extraTriangles<500,'including the two upper rail mounting blocks')

  const eye = first.localToWorld(new T.Vector3(0,map==='cape'?.27:.06,.98))
  function sight(x,y,z) {
    const target = first.localToWorld(new T.Vector3(x,y,z))
    return new T.Raycaster(eye,target.sub(eye).normalize()).intersectObject(first)[0]
  }
  for(let i=0;i<16;i++) {
    const angle = Math.PI*i/8
    const hit = sight(-.043+.115*Math.cos(angle),.115*Math.sin(angle),.082)
    assert.equal(hit?.object,meter,'meter occluded at '+angle)
  }
  function pigment(x,y,z) {
    const hit = sight(x,y,z)
    assert.ok(hit?.object===chassis,'chassis missing at '+[x,y,z])
    return new T.Color().fromBufferAttribute(chassis.geometry.attributes.color,hit.face.a).getHex()
  }
  const camera = new T.PerspectiveCamera(72,1.6,.01,100)
  camera.position.copy(eye)
  camera.lookAt(first.position)
  camera.updateMatrixWorld()
  const geometry = chassis.geometry
  const outcome = winner => {
    update(1,.016,null,camera,false,false,false,winner)
    assert.equal(chassis.geometry,geometry)
  }
  outcome('a')
  if(map==='cape') {
    assert.equal(pigment(-.018,.27,.009),0xfff2d7,'ceramic')
    assert.equal(pigment(-.093,.4,-.044),0xe4edfa,'spoon')
    outcome('b')
    assert.equal(pigment(-.093,.339,-.044),0xe4edfa,'spoon laid across rim')
    assert.ok(!sight(-.093,.4,-.044),'upright spoon removed')
    outcome(null)
    assert.equal(pigment(-.093,.4,-.044),0xe4edfa,'spoon resets')
  } else {
    assert.equal(pigment(.17,.064,.091),0x064270,'whale')
    for(const i of [-1,0,1]) {
      assert.equal(pigment(.19+.041*i,-.023,.092),0xf79748,'unused ride')
    }
    outcome('b')
    const through = sight(.149,-.025,.092)
    assert.ok(first.worldToLocal(through.point.clone()).z<.08,'punched hole exposes the radio')
    for(const i of [0,1])assert.equal(pigment(.19+.041*i,-.023,.092),0xf79748)
    outcome(null)
    assert.equal(pigment(.149,-.025,.092),0xf79748,'rematch restores the ticket')
  }
})
