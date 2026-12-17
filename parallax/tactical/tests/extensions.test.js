import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { buildExtensions } from '../client/extensions.js'
import { activateMap, mapId, nav, sites, spawns } from '../shared/arena.js'
import { extensions } from '../shared/extensions.js'
import { clearPath, movePlayer, traceShot, visible } from '../shared/physics.js'
import { botRoute } from '../shared/bots.js'
import { createGame, step } from '../shared/game.js'

const routes = {
  cape: { x: -34.8, south: 18, north: -6.68, top: 3.04, crossing: 4.1, lookout: -31.12, target: [-28.2,4.15], under: [-34.81,6.52] },
  ridge: { x: 34.66, south: 3.54, north: -17.05, top: 2.73, crossing: -4.52, lookout: 26.82, target: [22,-10], under: [32,-4.52] }
}

function traverse(p, controls, reached, dt = 1/60) {
  for (let i=0; i<Math.ceil(14/dt); i++) {
    movePlayer(p,controls,dt)
    if (reached(p)) return
  }
  assert.fail('Route stalled at '+JSON.stringify(p))
}

function stop(p) {
  for (let i=0; i<36; i++) movePlayer(p,{},1/60)
  assert.ok(p.grounded)
}

function aim(a,b) {
  return traceShot(a,[b], Math.atan2(a.x-b.x,a.z-b.z),
    Math.atan2(b.y-a.y-.1,Math.hypot(a.x-b.x,a.z-b.z)))
}

for (const [id,r] of Object.entries(routes)) {
  test(id+' both flights ascend and descend without jump, even walking or crouched', () => {
    activateMap(id)
    for (const forward of [-1,1]) for (const dt of [1/60,1/30,.1]) {
      for (const controls of [{},{walk:true},{crouch:true}]) {
        const p = { x: r.x, z: forward>0 ? r.south : r.north }
        traverse(p,{...controls,forward},a => forward*(r.crossing-a.z) >= 0,dt)
        assert.ok(p.grounded)
        assert.equal(p.y,r.top)
        traverse(p,{...controls,forward},a => forward>0 ? a.z<=r.north : a.z>=r.south,dt)
        stop(p)
        assert.equal(p.y,0)
      }
    }
  })

  test(id+' lookout is reachable on foot, supports two-way tags and drops to street level', () => {
    activateMap(id)
    const p = { x:r.x,z:r.south,team:'a',alive:true }
    const strafe = Math.sign(r.lookout-r.x)
    traverse(p,{forward:1,walk:true},a => a.z<=r.crossing+.09)
    stop(p)
    traverse(p,{strafe,walk:true},a => strafe*(a.x-r.lookout)>=-.09)
    stop(p)
    assert.equal(p.y,r.top)
    const foe = { x:r.target[0],z:r.target[1],y:0,team:'b',alive:true }
    assert.equal(aim(p,foe).hit,foe)
    assert.equal(aim(foe,p).hit,p)
    assert.ok(visible(p.x,p.z,foe.x,foe.z,p.y+1.55,1.55))
    traverse(p,{strafe,walk:true},a => a.y===0)
    assert.ok(p.grounded)
  })

  test(id+' overhead decks permit street crossings but stop vertical shots and jumps', () => {
    activateMap(id)
    const [x,z] = r.under
    assert.ok(clearPath(x,z-.8,x,z+.8,.42))
    assert.equal(visible(x,z,x,z,1.55,r.top+1.55),false)
    const p = { x,z,y:0,yaw:0,pitch:Math.PI/2 }
    const ceiling = traceShot(p,[]).y
    assert.ok(ceiling>1.82 && ceiling<r.top)
    for (let i=0;i<50;i++) {
      movePlayer(p,{jump:i===0},1/60)
      assert.ok(p.y+1.82<=ceiling+1e-6)
    }
    assert.equal(p.y,0)
    const flight = extensions[id].find(b => b.step && b.h>1.3)
    const dir = Math.sign(flight.x)
    const edge = flight.x-dir*flight.w/2
    const flank = { x: edge-dir*1.2, z:flight.z }
    for (let i=0;i<45;i++) movePlayer(flank,{strafe:dir},1/60)
    assert.ok((edge-flank.x)*dir>=.36-1e-5)
    assert.equal(flank.y,0)
  })

  test(id+' original navigation remains available and a ten-operator round resolves', () => {
    activateMap(id)
    for (const n of nav) assert.ok(clearPath(n.x,n.z,n.x,n.z),JSON.stringify(n))
    for (const p of [...spawns.a,...spawns.b]) for (const s of sites) {
      const path = botRoute(p,s)
      assert.ok(path.length)
      let prev = p
      for (const node of path) {
        assert.ok(clearPath(prev.x,prev.z,node.x,node.z))
        prev = node
      }
      assert.ok(Math.hypot(prev.x-s.x,prev.z-s.z)<s.r)
    }
    const game = createGame({map:id,level:6,seed:104})
    assert.equal(game.players.length,10)
    const inputs = new Map()
    for (let i=0; i<4600 && game.phase!=='end'; i++) step(game,inputs,1/30)
    assert.equal(game.phase,'end')
    assert.notEqual(game.reason,'Time expired')
    assert.equal(game.score.a+game.score.b,1)
  })
}

