import { fitTransfer } from './aphelion/transfer.js'
import { coatWalls } from './aphelion/coating.js'
import { deckPlan,junctionBoard,intake } from './aphelion/command.js'
import { serviceBay } from './aphelion/service.js'
import { port } from '../shared/cupola.js'
import { boxes as activeBoxes } from '../shared/arena.js'
import { north,south,capeExplore } from '../shared/cape-explore.js'
import { shipMaterials } from './orbital-materials.js'
import { boxes, sites } from '../shared/cape.js'
import { deckPull, fitBay, shutter, skyline } from './orbital-workshop.js'
import { navigationBeacons } from './orbital-landmarks.js'
import { dockyard } from './orbital-geometry.js'
import { pressureSystems, transferBridge, activeMarkers } from './orbital-infrastructure.js'

const slate=0x445766,graphite=0x23313c,iron=0x536472,steel=0x8495a0,coal=0x111c26
const light=0xcbd5d3,amber=0xf49739,blue=0x5cdbff,white=0xdeefff,red=0xf53411
const rust=0xa24c26,brass=0xac7346,blueGrey=0x405d73
const palettes=[0x546b7a,0x425565,0x344c5e,0x85959b,0x45616d]
const sides=[-1,1]
const portals=['lock','bay','reactor']
const fraction=i=>Math.abs(Math.sin(i*813.171)*13848.456)%1

function faces(dock,b,fn) {
  for(const side of sides){
    fn(dock.frame(b.x,b.z+side*b.d/2,0,side),b.w,side===1?0:2)
    fn(dock.frame(b.x+side*b.w/2,b.z,side,0),b.d,side===1?1:3)
  }
}

function fixture(f,u,y,v,w,c=white){
  f.plate(u,y,v,w+.16,.235,.11,.06,coal,'trim')
  f.glow(u,y,v+.115,w,.095,c,4.7)
  f.halo(u,y,v+.14,Math.min(1.35,w*1.55),c,.18)
}

function door(f,u,w,seed,low,section){
  const h=2.87,base=.02
  f.plate(u,h/2+base,.025,w,h,.105,.28,iron)
  f.plate(u,h/2+base,.13,w-.21,h-.16,.035,.22,coal)
  const half=(w-.34)/2
  for(const s of sides){
    const x=u+s*(half*.5+.02)
    const tile=s<0?1:2
    f.plate(x,1.36,.164,half,2.5,.039,.165,seed%3===0?0x617b8a:0x697d85,'hull',tile)
    f.plate(x,1.71,.202,half*.85,1.1,.022,.14,graphite)
    f.plate(x,1.71,.224,half*.79,.99,.017,.13,0x879797,'hull',2)
    f.panel(x,1.88,.243,half*.58,.25,coal)
    f.decal('glass'+(seed%6),x,1.88,.246,half*.54,.19)
    deckPull(f,u+s*.276,1.128,true,low)
    f.panel(x,.41,.207,half*.8,.23,graphite)
    f.decal('warning',x,.41,.209,half*.76,.13)
    f.box(u+s*(w/2-.155),1.3,.17,.105,1.84,.08,coal,'trim')
    f.glow(u+s*(w/2-.155),1.91,.212,.055,.38,amber)
    if(!low)for(const yy of [.74,1.09,2.33]){
      f.box(u+s*.095,yy,.211,.12,.073,.051,steel,'trim')
    }
  }
  f.decal(section,u,2.46,.21,1.29,.24)
  fixture(f,u,2.87,.088,w*.54,seed%3===1?amber:white)
}

function gallery(f,w,y,h,seed,low){
  const n=Math.max(1,Math.round(w/3.65)),step=w/n
  f.box(0,y,-.005,w,h+.14,.16,graphite)
  for(let j=0;j<n;j++){
    const u=-w/2+(j+.5)*step
    f.plate(u,y,.073,step-.075,h,.087,.15,iron)
    f.plate(u,y,.157,step-.24,h-.13,.025,.09,coal)
    f.decal('glass'+((seed+j)%6),u,y,.188,step-.39,h-.26)
    if(!low)for(const s of [-.25,0,.25]){
      f.box(u+s*(step-.4),y,.19,.051,h-.17,.081,graphite,'trim')
    }
    f.box(u,y-h*.5+.041,.186,step-.12,.096,.17,steel,'trim')
    if(j%2===0)f.glow(u,y+h*.5-.069,.18,step*.58,.027,seed%3===0?amber:blue,2)
  }
}

