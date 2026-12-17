import * as T from 'three'
import { workshop, iron, ivory, gold, seeded } from './quays-craft.js'
import { arcade, marketFront } from './quays-market.js'
import { waterfront } from './quays-water.js'
import { marketBell } from './quays-bell.js'

function district(node,state) {
  const id=node.id || '', place=node.place || ''
  const area=id+' '+place
  const ward=/baths|ward|lift|island|orchard/i.test(area)
  const bridge=/bridge|thread|gap|glove|keel|following/i.test(area)
  const customs=/customs|surety|installments|cargo/i.test(area)
  const nine=/nine|account|order|hatch|margin|deed|spoon|forgery|roots|current|breach/i.test(area)
  const site=ward?'baths':bridge?'thread':nine?'mercy':''
  const kind=ward?'ward':bridge||customs||nine?'goods':'market'
  return {
    kind, site, time:/^\d{1,2}:\d{2}$/.test(node.time)?node.time:'01:23', jam:id==='line', buckled:id==='rush', cut:id==='undertow',
    open:id==='rush'||id==='line'||!!state?.flags?.evacuated,
    fleet:!!state?.flags?.fleet, dawn:!!node.ending || node.mood==='dawn',
    name:ward?'SALT BATHS':bridge?'THE THREAD':customs?'CUSTOMS':nine?'DOCK NINE':'FISH MARKET',
    shop:ward?'LINENS':bridge?'IRONWORKS':nine?'MERCY':'SHIP STORES',
    tray:ward?'FRESH LINEN':kind==='goods'?'IN TRANSIT':'DAY CATCH',
    exit:ward?'BATH TERRACE':bridge?'BRIDGE WALK':customs?'UPPER OFFICE':nine?'NORTH GATE':'HILL STAIRS',
  }
}

function landing(b) {
  const {box,post,rod}=b, rnd=seeded(118)
  box('iron',iron,.11,-.51,.51,10.46,.71,19.48)
  for(let i=0;i<42;i++) {
    const z=10.117-.245*i, joint=-2.5+5*rnd()
    for(const [l,r] of [[-4.97,joint],[joint,5.34]]) {
      const tint=[0xf2ddd0,0xdcccbf,0xf3e9d7,0xc1b9ad][Math.floor(rnd()*4)]
      box('planks',tint,(l+r)/2,-.081,z,r-l-.007,.162,.239)
      for(const x of [l+.068,r-.068])post('iron',0x54514c,x,.002,z,.012,.005,.012,6)
    }
  }
  for(let j=0;j<16;j++){
    const z=-.337-j*.562
    for(let i=0;i<12;i++){
      const x=-4.956+i*.93+.465*(j%2)
      const l=Math.max(-4.974,x-.465),r=Math.min(5.34,x+.465)
      if(r<=l)continue
      const tint=[0xaaa99c,0xa3abb1,0xd3ccc5,0xa4afb4][Math.floor(rnd()*4)]
      const trim=j===15?.106:0
      box('paving',tint,(l+r)/2,-.093,z+trim*.5,r-l-.008,.186,.555-trim)
    }
  }
  box('iron',iron,.148,-.036,-.049,10.29,.074,.034)
  box('stone',ivory,-4.97,-.59,.51,.26,1.2,19.47)
  for(const x of [-3.86,3.04]) {
    // Iron grates and worn curb paint follow the seams of the cobbles.
    for(let j=0;j<8;j++) {
      const z=-.591-1.053*j
      box('iron',0x141c20,x,.002,z,.185,.006,1.041)
      for(const dx of [-.086,.086])box('iron',0x667072,x+dx,.007,z,.019,.011,1.041)
      for(let k=0;k<11;k++)box('iron',0x505c5b,x,.007,z+.091*(k-5),.162,.009,.026)
    }
  }
  for(let i=0;i<6;i++) {
    const x=-4.67+1.881*i
    post('iron',iron,x,.53,9.97,.06,1.06)
    post('brass',ivory,x,1.07,9.97,.075,.076)
  }
  for(const h of [.47,1]){
    rod('iron',iron,[-4.67,h,9.97],[4.74,h,9.97],.034)
    rod('iron',iron,[-4.67,h,-8.91],[-1.86,h,-8.91],.034)
    rod('iron',iron,[-4.67,h,-8.91],[-4.67,h,-7.9],.034)
  }
}

