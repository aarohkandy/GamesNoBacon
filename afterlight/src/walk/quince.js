import * as T from 'three'
import { createCity } from '../harbor/city.js'
import { createBoat } from '../harbor/boat.js'
import { createStorm } from '../harbor/storm.js'
import { createWater } from '../harbor/water.js'
import { createLantern } from '../lantern-model.js'
import { outfit } from './quince-kit.js'
import { mailbag, satchel, lampOnBag } from './quince-mail.js'
import { bridge } from './quince-bridge.js'
import { deck, southQuay, orchard } from './quince-deck.js'

// The crossing keeps the bow in view. A walker can face aft, where the
// crossing's longitude jumps from +pi to -pi. Sample the same cloud atlas
// along a continuous azimuth curve with matching scale at the bow.
function wrapSky(scene){
  const sky=scene.getObjectByName('Squall line')
  if(!(sky instanceof T.Mesh))return
  sky.material.fragmentShader=sky.material.fragmentShader.replace(
    'float yaw = atan(d.x, -d.z);',
    `vec2 azimuth = d.xz / max(length(d.xz), .0001);
    float stern = 1. + azimuth.y;
    float yaw = azimuth.x * (1. + .62 * stern) + .24 * stern * stern;`)
}

const stops=[
  {x:.72,z:3.22,label:'The mailbag',person:[.14,1.59],look:[1.72,1.09,2.53]},
  {x:.49,z:1.68,label:'The return tag',person:[.01,.04],look:[1.67,.93,1.7]},
  {x:-.31,z:-1.51,label:'Oda’s lantern',person:[.31,-3.1],look:[-1.55,1.16,-1.93]},
  {x:-1.31,z:.53,label:'The port rail',person:[-1.68,2.2],look:[-4.58,.85,-1.26]},
  {x:-.33,z:-2.3,label:'The chart table',person:[.33,-3.85],look:[-1.56,.92,-3.45]},
  {x:.36,z:-1.91,label:'The shortwave',person:[-.31,-3.49],look:[1.44,1.16,-2.2]},
  {x:.35,z:-2.97,label:'The wheel',person:[-.905,-3.93],look:[0,1.28,-4.55]},
  {x:-.805,z:4.61,label:'Sil’s orchard',person:[-.07,6.14],look:[-1.95,1.44,4.56]},
  {x:.43,z:-2.79,label:'The distress bells',person:[-.81,-3.85],look:[1.8,1.49,-3.77]},
]

export function build(scene,{quality,motion,camera,renderer,node,state}){
  const fog=scene.fog, background=scene.background
  scene.fog=new T.FogExp2(0x314d56,.0115)
  scene.background=new T.Color(0x314d56)
  const root=new T.Group()
  root.name='Quince / night crossing'
  scene.add(root)
  const moon=new T.DirectionalLight(0xa0cbe8,1.41)
  moon.position.set(-45,54,-100)
  root.add(moon,new T.HemisphereLight(0x9cc4d1,0x374044,.89))
  // Use the crossing's actual skyline, foredeck, helm and running lights.
  // The low sea omits a planar reflection pass through the entire cabin.
  const city=createCity(scene,{quality:'low'})
  const boat=createBoat({quality:'low'})
  boat.group.position.set(0,-1.64,-3.45)
  root.add(boat.group)
  const water=createWater(scene,{quality:'low',renderer,camera,motion})
  const surface=scene.getObjectByName('South channel · water')
  if(surface instanceof T.Mesh)surface.geometry.translate(0,-1.28,0)
  const storm=createStorm(scene,{camera,quality,motion,sound:undefined})
  wrapSky(scene)
  const fittings=outfit(root,quality==='high')
  const blocks=[
    [1.19,2.36,1.5,3.56],[-2.4,-1.19,-4.3,-1.12],[1.19,2.4,-4.3,-1.12],
    [-2.4,-1.02,-1.15,-.89],[1.02,2.4,-1.15,-.89],
    [-2.4,-1.49,4.18,7.38],[1.49,2.4,4.18,7.38],
  ]
  deck(fittings)
  bridge(fittings)
  const clear=fittings.checkpoint()
  orchard(fittings,false)
  const crossing=fittings.checkpoint()
  const early=['returns','notebook','postage','wick','sealed']
  if(early.includes(node?.id))southQuay(fittings)
  const quay=fittings.checkpoint()
  if(node?.id==='returns'||node?.id==='notebook')mailbag(fittings)
  const sorting=fittings.checkpoint()
  fittings.finish()
  const lantern=createLantern({quality:'low'})
  lantern.group.scale.setScalar(.20)
  root.add(lantern.group)
  // Only make a tow when the player and Sil actually lash one together.
  let raft, grease, underway=false
  function setNode(next,current=state){
    const id=next?.id
    const load=current?.flags?.ferryLoad
    const bag=id==='returns'||id==='notebook'
    underway=!early.includes(id)
    if(load)clear()
    else if(underway)crossing()
    else if(bag)sorting()
    else quay()
    if(load && !grease){
      grease=new T.Group()
      root.add(grease)
      fittings.tube(fittings.m.ink,[[-1.16,1.843,-5.031],[-.47,1.831,-5.031],[.21,1.844,-5.031],[1.08,1.841,-5.031]],.004)
      fittings.finish(grease)
    }
    if(grease)grease.visible=!!load
    if(load==='raft'&&!raft){
      raft=new T.Group()
      raft.name='Quince / towed orchard'
      root.add(raft)
      orchard(fittings.local(0,-.97,11.12),true)
      fittings.finish(raft)
    }
    if(raft)raft.visible=load==='raft'
    const [x,y,z]=bag?lampOnBag:id==='postage'?[1.73,.9,2.176]:[-1.55,.9,-1.93]
    lantern.group.rotation.y=(bag||id==='postage'?-1:1)*Math.PI/2
    lantern.group.position.set(x,y+.2398,z)
  }
  setNode(node)
  let disposed=false
  function update(time){
    if(disposed)return
    const t=motion?time:0
    if(raft?.visible)raft.position.y=.058*Math.sin(1.73*t)
    storm.update(t,3.8,0,0)
    water.update(t,-3.45,0,underway?1.8:0)
    city.update(t,0)
    boat.update(t+1.6,0,0)
    lantern.update(t)
  }
  function dispose(){
    if(disposed)return
    disposed=true
    storm.dispose()
    city.dispose()
    water.dispose()
    boat.dispose()
    lantern.dispose()
    fittings.dispose()
    scene.fog=fog
    scene.background=background
  }
  return {spawn:[-.62,6.28],bounds:[-2.34,2.34,-4.24,7.55],blocks,stops,satchel,setNode,update,dispose}
}