function building(dock,b,id){
  const h=b.h,palette=palettes[b.tone],core=dock.frame(b.x,b.z)
  core.box(0,h/2,0,b.w,h,b.d,graphite,'hull',true)
  core.box(0,h-.09,0,b.w+.25,.21,b.d+.25,iron,'hull',true)
  faces(dock,b,(f,w,face)=>{
    const seed=id*7+face,accent=b.tone===2?rust:b.tone===4?steel:blueGrey
    const span=w-.34,n=Math.max(1,Math.round(span/3.38)),step=span/n
    f.box(0,.25,.04,w,.5,.125,coal)
    f.box(0,.48,.092,w,.112,.112,iron,'trim')
    f.box(0,3.32,.072,w,.32,.16,graphite)
    f.box(0,3.46,.125,w,.092,.2,steel,'trim')
    for(let i=0;i<n;i++){
      const a=i*step-span/2,u=a+step/2
      if((i===(seed%n))&&step>2.2&&seed%4!==3){
        const opening=seed%5===1||seed%5===2?shutter:door
        const section=seed%4===1?(b.x<0?'port':'star'):portals[seed%portals.length]
        opening(f,u,Math.min(3.72,step-.18),seed,dock.low,section)
      }else{
        f.plate(u,1.82,.01,step-.072,2.61,.091,.216,palette)
        f.plate(u,1.8,.098,step-.315,2.15,.037,.152,accent,'hull',(seed+i)%4)
        // The two arrival panels carry a live pressure rig and a readout.
        const arrival=face===0&&((b.x===-8&&b.z===19.5&&i===n-1)||(b.x===9&&b.z===19.25&&i===0))
        if(!arrival)fitBay(f,u,step-.29,seed+i*11,dock.low)
        if(!dock.low){
          for(const side of sides)for(const h of [.68,2.957]){
            const x=u+side*(step*.5-.226)
            f.box(x,h,.106,.142,.064,.039,graphite,'trim')
            f.panel(x,h,.129,.088,.022,steel)
          }
        }
      }
      if(i>0){
        f.box(a,1.66,.082,.16,3.32,.162,coal)
        f.box(a,1.88,.162,.109,2.87,.048,steel,'trim')
      }
    }
    if(h>4.68&&w>3)gallery(f,span,4.041,1,seed,dock.low)
    if(h>5.13){
      const high=h-4.93
      for(let j=0;j<n;j++){
        const u=(j+.5)*step-span/2
        f.plate(u,4.65+high*.5,.012,step-.053,high,.143,.172,palette)
        if(high>1.15){
          f.box(u,4.86+high*.5,.15,step*.75,.35,.064,coal,'trim')
          for(let k=0;k<3;k++) f.panel(u,4.75+high*.5+k*.095,.184,step*.69,.042,iron)
          if((j+seed)%2===0)f.panel(u,4.93,.16,step*.83,.15,rust)
        }
      }
    }
    f.box(0,h-.173,.062,w+.06,.137,.23,graphite)
    for(const s of sides){
      const x=s*(w/2-.121)
      f.box(x,h*.5,.083,.215,h,.181,iron)
      f.box(x,1.285,.153,.25,2.57,.093,graphite,'trim')
      f.panel(x,.91,.205,.16,1.48,brass)
      f.glow(x,2.22,.205,.065,.56,seed%2?amber:blue,2.4)
    }
    fixture(f,0,3.17,.12,Math.min(1.51,w*.43),seed%2===0?white:amber)
    if(fraction(seed)>.53) {
      f.glow(-w*.37,h-.186,.19,.21,.055,red,4.2)
      f.halo(-w*.37,h-.186,.22,.53,red,.105)
    }
  })
}