function lamps(root,b,dawn) {
  const {box,post,rod}=b
  for(const [x,y,z,power] of [[-3.57,3.16,5.6,30],[3.24,2.14,1.4,16],[-.62,2.93,-2.93,25],[1.14,2.97,-7.41,31]]) {
    if(x<-3){
      post('iron',iron,-4.67,1.81,z,.081,3.62,.062)
      post('brass',ivory,-4.67,3.61,z,.099,.069)
      rod('iron',iron,[-4.67,3.526,z],[x,3.526,z],.055)
      rod('iron',iron,[-4.67,2.86,z],[x-.24,3.526,z],.032)
    }else if(x<3)box('iron',iron,x,4.27,z,.047,2.68,.047)
    post('iron',iron,x,y+.247,z,.028,.295)
    post('brass',ivory,x,y+.148,z,.212,.113,.065,16)
    post('lit',gold,x,y,z,.088,.203,.099)
    post('iron',iron,x,y-.119,z,.115,.042)
    for(const dx of [-.071,.071])for(const dz of [-.072,.072])post('iron',iron,x+dx,y,z+dz,.009,.242,.009,5)
    b.halo(x,y,z,1.26)
    const lamp=new T.PointLight(0xffb76f,power*(dawn?.67:1),8.8)
    lamp.position.set(x,y-.11,z+.12)
    root.add(lamp)
  }
}

export function build(scene,{quality,motion,camera,node,state}) {
  const route=district(node,state)
  const {dawn,site}=route
  const root=new T.Group()
  root.name='Low Bell / waterfront'
  const previous={fog:scene.fog,background:scene.background}
  const sky=dawn?0xb3ada0:0x344e5d
  scene.background=new T.Color(sky)
  scene.fog=new T.FogExp2(sky,.026)
  scene.add(root)
  const moon=new T.DirectionalLight(dawn?0xffdfb6:0xb0daff,dawn?2.15:1.31)
  moon.position.set(-8,16,-6)
  root.add(moon,new T.HemisphereLight(0xb6d8ee,0x6d5448,dawn?1.92:1.26))
  const b=workshop(root,quality)
  landing(b)
  marketFront(b,route)
  const pull=marketBell(b)
  const gate=arcade(b,route)
  lamps(root,b,dawn)
  const channel=waterfront(root,b,scene,{camera,motion,quality,route})
  b.flush()
  const blocks=[[-4.35,-3.51,4.55,6.39],[3.35,4.35,-.06,3],[3.63,4.35,6.67,9.34],
    [3.63,4.35,-7.25,-4.62],[-2.26,-.93,-3.93,-3.08]]
  for(let i=0;i<5;i++) {
    const z=3.21-3.07*i
    blocks.push([4.17,4.35,z-.21,z+.21])
  }
  let disposed=false
  const stops=[
      {x:-2.4,z:5.15,label:'The mooring line',person:[-3.17,3.52],look:[-4.28,.92,4.83]},
      {x:1.95,z:1.5,label:route.kind==='market'?'The fish market':route.kind==='ward'?'The linen counter':'The parcels',person:[2.66,-.1],look:[4.05,1.31,1.06]},
      {x:-.05,z:-2.5,label:route.cut?'The cut rope':'The bell rope',person:[.72,-4.08],look:[-1.36,1.76,-3.55]},
      {x:1.55,z:-6.35,label:route.kind==='market'?'The hill stairs':'The upper gate',person:[2.3,-8.02],look:[.89,2.04,-9.31]},
  ]
  if(site==='thread') {
    stops[2].label='The freight line'
    stops[2].look=[-11,1.09,-3.97]
  } else if(site==='mercy') {
    stops[0].label='The Mercy'
    stops[0].look=[-12.1,2.17,-6.46]
  } else if(site==='baths') {
    stops[1].label='The stretcher lift'
    stops[1].look=[-11.1,2.16,-4.7]
    stops[3].look=[-12.9,3.76,-3.7]
  }
  function setNode(next,nextState=state) {
    if(disposed)return
    const location=district(next,nextState)
    pull.visible=!location.cut
    gate(location)
    if(site!=='thread')stops[2].label=location.cut?'The bare bell':'The bell rope'
  }
  setNode(node)
  return {
    spawn:[-2.4,8.45],bounds:[-4.35,4.35,-8.85,9.7],blocks,stops,setNode,
    update(time){if(!disposed)channel.update(time)},
    dispose(){
      if(disposed)return
      disposed=true
      channel.dispose()
      b.dispose()
      root.removeFromParent()
      scene.background=previous.background
      scene.fog=previous.fog
    },
  }
}
