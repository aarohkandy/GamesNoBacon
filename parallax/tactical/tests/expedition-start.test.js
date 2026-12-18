import assert from 'node:assert/strict'
import test from 'node:test'
import { activateMap, boxes, bounds, mapId } from '../shared/arena.js'
import { prepareExplore } from '../client/explore/mode.js'

test('warming a camera expedition cannot advance the run or leave a larger match arena on cancel', t=>{
  const saves=[]
  const storage={getItem:()=>null,setItem:(key,value)=>saves.push({key,value})}
  t.after(()=>{delete globalThis.window})
  globalThis.window={localStorage:storage}
  for(const arena of ['ridge','bay','quad','cape']){
    activateMap(arena)
    const original={boxes,bounds}
    let ride
    const draws=[]
    const renderer={setRide:fn=>{ride=fn},draw:(game,player)=>draws.push([game,player])}
    for(const together of [true,false]){
      const stage=prepareExplore(renderer,together)
      const {session}=stage
      const {game,player}=session
      const origin={x:player.x,y:player.y,z:player.z}
      assert.notEqual(boxes,original.boxes)
      assert.equal(typeof ride,'function')
      assert.ok(game.follow)
      assert.equal(game.map,arena)
      const before=session.data(true)
      for(let frame=0;frame<120;frame++)stage.draw(1/30,null)
      const last=draws.at(-1)
      assert.equal(last[0],game)
      assert.equal(last[1],player)
      assert.deepEqual({x:player.x,y:player.y,z:player.z},origin)
      assert.equal(game.time,0)
      assert.equal(game.players.length,1)
      assert.equal(session.data(true).count,before.count)
      assert.equal(saves.length,0)
      stage.cancel()
      assert.equal(ride,null)
      assert.equal(mapId,arena)
      assert.equal(bounds,original.bounds)
      assert.equal(boxes,original.boxes)
    }
  }
})
