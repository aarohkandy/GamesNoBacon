import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createAvatar } from '../client/models.js'

function runner(t, id) {
  const actor = createAvatar('b',id)
  t.after(actor.dispose)
  const group = actor.group
  group.position.set(2.5,0,30.5)
  const bone = name => group.getObjectByName(name)
  const at = name => bone(name).getWorldPosition(new T.Vector3())
  const mount = bone('Tagger mount')
  const boots = [bone('Shoe.L'),bone('Shoe.R')]
  const step = (yaw,extra = {},dt = 1/60) => {
    group.rotation.y = Math.atan2(Math.sin(yaw),Math.cos(yaw))
    actor.update({id,time:1,grounded:true,gun:'vector',pitch:.21,aim:true,...extra},dt)
    return boots.map(b => b.localToWorld(new T.Vector3(0,-.091,-.054)))
  }
  return { step, at, mount, bone }
}

test('stationary aim plants both feet, then transfers weight one step at a time across the yaw wrap', t => {
  for(const [id,hz,turn] of [[0,60,1.36],[1,30,-1.52],[2,90,2.1]]){
    const { step,mount } = runner(t,id)
    const start = Math.sign(turn)*3
    for(let i=0;i<50;i++) step(start)
    let prev=step(start), slip=0, support=0
    const lifted = [0,0]
    for(let i=1; i<=hz*2; i++) {
      const yaw = start+i*turn/hz
      const soles=step(yaw,{},1/hz)
      assert.ok(soles.some(p=>p.y<.003))
      for(const [j,p] of soles.entries()){
        if(p.y<.003 && prev[j].y<.003){
          slip=Math.max(slip,p.distanceTo(prev[j]))
          support++
        }
        if(p.y>.026)lifted[j]++
      }
      const aimed = new T.Vector3(0,Math.sin(.21),-Math.cos(.21)).applyAxisAngle(new T.Vector3(0,1,0),yaw)
      assert.ok(mount.getWorldDirection(new T.Vector3()).negate().angleTo(aimed)<.001)
      prev=soles
    }
    assert.ok(lifted.every(n=>n>hz*.15), 'both feet step through a sustained turn')
    assert.ok(support>hz*1.8)
    assert.ok(slip<.0035,'support foot slid '+slip+' m')
  }
})

test('a short head turn preserves the stance and changing an operator clears its previous turn', t => {
  const { step } = runner(t,1)
  for(let i=0;i<48;i++) step(0)
  const base=step(0)
  for(let i=0;i<64;i++){
    const p=step(.181*Math.sin(i*.161))
    for (const j of [0,1]) assert.ok(p[j].distanceTo(base[j])<.0001)
  }
  for(let i=0;i<60;i++) step(.035*i)
  const next=step(2.1,{id:3})
  assert.ok(next.every(p=>p.y<.003))
})

test('a landing plants both soles, absorbs vertical speed through the knees and recovers', t => {
  for (const fast of [false,true]){
    const { step,at } = runner(t,2)
    for(let i=0;i<35;i++) step(0)
    const initial=at('Pelvis').y
    for(let i=0;i<17;i++)step(0,{grounded:false,vy:fast?-6:-1.5})
    let dip=0
    for(let i=0;i<32;i++){
      const soles=step(0,{vy:0})
      assert.ok(soles.every(p=>Math.abs(p.y-.002)<.001),'both soles make contact on landing')
      dip=Math.max(dip,initial-at('Pelvis').y)
    }
    if(fast)assert.ok(dip>.05 && dip<.096,'knees bend under load')
    else assert.ok(dip<.005,'a curb needs no impact animation')
    assert.ok(Math.abs(initial-at('Pelvis').y)<.002)
  }
})
