import test from 'node:test'
import assert from 'node:assert/strict'
import { activateExplore, activateMap } from '../shared/arena.js'
import { garden, gates, canopyHeight } from '../shared/garden.js'
import { movePlayer, visible } from '../shared/physics.js'
import { collection } from '../client/quad/botany.js'
import { streetscape } from '../client/metro-kit.js'
import { glasshouse } from '../client/quad/glasshouse.js'

test('Garden gates open for exploration and preserve the original Quad match limits',()=>{
  for(const [a,b] of gates){
    const z=(a+b)/2
    const end=()=>{
      const p={x:54.78,y:0,z,grounded:true}
      for(let i=0;i<55;i++)movePlayer(p,{yaw:-Math.PI/2,forward:1},1/60)
      return p.x
    }
    if(z>-56){
      activateMap('quad')
      assert.ok(end()<56)
    }
    activateExplore('quad')
    assert.ok(end()>57)
  }
})
test('Climb the conservatory in both directions and pass underneath it from either side',()=>{
  activateExplore('quad')
  for(const sign of [-1,1]){
    const p={x:100,y:0,z:-8+sign*29,grounded:true}
    let high=0
    for(let i=0;i<810;i++){
      movePlayer(p,{yaw:sign===1?0:Math.PI,forward:1},1/60)
      if(Math.abs(p.z+8)<13)assert.ok(Math.abs(p.y-canopyHeight)<.01)
      high=Math.max(high,p.y)
    }
    assert.ok(Math.abs(high-canopyHeight)<.001)
    assert.ok((p.z+8)*sign< -34)
    assert.equal(p.y,0)
    for(const z of [-16,8]){
      assert.equal(visible(79,z,121,z,1.55,1.55),true)
      const q={x:100+sign*22,y:0,z,grounded:true}
      for(let i=0;i<514;i++)movePlayer(q,{yaw:sign*Math.PI/2,forward:1},1/60)
      assert.ok((q.x-100)*sign< -20)
      assert.equal(q.y,0)
    }
  }
})
test('Both conservatory meshes have finite positions and all 48 treads have physical depth',()=>{
  assert.equal(garden.filter(p=>p.step&&p.d>=.4).length,48)
  for(const low of [true,false]){
    const kit=streetscape(low)
    glasshouse(kit,low)
    collection(kit,low)
    const scene=kit.finish('Lily house',new Proxy({},{get:()=>({})}))
    let total=0
    for(const mesh of scene.children){
      for(const a of Object.values(mesh.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
      total+=mesh.geometry.index.count/3
    }
    assert.ok(total<(low?85000:185000),'triangle count '+total)
  }
})
