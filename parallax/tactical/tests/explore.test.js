import assert from 'node:assert/strict'
import test from 'node:test'
import { activateMap, bounds, boxes, callouts } from '../shared/arena.js'
import { clearPath, movePlayer } from '../shared/physics.js'
import { routes } from '../client/explore/routes.js'
import { createExpedition, readStop } from '../client/explore/expedition.js'
import { viewFor } from '../client/explore/rides.js'

const store=()=>{
  const data=new Map()
  return {getItem:key=>data.get(key),setItem:(key,v)=>data.set(key,v)}
}
function frames(session,n,controls={},playing=true){
  let result
  for(let i=0;i<n;i++)result=session.update(1/60,{focus:true,yaw:0,pitch:0,...controls},playing)
  return result
}

for(const id of Object.keys(routes)){
  test(id+' guide points are free, progress survives a reload and a replay saves the best time',()=>{
    const saves=store()
    activateMap(id)
    const original=[boxes,bounds,callouts]
    const session=createExpedition(saves)
    const start={...session.player}
    const stops=session.route.stops
    assert.equal(new Set(stops.map(b=>b.name)).size,stops.length)
    assert.ok(stops.length<=30)
    assert.ok(session.data().selected)
    frames(session,30)
    const event=frames(session,1,{fire:true})
    assert.ok(event.shot)
    assert.equal(event.found.name,stops[0].name)
    assert.equal(frames(session,12,{fire:true}).shot,null)
    assert.equal(createExpedition(saves).data().count,1)
    function collectAll(){
      for(const p of stops){
        assert.ok(clearPath(p.x,p.z,p.x,p.z,.36,p.y),'Occupied '+p.name)
        if(p.found)continue
        Object.assign(session.player,{x:p.x,y:p.y,z:p.z})
        assert.equal(frames(session,1).found?.name,p.name)
      }
      assert.ok(session.data().complete)
    }
    collectAll()
    Object.assign(session.player,start)
    frames(session,80)
    frames(session,64,{interact:true})
    assert.ok(session.data().racing)
    assert.ok(createExpedition(saves).data().complete)
    frames(session,24)
    collectAll()
    assert.ok(createExpedition(saves).data().best>.38)
    activateMap(id)
    assert.equal(boxes,original[0])
    assert.equal(bounds,original[1])
    assert.equal(callouts,original[2])
  })

  test(id+' rides keep independent head motion, suspend on tracking loss and return to starting pose',()=>{
    activateMap(id)
    const s=createExpedition(null)
    const pos=()=>[s.player.x,s.player.y,s.player.z]
    const origin=pos()
    frames(s,75,{interact:true})
    assert.ok(!s.riding,'must release before boarding')
    frames(s,22)
    frames(s,65,{interact:true})
    assert.ok(s.riding)
    frames(s,7,{yaw:.65,pitch:.3,forward:1})
    assert.equal(s.flight.pilotYaw,.65)
    assert.equal(s.flight.pilotPitch,.3)
    const at=s.flight.rideTime
    frames(s,70,{fire:true},false)
    assert.equal(s.flight.rideTime,at)
    frames(s,Math.ceil(60*s.flight.duration))
    assert.ok(!s.riding)
    assert.deepEqual(pos(),origin)
    assert.equal(s.data().trips,1)
    let last
    for(let i=0;i<=200;i++){
      const {position,yaw,pitch,bank}=viewFor(id,i/200)
      assert.ok([...position.toArray(),yaw,pitch,bank].every(Number.isFinite))
      assert.ok(position.y>0)
      if(last)assert.ok(last.distanceTo(position)<5)
      last=position
    }
    activateMap(id)
  })
}

test('Suzzallo doors and waterfront open only for Explore, with a continuous walk to the overlook',()=>{
  activateMap('quad')
  assert.ok(!clearPath(0,-4,0,-15))
  const s=createExpedition(null)
  assert.ok(clearPath(0,-4,0,-15))
  assert.ok(!readStop({index:1,x:0,z:-17,y:0},{...s.player,x:5,z:-6},0,false).inSight)
  assert.ok(clearPath(0,-15,0,-18) && clearPath(0,-18,16,-18))
  const p={x:0,z:-49,y:0,yaw:0}
  for(let i=0;i<1000;i++)movePlayer(p,{forward:1},1/60)
  assert.ok(p.z<-139&&p.z>-140)
  assert.equal(p.y,0)
  activateMap('quad')
  assert.ok(!clearPath(0,-4,0,-15))
  assert.equal(bounds.minZ,-56)
})

test('Missing storage and malformed progress keep the field playable',()=>{
  activateMap('quad')
  for(const getItem of [()=>'{',()=>'{ "mask": -4 }',()=>{throw Error('private')}]){
    const s=createExpedition({getItem,setItem(){throw Error('private')}})
    assert.equal(s.data().count,0)
    frames(s,35)
    assert.ok(frames(s,1,{fire:true}).found)
    assert.equal(s.data().savedLocally,false)
  }
})
