import { wetBoards,pierThreshold } from './seattle/boards.js'
import * as T from 'three'
import { boardwalk, wharf, ridgeExplore, wharfEdge, lookout, northDeck } from '../shared/ridge-explore.js'
import { boxes } from '../shared/arena.js'
import { carousel } from './seattle-carousel.js'
import { seeded } from './bay-surfaces.js'
import { streetscape } from './metro-kit.js'
import { pierShops, wharfSigns } from './seattle-wharf.js'

const iron=0x28413e, tin=0x657979, nickel=0xbcb8a1, wood=0xa98562, pine=0x635142
const ink=0x141d1d, ochre=0xb1642f, red=0xb63922, green=0x1c5d51, white=0xffffff
const lit=new T.Color(0xffbd66).multiplyScalar(2.4), cream=0xffe4b6
const uv=[0,0,1,0,1,1,0,1]

// The length of every board and the spacing of its two runs of fasteners are
// fixed in world metres. Split long runs at staggered butt joints.
function platform(kit,low) {
  const f=kit.frame(),rand=seeded(48791)
  const timber=[0xac896c,0x92725a,0x9e806b,0x735841,0x7b6456,0x8d6f5d]
  for(const {l,t,r,b} of wharf) {
    const w=r-l,d=b-t,x=(r+l)/2,z=(t+b)/2
    f.box(x,-.32,z,w,.51,d,ink,'planks')
    const stepN=Math.round(d/(low?.46:.31)),depth=d/stepN
    for(let i=0;i<stepN;i++) {
      const v=t+(i+.5)*depth
      let next=l
      while(next<r-.01) {
        const length=(next===l?2.7:4.5)+rand()*(low?8:3.22)
        const width=r-next-length<1.25?r-next:length
        const tone=timber[Math.floor(rand()*timber.length)]
        f.box(next+width/2,-.048,v,width-.012,.096,depth-.008,tone,'boards')
        if(!low)for(const side of [-1,1]) {
          const u=next+.056
          const c=v+side*.077
          f.quad('trim',iron,[u-.011,.002,c+.011],[u+.011,.002,c+.011],[u+.011,.002,c-.011],[u-.011,.002,c-.011])
        }
        next+=width
      }
    }
    for(const side of [-1,1]){
      f.box(x,-.546,z+d*side*.43,w,.61,.38,pine,'planks')
      for(let j=l+.71;j<=r-.42;j+=3.9) {
        f.pipe(j,-2.23,z+d*side*.434,.264,4.31,pine,'planks',6)
        f.pipe(j,-.88,z+d*side*.434,.287,.23,iron,'steel',6)
      }
    }
  }
}

function lifeRing(f,u,y,v,low) {
  const n=low?16:24
  f.box(u,y,v-.076,.82,.94,.105,iron)
  f.face(u,y,v-.018,.732,.815,0x78523c,'planks')
  for(let i=0;i<n;i++) {
    const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2
    f.beam(u+.278*Math.sin(a),y+.278*Math.cos(a),u+.278*Math.sin(b),y+.278*Math.cos(b),
      v+.061,.103,.129,i%(n/4)<2?nickel:red,'trim')
    if(!low)f.beam(u+.355*Math.sin(a),y+.355*Math.cos(a),u+.355*Math.sin(b),y+.355*Math.cos(b),
      v+.065,.014,.022,cream,'trim')
  }
}

function rail(kit,b,low,index) {
  const broad=b.w>b.d,base=b.y
  const inward=broad?(b.z>3?-1:1):(b.x<-74?1:-1)
  const f=kit.frame(b.x,b.z,broad?0:inward,broad?inward:0)
  const span=broad?b.w:b.d
  if(span<.014)return
  const count=Math.max(1,Math.ceil(span/2.17))
  f.box(0,base+.081,0,span,.162,.192,iron)
  f.box(0,base+.169,0,span,.032,.198,0xcb9a55)
  f.box(0,base+1.153,0,span,.081,.147,iron)
  f.box(0,base+1.214,0,span,.069,.181,wood,'planks')
  const cables=low?3:6
  for(let k=0;k<cables;k++)f.box(0,base+.275+k*.828/cables,0,span,.021,.023,tin,'trim')
  for(let i=0;i<=count;i++) {
    const u=(i/count-.5)*Math.max(.02,span-.062)
    const pier=i%3===1
    f.box(u,base+.577,0,pier?.195:.095,1.172,pier?.202:.106,pier?pine:iron,pier?'planks':'steel')
    f.box(u,base+.155,0,.196,.267,.214,iron)
    f.box(u,base+.992,0,.104,.054,.119,tin,'trim')
    if(!low)for(const y of [.27,1.08])f.face(u,base+y,pier?.117:.062,.048,.046,nickel,'trim')
    if(pier){
      f.box(u,base+1.253,0,.241,.12,.253,iron)
      f.box(u,base+1.297,0,.217,.112,.226,lit,'led')
      f.box(u,base+1.379,0,.238,.061,.24,iron)
    }
  }
  if(index%3===0&&span>7.4&&base===0)lifeRing(f,0,.746,.17,low)
}