function moduleBridge(dock,b,id) {
  if (b.z===19.5) {
    transferBridge(dock,b)
    fitTransfer(dock)
    return
  }
  const f=dock.frame(b.x,b.z)
  f.box(0,b.y+b.h*.5,0,b.w,b.h,b.d,graphite,'hull',true)
  faces(dock,b,(face,w,index)=>{
    if((b.w>=b.d)!==(index%2===0))return
    const y=b.y+b.h*.5
    for(const s of sides){
      face.box(0,y+s*(b.h*.5-.08),.055,w,.162,.22,steel,'trim')
      face.box(0,y+s*(b.h*.5-.171),.126,w,.082,.16,coal)
    }
    const count=Math.max(3,Math.round(w/1.74)),step=w/count
    for(let j=0;j<count;j++){
      const x=-w*.5+(j+.5)*step
      face.plate(x,y,.03,step-.05,b.h-.422,.125,.13,slate)
      const flip=j%2===0?1:-1
      face.beam([x-step*.39,y-flip*(b.h/2-.25),.185],[x+step*.39,y+flip*(b.h/2-.25),.185],.105,iron,'trim',5)
    }
    face.plate(0,y,.22,w*.58,b.h*.71,.092,.134,coal)
    face.decal(id%2?'aft':'flight',0,y,.322,w*.53,Math.min(w*.14,b.h*.58))
    for(const s of sides)fixture(face,s*w*.397,b.y+.24,.204,w*.15,amber)
    face.glow(0,b.y+.023,.165,w*.96,.046,blue)
  })
  for(const s of sides){
    f.box(s*b.w*.41,b.y-.021,0,.18,.06,b.d-.13,iron,'trim',true)
    f.box(s*b.w*.41,b.y-.061,0,.081,.023,b.d*.8,white,'light',true)
  }
}

function junction(f,w,h,north,fan) {
  const wide=w>8
  if(wide)junctionBoard(f)
  const signWidth=wide?2.58:2.93,center=h-.77
  f.plate(0,center,.133,signWidth+.195,.854,.076,.112,iron)
  f.plate(0,center,.209,signWidth+.09,.773,.043,.067,coal)
  f.decal(north?'counter':'junction',0,center,.257,signWidth,.692)
  f.box(0,h-.212,.122,w-.22,.122,.173,graphite,'trim')
  f.glow(0,h-.22,.216,signWidth*.42,.026,light,1.12)
  for(const s of sides){
    const direct=(north?-1:1)*s
    const c=direct<0?amber:blue
    const x=s*(w*.5-.378)
    f.plate(x,h*.502,.121,.482,h*.778,.07,.091,graphite)
    f.box(x,h*.483,.212,.267,h*.613,.077,coal,'trim')
    f.glow(x,center,.255,.062,.43,c,2.05)
    f.halo(x,center,.266,.511,c,.08)
    if(wide){
      fan(f,s,north,c)
    }else{
      f.decal('chart'+(s>0?1:2),s*1.064,1.055,.124,.817,.253)
    }
  }
}