test('server room switches do not reuse the other arena’s collision field', () => {
  const prev = mapId
  try {
    for (const id of ['ridge','cape','ridge','cape']) {
      activateMap(id)
      assert.equal(clearPath(-34.8,14,-34.8,14),id==='ridge')
      assert.equal(clearPath(34.8,1,34.8,1),id==='cape')
    }
  } finally { activateMap(prev) }
})

function renderRoute(id, quality) {
  const previous = globalThis.document
  globalThis.document = {
    createElement() {
      const ctx = new Proxy({},{ get: (o,k) => o[k] ?? (()=>{}) })
      return { getContext: () => ctx }
    }
  }
  try {
    const scene = new T.Scene()
    const update = buildExtensions(scene,quality,id)
    scene.updateMatrixWorld(true)
    return { group:scene.children[0],update }
  } finally {
    if (previous===undefined) delete globalThis.document
    else globalThis.document = previous
  }
}

for(const [id,r] of Object.entries(routes)) {
  test(id+' route meshes are finite, batched and quality-scaled with animated lighting', () => {
    const triangles = []
    for(const quality of ['low','high']) {
      const {group,update} = renderRoute(id,quality)
      assert.ok(group.children.length<=9)
      const pulse = group.children.find(m=>m.name.endsWith(' / pulse'))
      update(.75)
      const before = pulse.material.color.r
      update(2.75)
      assert.notEqual(before,pulse.material.color.r)
      let sum=0
      for(const mesh of group.children) {
        const g = mesh.geometry, count = g.attributes.position.count
        for(const name of ['position','normal','uv','color']) {
          assert.equal(g.attributes[name].count,count)
          assert.ok(g.attributes[name].array.every(Number.isFinite))
        }
        assert.ok(g.index.array.every(i=>i<count))
        assert.ok(g.boundingSphere.radius>0)
        sum+=g.index.count/3
      }
      triangles.push(sum)
    }
    assert.ok(triangles[0]<triangles[1] && triangles[1]<24000)
  })

  test(id+' every rendered tread matches its physical rise and both tag lines are unobstructed', () => {
    const {group} = renderRoute(id,'high')
    const opaque = group.children.filter(m=>!m.material.transparent)
    const ray = new T.Raycaster()
    for(const b of extensions[id].filter(b=>b.step)) {
      ray.set(new T.Vector3(b.x,b.h+.8,b.z),new T.Vector3(0,-1,0))
      ray.far=1
      const [surface] = ray.intersectObjects(opaque,false)
      assert.ok(surface && Math.abs(surface.point.y-b.h)<.014, JSON.stringify(b))
    }
    const start = new T.Vector3(r.lookout,r.top+1.55,r.crossing)
    const end = new T.Vector3(r.target[0],1.55,r.target[1])
    for(const [a,b] of [[start,end],[end,start]]) {
      ray.set(a,b.clone().sub(a).normalize())
      ray.far=a.distanceTo(b)
      assert.equal(ray.intersectObjects(opaque,false).length,0)
    }
  })
}

test('running downstairs keeps jump and braking available, leaving a balcony still drops', () => {
  for(const [id,r] of Object.entries(routes)) {
    activateMap(id)
    for(const forward of [-1,1]) {
      const p = {x:r.x,z:r.crossing,y:r.top,grounded:true}
      const exit = forward===1?r.north:r.south
      traverse(p,{forward},a=>{
        assert.ok(a.grounded,id+' lost foot contact at '+a.z)
        return forward*(exit-a.z)>=0
      })
      assert.equal(p.y,0)
    }
    const p = {x:r.lookout,z:r.crossing,y:r.top,grounded:true}
    traverse(p,{strafe:Math.sign(r.lookout-r.x)},a=>a.y<r.top-.05)
    assert.equal(p.grounded,false)
  }
})

test('emergency directories coincide with their solid surfaces and stop close-range tags', () => {
  for (const [id,r] of Object.entries(routes)) {
    activateMap(id)
    const wall = extensions[id].find(b=>b.role==='directory')
    assert.ok(wall)
    const {group} = renderRoute(id,'high')
    const side = id==='cape'?-1:1
    const kiosk = group.children.find(m=>m.name.endsWith(' / directory'))
    const p = {x:wall.x-side*.98,y:r.top,z:wall.z,yaw:-side*Math.PI*.5,pitch:0,grounded:true}
    const stop = traceShot(p,[])
    const ray = new T.Raycaster(new T.Vector3(p.x,r.top+1.55,p.z),new T.Vector3(side,0,0))
    const [hit] = ray.intersectObject(kiosk,false)
    assert.ok(hit && Math.abs(hit.point.x-stop.x)<.03)
    for(let i=0;i<35;i++) movePlayer(p,{forward:1,yaw:p.yaw},1/60)
    assert.ok(Math.abs(p.x-stop.x)>=.36-1e-6)
  }
})
