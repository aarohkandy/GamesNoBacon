import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { activateMap, nav, sites, spawns } from '../shared/arena.js'
import { movePlayer, clearPath, visible } from '../shared/physics.js'
import { createRelay, receiverSites } from '../client/relay.js'

const routes = {
  cape:[[-34.8,18,3.04],[33.8,1.5,0]],
  ridge:[[-28.8,2.2,0],[34.66,3.54,2.73]]
}
function walkToRadio(map,i) {
  const [x,z,y] = routes[map][i], target = receiverSites[map][i]
  const p = { x,z,alive:true }
  assert.ok(clearPath(x,z,x,z))
  const approach = map==='cape' ? [{x:-32.8,z:18},{x:33.8,z:3},{x:27,z:3}] : []
  const nodes = [...nav,...spawns.a,...spawns.b,...approach,p], reached=new Set([spawns.a[0]])
  for (const a of reached)for (const b of nodes) {
    if (!reached.has(b) && clearPath(a.x,a.z,b.x,b.z))reached.add(b)
  }
  assert.ok(reached.has(p),'approach connects to the spawn network')
  for(let j=0;j<300 && p.z>target.z+.2;j++)movePlayer(p,{forward:1,walk:true},1/60)
  for(let j=0;j<36;j++)movePlayer(p,{},1/60)
  assert.ok(p.grounded)
  assert.equal(p.y,y)
  assert.ok(visible(p.x,p.z,target.x,target.z,p.y+1.55,target.y))
  assert.ok(Math.hypot(p.x-target.x,p.z-target.z,p.y+1.55-target.y)<4.5)
  for(const s of sites) {
    assert.ok(Math.hypot(target.x-s.x,target.z-s.z)>s.r+2.5+4.5,'no overlapping objective actions')
  }
  return Object.freeze(p)
}

function harness(map,store=new Map()) {
  activateMap(map)
  const prior=globalThis.window
  const localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}
  const scene = new T.Scene(), notes = [], camera = new T.PerspectiveCamera()
  let time=0, player
  globalThis.window={localStorage}
  const update=createRelay(scene,map,t=>notes.push(t))
  function aim(i) {
    player=walkToRadio(map,i)
    camera.position.set(player.x,player.y+1.55,player.z)
    const s=receiverSites[map][i]
    camera.lookAt(s.x,s.y,s.z)
  }
  function tick(frames,interact=true,playing=true,subject=player) {
    for(let i=0;i<frames;i++)update(time+=1/60,1/60,subject,camera,interact,playing)
  }
  const close = ()=>{ if(prior===undefined)delete globalThis.window;else globalThis.window=prior }
  return {scene,camera,notes,store,aim,tick,close}
}

for (const map of ['cape','ridge']) {
  const key='parallax.relay.v1.'+map
  test(map+' radio sightlines, reachable upper floor and uninterrupted tuning',()=>{
    const h=harness(map)
    try {
      h.aim(0)
      h.tick(30)
      h.tick(1,false)
      h.tick(30)
      h.tick(1,true,false)
      h.tick(30)
      h.tick(60,true,true,{alive:false})
      h.tick(60,true,true,{alive:true,action:'Link A'})
      h.tick(60,true,true,{alive:true,waiting:true})
      h.camera.rotateY(Math.PI)
      h.tick(90)
      assert.equal(h.store.size,0)
      h.aim(0)
      h.tick(4,false)
      assert.equal(h.notes.filter(n=>n.startsWith('Hold E')).length,1)
      h.tick(60)
      assert.deepEqual([...h.store],[[key,'1']])
      assert.ok(h.notes.at(-1).includes(receiverSites[map][1].name))
      assert.equal(h.scene.children.length,2)
      h.tick(180)
      assert.equal(h.notes.length,2,'no repeated prompts or rewards')
    } finally {h.close()}
  })
  test(map+' discovered signals survive reload in either order, with one reusable reveal',()=>{
    for(const first of [0,1]){
      const h=harness(map)
      try {
        h.aim(first)
        h.tick(60)
        assert.equal(h.store.get(key),String(1<<first))
      }finally{h.close()}
      const next=harness(map,h.store)
      try {
        next.aim(1-first)
        next.tick(60)
        assert.deepEqual([...next.store],[[key,'3']])
        const reward=next.scene.getObjectByName(map==='cape'?'Heliograph':'Glasswing')
        assert.ok(reward)
        assert.equal(next.notes.length,1)
        const start=reward.position.clone()
        next.tick(2400)
        assert.ok(start.distanceTo(reward.position)>1)
        assert.ok(reward.position.y>30)
        assert.equal(next.scene.children.length,3)
        assert.equal(next.notes.length,1)
        assert.ok(reward.geometry.index.count<=6400)
      }finally{next.close()}
      const restored=harness(map,next.store)
      try {
        restored.tick(20,false,false)
        assert.equal(restored.scene.children.length,3)
        assert.equal(restored.notes.length,0)
      }finally{restored.close()}
    }
  })
  test(map+' radio cannot be tuned through the floor, through its mount or from outside range',()=>{
    const h=harness(map), upper=map==='cape'?0:1
    try {
      h.aim(upper)
      const s=receiverSites[map][upper]
      for (const [x,y,z] of [[s.x+Math.sin(s.yaw),1.55,s.z],[s.x-Math.sin(s.yaw),s.y,s.z],[s.x+5*Math.sin(s.yaw),s.y,s.z]]) {
        h.camera.position.set(x,y,z)
        h.camera.lookAt(s.x,s.y,s.z)
        h.tick(100)
      }
      assert.equal(h.store.size,0)
      assert.equal(h.notes.length,0)
    }finally{h.close()}
  })
}
