import assert from 'node:assert/strict'
import test from 'node:test'
import { crews, scout } from '../shared/crew.js'
import { activateMap } from '../shared/arena.js'
import { report, readCrew, companions } from '../client/explore/company.js'
import { createExpedition } from '../client/explore/expedition.js'

const state={type:'scout',x:0,y:4.56,z:-9,yaw:0,pitch:.1,flags:2,mask:1}

test('Only game coordinates, activity bits and recording progress are accepted',()=>{
  assert.ok(scout(state))
  for(const extra of [{eyes:[]},{landmarks:[]},{video:'x'},{name:'Real name'},
    {type:'input'},{x:null},{x:NaN},{z:Infinity},{flags:32},{y:-82},{yaw:12},{pitch:4},{mask:.2},{mask:65536}])
    assert.equal(scout({...state,...extra}),false)
  const player={...state,yaw:52*Math.PI+.34,pitch:.089789,grounded:true,device:'camera',eyes:[.318,.239]}
  const data=report({player,mask:7},true)
  assert.deepEqual(data,{...state,yaw:.34,pitch:.09,mask:7,flags:6})
})

test('A party of four shares a world but never another map, vacant seat or previous session',()=>{
  const tour=crews()
  const arrivals=[]
  function add(map='quad'){
    const log=[]
    arrivals.push(log)
    return tour.join(map,p=>log.push(p))
  }
  const first=add(),second=add(),third=add(),fourth=add()
  assert.equal(add(),undefined)
  const other=add('ridge')
  assert.equal(first.move(state),true)
  assert.equal(second.move({...state,mask:128}),true)
  assert.equal(third.move({...state,mask:2}),true)
  assert.equal(fourth.move({...state,mask:0}),true)
  assert.equal(first.move({...state,mask:-1}),false)
  tour.flush(100)
  const frame=arrivals[0].at(-1)
  assert.equal(frame.mask,131)
  assert.equal(frame.avatars.length,4)
  assert.equal(readCrew(frame,'quad'),true)
  assert.equal(readCrew(frame,'cape'),false)
  assert.equal(readCrew({...frame,avatars:[frame.avatars[0],frame.avatars[0]]},'quad'),false)
  assert.equal(arrivals[5].at(-1).mask,0)
  first.leave()
  const returned=add()
  first.leave()
  assert.deepEqual(arrivals[6][0],{type:'welcome',mode:'trail',id:0,map:'quad',mask:131})
  tour.flush(105)
  assert.equal(arrivals[6].length,1)
  for(const peer of [second,third,fourth,other,returned])peer.leave()
  const done=add()
  assert.equal(arrivals[7][0].mask,0)
  done.leave()
})

for(const map of ['bay','cape','quad','ridge'])test(map+' keeps solo saves separate and retires remote scouts on exit',()=>{
  activateMap(map)
  const storage={getItem:()=>'{"mask":29,"best":128}',setItem:()=>assert.fail('Changed a private save')}
  const solo=createExpedition(storage)
  assert.equal(solo.mask,29)
  assert.equal(solo.combine(65535),undefined)
  const shared=createExpedition(storage,true)
  assert.equal(shared.mask,0)
  assert.equal(shared.combine(1).index,0)
  assert.equal(shared.combine(1),undefined)
  const group=companions(shared)
  const peer={...state,id:3,flags:6}
  group.receive([peer],0)
  group.animate(.1)
  assert.equal(shared.game.players.length,2)
  const body=shared.game.players[1]
  assert.equal(body.name,'Wren')
  assert.ok(body.wave>0)
  group.receive([{...peer,x:1,flags:2}],0)
  group.animate(.05)
  assert.ok(body.x>0&&body.x<1&&body.vx>0)
  group.receive([],0)
  assert.deepEqual(shared.game.players,[shared.player])
  shared.combine(65534)
  assert.equal(shared.data().complete,true)
  assert.equal(shared.data().current,null)
  for(let i=0;i<65;i++)shared.update(.05,{focus:true,interact:i>12},true)
  assert.equal(shared.data().racing,false)
  assert.equal(shared.mask,65535)
  assert.equal(solo.mask,29)
})