function stairs(kit,low) {
  const f=kit.frame()
  for(const [i,b] of lookout.entries()) {
    const {x,z,w,d,h}=b
    if(b.role==='deck') {
      f.box(x,h-.414,z,w,.684,d,iron)
      f.box(x,h-.733,z,w+.289,.171,d+.289,pine,'planks')
      for(let k=0;k<25;k++)f.box(x,h-.072,z+(k-12)*.36,w,.144,.349,k%3?wood:pine,'planks')
      for(let i=-80;i<=-67;i+=3.2)for(const m of [-16,-9]) {
        f.pipe(i,h*.43,m,.278,h*.94,pine,'planks',8)
        for(const y of [.41,h-.94])f.pipe(i,y,m,.336,.227,iron)
        if(i<-69&&!low)f.beam(i,.53,i+3.2,h-.76,m,.221,.243,iron)
      }
    }else if(b.role==='stair'){
      f.box(x,h-.117,z,w,.234,d,wood,'planks')
      f.box(x,h-.049,z+d/2,w,.097,.044,iron)
      f.box(x,h-.017,z+d/2-.045,w,.039,.053,nickel)
      if(i%9===0)for(const s of [-1,1])f.face(x+1.63*s,h-.068,z+d/2+.026,.47,.041,lit,'led')
    }else if(b.role==='balustrade')rail(kit,b,low,i)
  }
  for(const x of [-72.09,-67.91]){
    const side=kit.frame(x,0,-1,0)
    side.beam(4,.043,-8,northDeck-.123,0,.371,.246,iron)
    for(const y of [.37,.72,1.184])side.beam(4,y,-8,northDeck+y,0,.083,.107,y>1?wood:iron)
    for(let j=0;j<=30;j+=3){
      const y=northDeck*j/30,z=4-j*.4
      f.box(x,.5*(y+1.26),z,.152,y+1.26,.147,iron)
      f.box(x,y+1.187,z,.175,.079,.178,green)
      if(j%6===0)f.box(x,y+1.243,z,.142,.036,.144,lit,'led')
    }
    f.box(x,2.16,-8.02,.381,4.38,.362,pine,'planks')
  }
}

function lamps(kit,low) {
  const f=kit.frame()
  for(const [x,z,base] of [[-40.7,5.48,0],[-51.5,5.48,0],[-60.4,5.48,0],
    [-81.8,5.48,0],[-68.82,33.42,0],[-83.67,33.42,0],[-86.9,19.35,0],
    [-86.9,9.52,0],[-49.1,23.93,0],[-39.08,23.93,0],[-65.69,23.93,0],
    [-67.44,-16.91,northDeck],[-80.77,-16.91,northDeck]]) {
    f.pipe(x,base+1.85,z,.075,3.7,iron)
    for(const [y,r,h] of [[.34,.148,.65],[.59,.123,.172],[.74,.12,.073],[3.38,.168,.116],[3.46,.268,.094],[3.97,.288,.123],[4.07,.194,.127],[4.21,.062,.19]]){
      f.pipe(x,base+y,z,r,h,iron)
    }
    f.pipe(x,base+3.724,z,.232,.454,lit,'led',8)
    for(const s of [-1,1]) {
      if(!low)for(const t of [-1,1])f.box(x+s*.168,base+3.743,z+.168*t,.045,.552,.045,iron)
      const face=kit.frame(x,z,0,s)
      face.face(0,base+3.75,.22,1.85,1.77,0xffaa53,'haze',uv)
    }
  }
}

export function promenade(scene,materials,loc,low) {
  const kit=streetscape(low)
  platform(kit,low)
  pierThreshold(kit,boardwalk.gates,low)
  wharfEdge.forEach((b,i)=>rail(kit,b,low,i))
  stairs(kit,low)
  lamps(kit,low)
  const labels=wharfSigns(loc,low)
  pierShops(kit,loc,low)
  const spin=carousel(kit,scene,materials,low)
  const deck=kit.finish('Seattle / Pier 57 promenade',{...materials,labels,boards:wetBoards(materials.planks)})
  for(const m of deck.children){
    if(m.name.endsWith('/ boards')||m.name.endsWith('/ haze'))m.userData.skipDeckReflection=true
  }
  scene.add(deck)
  // Two retracting spans in the seawall are the only mode-dependent parts.
  const barrier=streetscape(low)
  for(const b of boardwalk.gates) {
    const f=barrier.frame(b.x,b.z,1,0)
    f.box(0,.525,0,b.d,1.05,b.w,iron)
    f.box(0,.73,.05,b.d-.18,.4,.94,ink)
    for(let k=0;k<Math.floor(b.d/.43);k++) {
      const x=-b.d/2+k*.43+.24
      f.beam(x-.085,.51,x+.093,.88,.528,.098,.021,ochre)
    }
    f.face(0,.692,.552,1.626,.389,white,'enamel',loc.gate)
    f.box(0,1.051,0,b.d,.051,b.w,wood,'planks')
    f.face(0,1.01,.511,b.d-.05,.049,lit,'led')
  }
  const gate=barrier.finish('Seattle / shore gates',materials)
  scene.add(gate)
  function update(time){
    gate.visible=boxes!==ridgeExplore.boxes
    spin(time)
  }
  update(0)
  return update
}
