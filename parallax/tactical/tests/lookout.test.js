import test from 'node:test'
import assert from 'node:assert/strict'
import { createLookout, vista } from '../client/explore/lookout.js'

test('a scenic pause settles the view, without affecting active controls',()=>{
  const game={map:'quad',riding:false}
  const player={x:0,y:0,z:-138,vx:0,vz:0}
  const tick=createLookout()
  const step=(input={},active=true,found=false)=>tick({game,player},{focus:true,...input},1/60,active,found)
  for(const command of ['forward','strafe','aim','fire','jump','interact','reload','wave','focus','paused','pickup','ride','drift']){
    for(let i=0;i<50;i++)step()
    assert.equal(game.lookout,0)
    for(let i=0;i<25;i++)step()
    assert.ok(game.lookout>0 && game.lookout<1)
    for(let i=0;i<45;i++)step()
    assert.equal(game.lookout,1)
    game.riding=command==='ride'
    player.vx=command==='drift'?.2:0
    step({[command]:command!=='focus'},command!=='paused',command==='pickup')
    assert.equal(game.lookout,0,command)
    game.riding=false
    player.vx=0
  }
})
test('ordinary paths stay visible, even when idle',()=>{
  for(const map of ['cape','quad','ridge','bay','unknown']){
    assert.equal(vista(map,{x:0,y:0,z:0}),false)
  }
})