function cover(dock,b,id,fan) {
  const cargo=b.kind==='cargo',rim=b.kind==='wall'&&Math.max(b.w,b.d)>40
  const h=b.h,metal=cargo?[blueGrey,rust,0x85745b][b.tone%3]:b.kind==='planter'?iron:slate
  const core=dock.frame(b.x,b.z)
  core.box(0,h/2,0,b.w,h,b.d,graphite,'hull',true)
  core.box(0,h-.057,0,b.w+.07,.114,b.d+.07,iron,'trim',true)
  faces(dock,b,(f,w,face)=>{
    if(rim&&((face===0&&b.z>0)||(face===2&&b.z<0)||(face===1&&b.x>0)||(face===3&&b.x<0)))return
    const n=Math.max(1,Math.round(w/2.92)),step=w/n
    for(let i=0;i<n;i++){
      const x=(i+.5)*step-w/2
      f.plate(x,h*.485,.009,step-.075,h*.83,.079,.17,metal)
      if(cargo){
        f.plate(x,h*.49,.088,step*.79,h*.61,.036,.12,graphite)
        f.plate(x,h*.49,.124,step*.74,h*.553,.021,.093,metal)
        if(step>.65){
          const stamp=Math.min(.74,step*.61)
          f.decal((id+face)%3===0?'service':'freight',x,h*.49,.151,stamp,.154)
          if(h>1.26){
            f.panel(x,h*.686,.148,step*.51,.067,coal)
            f.glow(x,h*.686,.151,step*.185,.026,b.tone===0?blue:amber,1.48)
            for(const s of sides)f.box(x+s*step*.287,h*.49,.153,.059,h*.497,.029,iron,'trim')
          }
        }
        for(const s of sides){
          const u=x+s*(step*.5-.08)
          f.box(u,h*.48,.09,.089,h*.86,.098,coal,'trim')
          f.panel(u,h*.72,.142,.075,h*.26,light)
        }
      }else{
        f.box(x,h*.58,.085,step*.83,.145,.059,coal)
        if(rim||w<5.5||h<=2.5)f.glow(x,h*.58,.117,step*.31,.033,(i+id)%3===0?amber:blue,1.47)
        if(!dock.low&&h>1.6){
          f.decal('warning',x,h*.22,.102,step*.61,.14)
          f.panel(x,h*.78,.098,step*.82,.11,steel)
          if(!rim)for(const s of sides){
            f.box(x+s*(step*.5-.093),h*.473,.112,.117,h*.639,.048,graphite,'trim')
            for(const y of [.298,.704])f.box(x+s*(step*.5-.093),h*y,.145,.179,.105,.057,steel,'trim')
          }
        }
      }
    }
    if(b.kind==='wall'&&w>5.5&&!rim&&h>2.5&&(face===0||face===2)){
      junction(f,w,h,face===2,fan)
    }
  })
}

export function buildOrbital(scene,quality='medium',materials=shipMaterials(quality==='low')) {
  const plan=deckPlan(quality==='low')
  const dock=dockyard(quality,{...materials,telemetry:plan.material})
  const fans=[]
  const register=(f,s,north,c)=>fans.push(intake(scene,dock,f,s,north,c))
  const gates=dockyard(quality,materials)
  for(const [index,box] of boxes.entries()){
    dock.locate(box.x,box.z)
    const opening=[north,south,port].find(c=>c.rail===box)
    if(opening){
      for(const section of opening.sections) {
        dock.locate(section.x,section.z)
        cover(dock,section,index,register)
      }
      for(const span of opening.gates)cover(gates,span,index,register)
    }
    else if(box.kind==='house')building(dock,box,index)
    else if(box.kind==='arch')moduleBridge(dock,box,index)
    else cover(dock,box,index,register)
  }
  for(const site of sites){
    const A=site.id==='A'
    const x=A?-22.35:23,z=A?-18.5:-20,frame=dock.frame(x,z)
    dock.locate(x,z)
    frame.plate(0,4.49,.24,5.62,1.86,.12,.15,coal)
    frame.decal(site.id,0,4.49,.373,5.19,1.45)
    frame.glow(0,5.32,.371,5.24,.061,A?amber:blue)
  }
  pressureSystems(dock,boxes)
  skyline(dock,boxes)
  const scanner=coatWalls(materials,dock.low)
  const service=serviceBay(scene,dock,scanner)
  const machines=navigationBeacons(dock,scene)
  const group=dock.finish(scene)
  group.traverse(child=>{if(child.name.startsWith('Carrier / trim'))child.userData.skipDeckReflection=true})
  const markers=activeMarkers(group)
  const portals=gates.finish(scene)
  portals.name='Carrier / pressure gates'
  portals.visible=activeBoxes!==capeExplore.boxes
  return function update(time,_camera) {
    portals.visible=activeBoxes!==capeExplore.boxes
    markers(time);machines(time);service(time)
    plan.clock.value=time
    for(const fan of fans)fan(time)
  }
}
