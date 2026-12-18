import test from 'node:test'
import assert from 'node:assert/strict'
import { activateMap, boxes, callouts, nav, sites, spawns } from '../shared/arena.js'
import { extensions } from '../shared/extensions.js'
import { clearPath, movePlayer, visible } from '../shared/physics.js'
import { botInput, botRoute } from '../shared/bots.js'
import { createGame, step, RULES } from '../shared/game.js'

const map = 'bay'
const dt = 1/30

test('Bay streets, both sites and all approaches are connected with protected starts', () => {
  activateMap(map)
  const nodes = [...spawns.a, ...spawns.b, ...sites, ...nav]
  const reached = new Set([nodes[0]])
  for (const a of reached) {
    assert.ok(clearPath(a.x, a.z, a.x, a.z), JSON.stringify(a))
    for (const b of nodes) {
      if (!reached.has(b) && clearPath(a.x, a.z, b.x, b.z)) reached.add(b)
    }
  }
  assert.deepEqual(nodes.filter(n => !reached.has(n)), [])
  for (const a of spawns.a) for (const b of spawns.b) {
    assert.ok(!visible(a.x, a.z, b.x, b.z), 'opposing starts need solid cover')
  }
  for (const b of boxes) assert.ok(b.w > 0 && b.d > 0 && b.h > 0 && b.y >= 0)
  for (const site of sites) for (const start of nodes) {
    assert.ok(botRoute(start,site).length, 'missing route from '+JSON.stringify(start))
  }
  assert.equal(new Set(callouts.map(c => c.name)).size, callouts.length)
})

const bridges = [
  { x:-39, south:13.55, north:-22.5, y:3.42, name:'Crabwalk' },
  { x:39.6, south:12.86, north:-16.5, y:2.85, name:'Mezzanine' }
]
for(const bridge of bridges) {
  test(bridge.name+' is traversable without a jump in either direction', () => {
    for (const sign of [1,-1]) {
      const {players:[p]} = createGame({map})
      const {x,south,north,y} = bridge
      Object.assign(p,{x,z:sign===1?south:north})
      let peak=0
      for(let i=0;i<240 && (sign===1?p.z>north:p.z<south);i++){
        movePlayer(p,{forward:sign,yaw:0,pitch:0},dt)
        peak=Math.max(p.y,peak)
      }
      assert.ok(sign===1?p.z<=north:p.z>=south)
      assert.equal(peak,y)
      assert.equal(p.y,0)
    }
  })
  test('Bay flankers use '+bridge.name+' and leave the stair at the opposite end', () => {
    for(const team of ['a','b']) {
      const {x,south,north,y}=bridge
      const game = createGame({ map, seed:x<0?5:4, level:6 })
      if (team==='b') game.round=x<0?2:1
      game.players = game.players.filter(p=>p.team===team)
      game.phase='live'
      game.remaining=RULES.live
      let top, crossed
      for(let tick=0;tick<25/dt&&!crossed;tick++) {
        for(const p of game.players) {
          movePlayer(p,botInput(game,p,dt),dt)
          if(!top&&Math.abs(p.x-x)<1&&p.y===y) top=p
          if(p===top&&p.grounded&&p.y===0&&(team==='a'?p.z<north+1.7:p.z>south-1.7)) crossed=true
        }
        game.time+=dt
        game.remaining-=dt
      }
      assert.ok(top,team+' failed to reach upper route')
      assert.ok(crossed,team+' stalled on stairs')
    }
  })
}

test('Replacements from stairs and low props can immediately retake either site', () => {
  activateMap(map)
  const origins = boxes.filter(b=>b.h<=1.02&&!b.y).map(({x,z,h})=>({x,z,y:h}))
  for (const b of extensions.bay) {
    if (!['deck','guard','stair','back'].includes(b.role)) continue
    // A player's radius can straddle more than one tread. Settle onto the
    // supported height before handing the position to the replacement.
    const {players:[p]} = createGame({map})
    Object.assign(p,{ x:b.x, z:b.z, y:b.y+b.h+.46, grounded:false })
    for (let i=0;i<24 && !p.grounded;i++) movePlayer(p,{yaw:0,pitch:0},dt)
    assert.ok(p.grounded && p.y>=b.y+b.h)
    origins.push({x:p.x,y:p.y,z:p.z})
  }
  origins.push({x:-35.53,y:3.42,z:-11.32}, {x:-36.37,y:3.42,z:-8.74})
  for(const origin of origins) for(const site of sites) {
    const g=createGame({map,seed:5,level:5})
    const guard = g.players[5]
    for(const p of g.players) p.alive=p===guard
    Object.assign(guard,origin)
    g.phase='live'
    g.remaining=RULES.signal
    g.device={x:site.x,z:site.z,site:site.id,remaining:RULES.signal}
    while(g.phase==='live')step(g,new Map(),dt)
    assert.equal(g.reason,'Signal unlinked',JSON.stringify({origin,site,final:[guard.x,guard.y,guard.z]}))
  }
})
