// California Street folds the waterfront and downtown into one walk.
// Both runs of Signal Steps meet at a common roof. Each tread owns its
// own footprint. This also lets the route finder track every landing.
export const east=130
export const signalRoof=12.16
export const district=[]
export const districtNames=[]
function solid(role,l,t,r,b,h,tone=0,y=0) {
  if(role==='tree')h=3.4
  const p={kind:'district',role,x:(l+r)*.5,z:(t+b)*.5,w:r-l,d:b-t,h,tone,y}
  if(role==='stair')p.step=true
  district.push(p)
}
function name(title,x,z){ districtNames.push({name:title,x,z}) }

solid('seaRail',52,-52.24,east,-52,1.14)
solid('cityRail',east,-52,east+.24,52,1.14)
solid('cityRail',52,52,east,52.24,1.14)

// A long public stair climbs the old telephone exchange from the west.
// A second one descends south to California Street and the tramway.
const tread=.35
export const flights=[
  {x:59,z:-32.5,north:false},
  {x:97.5,z:4,north:true}
]
for(const {x,z,north} of flights){
  function part(role,start,end,left,right,h,tone=0,y=0){
    if(north)solid(role,x+left,z-end,x+right,z-start,h,tone,y)
    else solid(role,x+start,z+left,x+end,z+right,h,tone,y)
  }
  for(const side of [-1,1]){
    const u=2.242*side
    part('lampPost',-.393,.292,u-.28,u+.28,2.25)
  }
  for(let step=0;step<64;step++){
    const rank=Math.floor(step/16)
    const s=step*tread+rank*1.2
    const stop=s+tread
    const top=(step+1)*signalRoof/64
    part('stair',s,stop,-2.5,2.5,top,north?1:0)
    const landing=step%16===15&&step!==63
    if(landing)part('pad',stop,stop+1.2,-2.5,2.5,top,north?1:0)
    if(step%4===3)for(const side of [-1,1]){
      part('balustrade',s-3*tread,stop+(landing?1.2:0),side*2.44-.071,side*2.44+.071,
        1.76,north?1:0,top-.59)
    }
  }
}
solid('deck',85,-37,102,-22,signalRoof)
for(const [l,t,r,b] of [
  [85,-37,102,-36.86],[101.86,-36.86,102,-22],
  [85,-22.14,95,-22],[100,-22.14,102,-22],
  [85,-36.86,85.14,-35],[85,-30,85.14,-22.14]
])solid('guard',l,t,r,b,1.22,0,signalRoof)
solid('bell',88.5,-31.28,91.5,-30.29,2.94,0,signalRoof)
solid('aerial',99.3,-35.8,100.45,-34.65,7.8,0,signalRoof)
for(const x of [94.5,99])for(const z of [-33,-28]){
  solid('pergola',x-.105,z-.105,x+.105,z+.105,3.1,0,signalRoof)
}
solid('bench',96,-30.41,98.35,-29.7,.85,0,signalRoof)

// Waterfront, Pyramid Plaza and the open arcade of the Merchants' Bank.
solid('wharfStand',62,-48,69,-44,3.58,1)
solid('wharfStand',109,-49,118,-44,3.58,2)
solid('pyramid',108,-36,125,-19,72)
solid('tree',78,-47,80,-45,.91)
solid('tree',97,-45,99,-43,.91)
solid('sculpture',108,-11,111,-8,5.9)
solid('tower',115,-8,129,8,78)
solid('lobby',59,-27,74,-19,10.3,0)
solid('lobby',76,-28,85,-19,8.42,1)
solid('lobby',85,-22,93,-16,6.84,2)
solid('arch',61,-19,65,-8,3.58,1,4.21)
solid('lobby',56,-8,66,8,14.72,3)
solid('lobby',72,-11,80,9,11.8,4)
solid('lobby',80,-11,90,-3,11.8,5)
solid('tree',84,2,86,4,.91)
solid('tree',104,-1,106,1,.91)
solid('tree',108,6,110,8,.91)
solid('seat',88,4,90.7,5.25,1)
solid('seat',110,-3,111.1,.11,1)
export const overhead=[54.44,66.19,91.34,112,128.94]
for(const x of overhead)for(const s of [-1,1]){
  const z=16+s*5.484
  solid('catenary',x-.149,z-.149,x+.149,z+.149,6.06)
}
solid('van',77,11.4,82.1,13.4,2.28,0)

// California Street is the long cross-town sightline. One working line
// runs to the financial district. The narrower lanes pass behind it.
solid('tram',93,14.64,102.7,17.36,3.45)
solid('tree',61,22,63,24,.91)
solid('tree',85,33,87,35,.91)
solid('tree',108,32,110,34,.91)
solid('lobby',55,25,66,34,10.4,6)
solid('lobby',72,23,82,35,16.22,7)
solid('lobby',89,22,102,32,13.2,8)
solid('arch',82,25,89,29,3.2,4,4.32)
solid('lobby',114,22,129,36,35.6,9)
solid('lobby',74,43,88,52,16.7,10)
solid('lobby',88,45,101,52,21.3,11)
solid('lobby',112,44,125,52,25.2,12)
solid('van',91,41.1,96.1,43.1,2.28,2)
solid('lobby',58,46.4,66,52,8.96,6)
for(const d of [-4.9,-2.36,2.36,4.9]){
  solid('gatePost',57.04,39.88+d,57.96,40.72+d,4.11)
}
solid('gateway',56.35,34.92,58.65,45.68,2.17,0,3.85)
solid('tree',104,45,106,47,.91)
solid('tree',127,39,129,41,.91)

name('Battery',58,-47)
name('Port gardens',84,-43)
name('Signal steps',67,-32)
name('Signal House',90,-28)
name('South steps',97,-8)
name('Pyramid Plaza',111,-16)
name('Redwood court',107,-5)
name('Merchants Bank',68,-16)
name('Lantern walk',69,0)
name('Stockton',57,16)
name('California St',89,16)
name('Market Line',108,16)
name('Exchange',115,35)
name('Grant',87,35)
name('Dragon Gate',57.5,40.3)
