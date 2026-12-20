import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { createAvatar } from '../client/models.js'

function setup(t,id=1) {
  const actor = createAvatar('b',id)
  t.after(actor.dispose)
  const bone = name => actor.group.getObjectByName(name)
  const soles = ['Shoe.L','Shoe.R'].map(bone)
  function pose(step, speed=0, other={}, dt=1/60) {
    const motion = {webcam:true,step}
    actor.update({id,gun:'pulse',alive:true,grounded:true,wrist:true,speed,forward:1,motion,...other},dt)
    actor.group.updateMatrixWorld(true)
    return soles.map(sole=>sole.localToWorld(new T.Vector3(0,-.091,-.054)))
  }
  return {actor,bone,pose}
}

test('a parked player can hold either knee up and balance over a planted sole', t => {
  for(const side of [-1,1]) {
    const {pose,bone} = setup(t)
    const base = pose(undefined)
    const planted = side===1?0:1
    const balance = bone('Pelvis').position.x
    const knee = bone(side===1?'Shin.R':'Shin.L')
    const startZ = knee.position.z
    const raise = lift => {
      let soles
      for(let i=0;i<45;i++)soles=pose({lift:lift*side,cadence:0})
      assert.ok(soles[planted].distanceTo(base[planted])<.003)
      return soles[1-planted].y
    }
    const slight = raise(.28)
    const high = raise(.89)
    assert.ok(slight>.045 && slight<.105 && high>.18 && high<.32)
    assert.ok((balance-bone('Pelvis').position.x)*side>.039)
    assert.ok(knee.position.z < startZ-.11)
    for(let i=0;i<29;i++)pose(undefined)
    assert.ok(pose(undefined).every(p=>Math.abs(p.y)<.004))
  }
})

test('a march matches the measured knee, with no skating during 30 Hz position updates', t => {
  for(const [period,speed] of [[30,3.2],[25,3.2],[18,5.8],[14,5.8]]) {
    const {actor,pose} = setup(t,period)
    const anchor = [null,null], contacts = [0,0]
    let slip = 0, matches = 0
    for(let i=0;i<8*period;i++) {
      const side = Math.floor(i/period)%2===0?1:-1
      const progress = (i%period+.5)/period
      const cadence = i<period?0:30/period
      const lift = progress<.9 ? side*(.31+.61*Math.sin(Math.PI*progress/.9)) : 0
      actor.group.position.z -= speed/30*(i%2)
      const feet = pose(lift?{lift,cadence}:undefined,speed)
      if(i%period===Math.floor(period*.46)) {
        if((feet[1].y-feet[0].y)*side>.04)matches++
      }
      if(i<period)continue
      for(let k=0;k<2;k++) {
        if(feet[k].y>.003)anchor[k]=null
        else if(anchor[k]) {
          slip=Math.max(slip,anchor[k].distanceTo(feet[k]))
          contacts[k]++
        } else anchor[k]=feet[k]
      }
    }
    assert.ok(matches>=7,'matched '+matches+'/8 at '+period+' frames per step')
    assert.ok(contacts.every(n=>n>=7),'missing contacts '+contacts)
    assert.ok(slip<.008,'slip '+slip+' at '+period+' frames per step')
  }
})

test('ordinary play, malformed cues and lost joints retain the procedural gait', t => {
  const a = setup(t,3), b = setup(t,3)
  for(const extra of [{motion:null},{motion:{webcam:false}},{wrist:false},{crouch:true},{grounded:false},{interact:.45}]) {
    const posed = a.pose({lift:.73,cadence:1},0,extra)
    const normal = b.pose(undefined,0,extra)
    assert.deepEqual(posed,normal)
  }
  assert.deepEqual(a.pose({lift:NaN,cadence:Infinity}),b.pose(undefined))
  for(let i=0;i<15;i++){a.pose({lift:.95,cadence:1.15});b.pose(undefined)}
  assert.deepEqual(a.pose(undefined,0,{id:7}),b.pose(undefined,0,{id:7}))
})

test('short steps into a sprint roll through the toes and long steps stay within knee reach',t=>{
  for(const period of [.19,.24,.62]) {
    const {actor,pose,bone} = setup(t)
    const legs = ['Shin.L','Shin.R','Thigh.L','Thigh.R'].map(bone)
    const anchor = [null,null]
    let contact, slip=0, reach=0
    for(let i=0;i<240;i++) {
      const time=i/60
      // Camera at 24 Hz, world at 30 Hz, local follow view at 60 Hz.
      const cycle=Math.floor(time*24)/24/period
      const progress = cycle%1, side = cycle%2<1?1:-1
      const lift = side*(.31+.61*Math.sin(Math.PI*progress/.9))
      const cadence = cycle>=1?.5/period:0
      const speed = period<.4 && time>=2*period ? 5.8 : 3.2
      actor.group.position.z -= speed/30*(i%2)
      const soles=pose(progress<.9?{lift,cadence}:undefined,speed)
      for(const leg of legs)reach=Math.max(reach,leg.scale.y)
      if(i<8)continue
      for(let k=0;k<2;k++) {
        const shoe = bone(k?'Shoe.R':'Shoe.L')
        const toe = shoe.localToWorld(new T.Vector3(0,-.091,-.186))
        if(soles[k].y>.003 && Math.abs(toe.y-.002)>.0004)anchor[k]=null
        else if(anchor[k]) {
          slip=Math.max(slip,anchor[k].distanceTo(toe))
          if(soles[k].y>.017)contact=true
        } else anchor[k]=toe
      }
    }
    assert.ok(reach<1.06,'leg stretched to '+reach+' at '+period)
    assert.ok(slip<.009,'toe slid '+slip+' at '+period)
    if(period===.19)assert.ok(contact)
  }
})
