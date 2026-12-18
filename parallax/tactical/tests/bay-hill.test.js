import test from 'node:test'
import assert from 'node:assert/strict'
import { routeFor } from '../client/explore/routes.js'
import { activateMap,activateExplore,boxes,bounds,callouts } from '../shared/arena.js'
import { movePlayer } from '../shared/physics.js'
import {
  bends,borders,curve,driveWidth,grade,gradeRise,hill,hillBase,hillTop,offset,south,summit
} from '../shared/bay-hill.js'

test('The southern gate only opens in Explore and closes on return',()=>{
  for(const explore of [false,true,false]){
    if(explore)activateExplore('bay')
    else activateMap('bay')
    assert.equal(bounds.maxZ, explore?south:52)
    assert.equal(boxes.includes(hill[0]), explore)
    assert.ok(callouts.some(c=>c.name==='Pioneer Park')===explore)
    const p={x:0,z:49}
    for(let i=0;i<123;i++)movePlayer(p,{forward:-1,yaw:0},1/60)
    assert.ok(explore?p.z>56:p.z<52)
  }
})

test('The road and both kerbs stay continuous through all eight hairpins',()=>{
  let sign=1,turns=0
  const {w}=hill.find(b=>b.role==='stair')
  assert.equal(w,104)
  for(let i=1;i<bends.length;i++){
    const z=bends[i],{x,slope}=curve(z)
    const [l,r]=borders(z)
    assert.ok(l<x&&x<r)
    if(i!==bends.length-1&&sign*slope<-.01){turns++;sign=-sign}
    assert.ok(grade(z)>=grade(bends[i-1]))
    for(const side of [-1,1]){
      const radius=side*driveWidth*.5
      const [u,v]=offset(z,radius)
      assert.ok(Math.abs(Math.hypot(u-x,v-z)-Math.abs(radius))<.00001)
      assert.ok(v>offset(bends[i-1],radius)[1])
    }
  }
  assert.equal(turns,8)
  assert.equal(grade(hillBase),gradeRise)
  assert.equal(grade(hillTop),summit)
})

function travel(player,path) {
  for(const [x,z] of path){
    const distance=()=>Math.hypot(player.x-x,player.z-z)
    for(let i=0;i<1440&&distance()>.107;i++){
      const yaw=Math.atan2(player.x-x,player.z-z)
      movePlayer(player,{yaw,forward:1},1/60)
    }
    assert.ok(distance()<.115,'Missed '+[x,z]+' from '+[player.x,player.y,player.z])
  }
}

test('Both stairs, both side streets and the brick hairpins reach the kiosk and return without jumping',()=>{
  activateExplore('bay')
  const {x,z,y}=routeFor('bay').stops.find(s=>s.name==='Lombard kiosk')
  assert.equal(y,summit)
  const paths=[-35.5,-18.3,18.3,35.5].map(a=>[[a,58],[a,163]])
  paths.push([[curve(hillBase).x,58],...bends.map(t=>[curve(t).x,t]),[curve(hillTop).x,162]])
  for(const way of paths){
    const player={x:0,y:0,z:47,grounded:true}
    const path=[[0,47],[0,58],...way,[0,163],[x,z]]
    travel(player,path)
    assert.equal(player.y,summit)
    travel(player,path.reverse())
    assert.equal(player.y,0)
  }
})

test('Visitors can walk under the colonnade, circle the tower, and reach the cafe',()=>{
  activateExplore('bay')
  const player={x:0,y:summit,z:166,grounded:true}
  travel(player,[[0,163],[-33,163],[-33,167],[-40,167],[-40,180.4],
    [-25.5,180.4],[-25.5,174],[32,173],[36,173],[36,182.5]])
  assert.equal(player.y,summit)
})
