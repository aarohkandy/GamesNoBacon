import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { buildBlackout } from '../client/blackout.js'
import { bakedLight, bakeUniforms, lamps } from '../client/blackout-light.js'
import { boxes, spawns, sites } from '../shared/ridge.js'
import { PLACES } from '../client/places.js'

const scene=new T.Scene()
const update=buildBlackout(scene,'medium')
scene.updateMatrixWorld(true)
const world=scene.getObjectByName('Rain District')

test('from every stop of the night most of the town is left out',()=>{
  const pieces=world.children.flatMap(mesh=>/** @type {T.Mesh[]} */(mesh.children))
  for(const place of PLACES.filter(p=>p.map==='ridge'))for(const {at,look} of place.stops){
    const eye=new T.PerspectiveCamera(72,16/9,.05,900)
    eye.position.set(at.x,1.7,at.z);eye.lookAt(look.x,1.7,look.z);eye.updateMatrixWorld()
    const sight=new T.Frustum().setFromProjectionMatrix(eye.projectionMatrix.clone().multiply(eye.matrixWorldInverse))
    const seen=pieces.filter(p=>sight.intersectsObject(p)).reduce((n,p)=>n+p.geometry.index.count/3,0)
    assert.ok(seen<470000,place.id+' draws '+seen+' triangles')
  }
})

test('the dark district is a handful of finite batches with a fixed set of lights',()=>{
  let triangles=0
  for(const mesh of world.children){
    const g=mesh.geometry
    for(const k of ['position','normal','uv','color'])assert.ok(g.attributes[k].array.every(Number.isFinite),mesh.name)
    triangles+=g.attributes.position.count/3
  }
  assert.ok(world.children.length<=14)
  assert.ok(triangles<650000,'triangles: '+triangles)
  let lights=0
  scene.traverse(node=>{if(node.isLight)lights++;assert.ok(!node.castShadow||!node.isLight)})
  assert.ok(lights<=6)
  const camera=new T.PerspectiveCamera()
  for(let t=0;t<3;t+=.4){camera.position.set(t*9-12,1.55,t*7);update(t,camera)}
})

test('cover reaches its collision height and nothing crowds a spawn or relay',()=>{
  const ray=new T.Raycaster()
  for(const b of boxes.filter(b=>b.kind==='bin'||b.kind==='curb'||b.kind==='panel')){
    const top=b.h
    let reach=0
    for(const [u,v] of [[0,0],[.3,0],[0,.3],[-.3,-.3],[.3,.3],[.1,.1],[-.1,.2]]){
      ray.set(new T.Vector3(b.x+u*Math.min(b.w,3),top+.6,b.z+v*Math.min(b.d,3)),new T.Vector3(0,-1,0))
      const hit=ray.intersectObject(world,true)[0]
      if(hit)reach=Math.max(reach,hit.point.y)
    }
    assert.ok(reach>top-.12&&reach<top+.36,JSON.stringify(b)+' '+reach)
  }
  for(const s of [...spawns.a,...spawns.b,...sites])for(const [x,z] of [[0,1],[1,0],[0,-1],[-1,0]]){
    ray.set(new T.Vector3(s.x,1.55,s.z),new T.Vector3(x,0,z))
    ray.far=.46
    assert.equal(ray.intersectObject(world,true).length,0,JSON.stringify(s))
  }
})

test('lamps sit in open air and bake both pools and darkness',()=>{
  for(const l of lamps)assert.ok(!boxes.some(b=>Math.abs(l.x-b.x)<b.w/2&&Math.abs(l.z-b.z)<b.d/2&&l.y>(b.y||0)&&l.y<(b.y||0)+b.h)||!l.fixture||(Math.abs(l.z-11.2)<1.6&&l.y<2.85),'buried lamp '+[l.x,l.y,l.z])
  bakedLight()
  const data=bakeUniforms.bakeColor.value.image.data
  let lit=0,dark=0,voxels=data.length/4
  for(let i=0;i<data.length;i+=4){if(data[i]>90)lit++;if(data[i]<20)dark++}
  assert.ok(lit>voxels*.01&&dark>voxels*.3,[lit/voxels,dark/voxels].join())
})
