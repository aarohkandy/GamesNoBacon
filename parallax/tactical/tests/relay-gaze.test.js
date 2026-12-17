import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { activateMap } from '../shared/arena.js'
import { visible } from '../shared/physics.js'
import { createRelay, receiverSites } from '../client/relay.js'

// Actual eye-level approaches on the catwalk, lift perimeter, skyline lane
// and club balcony. The first and fourth are above traversable lower floors.
const paths = [
  ['cape',0,3.04,-34.45,3.1],
  ['cape',1,0,33.3,-4.1],
  ['ridge',0,0,-29.15,8.3],
  ['ridge',1,2.73,29.52,-4.83],
]

function visit(map, index, run) {
  activateMap(map)
  const prior=globalThis.window, saved=new Map(), notes=[]
  globalThis.window={localStorage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)}}
  try {
    const site=receiverSites[map][index], camera=new T.PerspectiveCamera(72,16/9,.055,1100)
    const tick=createRelay(new T.Scene(),map,text=>notes.push(text))
    let t=0
    function look(x,y,z,offset=0) {
      camera.position.set(x,y,z)
      camera.lookAt(site.x,site.y,site.z)
      camera.rotateY(T.MathUtils.degToRad(offset))
    }
    function hold(n,{active=true,interact=true,webcam=false,player={alive:true}}={}) {
      for(let i=0;i<n;i++)tick(t+=1/60,1/60,player,camera,interact,active,webcam)
    }
    const value=()=>saved.get('parallax.relay.v1.'+map)
    run({site,look,hold,notes,camera,value,front:Math.sin(site.yaw)})
  } finally {
    if(prior===undefined)delete globalThis.window
    else globalThis.window=prior
  }
}

for(const [map,i,floor,x,z] of paths) {
  const name=receiverSites[map][i].name
  test(name+' gives early guidance, then a separate interaction prompt, without accidental tuning',()=>{
    visit(map,i,({site,look,hold,notes,value,front})=>{
      const eye=floor+1.55
      assert.ok(visible(x,z,site.x,site.z,eye,site.y))
      look(x,eye,z,-18)
      hold(50,{interact:false})
      assert.equal(notes.length,1)
      assert.match(notes[0],/closer/i)
      hold(75)
      assert.equal(value(),undefined)
      look(site.x+front*1.06,eye,site.z+.1,12)
      hold(12,{interact:false})
      assert.equal(notes.length,2)
      assert.match(notes.at(-1),/Hold E/)
      assert.equal(value(),undefined)
      hold(60)
      assert.equal(value(),String(1<<i))
      hold(240,{interact:false})
      assert.equal(notes.length,3)
    })
  })

  for(const low of [false,true])test(name+' accepts a level nearby approach while '+(low?'crouched':'standing'),()=>{
    visit(map,i,({site,look,hold,camera,value,front})=>{
      const eye=floor+(low?1.02:1.55)
      for(let step=0;step<=24;step++){
        const x=site.x+front*(1.36-step*.027)
        const z=site.z+.52-step*.016
        look(x,eye,z)
        camera.lookAt(site.x,eye,site.z)
        hold(1,{interact:false})
      }
      hold(60)
      assert.equal(value(),String(1<<i))
    })
  })

  test(name+' supports a webcam approach and modest gaze drift during the shoulder hold',()=>{
    visit(map,i,({site,look,hold,notes,value,front})=>{
      const x=site.x+front*1.17
      const z=site.z+(i===1?-1.65:1.65)
      const eye=floor+1.55
      assert.ok(visible(x,z,site.x,site.z,eye,site.y))
      // Aim into the aisle, not the solid club rack on the opposite side.
      const side=i===1?-1:1
      look(x,eye,z,17*side)
      hold(1,{interact:false,webcam:true})
      assert.match(notes.at(-1)??'',/shoulder/i)
      for(let j=0;j<58;j++){
        look(x,eye,z,side*(17+3*Math.sin(j*.26)))
        hold(1,{webcam:true})
      }
      assert.equal(value(),String(1<<i))
    })
  })
}

test('aiming at an adjacent directory does not tune the farther visible radio',()=>{
  for(const [map,i,x,y,z,dx,dy,dz] of [
    ['cape',0,-34.68,4.59,4.5,-35.64,4.31,6.55],
    ['ridge',1,33.9,4.28,-8.3,35.15,4.14,-6.68],
  ])visit(map,i,({site,look,hold,camera,value})=>{
    assert.ok(visible(x,z,site.x,site.z,y,site.y),'radio is independently visible beside the directory')
    look(x,y,z)
    camera.lookAt(dx,dy,dz)
    hold(90,{webcam:true})
    assert.equal(value(),undefined)
    camera.lookAt(site.x,site.y,site.z)
    hold(60,{webcam:true})
    assert.equal(value(),String(1<<i))
  })
})

test('server actions, paused play, release and lost line of sight all interrupt a shoulder hold',()=>{
  visit('ridge',1,({site,look,hold,notes,value})=>{
    const aim=()=>look(33.9,4.28,site.z)
    aim()
    for(const action of ['Link A','Unlink B','power']){
      hold(28,{webcam:true})
      hold(90,{webcam:true,player:{alive:true,action}})
      hold(1,{interact:false,player:{alive:true,action}})
    }
    hold(30)
    hold(1,{active:false})
    hold(30)
    hold(1,{interact:false})
    hold(30)
    look(34,1.55,site.z)
    assert.equal(visible(34,site.z,site.x,site.z,1.55,site.y),false)
    hold(90,{webcam:true})
    aim()
    hold(30)
    assert.equal(value(),undefined)
    assert.ok(!notes.some(note=>note.startsWith('Radio 1/2')))
    hold(30)
    assert.equal(value(),'2')
  })
})

test('a close but off-target gaze and action remnants never count as deliberate tuning',()=>{
  visit('cape',1,({site,look,hold,notes,value})=>{
    look(site.x-2.4,1.55,site.z,31)
    hold(100,{webcam:true})
    look(site.x-2.4,1.55,site.z)
    hold(100,{webcam:true,player:{alive:true,interact:.15}})
    hold(20,{webcam:true})
    assert.equal(value(),undefined)
    assert.equal(notes.length,0)
    hold(36,{webcam:true})
    assert.equal(value(),'2')
  })
})

test('tuning the second radio preserves the first discovery made in another open tab',()=>{
  visit('ridge',0,({site,look,hold,notes,value})=>{
    window.localStorage.setItem('parallax.relay.v1.ridge','2')
    look(site.x+1.5,1.55,site.z)
    hold(60)
    assert.equal(value(),'3')
    assert.match(notes.at(-1),/Glasswing/)
  })
})
