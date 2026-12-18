import test from 'node:test'
import assert from 'node:assert/strict'
import { activateMap, activateExplore, boxes, bounds, callouts } from '../shared/arena.js'
import { bayExplore, floors, gates, boatDeck } from '../shared/bay-explore.js'
import { west,westGates,catwalk } from '../shared/bay-west.js'
import { clearPath, movePlayer } from '../shared/physics.js'
import { routeFor } from '../client/explore/routes.js'

function walk(p,route){
  for (const [x,z,y=0] of route) {
    for(let k=0;k<540 && Math.hypot(p.x-x,p.z-z)>.15;k++){
      movePlayer(p,{forward:1,yaw:Math.atan2(p.x-x,p.z-z)},1/60)
    }
    const close=Math.hypot(p.x-x,p.z-z)<.18
    assert.ok(close&&Math.abs(p.y-y)<.05,'Missed '+[x,y,z]+' from '+[p.x,p.y,p.z])
  }
}

test('Only a local Bay expedition opens the three seafront gates',()=>{
  for(const [l,r] of gates) {
    const player={x:(l+r)/2,z:-50}
    for(const explore of [false,true,false]){
      Object.assign(player,{z:-50,vz:0})
      if(explore)activateExplore('bay')
      else activateMap('bay')
      assert.equal(boxes===bayExplore.boxes,explore)
      assert.equal(bounds.minZ,explore?-136:-52)
      assert.equal(callouts.some(c=>c.name==='Saloon'),explore)
      for(let k=0;k<90;k++)movePlayer(player,{yaw:0,forward:1},1/60)
      assert.ok(explore?player.z<-57:player.z>-52)
    }
  }
})

test('The pier district covers its exposed edges with a continuous rail',()=>{
  activateExplore('bay')
  const inside=(x,z)=>floors.some(b=>x>b.l&&x<b.r&&z>b.t&&z<b.b)
  for(let x=west;x<=52;x++)for(let z=-136;z<(x<-52?43:-52);z++){
    if(inside(x-.5,z+.5)!==inside(x+.5,z+.5))assert.ok(!clearPath(x,z+.5,x,z+.5))
    if(inside(x+.5,z-.5)!==inside(x+.5,z+.5))assert.ok(!clearPath(x+.5,z,x+.5,z))
  }
  for (const s of routeFor('bay').stops)assert.ok(clearPath(s.x,s.z,s.x,s.z,.36,s.y),s.name)
})

test('Walk the market halls, ferry saloon, pilothouse, both stairs and breakwater without jumping',()=>{
  activateExplore('bay')
  const p={x:-42,z:-50}
  walk(p,[
    [-41.5,-70],[-42,-82],[-42,-124],[-37,-124],[-37,-132],[0,-132],
    [0,-110],[-12,-110],[0,-110],[0,-103.35],[-23.5,-103.35],[-23.5,-110],
    [-14,-110,boatDeck],[-14,-114.5,boatDeck],[-4,-114.5,boatDeck],[-4,-110,boatDeck],
    [-8.4,-110,boatDeck],[-3,-110,boatDeck],[-3,-113,boatDeck],[14,-113,boatDeck],
    [14,-110,boatDeck],[24,-110],[24,-103],[18,-103],[18,-86.45],[41,-86.45],[41,-70],
    [41,-50],[41,-85.88],[0,-86],[0,-84],[0,-44]
  ])
})

test('The east gates open only in Explore, with two independent runs to Signal House',()=>{
  for(const z of [-46,-32.5,16,40.3]){
    activateMap('bay')
    const p={x:50,z}
    for(let k=0;k<82;k++)movePlayer(p,{yaw:-Math.PI/2,forward:1},1/60)
    assert.ok(p.x<52)
    activateExplore('bay')
    assert.equal(bounds.maxX,130)
    for(let k=0;k<58;k++)movePlayer(p,{yaw:-Math.PI/2,forward:1},1/60)
    assert.ok(p.x>54,'gate at '+z)
  }
  const p={x:50,z:-32.5}
  const climb=[
    [57,-32.5],[86,-32.5,12.16],[86,-28,12.16],[90,-28,12.16],
    [90,-26,12.16],[97.5,-26,12.16],[97.5,6.2],[104,6.2]
  ]
  walk(p,climb)
  walk(p,[...climb].reverse())
  walk(p,[[51,-32.5]])
  const q={x:48,z:40.3}
  walk(q,[[68,40.3],[68,16],[69,16],[69,12],[72,12]])
  activateMap('bay')
  assert.equal(bounds.maxX,52)
})

test('Only Explore opens each western approach to the Cannery',()=>{
  for(const [l,r] of westGates){
    const z=(l+r)*.5,p={x:-50,z}
    activateMap('bay')
    for(let k=0;k<82;k++)movePlayer(p,{yaw:Math.PI/2,forward:1},1/60)
    assert.ok(p.x>-52)
    activateExplore('bay')
    assert.equal(bounds.minX,west)
    walk(p,[[-58,z],[-69,z]])
  }
})

test('Walk both gantries, sea-lion circuit, tide lock and return pier in both directions',()=>{
  activateExplore('bay')
  const p={x:-49,y:0,z:28}
  const route=[
    [-49,28],[-71.61,28],[-71.61,11.74],[-80.21,11.74],[-80.21,29.24,catwalk],
    [-91.5,29.24,catwalk],[-91.5,30.63,catwalk],[-102.79,30.63,catwalk],[-102.79,11],
    [-106.7,11],[-106.7,21.54],[-113.86,21.54],[-113.86,1.61],[-121.43,1.61],
    [-113.86,1.61],[-113.86,27.76],[-141.71,27.76],[-141.71,0],[-141.71,-29],[-109.5,-29],[-109.5,-48],[-107.5,-62],
    [-107.5,-96],[-135,-96],[-135,-104],[-135,-96],[-107.5,-96],[-107.5,-126.4],
    [-74,-126.4],[-49,-126.4],[-49,-122.85],[-43,-122.85],[-43,-106.37]
  ]
  walk(p,route)
  walk(p,[...route].reverse())
})
