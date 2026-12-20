import { west,westFloors,westGates,westNames,westWorks } from './bay-west.js'
import { hill, hillNames, south } from './bay-hill.js'
import { district, districtNames, east } from './bay-district.js'
import * as bay from './bay.js'

// The arcade, LAN server and radar share the original 104 m arena. Only a
// local expedition opens the piers, ferry and downtown approaches.
const bounds={...bay.bounds,minX:west,minZ:-136,maxX:east,maxZ:south}
const boxes=bay.boxes.filter(b=>b.kind!=='rail')
const callouts=bay.callouts.map(c=>c.name==='Cannery'?{...c,name:'Freight Lane'}:c)
const solid=(kind,role,l,t,r,b,y,h,tone=0)=>{
  const part={kind,role,x:(l+r)/2,z:(t+b)/2,w:r-l,d:b-t,y,h,tone}
  if(role==='stair')part.step=true
  boxes.push(part)
  return part
}

export const gates=[[-48,-38],[-8,8],[35,49]]
export const harbor=[]
export const vessel=[]
export const railings=[]
export const landings=[]
export const floors=[]

function patch(l,t,r,b,kind='jetty'){
  floors.push({l,t,r,b,kind})
}
function call(name,x,z){
  callouts.push({name,x,z})
}
function pier(role,l,t,r,b,h,y=0,tone=0){
  harbor.push(solid('harbor',role,l,t,r,b,y,h,tone))
}
function ship(role,l,t,r,b,h,y=0,tone=0){
  vessel.push(solid('ferry',role,l,t,r,b,y,h,tone))
}

// Use non-overlapping slabs. All exposed edges of the union receive a
// matching collider and railing, with no hand-authored cracks at junctions.
for(const [l,r] of gates)patch(l,-62,r,-52)
patch(-52,-78,-31,-62)
patch(-8,-78,8,-62)
patch(31,-78,52,-62)
patch(-48,-88,49,-78)
patch(-48,-122,-38,-88)
patch(35,-122,49,-88)
patch(-25,-92,25,-88)
patch(-21,-102,-15,-92,'ramp')
patch(15,-102,21,-92,'ramp')
patch(-26,-118,26,-102,'ferry')
patch(-3,-128,3,-118,'ramp')
patch(-52,-128,-32,-122)
patch(31,-128,52,-122)
patch(-52,-136,52,-128,'breakwater')

floors.push(...westFloors)

function perimeter(){
  const xs=[...new Set(floors.flatMap(p=>[p.l,p.r]))].sort((a,b)=>a-b)
  const zs=[...new Set(floors.flatMap(p=>[p.t,p.b]))].sort((a,b)=>a-b)
  function slab(x,z) {
    return floors.find(p=>x>=p.l&&x<p.r&&z>=p.t&&z<p.b)
  }
  function sweep(edges,stops,horizontal){
    for(const edge of edges){
      let enter=null,previous=0
      for(let i=0;i<stops.length;i++){
        const end=stops[i]
        const x=horizontal?end:edge,z=horizontal?edge:end
        const left=horizontal?slab(x,z-.1):slab(x-.1,z)
        const right=slab(x,z)
        const opening=horizontal?z===-52&&x>=-52:x===-52&&z>=-52
        const sign=opening||!!left===!!right?0:left?-1:1
        if(previous!==sign){
          if(enter!==null) {
            const inboard=edge+.059*previous
            const [l,t,r,b]=horizontal?[enter,inboard-.06,end,inboard+.06]:[inboard-.06,enter,inboard+.06,end]
            railings.push(solid('harbor','perimeter',l,t,r,b,0,1.16))
          }
          enter=sign?end:null
          previous=sign
        }
      }
    }
  }
  sweep(xs,zs,false)
  sweep(zs,xs,true)
  let start=-52
  for(const [a,b] of [...westGates,[52,52]]){
    landings.push(solid('rail','landing',-52.24,start,-52,a,0,1.07))
    start=b
  }
  for(const [l,r] of [[-52,-48],[-38,-8],[8,35],[49,52]]){
    landings.push(solid('rail','landing',l,-52.24,r,-52,0,1.07))
  }
}
perimeter()

