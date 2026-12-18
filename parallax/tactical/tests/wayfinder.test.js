import assert from 'node:assert/strict'
import test from 'node:test'
import { wayfinder } from '../client/explore/navigation.js'
import { routeFor, routes } from '../client/explore/routes.js'
import { activateExplore, spawns } from '../shared/arena.js'
import { movePlayer } from '../shared/physics.js'

function walk(find, from, stop) {
  const p={x:from.x,z:from.z,y:from.y||0,grounded:true}
  const distance=q=>Math.hypot(q.x-p.x,q.z-p.z)
  // Re-sample 12 times a second, with the same controller, acceleration,
  // clearance, gravity and stair transitions as a browser match.
  for(let ticks=0;ticks<1200;ticks++){
    if(distance(stop)<1&&Math.abs(p.y-stop.y)<.4)return
    const result=find(p,[stop],stop.index)
    assert.ok(result,'No route to '+stop.name)
    const next=result.path.find(q=>distance(q)>.3)||result.path.at(-1)
    const yaw=Math.atan2(p.x-next.x,p.z-next.z)
    for(let step=0;step<5;step++)movePlayer(p,{yaw,forward:1,walk:distance(next)<1.1},1/60)
  }
  assert.fail('Blocked from '+(from.name||'spawn')+' to '+stop.name+' at '+[p.x,p.y,p.z].join(', '))
}

for(const id of Object.keys(routes)){
  test(id+' directs a walker from spawn or any other recording to every destination',()=>{
    activateExplore(id)
    const {stops}=routeFor(id), find=wayfinder()
    for(const destination of stops){
      for(const from of [spawns.a[0],...stops])walk(find,from,destination)
    }
  })
}

test('finding a recorder updates the field immediately, including the final path home',()=>{
  activateExplore('quad')
  const {stops}=routeFor('quad')
  const start={...spawns.a[0],y:0}
  const path=wayfinder()
  const first=path(start,stops,0).goal
  first.found=true
  assert.notEqual(path(start,stops,1<<first.index).goal,first)
  const result=path(stops.at(-1),[start],65535)
  assert.equal(result.goal,start)
  assert.ok(result.distance>160)
})

test('Bay arrivals cross the bottom tread before climbing the east mezzanine',()=>{
  activateExplore('bay')
  const goal=routeFor('bay').stops.find(s=>s.name==='Eastern mezzanine')
  const find=wayfinder()
  for(const [x,z] of [[97.5,5],[122,40],[80,6],[92,19]])walk(find,{x,z},goal)
})