function cover(l,t,r,b,tone) {
  pier('roof',l,t,r,b,.23,3.58,tone)
  for(const x of [l+.24,r-.24])for(const z of [t+.24,b-.24]){
    pier('post',x-.102,z-.102,x+.102,z+.102,3.58,0,tone)
  }
}
cover(-50,-76,-33,-64,0)
cover(32,-76.8,51,-63.5,1)
cover(-11,-89,11,-79.5,2)
for(const x of [-49,-38.4,33,44.6]){
  for(const z of [-74.6,-69.8])pier('stall',x,z,x+3.58,z+2.51,1.11,0,x<0?0:1)
}
for(const x of [-18.3,13.5]){
  pier('kiosk',x,-84.6,x+4.8,-81.3,3.17)
}
for(const x of [-46.6,45.8]) {
  for(const z of [-108,-99,-91])pier('winch',x-1.06,z-1.02,x+1.06,z+1.02,1.55)
}
// A stepped footprint keeps visitors close to the circular plinth and
// outside both the masonry and the projecting entrance fittings.
pier('lighthouse',-45.83,-131.73,-40.77,-126.67,11.22)
for(const [x,z] of [[3.49,1.08],[3.12,1.94],[1.94,3.12],[1.08,3.49]]){
  solid('harbor','plinth',-43.3-x,-129.2-z,-43.3+x,-129.2+z,0,2.38)
}
solid('harbor','door',-44.09,-125.81,-42.51,-125.45,0,2.35)
pier('shed',35,-132,43.7,-125.8,4.2)
pier('lens',14,-134.2,16,-132.3,1.24)
pier('lens',-17,-130.7,-15,-129.1,1.24)
for(const x of [-21,-15,15,21]){
  for(const z of [-93,-101])pier('mooring',x-.16,z-.16,x+.16,z+.16,1.17)
}

// Both stair flights climb 19 cm per step toward the centreline. The
// daylight gap at each end connects the two side promenades to the saloon.
export const boatDeck=3.04
for(let i=0;i<16;i++){
  const x=22-i*.35
  for(const s of [-1,1]){
    const a=s*x, b=s*(x-.35)
    ship('stair',Math.min(a,b),-112,Math.max(a,b),-108,boatDeck*(i+1)/16)
  }
}
ship('deck',-16.4,-116,16.4,-104,.25,boatDeck-.25)
for(const z of [-116,-104.12])ship('rail',-16.4,z,16.4,z+.12,1.18,boatDeck)
for(const x of [-16.4,16.28]){
  for(const z of [-116,-108])ship('rail',x,z,x+.12,z+4,1.18,boatDeck)
}

// Glazed long sides and end bulkheads enclose two linked passenger rooms.
// Wide centre doors face one another across the athwartships corridor.
const overhead=boatDeck-.25
for(const z of [-115.48,-104.7]){
  for(const [l,r] of [[-14.6,-8.3],[-6,-1.48],[1.48,6],[8.3,14.6]]){
    ship('saloon',l,z,r,z+.18,overhead)
  }
  for(const [l,r] of [[-8.3,-6],[-1.48,1.48],[6,8.3]])ship('lintel',l,z,r,z+.18,.45,overhead-.45)
}
for(const x of [-14.6,14.41]){
  ship('partition',x,-115.32,x+.19,-104.68,overhead)
}
for(const x of [-11,10.38,-5,4.38]){
  for(const z of [-114.64,-108.45])ship('bench',x,z,x+.62,z+3.21,1)
}
ship('piano',-14.36,-111.43,-13.42,-108.57,1.36)
ship('bar',12.04,-112.18,12.65,-107.82,1.07)
for(const x of [-15.54,-1.12,1.12,15.54]){
  for(const z of [-115.4,-104.6])ship('column',x-.09,z-.09,x+.09,z+.09,overhead)
}

// Walk through the pilothouse on the upper deck. The split aft partition
// leaves a clear view forward over the bow from the brass wheel.
const y=boatDeck
for(const z of [-113.31,-106.86])ship('bridge',-12.4,z,-5.4,z+.17,2.57,y)
ship('bridge',-12.4,-113.22,-12.23,-106.78,2.57,y)
for(const z of [-113.2,-109])ship('bridge',-5.56,z,-5.4,z+2.2,2.57,y)
ship('deckhouse',-12.85,-113.73,-5,-106.27,.21,y+2.57)
ship('wheel',-10.6,-110.66,-10.18,-109.34,1.31,y)
ship('stack',.1,-111.1,2.3,-108.9,5.51,y)
ship('skylight',4.4,-111.7,10.6,-108.3,1.13,y)
for(const z of [-114.74,-105.86])ship('bench',6.5,z,11.76,z+.6,1,y)

call('Fish hall',-41.7,-70)
call('Passage',0,-65)
call('Marine stores',41,-69)
call('Landing',0,-84)
call('Fog bell',-42,-102)
call('Dry slip',40,-104)
call('Boarding',-18,-97)
call('Gangway',18,-97)
call('Foredeck',-23,-110)
call('Saloon',-9,-110)
call('S.S. Luna',0,-110)
call('Sun deck',10,-110)
call('Stern',23,-110)
call('Bow light',-43,-125)
call('Lifeboat house',47,-129)
call('Breakwater',0,-132)

boxes.push(...district,...hill,...westWorks)
callouts.push(...districtNames,...hillNames,...westNames)
export const bayExplore={bounds,boxes,callouts}
